// Run after npm ci: node --test scripts/test-ia-boletin.mjs
// Compile the real Edge handler with in-memory substitutes: no network, credentials, or student records.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'
import { after, test } from 'node:test'

const teacher = 'docente-ficticio'
const student = 'estudiante-ficticio'
const section = 'seccion-ficticia'
const schoolYear = '2026-2027'
const studentName = 'Nombre Ficticio Reservado'
const suggestion = 'El/la estudiante muestra fortaleza en lectura y necesita reforzar la comprensión con actividades guiadas.'
const nativeFetch = globalThis.fetch
const nativeDeno = globalThis.Deno
const originalImport = "import { createClient } from 'npm:@supabase/supabase-js@2'"
let handler
let current

after(() => {
  globalThis.fetch = nativeFetch
  if (nativeDeno === undefined) delete globalThis.Deno
  else globalThis.Deno = nativeDeno
  delete globalThis.__elineTestCreateClient
})

const safeProvider = {
  openai: 'https://api.openai.com',
  gemini: 'https://generativelanguage.googleapis.com',
  anthropic: 'https://api.anthropic.com',
}

function dbResult(role, table, op, data, filters) {
  if (table === 'estudiantes' && role === 'docente' && op === 'select') {
    return filters.user_id === teacher && filters.id === student && current.ownsStudent
      ? { id: student, seccion_id: section, estado: 'activo', nombre_completo: studentName } : null
  }
  if (table === 'secciones' && role === 'docente' && op === 'select') {
    return filters.user_id === teacher && filters.id === section
      ? { id: section, grado: '5to', nivel: 'Primaria', ano_escolar: schoolYear } : null
  }
  if (table === 'ia_configuraciones' && role === 'docente' && op === 'select') {
    return [{ proveedor: current.provider, modelo: 'modelo-ficticio', activo: true, predeterminado: true }]
  }
  if (table === 'calificaciones' && role === 'docente' && op === 'select') {
    if (filters.user_id !== teacher || filters.estudiante_id !== student || filters.ano_escolar !== schoolYear) return []
    return current.grades
  }
  if (table === 'asignaturas' && role === 'admin' && op === 'select') return current.catalogo ?? [{ id: 'lengua', nombre: 'Lengua Española' }]
  if (table === 'asistencia' && role === 'docente' && op === 'select') return [{ fecha: '2026-09-02', estado: 'P' }]
  if (table === 'boletin_observaciones' && role === 'docente') {
    if (op === 'select') return current.existing
    if (op === 'insert') {
      current.saved.push(data)
      return data
    }
  }
  if (table === 'ia_generacion_bloqueos' && role === 'admin' && op === 'delete') {
    current.unlocked.push(filters)
    return null
  }
  if (table === 'ia_consumo' && role === 'admin' && (op === 'insert' || op === 'update')) {
    current.usage.push({ op, data })
    return { id: 'consumo-ficticio' }
  }
  throw new Error('Operación no simulada: ' + role + ' ' + table + ' ' + op)
}

function query(role, table) {
  let op = 'select'
  let values
  const filters = {}
  const result = () => Promise.resolve({ data: dbResult(role, table, op, values, filters), error: null })
  const q = {
    select() { return q },
    eq(key, value) { filters[key] = value; return q },
    in() { return q },
    order() { return q },
    gte() { return q },
    lte() { return q },
    insert(value) { op = 'insert'; values = value; return q },
    update(value) { op = 'update'; values = value; return q },
    delete() { op = 'delete'; return q },
    single: result,
    maybeSingle: result,
    then(resolve, reject) { return result().then(resolve, reject) },
  }
  return q
}

globalThis.__elineTestCreateClient = (_url, key) => {
  const role = key === 'admin-prueba' ? 'admin' : 'docente'
  return {
    auth: { getUser: async token => ({ data: { user: token === 'sesion-ficticia' ? { id: teacher } : null }, error: null }) },
    from: table => query(role, table),
    async rpc(name) {
      if (role !== 'admin') throw new Error('Se requiere rol admin en esta prueba.')
      if (name === 'eline_ano_escolar_cerrado') return { data: current.closed, error: null }
      if (name === 'eline_ia_adquirir_bloqueo') return { data: !current.busy, error: null }
      if (name === 'eline_ai_obtener_clave') return { data: 'clave-ficticia-no-utilizable', error: null }
      throw new Error('RPC no simulado: ' + name)
    },
  }
}

