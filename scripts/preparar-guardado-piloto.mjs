// Genera SQL para revisión en stdout. No se conecta a ninguna base de datos.
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

const leer = nombre => readFile(new URL('../supabase/proposals/' + nombre, import.meta.url), 'utf8')
const fuentes = [
  'verificar-guardado-esquema.sql',
  'aislar_responsables_por_docente.sql',
  '20261203023500_guardado_atomico_notas.sql',
  '20261203_asistencia_guardado_atomico.sql',
]
const partes = await Promise.all(fuentes.map(async (nombre, indice) => {
  const original = await leer(nombre)
  const sha = createHash('sha256').update(original).digest('hex')
  let sql = original.trim()
  if (indice) {
    const exterior = /^((?:--[^\n]*\n|\s)*)begin;\s*([\s\S]+)\s*commit;$/i.exec(sql)
    if (!exterior || /^\s*(?:begin|commit|rollback);\s*$/im.test(exterior[2])) {
      throw Error('La propuesta no contiene una única transacción revisable: ' + nombre)
    }
    sql = exterior[1] + exterior[2].trimEnd()
  }
  return '-- ' + nombre + ' · SHA-256 ' + sha + '\n' + sql
}))
const comprobar = `
do $eline_postflight$
declare
  fn regprocedure;
begin
  foreach fn in array array[
    'public.eline_guardar_notas(text,text,jsonb)'::regprocedure,
    'public.eline_guardar_asistencia_cambios(uuid,text,date,jsonb,jsonb)'::regprocedure
  ]
  loop
    if exists (select 1 from pg_proc p where p.oid = fn::oid and p.prosecdef) or
       has_function_privilege('anon', fn::oid, 'EXECUTE') or
       not has_function_privilege('authenticated', fn::oid, 'EXECUTE') then
      raise exception 'ELINE: permisos inesperados en %; ROLLBACK.', fn;
    end if;
  end loop;
  if not exists (select 1 from pg_policy where polrelid = 'public.responsables_estudiante'::regclass
                 and polname = 'responsables_requiere_estudiante_propio' and not polpermissive) then
    raise exception 'ELINE: la nueva política restrictiva no está presente; ROLLBACK.';
  end if;
end;
$eline_postflight$;`
process.stdout.write([
  '-- ELINE: propuesta de activación; no ejecutar en la base compartida sin aprobación.',
  'begin;',
  'set local lock_timeout = \'5s\';',
  'set local statement_timeout = \'90s\';',
  'set local search_path = pg_catalog, public;',
  ...partes, comprobar, 'commit;', '',
].join('\n\n'))
