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
  from public.ia_configuraciones as c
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
    update public.ia_configuraciones as c
      set predeterminado = false,
          actualizado_en = timezone('utc'::text, now())
    where c.user_id = p_user_id
      and c.predeterminado = true;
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
  on conflict on constraint ia_configuraciones_usuario_proveedor
  do update set
    vault_secret_id = excluded.vault_secret_id,
    modelo = excluded.modelo,
    activo = true,
    predeterminado = excluded.predeterminado,
    actualizado_en = timezone('utc'::text, now());

  return query
  select c.proveedor, c.modelo, c.activo, c.predeterminado
  from public.ia_configuraciones as c
  where c.user_id = p_user_id
    and c.proveedor = v_proveedor;
end;
$$;

revoke all on function public.eline_ai_guardar_clave(uuid, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.eline_ai_guardar_clave(uuid, text, text, text, boolean) to service_role;
