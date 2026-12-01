create table public.boletin_informes (
 id uuid primary key default gen_random_uuid(),
 estudiante_id uuid not null references public.estudiantes(id) on delete cascade,
 seccion_id uuid not null references public.secciones(id),
 user_id uuid not null references auth.users(id) on delete cascade,
 ano_escolar text not null,
 tipo text not null check(tipo in ('observacion_general','condicion_final','informe_avance')),
 periodo text not null check(periodo in ('P1','P2','P3','P4')),
 situacion text check(situacion in ('Promovido','Aplazado','Repitente')),
 observacion_ia text not null check(length(trim(observacion_ia)) between 1 and 6000),
 observacion_final text check(observacion_final is null or length(trim(observacion_final)) between 1 and 6000),
 estado text not null default 'sugerida' check(estado in ('sugerida','revisada','aprobada','rechazada')),
 datos_fuente jsonb not null default '{}'::jsonb,
 proveedor_ia text check(proveedor_ia in ('openai','gemini','anthropic')),
 modelo_ia text,
 generado_en timestamptz not null default now(),
 aprobado_en timestamptz,
 aprobado_por uuid references auth.users(id) on delete set null,
 actualizado_en timestamptz not null default now(),
 unique(estudiante_id,seccion_id,user_id,ano_escolar,tipo,periodo),
 check((tipo='condicion_final' and periodo='P4' and situacion is not null) or (tipo<>'condicion_final' and situacion is null)),
 check(estado<>'aprobada' or (observacion_final is not null and aprobado_en is not null and aprobado_por=user_id))
);
alter table public.boletin_informes enable row level security;
revoke all on public.boletin_informes from public,anon,authenticated;
grant select,insert,update on public.boletin_informes to authenticated;
grant select,insert,update on public.boletin_informes to service_role;
create policy boletin_informes_propios on public.boletin_informes for all to authenticated
using ((select auth.uid())=user_id and exists(select 1 from public.estudiantes e where e.id=boletin_informes.estudiante_id and e.user_id=(select auth.uid()) and e.seccion_id=boletin_informes.seccion_id) and exists(select 1 from public.secciones s where s.id=boletin_informes.seccion_id and s.user_id=(select auth.uid()) and s.ano_escolar=boletin_informes.ano_escolar and s.nivel='Primaria' and ((boletin_informes.tipo='informe_avance' and s.grado in ('1ro','2do')) or (boletin_informes.tipo<>'informe_avance' and s.grado in ('3ro','4to','5to','6to')))))
with check ((select auth.uid())=user_id and exists(select 1 from public.estudiantes e where e.id=boletin_informes.estudiante_id and e.user_id=(select auth.uid()) and e.seccion_id=boletin_informes.seccion_id and lower(coalesce(e.estado,''))<>'retirado') and exists(select 1 from public.secciones s where s.id=boletin_informes.seccion_id and s.user_id=(select auth.uid()) and s.ano_escolar=boletin_informes.ano_escolar and s.nivel='Primaria' and ((boletin_informes.tipo='informe_avance' and s.grado in ('1ro','2do')) or (boletin_informes.tipo<>'informe_avance' and s.grado in ('3ro','4to','5to','6to')))));
create index boletin_informes_seccion_idx on public.boletin_informes(user_id,seccion_id,ano_escolar);
create trigger eline_boletin_informes_cerrados before insert or update or delete on public.boletin_informes for each row execute function public.eline_proteger_registro_cerrado();