globalThis.Deno = {
  env: { get: key => ({ SUPABASE_URL: 'http://mock.invalid', SUPABASE_ANON_KEY: 'anon-prueba', SUPABASE_SERVICE_ROLE_KEY: 'admin-prueba' })[key] },
  serve: fn => { handler = fn },
}

globalThis.fetch = async (url, options) => {
  assert.equal(new URL(url).origin, safeProvider[current.provider])
  current.outbound.push(JSON.parse(options.body))
  const data = current.provider === 'gemini'
    ? { output_text: JSON.stringify({ observacion: suggestion }) }
    : current.provider === 'anthropic'
      ? { content: [{ type: 'text', text: suggestion }] }
      : { output_text: suggestion }
  return Response.json(data)
}

const source = await readFile(new URL('../supabase/functions/eline-ai-boletin/index.ts', import.meta.url), 'utf8')
assert.equal(source.split(originalImport).length, 2)
const { outputText } = ts.transpileModule(source.replace(originalImport, 'const createClient = globalThis.__elineTestCreateClient'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
})
await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'))
assert.equal(typeof handler, 'function')

function scenario(overrides = {}) {
  current = {
    provider: 'openai',
    closed: false,
    busy: false,
    existing: null,
    ownsStudent: true,
    grades: ['C1', 'C2', 'C3'].map((competencia, i) => ({ asignatura_id: 'lengua', periodo: 'P1', competencia, nota: 81 - i * 4 })),
    outbound: [], saved: [], usage: [], unlocked: [], ...overrides,
  }
  return current
}

async function request({ authorization = 'Bearer sesion-ficticia', fields = {} } = {}) {
  const headers = { 'content-type': 'application/json' }
  if (authorization) headers.authorization = authorization
  const response = await handler(new Request('http://mock.invalid/generar', {
    method: 'POST', headers, body: JSON.stringify({ estudiante_id: student, periodo: 'P1', ...fields }),
  }))
  return { status: response.status, body: await response.json() }
}

for (const provider of Object.keys(safeProvider)) {
  test(provider + ': genera una sugerencia sin identificadores en la solicitud externa', async () => {
    const s = scenario({ provider })
    const result = await request()
    assert.equal(result.status, 200, JSON.stringify(result.body))
    assert.equal(result.body.observacion, suggestion)
    assert.equal(s.saved.length, 1)
    assert.equal(s.saved[0].estado, 'sugerida')
    assert.equal(s.saved[0].observacion_final, null)
    assert.equal(s.saved[0].aprobado_en, null)
    assert.equal(s.outbound.length, 1)
    for (const value of [teacher, student, section, studentName]) assert.ok(!JSON.stringify(s.outbound[0]).includes(value))
    if (provider !== 'anthropic') assert.equal(s.outbound[0].store, false)
    assert.equal(s.usage.filter(row => row.op === 'insert').length, 1)
    assert.equal(s.usage.at(-1).data.guardado, 'guardado')
    assert.equal(s.unlocked.length, 1)
  })
}

for (const [name, overrides, options, status, code] of [
  ['sin sesión', {}, { authorization: '' }, 401],
  ['estudiante no asignado al docente', { ownsStudent: false }, {}, 404],
  ['año escolar cerrado', { closed: true }, {}, 409, 'ANO_CERRADO'],
  ['generación duplicada', { busy: true }, {}, 409, 'EN_CURSO'],
  ['observación ya aprobada', { existing: { id: 'obs-ficticia', estado: 'aprobada', actualizado_en: '2026-12-02T06:00:00Z' } }, { fields: { regenerar: true, version: '2026-12-02T06:00:00Z' } }, 409, 'OBSERVACION_EXISTENTE'],
  ['calificaciones insuficientes', { grades: [] }, {}, 422, 'EVIDENCIA_INSUFICIENTE'],
]) {
  test(name + ': no invoca IA ni guarda otra observación', async () => {
    const s = scenario(overrides)
    const result = await request(options)
    assert.equal(result.status, status, JSON.stringify(result.body))
    if (code) assert.equal(result.body.codigo, code)
    assert.equal(s.outbound.length, 0)
    assert.equal(s.saved.length, 0)
    assert.equal(s.usage.length, 0)
  })
}

