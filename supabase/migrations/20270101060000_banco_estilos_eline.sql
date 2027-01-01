-- Solo códigos. La versión 1 corresponde al catálogo inmutable de banco-estilos.ts.
-- No hay columnas de texto libre, usuario, alumno, sección, asignatura ni notas.
set local lock_timeout = '2s';
create schema eline_estilos;
revoke all on schema eline_estilos from public, anon, authenticated;
create table eline_estilos.banco (
  codigo smallint primary key check (codigo between 1 and 160),
  estado text not null check (estado in ('pendiente','publicado','retirado')),
  check (codigo>100 or estado='publicado')
);
alter table eline_estilos.banco enable row level security;
revoke all on table eline_estilos.banco from public, anon, authenticated;
insert into eline_estilos.banco(codigo,estado) select i,'publicado' from generate_series(1,100) i;

create function public.eline_estilos_publicados_v1() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(codigo order by codigo),'[]'::jsonb)
  from eline_estilos.banco
  where auth.uid() is not null and estado='publicado';
$$;
create function public.eline_proponer_estilo_v1(codigo integer) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or codigo is null or codigo not between 101 and 160 then
    raise exception 'Propuesta no válida' using errcode='42501';
  end if;
  -- Un código ocupa como máximo una fila. Un reenvío no reactiva lo retirado.
  insert into eline_estilos.banco(codigo,estado) values ($1,'pendiente') on conflict do nothing;
  return true;
end
$$;
revoke all on function public.eline_estilos_publicados_v1() from public, anon, authenticated;
revoke all on function public.eline_proponer_estilo_v1(integer) from public, anon, authenticated;
grant execute on function public.eline_estilos_publicados_v1() to authenticated;
grant execute on function public.eline_proponer_estilo_v1(integer) to authenticated;
