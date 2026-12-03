-- PROPUESTA VERSIONADA. No ejecutar automáticamente ni sobre la base compartida.
-- Probar primero con datos ficticios y las políticas/grants reales de ambas tablas.
-- Requiere las restricciones UNIQUE existentes de asistencia(seccion_id, estudiante_id, fecha)
-- y dias_bloqueados(seccion_id, fecha). No crea índices ni reescribe registros existentes.
-- El RPC usa los privilegios/RLS del docente. No ampliar grants de tablas para resolver un fallo.
-- Verificar los nombres de columnas/constraints y el calendario escolar agosto–junio
-- antes de trasladar a una migración aprobada. Probar acceso con dos docentes separados.
-- Coordinar el retiro del guardado mensual antiguo: esos clientes no comparten el bloqueo.
begin;

create or replace function public.eline_guardar_asistencia_cambios(
  p_seccion_id uuid,
  p_ano_escolar text,
  p_mes date,
  p_marcas jsonb,
  p_bloqueos jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  docente uuid := auth.uid();
  ano_seccion text;
  ano_limpio text;
  fecha_inicio date;
  fecha_fin date;
  fin_mes date;
  marca record;
  bloqueo record;
  filas integer;
  cantidad_marcas integer;
  cantidad_bloqueos integer;
begin
  if docente is null then
    raise exception 'Sesión requerida.' using errcode = '42501';
  end if;

  if p_seccion_id is null or p_ano_escolar is null or p_mes is null
    or not isfinite(p_mes) or extract(year from p_mes) not between 2000 and 2099 or extract(day from p_mes) <> 1
    or jsonb_typeof(p_marcas) is distinct from 'array'
    or jsonb_typeof(p_bloqueos) is distinct from 'array' then
    raise exception 'Solicitud de asistencia inválida.' using errcode = '22023';
  end if;

  cantidad_marcas := jsonb_array_length(p_marcas);
  cantidad_bloqueos := jsonb_array_length(p_bloqueos);
  if cantidad_marcas > 5000 or cantidad_bloqueos > 31 then
    raise exception 'El lote de asistencia excede el límite permitido.' using errcode = '22023';
  end if;

  -- Serializa las ediciones hechas por este RPC en la sección. Además, los predicados
  -- de versión y los índices detectan cambios simultáneos en la misma celda.
  perform pg_advisory_xact_lock(hashtextextended('eline-asistencia:' || p_seccion_id::text, 0));
  select s.ano_escolar into ano_seccion
    from public.secciones s
    where s.id = p_seccion_id and s.user_id = docente
    for share;
  if not found then
    raise exception 'Sección no autorizada.' using errcode = '42501';
  end if;
  if ano_seccion is distinct from p_ano_escolar
    or public.eline_ano_escolar_cerrado(ano_seccion, (now() at time zone 'America/Santo_Domingo')::date) then
    raise exception 'El año escolar cambió o está cerrado.' using errcode = '55000';
  end if;

  ano_limpio := regexp_replace(coalesce(ano_seccion, ''), '[[:space:]/_.-]', '', 'g');
  if ano_limpio ~ '^[0-9]{4}$' then
    ano_limpio := '20' || left(ano_limpio, 2) || '20' || right(ano_limpio, 2);
  end if;
  if ano_limpio !~ '^20[0-9]{2}20[0-9]{2}$' then
    raise exception 'No se pudo validar el año escolar.' using errcode = '55000';
  end if;
  if right(ano_limpio, 4)::integer <> left(ano_limpio, 4)::integer + 1 then
    raise exception 'Año escolar inválido.' using errcode = '55000';
  end if;
  fecha_inicio := make_date(left(ano_limpio, 4)::integer, 8, 1);
  fecha_fin := make_date(right(ano_limpio, 4)::integer, 6, 30);
  fin_mes := (p_mes + interval '1 month')::date;
  if p_mes > fecha_fin or fin_mes <= fecha_inicio then
    raise exception 'El mes queda fuera del año escolar.' using errcode = '55000';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_marcas) as j(obj)
    where jsonb_typeof(obj) <> 'object'
       or jsonb_typeof(obj -> 'estudiante_id') is distinct from 'string'
       or jsonb_typeof(obj -> 'fecha') is distinct from 'string'
       or not (obj ? 'anterior' and obj ? 'estado')
       or jsonb_typeof(obj -> 'anterior') not in ('string','null')
       or jsonb_typeof(obj -> 'estado') not in ('string','null')
  ) or exists (
    select 1 from jsonb_array_elements(p_bloqueos) as j(obj)
    where jsonb_typeof(obj) <> 'object'
       or jsonb_typeof(obj -> 'fecha') is distinct from 'string'
       or jsonb_typeof(obj -> 'anterior') is distinct from 'boolean'
       or jsonb_typeof(obj -> 'bloqueado') is distinct from 'boolean'
  ) then
    raise exception 'El formato de las marcas o bloqueos no es válido.' using errcode = '22023';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_marcas) as m(estudiante_id uuid, fecha date)
    group by m.estudiante_id, m.fecha having count(*) > 1
  ) or exists (
    select 1 from jsonb_to_recordset(p_bloqueos) as b(fecha date)
    group by b.fecha having count(*) > 1
  ) then
    raise exception 'El lote contiene cambios duplicados.' using errcode = '22023';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_bloqueos) as b(fecha date, anterior boolean, bloqueado boolean)
    where b.fecha is null or b.fecha < p_mes or b.fecha >= fin_mes
       or b.fecha < fecha_inicio or b.fecha > fecha_fin
       or extract(isodow from b.fecha) in (6,7)
       or b.anterior = b.bloqueado
  ) then
    raise exception 'Un día bloqueado no corresponde a un día laborable del mes.' using errcode = '55000';
  end if;

  -- Un desbloqueo puede permitir nuevas marcas en el mismo lote.
  for bloqueo in
    select * from jsonb_to_recordset(p_bloqueos) as b(fecha date, anterior boolean, bloqueado boolean)
    where not b.bloqueado order by b.fecha
  loop
    delete from public.dias_bloqueados d
      where d.seccion_id = p_seccion_id and d.fecha = bloqueo.fecha;
    get diagnostics filas = row_count;
    if filas <> 1 then raise exception 'El bloqueo del día cambió.' using errcode = '40001'; end if;
  end loop;

  for marca in
    select * from jsonb_to_recordset(p_marcas) as m(estudiante_id uuid, fecha date, anterior text, estado text)
    order by m.estudiante_id, m.fecha
  loop
    if marca.estudiante_id is null or marca.fecha is null
       or marca.fecha < p_mes or marca.fecha >= fin_mes
       or marca.fecha < fecha_inicio or marca.fecha > fecha_fin
       or extract(isodow from marca.fecha) in (6,7)
       or (marca.estado is not null and marca.estado not in ('P','A','E','T'))
       or (marca.anterior is not null and marca.anterior not in ('P','A','E','T'))
       or marca.anterior is not distinct from marca.estado then
      raise exception 'Una marca de asistencia es inválida o corresponde a un día no laborable.' using errcode = '55000';
    end if;

    perform 1 from public.estudiantes e
    where e.id = marca.estudiante_id and e.user_id = docente and e.seccion_id = p_seccion_id
      and lower(btrim(coalesce(e.estado, ''))) <> 'retirado'
    for share;
    if not found then raise exception 'Estudiante no autorizado o inactivo.' using errcode = '42501'; end if;

    if marca.estado is not null and exists (
      select 1 from public.dias_bloqueados d where d.seccion_id = p_seccion_id and d.fecha = marca.fecha
    ) then
      raise exception 'No se puede marcar asistencia en un día bloqueado.' using errcode = '55000';
    end if;

    if marca.anterior is null then
      insert into public.asistencia (estudiante_id, seccion_id, user_id, fecha, estado)
        values (marca.estudiante_id, p_seccion_id, docente, marca.fecha, marca.estado)
        on conflict (seccion_id, estudiante_id, fecha) do nothing;
    elsif marca.estado is null then
      delete from public.asistencia a
        where a.seccion_id = p_seccion_id and a.estudiante_id = marca.estudiante_id
          and a.user_id = docente and a.fecha = marca.fecha and a.estado = marca.anterior;
    else
      update public.asistencia a set estado = marca.estado
        where a.seccion_id = p_seccion_id and a.estudiante_id = marca.estudiante_id
          and a.user_id = docente and a.fecha = marca.fecha and a.estado = marca.anterior;
    end if;
    get diagnostics filas = row_count;
    if filas <> 1 then raise exception 'La marca cambió en otra sesión.' using errcode = '40001'; end if;
  end loop;

  -- Bloquear no borra marcas por implicación. Si existen, exigir borrados explícitos.
  for bloqueo in
    select * from jsonb_to_recordset(p_bloqueos) as b(fecha date, anterior boolean, bloqueado boolean)
    where b.bloqueado order by b.fecha
  loop
    if exists (
      select 1 from public.asistencia a where a.seccion_id = p_seccion_id and a.fecha = bloqueo.fecha
    ) then
      raise exception 'Este día ya tiene asistencia.' using errcode = '55000';
    end if;
    insert into public.dias_bloqueados (seccion_id, fecha)
      values (p_seccion_id, bloqueo.fecha)
      on conflict (seccion_id, fecha) do nothing;
    get diagnostics filas = row_count;
    if filas <> 1 then raise exception 'El bloqueo del día cambió.' using errcode = '40001'; end if;
  end loop;

  return jsonb_build_object('marcas', cantidad_marcas, 'bloqueos', cantidad_bloqueos);
end;
$$;

revoke all on function public.eline_guardar_asistencia_cambios(uuid,text,date,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.eline_guardar_asistencia_cambios(uuid,text,date,jsonb,jsonb) to authenticated;

commit;