function notas(periodo, asignatura_id, valores) {
  return valores.map((nota, index) => ({ asignatura_id, periodo, competencia: 'C' + (index + 1), nota }))
}

async function comprobarComparacion({ actual, anterior, comparacion, catalogo, adicionales = [], periodo = 'P3' }) {
  const s = scenario({ grades: [...actual, ...anterior, ...adicionales], catalogo, asistencia: [] })
  const result = await request({ fields: { periodo } })
  assert.equal(result.status, 200, JSON.stringify(result.body))
  assert.equal(s.outbound.length, 1)
  const evidencia = JSON.parse(s.outbound[0].input.split('\n').at(-1))
  assert.deepEqual(evidencia.periodo_anterior, comparacion)
  assert.deepEqual(s.saved[0].datos_fuente.periodo_anterior, comparacion)
  assert.equal(s.saved[0].estado, 'sugerida')
  return evidencia
}

test('cruce de materias entre P2 y P3: no envía el falso descenso de 42.4 puntos', async () => {
  const evidencia = await comprobarComparacion({
    actual: [...notas('P3', 'lengua', [90, null, null]), ...notas('P3', 'mat-id', [0, 58, null])],
    anterior: notas('P2', 'lengua', [92, 89, 94]),
    comparacion: { periodo: 'P2', comparable: false },
    catalogo: [{ id: 'lengua', nombre: 'Lengua Española' }, { id: 'mat-id', nombre: 'Matemática' }],
  })
  const { competencias } = evidencia.calificaciones.materias.find(materia => materia.asignatura === 'Matemática')
  assert.deepEqual(competencias.map(c => c.efectiva), [0, 58, null])
  assert.ok(!JSON.stringify(evidencia).includes('mat-id'))
})

test('mismos nombres de asignatura no sustituyen sus identificadores', async () => {
  await comprobarComparacion({
    actual: notas('P3', 'lengua-nueva', [89, 87, 90]),
    anterior: notas('P2', 'lengua-previa', [80, 78, 81]),
    comparacion: { periodo: 'P2', comparable: false },
    catalogo: [{ id: 'lengua-nueva', nombre: 'Lengua Española' }, { id: 'lengua-previa', nombre: 'Lengua Española' }],
  })
})

test('misma asignatura y misma cantidad no bastan si cambiaron las competencias registradas', async () => {
  await comprobarComparacion({
    actual: [...notas('P3', 'lengua', [90, null, 89]), ...notas('P3', 'mat', [75])],
    anterior: [...notas('P2', 'lengua', [92, 89, null]), ...notas('P2', 'mat', [75])],
    comparacion: { periodo: 'P2', comparable: false },
  })
})

test('pares idénticos, en otro orden, conservan la variación válida y usan el cero y la recuperación', async () => {
  await comprobarComparacion({
    actual: notas('P3', 'lengua', [0, 80, 50]).reverse(),
    anterior: notas('P2', 'lengua', [0, 70, 54]),
    adicionales: [{ periodo: 'P3', asignatura_id: 'lengua', competencia: 'C3_RP', nota: 71 }],
    comparacion: { periodo: 'P2', comparable: true, promedio_general: 41.3, variacion_promedio: 9 },
  })
})

test('sin notas anteriores: no envía una comparación', async () => {
  await comprobarComparacion({
    actual: notas('P3', 'lengua', [81, 77, 73]),
    anterior: notas('P2', 'lengua', [null, null, null]),
    comparacion: null,
  })
})
