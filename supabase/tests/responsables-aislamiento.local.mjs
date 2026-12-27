// Base en memoria; no acepta URL, credenciales ni conexiones externas.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const db = new PGlite()
const checked = []
const A = '00000000-0000-4000-8000-000000000001'
const B = '00000000-0000-4000-8000-000000000002'
const EA = '00000000-0000-4000-8000-000000000011'
const EB = '00000000-0000-4000-8000-000000000012'
const RA = '00000000-0000-4000-8000-000000000021'
const RB = '00000000-0000-4000-8000-000000000022'
const load = filename => readFile(new URL(filename, import.meta.url), 'utf8')

try {
  await db.exec(`
    create role authenticated;
    create role anon;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to authenticated, anon;
    create table public.estudiantes (
      id uuid primary key, user_id uuid not null references auth.users
    );
    alter table public.estudiantes enable row level security;
    grant select on public.estudiantes to authenticated;
    create policy estudiantes_fixture on public.estudiantes
      for select to authenticated using (user_id = (select auth.uid()));
    insert into auth.users values ('${A}'), ('${B}');
    insert into public.estudiantes values ('${EA}', '${A}'), ('${EB}', '${B}');
  `)
  await db.exec(await load('../migrations/202606120001_expand_student_profile_and_responsibles.sql'))
  await db.exec(`
    insert into public.responsables_estudiante (id, estudiante_id, user_id, nombre_completo)
    values ('${RA}', '${EA}', '${A}', 'Responsable A'), ('${RB}', '${EB}', '${B}', 'Responsable B');
  `)
  const proposal = await load('../proposals/aislar_responsables_por_docente.sql')
  await db.exec(proposal)
  await db.exec(proposal)
  assert.equal((await db.query('select count(*)::int as n from responsables_estudiante')).rows[0].n, 2)
  checked.push('aplicación repetible, conserva los registros existentes')
  await db.exec('set role authenticated')
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [A])
  const ownRows = async () => (await db.query('select id from responsables_estudiante order by id')).rows
  assert.deepEqual(await ownRows(), [{id: RA}])
  checked.push('lectura limitada al propio docente')
  await assert.rejects(
    db.query("insert into responsables_estudiante (estudiante_id,user_id,nombre_completo,es_principal) values ($1,$2,'Caso de autorización',false)", [EB,A]),
    {code:'42501'}
  )
  checked.push('creación exige un estudiante del propio docente')
  await assert.rejects(
    db.query('update responsables_estudiante set estudiante_id=$1 where id=$2', [EB,RA]),
    {code:'42501'}
  )
  checked.push('edición conserva la pertenencia del estudiante')
  await assert.rejects(
    db.query('update responsables_estudiante set user_id=$1 where id=$2', [B,RA]),
    {code:'42501'}
  )
  checked.push('no permite cambiar el dueño del responsable')
  assert.equal((await db.query("update responsables_estudiante set nombre_completo='Nombre actualizado' where id=$1", [RB])).affectedRows,0)
  assert.equal((await db.query('delete from responsables_estudiante where id=$1',[RB])).affectedRows,0)
  checked.push('no permite editar ni eliminar responsables ajenos')
  const {rows:[newRow]} = await db.query("insert into responsables_estudiante (estudiante_id,user_id,nombre_completo,es_principal) values ($1,$2,'Responsable adicional',false) returning id",[EA,A])
  assert.equal((await db.query("update responsables_estudiante set nombre_completo='Nombre actualizado' where id=$1",[newRow.id])).affectedRows,1)
  assert.equal((await db.query('delete from responsables_estudiante where id=$1',[newRow.id])).affectedRows,1)
  checked.push('creación, edición y eliminación legítimas funcionan')
  await db.query("select set_config('request.jwt.claim.sub', $1, false)",[B])
  assert.deepEqual(await ownRows(), [{id:RB}])
  checked.push('segunda cuenta conserva acceso a su propio responsable')
  await db.query("select set_config('request.jwt.claim.sub', '', false)")
  assert.deepEqual(await ownRows(), [])
  checked.push('sin identidad no se leen responsables')
  await db.exec('reset role')
  assert.deepEqual((await db.query('select id,estudiante_id,user_id from responsables_estudiante order by id')).rows,[
    {id:RA,estudiante_id:EA,user_id:A},{id:RB,estudiante_id:EB,user_id:B}
  ])
  checked.push('los vínculos originales quedan intactos')
  for (const item of checked) console.log('OK',item)
} finally {
  await db.close()
}
