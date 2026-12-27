-- Solo catálogos. No lee filas escolares ni corrige el esquema automáticamente.
-- Usar para validar una copia aislada; repetir en la ventana autorizada.
do $eline_preflight$
declare
  tabla text;
  obligatoria record;
  entrada record;
  operacion text;
begin
  if to_regrole('authenticated') is null or to_regrole('anon') is null or
     to_regprocedure('auth.uid()') is null or
     to_regprocedure('public.eline_ano_escolar_cerrado(text,date)') is null then
    raise exception 'ELINE: faltan roles o funciones base; no se instaló el paquete.';
  end if;

  if exists (select 1 from pg_roles where rolname in ('authenticated','anon')
             and (rolbypassrls or rolsuper)) then
    raise exception 'ELINE: los roles de la API no deben omitir RLS.';
  end if;

  foreach tabla in array array['secciones','estudiantes','calificaciones','asistencia','dias_bloqueados','responsables_estudiante']
  loop
    if not exists (
      select 1 from pg_class c
      where c.oid = to_regclass('public.' || tabla) and c.relrowsecurity
    ) or not exists (
      select 1 from pg_policy p
      where p.polrelid = to_regclass('public.' || tabla) and p.polpermissive
    ) then
      raise exception 'ELINE: falta RLS o una política permisiva base en %; instalación detenida.', tabla;
    end if;
  end loop;

  for obligatoria in select * from (values
    ('secciones', array['id','user_id','ano_escolar','nivel']),
    ('estudiantes', array['id','user_id','seccion_id','estado']),
    ('asignaturas', array['id']),
    ('calificaciones', array['user_id','seccion_id','estudiante_id','asignatura_id','periodo','competencia','nota','ano_escolar','nivel']),
    ('asistencia', array['user_id','seccion_id','estudiante_id','fecha','estado']),
    ('dias_bloqueados', array['seccion_id','fecha']),
    ('responsables_estudiante', array['user_id','estudiante_id'])
  ) as x(rel, columnas) loop
    if exists (
      select 1 from unnest(obligatoria.columnas) nombre
      where not exists (
        select 1 from pg_attribute a
        where a.attrelid = to_regclass('public.' || obligatoria.rel)
          and a.attnum > 0 and not a.attisdropped and a.attname::text = nombre
      )
    ) then
      raise exception 'ELINE: faltan columnas requeridas en %; instalación detenida.', obligatoria.rel;
    end if;
  end loop;

  for obligatoria in select * from (values
    ('secciones','id','uuid'),
    ('estudiantes','id','uuid'),
    ('estudiantes','seccion_id','uuid'),
    ('asistencia','seccion_id','uuid'),
    ('asistencia','estudiante_id','uuid'),
    ('asistencia','fecha','date'),
    ('dias_bloqueados','seccion_id','uuid'),
    ('dias_bloqueados','fecha','date')
  ) as x(rel,campo,tipo) loop
    if not exists (select 1 from pg_attribute a
      where a.attrelid = to_regclass('public.' || obligatoria.rel)
        and a.attname::text = obligatoria.campo and not a.attisdropped
        and a.atttypid = to_regtype(obligatoria.tipo)) then
      raise exception 'ELINE: tipo no cotejado para %.%; revisar sin cambiar columnas.',
        obligatoria.rel, obligatoria.campo;
    end if;
  end loop;

  for entrada in select * from (values
    ('calificaciones', array['asignatura_id','competencia','estudiante_id','periodo','seccion_id']),
    ('asistencia', array['estudiante_id','fecha','seccion_id']),
    ('dias_bloqueados', array['fecha','seccion_id'])
  ) as x(rel, columnas) loop
    if not exists (
      select 1 from pg_index i
      where i.indrelid = to_regclass('public.' || entrada.rel)
        and i.indisunique and i.indisvalid and i.indisready and i.indimmediate
        and i.indpred is null and i.indexprs is null
        and (
          select array_agg(a.attname::text order by a.attname::text)
          from unnest(i.indkey) with ordinality as k(num,pos)
          join pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.num
          where k.pos <= i.indnkeyatts
        ) = (select array_agg(nombre order by nombre) from unnest(entrada.columnas) nombre)
    ) then
      raise exception 'ELINE: falta un índice único compatible en %; no se crean índices automáticamente.', entrada.rel;
    end if;
  end loop;

  foreach tabla in array array['secciones','estudiantes','asignaturas','calificaciones','asistencia','dias_bloqueados','responsables_estudiante']
  loop
    if not has_table_privilege('authenticated', 'public.' || tabla, 'SELECT') then
      raise exception 'ELINE: falta permiso de lectura del docente en %.', tabla;
    end if;
  end loop;

  -- Los bloqueos FOR SHARE y FOR UPDATE necesitan permiso de actualización.
  foreach tabla in array array['secciones','estudiantes']
  loop
    if not has_any_column_privilege('authenticated', 'public.' || tabla, 'UPDATE') then
      raise exception 'ELINE: falta el permiso necesario para bloquear temporalmente filas de %.', tabla;
    end if;
  end loop;

  foreach tabla in array array['calificaciones','asistencia','dias_bloqueados']
  loop
    foreach operacion in array case when tabla='dias_bloqueados' then array['INSERT','DELETE']
      else array['INSERT','UPDATE','DELETE'] end
    loop
      if not has_table_privilege('authenticated', 'public.' || tabla, operacion) then
        raise exception 'ELINE: falta el permiso % en %. No ampliar permisos sin revisar la causa.', operacion, tabla;
      end if;
    end loop;
  end loop;

  if to_regprocedure('public.eline_guardar_notas(text,text,jsonb)') is not null or
     to_regprocedure('public.eline_guardar_asistencia_cambios(uuid,text,date,jsonb,jsonb)') is not null or
     exists (select 1 from pg_policy where polrelid = 'public.responsables_estudiante'::regclass
             and polname = 'responsables_requiere_estudiante_propio') then
    raise exception 'ELINE: ya hay objetos de activación; compara sus definiciones antes de intentar sustituirlos.';
  end if;
end;
$eline_preflight$;
