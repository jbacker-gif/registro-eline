-- Propuesta solamente: validar esquema, tipos y políticas en Supabase aislado antes de promover.
-- Requiere la restricción única ya existente por estudiante/sección/asignatura/período/competencia.
-- El RPC usa RLS y los privilegios del docente; no concede nuevas escrituras a tablas.
begin;

create or replace function public.eline_guardar_notas(
  p_seccion_id text,
  p_ano_escolar text,
  p_cambios jsonb
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_seccion public.secciones%rowtype;
  v_celda public.calificaciones%rowtype;
  v_actual public.calificaciones.nota%type;
  v_existe boolean;
  v_elemento jsonb;
  v_previa numeric;
  v_nueva numeric;
  v_cuenta integer := 0;
  v_estudiante public.estudiantes%rowtype;
begin
  if v_uid is null then
    raise exception 'Sesión requerida.' using errcode = '42501';
  end if;

  if p_cambios is null or pg_catalog.jsonb_typeof(p_cambios) <> 'array' then
    raise exception 'Lista de cambios inválida.' using errcode = '22023';
  end if;

  if pg_catalog.jsonb_array_length(p_cambios) not between 1 and 4000 then
    raise exception 'Cantidad de cambios inválida.' using errcode = '22023';
  end if;

  -- Bloqueo por la sección durante toda la transacción. Impide que dos guardados
  -- nuevos comparen el mismo estado y evita cambios concurrentes en su año escolar.
  select * into v_seccion from public.secciones
    where id::text = p_seccion_id and user_id = v_uid
    for no key update;
  if not found or v_seccion.ano_escolar is distinct from p_ano_escolar
    or nullif(pg_catalog.btrim(coalesce(v_seccion.ano_escolar, '')), '') is null then
    raise exception 'Sección no autorizada o año escolar cambiado.' using errcode = '42501';
  end if;

  if public.eline_ano_escolar_cerrado(v_seccion.ano_escolar, (now() at time zone 'America/Santo_Domingo')::date) then
    raise exception 'Año escolar cerrado.' using errcode = '55000';
  end if;

  if (select count(*) from pg_catalog.jsonb_array_elements(p_cambios))
    <> (select count(distinct (x->>'estudiante_id', x->>'asignatura_id', x->>'periodo', x->>'competencia'))
        from pg_catalog.jsonb_array_elements(p_cambios) as t(x)) then
    raise exception 'Hay celdas repetidas en el lote.' using errcode = '22023';
  end if;

  for v_elemento in select value from pg_catalog.jsonb_array_elements(p_cambios)
  loop
    if pg_catalog.jsonb_typeof(v_elemento) <> 'object'
      or not (v_elemento ?& array['estudiante_id','asignatura_id','periodo','competencia','nota_esperada','nueva_nota'])
      or pg_catalog.jsonb_typeof(v_elemento->'nota_esperada') not in ('null', 'number')
      or pg_catalog.jsonb_typeof(v_elemento->'nueva_nota') not in ('null', 'number')
      or coalesce(v_elemento->>'periodo', '') not in ('P1','P2','P3','P4')
      or coalesce(v_elemento->>'competencia', '') not in ('C1','C2','C3','C1_RP','C2_RP','C3_RP','C4','C5','C6','C7','C4_RP','C5_RP','C6_RP','C7_RP') then
      raise exception 'Celda inválida.' using errcode = '22023';
    end if;
    v_previa := (v_elemento->>'nota_esperada')::numeric;
    v_nueva := (v_elemento->>'nueva_nota')::numeric;
    if (v_previa is not null and v_previa not between 0 and 100)
      or (v_nueva is not null and v_nueva not between 0 and 100) then
      raise exception 'Nota fuera del rango de 0 a 100.' using errcode = '22023';
    end if;

    v_celda := pg_catalog.jsonb_populate_record(null::public.calificaciones,
      pg_catalog.jsonb_build_object('estudiante_id', v_elemento->>'estudiante_id',
        'asignatura_id', v_elemento->>'asignatura_id', 'periodo', v_elemento->>'periodo',
        'competencia', v_elemento->>'competencia'));

    select * into v_estudiante from public.estudiantes e
    where e.id = v_celda.estudiante_id and e.user_id = v_uid and e.seccion_id = v_seccion.id
      and pg_catalog.lower(pg_catalog.btrim(coalesce(e.estado, ''))) <> 'retirado'
    for share;
    if not found or not exists (select 1 from public.asignaturas a where a.id = v_celda.asignatura_id) then
      raise exception 'Estudiante o asignatura no autorizados.' using errcode = '42501';
    end if;

    -- A legacy row without a verifiable year, or attached to a different year,
    -- must not be relabeled, overwritten, or removed by a current-year save.
    if exists (select 1 from public.calificaciones c
      where c.user_id = v_uid and c.seccion_id = v_seccion.id
        and c.estudiante_id = v_celda.estudiante_id and c.asignatura_id = v_celda.asignatura_id
        and c.periodo = v_celda.periodo and c.competencia = v_celda.competencia
        and c.ano_escolar is distinct from v_seccion.ano_escolar) then
      raise exception 'La celda tiene un registro histórico o sin año confirmado.' using errcode = 'EL001';
    end if;
    select c.nota into v_actual from public.calificaciones c
      where c.user_id = v_uid and c.seccion_id = v_seccion.id
        and c.estudiante_id = v_celda.estudiante_id and c.asignatura_id = v_celda.asignatura_id
        and c.periodo = v_celda.periodo and c.competencia = v_celda.competencia
        and c.ano_escolar = v_seccion.ano_escolar
      for update;
    v_existe := found;
    if v_actual is distinct from v_previa then
      raise exception 'Una nota cambió desde que se cargó.' using errcode = '40001';
    end if;

    if v_nueva is null then
      if v_existe then
        -- Eliminación explícita de una única celda editada, nunca de un período o asignatura.
        delete from public.calificaciones c where c.user_id = v_uid and c.seccion_id = v_seccion.id
          and c.estudiante_id = v_celda.estudiante_id and c.asignatura_id = v_celda.asignatura_id
          and c.periodo = v_celda.periodo and c.competencia = v_celda.competencia
          and c.ano_escolar = v_seccion.ano_escolar;
        if not found then raise exception 'No se autorizó quitar la nota.' using errcode = '42501'; end if;
      end if;
    elsif v_existe then
      update public.calificaciones c set nota = v_nueva
        where c.user_id = v_uid and c.seccion_id = v_seccion.id
          and c.estudiante_id = v_celda.estudiante_id and c.asignatura_id = v_celda.asignatura_id
          and c.periodo = v_celda.periodo and c.competencia = v_celda.competencia
          and c.ano_escolar = v_seccion.ano_escolar;
      if not found then raise exception 'No se autorizó editar la nota.' using errcode = '42501'; end if;
    else
      insert into public.calificaciones (user_id, seccion_id, estudiante_id, asignatura_id, periodo, competencia, nota, ano_escolar, nivel)
        values (v_uid, v_seccion.id, v_celda.estudiante_id, v_celda.asignatura_id,
          v_celda.periodo, v_celda.competencia, v_nueva, v_seccion.ano_escolar, v_seccion.nivel);
    end if;
    v_cuenta := v_cuenta + 1;
  end loop;

  return v_cuenta;
end;
$$;

revoke all on function public.eline_guardar_notas(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.eline_guardar_notas(text, text, jsonb) to authenticated;

commit;
