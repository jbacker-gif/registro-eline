-- SOLO instalación limpia de ENSAYO. No ejecutar en Supabase compartido.
-- No modifica la instalación limitada ni habilita cuentas. No es una migración automática.
begin;
set local lock_timeout='3s';
create schema eline_equipo;
revoke all on schema eline_equipo from public, anon, authenticated;
create table eline_equipo.cuentas (
  usuario uuid primary key references auth.users(id) on delete cascade,
  revision boolean not null default false,
  habilitada boolean not null default true,
  correo_verificado text not null check (correo_verificado=lower(trim(correo_verificado)) and correo_verificado<>''),
  centro_verificado uuid,
  check (revision = (centro_verificado is null)),
  codigo uuid unique, hasta timestamptz
);
create unique index una_revisora on eline_equipo.cuentas(revision) where revision;
-- Alta manual y externa al RPC. Las cuentas no pueden cambiar su correo o centro autorizado aquí.
create function eline_equipo.vigente(quien uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from eline_equipo.cuentas c join auth.users u on u.id=c.usuario
    where c.usuario=quien and c.habilitada and u.email_confirmed_at is not null and u.deleted_at is null
      and lower(u.email)=c.correo_verificado and (u.banned_until is null or u.banned_until<=now())
      and (c.revision or exists(select 1 from public.perfiles p where p.id=c.usuario and p.colegio_id=c.centro_verificado)));
$$;
create table eline_equipo.solicitudes (
  id uuid primary key default gen_random_uuid(),
  titular uuid not null, invitado uuid not null, seccion uuid not null,
  centro uuid not null, escuela text not null, grado text not null, letra text not null,
  tanda text not null, curso text not null, area text not null, materia uuid not null,
  periodo text not null check(periodo in ('P1','P2','P3','P4')),
  estado text not null default 'revision' check(estado in ('revision','invitado','activo','rechazado','declinado','retirado')),
  vence timestamptz not null, aprobador uuid, creado timestamptz not null default now(),
  check(titular<>invitado), check(aprobador not in(titular,invitado)),
  check(estado not in ('invitado','activo') or aprobador is not null)
);
create unique index equipo_unico on eline_equipo.solicitudes(seccion,curso,area,periodo)
  where estado in ('revision','invitado','activo');
create index equipo_recibidas on eline_equipo.solicitudes(invitado);
create index equipo_propias on eline_equipo.solicitudes(titular);
create table eline_equipo.filas (
 solicitud uuid references eline_equipo.solicitudes(id), alumno uuid not null,
 notas integer[] not null, version integer not null default 1,
 estado text not null check(estado in ('borrador','entregada','devuelta','incorporada')),
 primary key(solicitud,alumno), check(cardinality(notas)=3 and 0<=all(notas) and 100>=all(notas))
);
create table eline_equipo.eventos (
 solicitud uuid not null references eline_equipo.solicitudes(id), actor uuid not null, accion text not null,
 alumno uuid, momento timestamptz not null default clock_timestamp()
);
alter table eline_equipo.cuentas enable row level security;
alter table eline_equipo.solicitudes enable row level security;
alter table eline_equipo.filas enable row level security;
alter table eline_equipo.eventos enable row level security;
revoke all on all tables in schema eline_equipo from public,anon,authenticated;

-- Misma agrupación que asignaturas-notas.ts, para no duplicar notas guardadas con otro nombre.
create function eline_equipo.area(nombre text) returns text language sql immutable set search_path='' as $$
 select case regexp_replace(translate(lower(trim(nombre)),'áéíóúü','aeiouu'),'[^a-z0-9]','','g')
 when 'lenguaespanola' then 'Lengua Española'
 when 'lengua' then 'Lengua Española'
 when 'espanol' then 'Lengua Española'
 when 'espanola' then 'Lengua Española'
 when 'matematica' then 'Matemática'
 when 'matematicas' then 'Matemática'
 when 'cienciassociales' then 'Ciencias Sociales'
 when 'sociales' then 'Ciencias Sociales'
 when 'cssociales' then 'Ciencias Sociales'
 when 'csociales' then 'Ciencias Sociales'
 when 'cienciasdelanaturaleza' then 'Ciencias de la Naturaleza'
 when 'naturales' then 'Ciencias de la Naturaleza'
 when 'cienciasnaturales' then 'Ciencias de la Naturaleza'
 when 'csnaturales' then 'Ciencias de la Naturaleza'
 when 'cnaturales' then 'Ciencias de la Naturaleza'
 when 'educacionfisica' then 'Educación Física'
 when 'fisica' then 'Educación Física'
 when 'edufisica' then 'Educación Física'
 when 'edfisica' then 'Educación Física'
 when 'formacionintegralhumanayreligiosa' then 'Formación Integral, Humana y Religiosa'
 when 'formacionhumana' then 'Formación Integral, Humana y Religiosa'
 when 'formacionintegral' then 'Formación Integral, Humana y Religiosa'
 when 'religion' then 'Formación Integral, Humana y Religiosa'
 when 'fihr' then 'Formación Integral, Humana y Religiosa'
 when 'humanayreligiosa' then 'Formación Integral, Humana y Religiosa'
 when 'educacionartistica' then 'Educación Artística'
 when 'artistica' then 'Educación Artística'
 when 'eduartistica' then 'Educación Artística'
 when 'edartistica' then 'Educación Artística'
 when 'ingles' then 'Inglés'
 when 'lenguasextranjerasingles' then 'Inglés'
 when 'lenguasextranjeras' then 'Inglés'
 when 'lenguaextranjeraingles' then 'Inglés'
 when 'idiomaingles' then 'Inglés'
 end;
