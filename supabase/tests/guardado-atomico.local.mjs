import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {PGlite} from '@electric-sql/pglite'
const db=await PGlite.create()
const uid='00000000-0000-4000-8000-000000000001', s='00000000-0000-4000-8000-000000000011', e='00000000-0000-4000-8000-000000000021'
// Solo datos ficticios. No lee credenciales ni conecta a una instancia externa.
const current=new Date(), base=current.getUTCFullYear()-(current.getUTCMonth()<6?1:0), y=base+'-'+(base+1)
const m=base+'-09-01', first=new Date(m+'T12:00:00Z')
while([0,6].includes(first.getUTCDay()))first.setUTCDate(first.getUTCDate()+1)
const validDate=first.toISOString().slice(0,10)
try {
await db.exec(`
create role authenticated; create role anon; create schema auth; grant usage on schema auth to authenticated;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table secciones(id uuid primary key,user_id uuid,ano_escolar text,nivel text);
create table estudiantes(id uuid primary key,seccion_id uuid,user_id uuid,estado text);
create table asignaturas(id integer primary key);
create table calificaciones(user_id uuid,seccion_id uuid,estudiante_id uuid,asignatura_id integer,periodo text,competencia text,nota numeric,ano_escolar text,nivel text,unique(seccion_id,estudiante_id,asignatura_id,periodo,competencia));
create table asistencia(user_id uuid,seccion_id uuid,estudiante_id uuid,fecha date,estado text,unique(seccion_id,estudiante_id,fecha));
create table dias_bloqueados(seccion_id uuid,fecha date,unique(seccion_id,fecha));
grant select,update on secciones,estudiantes to authenticated;
grant select on asignaturas to authenticated;
grant select,insert,update,delete on calificaciones,asistencia,dias_bloqueados to authenticated;
insert into secciones values ('${s}','${uid}','${y}','primaria');
insert into estudiantes values ('${e}','${s}','${uid}','activo');
insert into asignaturas values (1);
`)
for(const t of ['secciones','estudiantes','calificaciones','asistencia'])await db.exec(`alter table ${t} enable row level security; create policy fixture on ${t} to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());`)
await db.exec('alter table dias_bloqueados enable row level security; create policy fixture on dias_bloqueados to authenticated using(exists (select 1 from secciones s where s.id=seccion_id and s.user_id=auth.uid())) with check(exists (select 1 from secciones s where s.id=seccion_id and s.user_id=auth.uid()));')
for(const file of ['migrations/20261114000000_cerrar_anos_escolares.sql','proposals/20261203023500_guardado_atomico_notas.sql','proposals/20261203_asistencia_guardado_atomico.sql'])await db.exec(await readFile(new URL('../'+file, import.meta.url),'utf8'))
await db.exec('set role authenticated')
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid])
const note=(competencia,nota_esperada,nueva_nota)=>({estudiante_id:e,asignatura_id:1,periodo:'P1',competencia,nota_esperada,nueva_nota})
const notes=l=>db.query('select public.eline_guardar_notas($1,$2,$3::jsonb) as n',[s,y,JSON.stringify(l)])
const att=(l,b=[])=>db.query('select public.eline_guardar_asistencia_cambios($1::uuid,$2,$3::date,$4::jsonb,$5::jsonb) as n',[s,y,m,JSON.stringify(l),JSON.stringify(b)])
assert.equal((await notes([note('C1',null,0)])).rows[0].n,1)
await assert.rejects(notes([note('C2',null,80),note('C1',90,70)]),{code:'40001'})
assert.deepEqual((await db.query('select competencia,nota::int as nota from calificaciones')).rows,[{competencia:'C1',nota:0}])
const mark=(fecha,anterior,estado)=>({estudiante_id:e,fecha,anterior,estado})
assert.deepEqual((await att([mark(validDate,null,'P')])).rows[0].n,{marcas:1,bloqueos:0})
await assert.rejects(att([mark(validDate,'P','T')],[{fecha:validDate,anterior:false,bloqueado:true}]),{code:'55000'})
assert.deepEqual((await db.query('select estado from asistencia')).rows,[{estado:'P'}])
assert.equal((await db.query('select count(*)::int n from dias_bloqueados')).rows[0].n,0)
assert.deepEqual((await att([mark(validDate,'P','E')])).rows[0].n,{marcas:1,bloqueos:0})
assert.deepEqual((await db.query('select estado from asistencia')).rows,[{estado:'E'}])
console.log('OK: ambas funciones SQL guardan en base ficticia; cero, edición de asistencia y reversión íntegra de lotes verificados.')
}catch(e){console.log(e.code,e.message);process.exitCode=1}finally{await db.close()}
