create table public.boletin_observaciones (
  id uuid primary key default uuid_generate_v4(),
  estudiante_id uuid not null references public.estudiantes(id) on delete cascade,
  seccion_id uuid not null references public.secciones(id),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  ano_escolar text not null,
  periodo text not null check (periodo in ('P1','P2','P3','P4')),
  observacion_ia text,
  observacion_final text,
  estado text not null default 'sugerida'
    check (estado in ('sugerida','revisada','aprobada','rechazada')),
  datos_fuente jsonb not null default '{}'::jsonb,
  proveedor_ia text,
  modelo_ia text,
  generado_en timestamptz,
  aprobado_en timestamptz,
  aprobado_por uuid references auth.users(id) on delete set null,
  creado_en timestamptz not null default timezone('utc'::text, now()),
  actualizado_en timestamptz not null default timezone('utc'::text, now()),
  constraint boletin_observaciones_unica
    unique (estudiante_id, seccion_id, user_id, ano_escolar, periodo)
);

create index boletin_observaciones_usuario_seccion_periodo_idx
  on public.boletin_observaciones (user_id, seccion_id, ano_escolar, periodo);

create index boletin_observaciones_estudiante_idx
  on public.boletin_observaciones (estudiante_id);

alter table public.boletin_observaciones enable row level security;

grant select, insert, update, delete on public.boletin_observaciones to authenticated;
grant all on public.boletin_observaciones to service_role;

create policy "Los maestros solo ven y editan sus propias observaciones de boletin"
on public.boletin_observaciones
for all
to authenticated
using (
  (select auth.uid()) = user_id
  and exists (
    select 1
    from public.estudiantes e
    where e.id = boletin_observaciones.estudiante_id
      and e.user_id = (select auth.uid())
      and e.seccion_id = boletin_observaciones.seccion_id
  )
  and exists (
    select 1
    from public.secciones s
    where s.id = boletin_observaciones.seccion_id
      and s.user_id = (select auth.uid())
  )
)
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1
    from public.estudiantes e
    where e.id = boletin_observaciones.estudiante_id
      and e.user_id = (select auth.uid())
      and e.seccion_id = boletin_observaciones.seccion_id
  )
  and exists (
    select 1
    from public.secciones s
    where s.id = boletin_observaciones.seccion_id
      and s.user_id = (select auth.uid())
  )
);

create trigger eline_boletin_observaciones_cerradas
before insert or update or delete on public.boletin_observaciones
for each row execute function public.eline_proteger_registro_cerrado();