$$;
create function eline_equipo.fin(curso text) returns timestamptz language plpgsql stable set search_path='' as $$
declare y text:=regexp_replace(curso,'[[:space:]/_.-]','','g');
begin
 if length(y)=4 then y:='20'||left(y,2)||'20'||right(y,2); end if;
 if y ~ '^20[0-9]{2}20[0-9]{2}$' and right(y,4)::int=left(y,4)::int+1
    and (now() at time zone 'America/Santo_Domingo')::date>=make_date(left(y,4)::int,8,1)
 then return make_date(right(y,4)::int,7,1)::timestamp at time zone 'America/Santo_Domingo'; end if;
 return null;
end $$;

create function eline_equipo.operar(accion text, datos jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 yo uuid:=auth.uid(); admin boolean; otro uuid; s eline_equipo.solicitudes%rowtype;
 f eline_equipo.filas%rowtype; registro jsonb; alumno_id uuid; valores integer[]; cambios jsonb:='[]';
 resultado jsonb; n integer:=0; titular boolean; rotativo boolean; nuevo text; habil boolean;
begin
 select c.revision into admin from eline_equipo.cuentas c join auth.users u on u.id=c.usuario
 where c.usuario=yo and eline_equipo.vigente(yo) and c.habilitada and u.email_confirmed_at is not null and u.deleted_at is null
 and (u.banned_until is null or u.banned_until<=now()) for share of c;
 if not found then
   if accion='panel' then return '{"disponible":false}'; end if;
   raise insufficient_privilege;
 end if;
 if accion='panel' then
   select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'grupo',case when yo=q.titular then q.seccion end,'rol',case when admin then 'ADSP' when yo=q.titular then 'Titular' else 'Rotativo' end,
      'estado',case when q.estado='retirado' and q.aprobador is null then 'cancelado' else q.estado end,'centro',q.escuela,'seccion',q.grado||' '||q.letra||' · '||q.tanda,
      'curso',q.curso,'periodo',q.periodo,'area',q.area,'vence',q.vence,
      'titular',coalesce(t.nombre_completo,'Titular'),'rotativo',coalesce(r.nombre_completo,'Invitado'),
      'correoTitular',case when admin then ut.email end,'correoRotativo',case when admin then ur.email end)
      order by q.creado desc),'[]') into resultado
    from eline_equipo.solicitudes q
    left join public.perfiles t on t.id=q.titular left join public.perfiles r on r.id=q.invitado
    left join auth.users ut on ut.id=q.titular left join auth.users ur on ur.id=q.invitado
    where (admin and q.estado in ('revision','invitado','activo') and q.vence>now()) or
      (not admin and (q.titular=yo or (q.invitado=yo and eline_equipo.vigente(q.titular) and q.estado in ('invitado','activo') and q.vence>now())));
   return jsonb_build_object('disponible',true,'admin',admin,'solicitudes',resultado);
 end if;
 if accion not in ('lista','retirar','rechazar','declinar') and public.eline_guardado_activo() is not true then
    raise exception 'Guardado en pausa' using errcode='55000';
 end if;
 if accion='codigo' and not admin then
   update eline_equipo.cuentas set codigo=gen_random_uuid(),hasta=now()+interval '24 hours' where usuario=yo
    returning jsonb_build_object('codigo',codigo,'hasta',hasta) into resultado;
   return resultado;
 end if;
 if accion='solicitar' and not admin then
   if coalesce(datos->>'periodo','') not in ('P1','P2','P3','P4') or coalesce(datos->>'codigo','') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
     raise exception 'Revisar código y período' using errcode='22023';
   end if;
   -- Código de vinculación de un solo uso. No constituye autorización de acceso.
   update eline_equipo.cuentas set codigo=null,hasta=null where codigo=(datos->>'codigo')::uuid and hasta>now()
      and usuario<>yo and eline_equipo.vigente(usuario) and habilitada and not revision returning usuario into otro;
   if not found then raise exception 'Código no disponible' using errcode='22023'; end if;
   insert into eline_equipo.solicitudes(titular,invitado,seccion,centro,escuela,grado,letra,tanda,curso,area,materia,periodo,vence)
    select yo,otro,g.id,h.id,h.nombre,g.grado,g.identificador,g.tanda,g.ano_escolar,datos->>'area',a.id,datos->>'periodo',eline_equipo.fin(g.ano_escolar)
    from public.secciones g join public.perfiles t on t.id=g.user_id join public.colegios h on h.id=t.colegio_id
     join public.perfiles r on r.id=otro and r.colegio_id=h.id
     join public.asignaturas a on eline_equipo.area(a.nombre)=datos->>'area'
    where g.id=(datos->>'seccion')::uuid and g.user_id=yo and lower(g.nivel)='primaria'
      and g.grado in ('1ro','2do','3ro','4to','5to','6to') and eline_equipo.fin(g.ano_escolar)>now()
      and (g.grado in ('4to','5to','6to') or datos->>'area'<>'Inglés')
    order by a.id limit 1 returning * into s;
   if not found then raise exception 'Revisar centro, grado o materia' using errcode='22023'; end if;
   insert into eline_equipo.eventos values(s.id,yo,accion,null,default);
   return jsonb_build_object('id',s.id);
 end if;
 select * into s from eline_equipo.solicitudes q where q.id=(datos->>'id')::uuid
   and (admin or yo=q.titular or yo=q.invitado) for update;
 if not found then raise insufficient_privilege; end if;
 titular:=not admin and yo=s.titular; rotativo:=not admin and yo=s.invitado;
 if accion='retirar' and (titular or admin) and s.estado in ('revision','invitado','activo') then nuevo:='retirado';
 elsif accion='rechazar' and admin and s.estado='revision' then nuevo:='rechazado';
 elsif accion='declinar' and rotativo and s.estado='invitado' then nuevo:='declinado';
 else
   -- La identidad, el centro y la sección deben seguir coincidiendo. No se confía en el rol del perfil.
   select count(*)=2 into habil from eline_equipo.cuentas c join auth.users u on u.id=c.usuario
    join public.perfiles p on p.id=c.usuario where c.usuario in (s.titular,s.invitado) and c.habilitada and not c.revision
    and eline_equipo.vigente(c.usuario) and p.colegio_id=s.centro and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now());
   if (not habil and not(titular and s.estado='retirado' and exists(select from public.perfiles p where p.id=yo and p.colegio_id=s.centro))) or (s.aprobador is not null and s.estado<>'retirado' and not exists(select 1 from eline_equipo.cuentas c where c.usuario=s.aprobador and c.revision and eline_equipo.vigente(c.usuario))) or clock_timestamp()>=s.vence or not exists(
      select 1 from public.secciones g join public.colegios h on h.id=s.centro and h.nombre=s.escuela
      join public.asignaturas a on a.id=s.materia and eline_equipo.area(a.nombre)=s.area
      where g.id=s.seccion and g.user_id=s.titular and g.ano_escolar=s.curso and g.grado=s.grado
       and g.tanda=s.tanda and g.identificador=s.letra and lower(g.nivel)='primaria' for no key update of g)
    then raise insufficient_privilege; end if;
   if accion='validar' and admin and s.estado='revision' and datos->'aval'='true'::jsonb then
     nuevo:='invitado'; s.aprobador:=yo;
   elsif accion='aceptar' and rotativo and s.estado='invitado' then nuevo:='activo';
   end if;
 end if;
 if nuevo is not null then
   update eline_equipo.solicitudes set estado=nuevo,aprobador=s.aprobador where id=s.id;
   insert into eline_equipo.eventos values(s.id,yo,accion,null,default);
   return jsonb_build_object('estado',nuevo);
 end if;
 if admin or not (titular or rotativo) or (s.estado<>'activo' and not (titular and s.estado='retirado' and accion in ('vigencia','lista','incorporar'))) or s.aprobador is null then raise insufficient_privilege; end if;
 if accion='vigencia' then return jsonb_build_object('vigente',true); end if;
 if accion='lista' then
   select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'nombre',e.nombre_completo,'numero',e.numero_orden,
     'estado',coalesce(d.estado,'pendiente'),'version',coalesce(d.version,0),'notas',d.notas)
      order by e.numero_orden,e.id),'[]') into resultado
    from public.estudiantes e left join eline_equipo.filas d on d.solicitud=s.id and d.alumno=e.id and (rotativo or d.estado in ('entregada','incorporada'))
    where e.user_id=s.titular and e.seccion_id=s.seccion and lower(trim(e.estado))='activo' and (e.colegio_id is null or e.colegio_id=s.centro);
   return resultado;
 end if;
 if accion is null or not ((rotativo and accion in ('borrador','entregar')) or (titular and accion in ('devolver','incorporar')))
   or jsonb_typeof(datos->'filas') is distinct from 'array' or jsonb_array_length(datos->'filas') not between 1 and 100
   then raise insufficient_privilege; end if;
 if (select count(distinct (v->>'id')::uuid) from jsonb_array_elements(datos->'filas') v)<>jsonb_array_length(datos->'filas')
   then raise exception 'Fila repetida o incompleta' using errcode='22023'; end if;
 for registro in select value from jsonb_array_elements(datos->'filas') order by value->>'id' loop
   alumno_id:=(registro->>'id')::uuid;
   perform 1 from public.estudiantes e where e.id=alumno_id and e.user_id=s.titular and e.seccion_id=s.seccion
      and lower(trim(e.estado))='activo' and (e.colegio_id is null or e.colegio_id=s.centro) for share;
   if not found then raise insufficient_privilege; end if;
   select * into f from eline_equipo.filas d where d.solicitud=s.id and d.alumno=alumno_id for update;
   if coalesce(f.version,0) is distinct from (registro->>'version')::integer then raise exception 'Versión anterior' using errcode='PT409'; end if;
   if rotativo then
     if f.estado in ('entregada','incorporada') or jsonb_typeof(registro->'notas') is distinct from 'array' or jsonb_array_length(registro->'notas')<>3
       or exists(select from jsonb_array_elements(registro->'notas') v where not ((v='null'::jsonb and accion='borrador') or (jsonb_typeof(v)='number' and v::text ~ '^(100|[0-9]{1,2})$')))
       then raise exception 'Fila no editable o incompleta' using errcode='22023'; end if;
     select array_agg(v::int order by pos) into valores from jsonb_array_elements_text(registro->'notas') with ordinality as a(v,pos);
     insert into eline_equipo.filas as anterior(solicitud,alumno,notas,estado)
       values(s.id,alumno_id,valores,case when accion='entregar' then 'entregada' else 'borrador' end)
       on conflict (solicitud,alumno) do update set notas=excluded.notas,estado=excluded.estado,version=anterior.version+1;
   else
     if f.estado is distinct from 'entregada' then raise insufficient_privilege; end if;
     if accion='incorporar' then
       if exists(select from public.calificaciones c join public.asignaturas a on a.id=c.asignatura_id
           where c.user_id=yo and c.estudiante_id=alumno_id and c.seccion_id=s.seccion and c.periodo=s.periodo
            and eline_equipo.area(a.nombre)=s.area and (c.ano_escolar=s.curso or c.ano_escolar is null) and c.competencia in ('C1','C2','C3'))
         then raise exception 'Ya hay calificaciones de esta materia' using errcode='PT409'; end if;
       for j in 1..3 loop
         cambios:=cambios||jsonb_build_array(jsonb_build_object('estudiante_id',alumno_id,'asignatura_id',s.materia,
           'periodo',s.periodo,'competencia','C'||j,'nota_esperada',null,'nueva_nota',f.notas[j]));
       end loop;
     end if;
     update eline_equipo.filas set estado=case when accion='devolver' then 'devuelta' else 'incorporada' end,version=version+1
       where solicitud=s.id and alumno=alumno_id;
   end if;
   insert into eline_equipo.eventos values(s.id,yo,accion,alumno_id,default);
   n:=n+1;
 end loop;
 if accion='incorporar' then
   if public.eline_guardar_notas(s.seccion::text,s.curso,cambios) is distinct from 3*n then raise exception 'Sin confirmar' using errcode='PT409'; end if;
 end if;
 return jsonb_build_object('cantidad',n);
end $$;

revoke all on all functions in schema eline_equipo from public, anon, authenticated;
revoke all on all tables in schema eline_equipo from public, anon, authenticated;


-- La función expuesta no eleva privilegios. La función privada comprueba al actor en cada operación.
grant usage on schema eline_equipo to authenticated;
grant execute on function eline_equipo.operar(text,jsonb) to authenticated;
create function public.eline_equipo_v1(accion text,datos jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$ select eline_equipo.operar($1,$2) $$;
revoke all on function public.eline_equipo_v1(text,jsonb) from public,anon,authenticated;
grant execute on function public.eline_equipo_v1(text,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
