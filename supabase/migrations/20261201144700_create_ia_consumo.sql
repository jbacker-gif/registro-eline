create table public.ia_consumo (
 id uuid primary key default gen_random_uuid(),
 referencia uuid not null,
 intento smallint not null check (intento between 1 and 2),
 user_id uuid not null references auth.users(id) on delete cascade,
 estudiante_id uuid references public.estudiantes(id) on delete set null,
 seccion_id uuid references public.secciones(id) on delete set null,
 ano_escolar text not null,
 periodo text not null check(periodo in ('P1','P2','P3','P4')),
 operacion text not null default 'observacion_periodo' check(operacion in ('observacion_periodo','informe_avance','observacion_general','condicion_final')),
 proveedor text not null check(proveedor in ('openai','gemini','anthropic')),
 modelo text not null check(length(modelo) between 1 and 120),
 origen text not null default 'byok' check(origen in ('byok','eline')),
 estado text not null default 'iniciado' check(estado in ('iniciado','respondido','error')),
 guardado text not null default 'pendiente' check(guardado in ('pendiente','guardado','fallido','no_aplica')),
 http_proveedor integer check(http_proveedor between 100 and 599),
 categoria_error text,
 entrada_tokens integer check(entrada_tokens>=0),
 salida_tokens integer check(salida_tokens>=0),
 cache_lectura_tokens integer check(cache_lectura_tokens>=0),
 cache_escritura_tokens integer check(cache_escritura_tokens>=0),
 razonamiento_tokens integer check(razonamiento_tokens>=0),
 total_tokens integer check(total_tokens>=0),
 costo_estimado_usd numeric(18,10) check(costo_estimado_usd>=0),
 tarifa_version text,
 duracion_ms integer check(duracion_ms>=0),
 creado_en timestamptz not null default now(),
 unique(referencia,intento)
);
alter table public.ia_consumo enable row level security;
revoke all on public.ia_consumo from public,anon,authenticated;
grant select on public.ia_consumo to authenticated;
grant select,insert,update on public.ia_consumo to service_role;
create policy ia_consumo_lectura_propia on public.ia_consumo for select to authenticated using ((select auth.uid())=user_id);
create index ia_consumo_usuario_fecha_idx on public.ia_consumo(user_id,creado_en desc);
create index ia_consumo_estudiante_idx on public.ia_consumo(estudiante_id);
create index ia_consumo_seccion_idx on public.ia_consumo(seccion_id);
create function public.eline_ia_resumen_consumo(p_desde date,p_hasta date,p_proveedor text default null)
returns table(proveedor text,solicitudes bigint,respondidas bigint,errores bigint,pendientes bigint,guardadas bigint,con_tokens bigint,entrada bigint,salida bigint,razonamiento bigint,cache_lectura bigint,total bigint,con_costo bigint,costo_estimado_usd numeric)
language sql stable security invoker set search_path='' as $$
select c.proveedor,count(*),count(*) filter(where c.estado='respondido'),count(*) filter(where c.estado='error'),count(*) filter(where c.estado='iniciado'),count(*) filter(where c.guardado='guardado'),count(c.total_tokens),sum(c.entrada_tokens),sum(c.salida_tokens),sum(c.razonamiento_tokens),sum(c.cache_lectura_tokens),sum(c.total_tokens),count(c.costo_estimado_usd),sum(c.costo_estimado_usd)
from public.ia_consumo c
where c.user_id=(select auth.uid()) and p_hasta>=p_desde and p_hasta-p_desde<=366
and c.creado_en >= (p_desde::timestamp at time zone 'America/Santo_Domingo')
and c.creado_en < ((p_hasta+1)::timestamp at time zone 'America/Santo_Domingo')
and (p_proveedor is null or c.proveedor=p_proveedor)
group by c.proveedor;
$$;
revoke all on function public.eline_ia_resumen_consumo(date,date,text) from public,anon,authenticated;
grant execute on function public.eline_ia_resumen_consumo(date,date,text) to authenticated;