create table public.ia_configuraciones (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  proveedor text not null check (proveedor in ('openai','gemini','anthropic')),
  vault_secret_id uuid not null,
  modelo text,
  activo boolean not null default true,
  predeterminado boolean not null default false,
  creado_en timestamptz not null default timezone('utc'::text, now()),
  actualizado_en timestamptz not null default timezone('utc'::text, now()),
  constraint ia_configuraciones_usuario_proveedor unique (user_id, proveedor)
);

create unique index ia_configuraciones_un_predeterminado_idx
  on public.ia_configuraciones (user_id)
  where predeterminado = true;

alter table public.ia_configuraciones enable row level security;

grant select on public.ia_configuraciones to authenticated;
grant all on public.ia_configuraciones to service_role;

create policy "Usuarios ven su propia configuracion IA"
on public.ia_configuraciones
for select
to authenticated
using ((select auth.uid()) = user_id);

create or replace function public.eline_ai_guardar_clave(
  p_user_id uuid,
  p_proveedor text,
  p_clave text,
  p_modelo text default null,
  p_predeterminado boolean default true
)
returns table (
  proveedor text,
  modelo text,
  activo boolean,
  predeterminado boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_proveedor text := lower(trim(p_proveedor));
  v_secret_id uuid;
  v_existing_secret_id uuid;
begin
  if p_user_id is null then
    raise exception 'Usuario requerido.' using errcode = '22023';
  end if;

  if v_proveedor not in ('openai','gemini','anthropic') then
    raise exception 'Proveedor de IA no permitido.' using errcode = '22023';
  end if;

  if p_clave is null or length(trim(p_clave)) < 10 then
    raise exception 'Clave API no valida.' using errcode = '22023';
  end if;

  select c.vault_secret_id
    into v_existing_secret_id
  from public.ia_configuraciones c
  where c.user_id = p_user_id
    and c.proveedor = v_proveedor;

  if v_existing_secret_id is null then
    select vault.create_secret(
      trim(p_clave),
      'eline_ai_' || p_user_id::text || '_' || v_proveedor,
      'ELINE BYOK para ' || v_proveedor
    )
    into v_secret_id;
  else
    perform vault.update_secret(
      v_existing_secret_id,
      trim(p_clave),
      'eline_ai_' || p_user_id::text || '_' || v_proveedor,
      'ELINE BYOK para ' || v_proveedor
    );
    v_secret_id := v_existing_secret_id;
  end if;

  if p_predeterminado then
    update public.ia_configuraciones
      set predeterminado = false,
          actualizado_en = timezone('utc'::text, now())
    where user_id = p_user_id
      and predeterminado = true;
  end if;

  insert into public.ia_configuraciones (
    user_id,
    proveedor,
    vault_secret_id,
    modelo,
    activo,
    predeterminado
  )
  values (
    p_user_id,
    v_proveedor,
    v_secret_id,
    nullif(trim(coalesce(p_modelo, '')), ''),
    true,
    p_predeterminado
  )
  on conflict (user_id, proveedor)
  do update set
    vault_secret_id = excluded.vault_secret_id,
    modelo = excluded.modelo,
    activo = true,
    predeterminado = excluded.predeterminado,
    actualizado_en = timezone('utc'::text, now());

  return query
  select c.proveedor, c.modelo, c.activo, c.predeterminado
  from public.ia_configuraciones c
  where c.user_id = p_user_id
    and c.proveedor = v_proveedor;
end;
$$;

create or replace function public.eline_ai_obtener_clave(
  p_user_id uuid,
  p_proveedor text
)
returns text
language sql
security definer
set search_path = ''
as $$
  select ds.decrypted_secret
  from public.ia_configuraciones c
  join vault.decrypted_secrets ds
    on ds.id = c.vault_secret_id
  where c.user_id = p_user_id
    and c.proveedor = lower(trim(p_proveedor))
    and c.activo = true
  limit 1;
$$;

create or replace function public.eline_ai_desconectar_proveedor(
  p_user_id uuid,
  p_proveedor text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret_id uuid;
  v_proveedor text := lower(trim(p_proveedor));
begin
  select c.vault_secret_id
    into v_secret_id
  from public.ia_configuraciones c
  where c.user_id = p_user_id
    and c.proveedor = v_proveedor;

  if v_secret_id is null then
    return false;
  end if;

  delete from public.ia_configuraciones
  where user_id = p_user_id
    and proveedor = v_proveedor;

  delete from vault.secrets
  where id = v_secret_id;

  return true;
end;
$$;

revoke all on function public.eline_ai_guardar_clave(uuid, text, text, text, boolean) from public, anon, authenticated;
revoke all on function public.eline_ai_obtener_clave(uuid, text) from public, anon, authenticated;
revoke all on function public.eline_ai_desconectar_proveedor(uuid, text) from public, anon, authenticated;

grant execute on function public.eline_ai_guardar_clave(uuid, text, text, text, boolean) to service_role;
grant execute on function public.eline_ai_obtener_clave(uuid, text) to service_role;
grant execute on function public.eline_ai_desconectar_proveedor(uuid, text) to service_role;
