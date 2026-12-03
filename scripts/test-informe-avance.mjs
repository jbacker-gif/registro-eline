import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import { admiteInformeAvance, paramsDeAvance } from '../src/lib/contexto-informes.ts'

const source = readFileSync(new URL('../supabase/functions/eline-ai-informe/index.ts', import.meta.url), 'utf8')
const script = ts.transpileModule(source.replace(/^import .*\n/, ''), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText

function fixture(grado, { sinEvidencia = false, previa = null } = {}) {
  let handle, registro
  const llamadas = []
  const notas = ['P1', 'P2', 'P3'].flatMap(periodo => ['mat', 'ing'].flatMap(asignatura_id =>
    ['C1', 'C2', 'C3'].map(competencia => ({ asignatura_id, periodo, competencia, nota: sinEvidencia && asignatura_id === 'mat' ? null : 84 }))))
  const respuestas = {
    estudiantes: { id: 'alumno', seccion_id: 'sec', estado: 'activo' },
    secciones: { id: 'sec', nivel: 'Primaria', grado, ano_escolar: '2026-2027' },
    boletin_informes: previa,
    calificaciones: notas,
    asignaturas: [{ id: 'mat', nombre: 'Matemática' }, { id: 'ing', nombre: 'Inglés' }],
    asistencia: [], dias_bloqueados: [],
    ia_configuraciones: [{ proveedor: 'openai', modelo: 'gpt-6-luna', activo: true }],
    ia_consumo: { id: 'uso' },
  }
  const client = {
    auth: { getUser: async () => ({data:{user:{ id:'docente' }}}) },
    rpc: async name => ({ data: name === 'eline_ano_escolar_cerrado' ? false : name === 'eline_ai_obtener_clave' ? 'fixture-only' : true }),
    from(tabla) {
      let data = respuestas[tabla]
      const q = { then(ok, no) { return Promise.resolve({ data, error: null }).then(ok,no) },
        insert(payload) { if (tabla === 'boletin_informes') { registro = payload; data = { ...payload, id: 'nuevo' } } return q },
        in(campo, valores) { if(tabla === 'calificaciones' && campo === 'periodo') data = data.filter(row => valores.includes(row.periodo)); return q } }
      for (const m of ['select','eq','gte','lte','order','maybeSingle','single','update','delete']) q[m] = () => q
      return q
    },
  }
  runInNewContext(script, {
    Deno: { serve: fn=>{handle=fn}, env: { get: ()=>'fixture-only' } },
    createClient: () => client, Intl, Response, crypto, AbortController, AbortSignal, setTimeout, clearTimeout,
    console: { info() {}, warn() {} },
    fetch: async (url, init) => {
      assert.equal(url,'https://api.openai.com/v1/responses')
      llamadas.push(JSON.parse(init.body))
      return Response.json({ output_text:'Muestra avances en Matemática. Se recomienda practicar con material concreto.', usage: { input_tokens: 100, output_tokens:20, total_tokens:120 } })
    },
  })
  return { llamadas, get registro(){return registro}, post: body => handle(new Request('http://localhost',{method:'POST',headers:{Authorization:'Bearer fixture'},body:JSON.stringify(body)})) }
}
const base = { estudiante_id:'alumno', seccion_id:'sec', ano_escolar:'2026-2027', periodo:'P2', tipo:'informe_avance', solo_pendiente:true }

test('enlace conserva grado por sección, período y modo', () => {
  assert.deepEqual(['1ro','2do','3ro','6to',null].map(admiteInformeAvance),[true,true,false,false,false])
  assert.deepEqual(Object.fromEntries(paramsDeAvance('sec','P2')),{periodo:'P2',seccion_id:'sec',modo:'avance'})
})
test('disponibilidad no llama al proveedor ni escribe borradores', async () => {
  const f=fixture('1ro')
  const r=await f.post({consulta:'capacidad_informe_avance'})
  assert.deepEqual(await r.json(),{informe_avance:true})
  assert.equal(f.registro,undefined)
  assert.equal(f.llamadas.length,0)
})
for(const grado of ['1ro','2do']) test(grado+' genera borrador acumulativo anónimo sin Inglés ni condición final',async()=>{
  const f=fixture(grado),r=await f.post(base)
  const body=await r.json()
  assert.equal(r.status,200,JSON.stringify(body))
  assert.equal(body.consumo_registrado,true)
  assert.equal(f.registro.tipo,'informe_avance')
  assert.equal(f.registro.estado,'sugerida')
  assert.equal(f.registro.observacion_final,null)
  assert.equal(f.registro.situacion,null)
  assert.equal(f.llamadas.length,1)
  assert.match(f.llamadas[0].input,/apoyos necesarios/)
  const evidencia=JSON.parse(f.llamadas[0].input.split('Evidencia JSON: ')[1])
  assert.deepEqual(evidencia.periodos.map(p=>p.periodo),['P1','P2'])
  assert.deepEqual(evidencia.periodos[0].areas.map(a=>a.area),['Matemática'])
  assert.doesNotMatch(JSON.stringify(evidencia),/estudiante_id|sigerd|nombre_completo/)
})
test('grado incorrecto, evidencia insuficiente y aprobado existente no llaman al proveedor', async () => {
  for(const [f,entrada,codigo] of [
    [fixture('3ro'),base,'TIPO_GRADO'],
    [fixture('2do'),{...base,tipo:'observacion_general'},'TIPO_GRADO'],
    [fixture('1ro',{sinEvidencia:true}),base,'EVIDENCIA_INSUFICIENTE'],
    [fixture('2do',{previa:{estado:'aprobada'}}),base,'OBSERVACION_EXISTENTE'],
  ]){
    const r=await f.post(entrada)
    assert.equal((await r.json()).codigo,codigo)
    assert.equal(f.registro,undefined);assert.equal(f.llamadas.length,0)
  }
})
