-- Solo secciones propias. No otorga ni cambia acceso a registros de otros usuarios.
set local lock_timeout = '2s';
alter table public.secciones add column areas_docente text[];

create function public.eline_validar_tanda_v1() returns trigger
language plpgsql security invoker set search_path = ''
as $$
declare
  anio text;
  areas text[] := array['Lengua Española','Matemática','Ciencias Sociales','Ciencias de la Naturaleza','Educación Física','Formación Integral, Humana y Religiosa','Educación Artística'];
  extendidas integer;
  diurnas integer;
  noches integer;
begin
  if new.areas_docente is not null then
    if new.grado in ('4to','5to','6to') then areas := array_append(areas,'Inglés'); end if;
    if cardinality(new.areas_docente) = 0 or array_ndims(new.areas_docente) <> 1
      or not (new.areas_docente <@ areas) or
      (select count(distinct a) from unnest(new.areas_docente) as a) <> cardinality(new.areas_docente)
    then raise exception 'ELINE_AREAS_INVALIDAS' using errcode='23514'; end if;
    if cardinality(new.areas_docente) < cardinality(areas) then return new; end if;
    new.areas_docente := null;
  end if;
  anio := regexp_replace(new.ano_escolar, '[[:space:]/_.-]', '', 'g');
  if length(anio)=4 then anio := '20'||left(anio,2)||'20'||right(anio,2); end if;
  if anio is null or anio !~ '^20[0-9]{2}20[0-9]{2}$' or right(anio,4)::int <> left(anio,4)::int + 1 then
    raise exception 'ELINE_ANO_INVALIDO' using errcode='23514';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('eline-tanda:'||new.user_id::text||':'||anio,0));
  with grupos as (
    select tanda from public.secciones
      where user_id=new.user_id and id is distinct from new.id and areas_docente is null
        and regexp_replace(ano_escolar, '[[:space:]/_.-]', '', 'g') in (anio,substr(anio,3,2)||right(anio,2))
    union all select new.tanda
  ), normalizadas as (
    select lower(trim(regexp_replace(coalesce(tanda,''),'[[:space:]]+',' ','g'))) t from grupos
  )
  select count(*) filter(where t in ('extendida','jornada extendida')),
    count(*) filter(where t not in ('nocturna','noche')),count(*) filter(where t in ('nocturna','noche'))
    into extendidas,diurnas,noches from normalizadas;
  if extendidas>0 and (diurnas>1 or noches>1) then
    raise exception 'ELINE_TANDA_EXTENDIDA' using errcode='23514';
  end if;
  return new;
end;
$$;
revoke all on function public.eline_validar_tanda_v1() from public,anon,authenticated;
create trigger eline_validar_tanda_v1 before insert or update of tanda,ano_escolar,user_id,grado,areas_docente on public.secciones
for each row execute function public.eline_validar_tanda_v1();
