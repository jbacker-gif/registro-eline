// Ensayo OFFLINE. Intercepta fetch antes de usar el adaptador de servidor.
import assert from 'node:assert/strict'
import test from 'node:test'
import { datosPrueba, ensayar, focosPrueba } from './ensayo-eline-gpt5'
import { vacia, type Foco } from '../src/app/dashboard/boletines/biblioteca-estrategias'
import { solicitarEstrategias, ErrorEstrategias, type Uso } from '../src/server/eline-gpt5'
import { prepararSeccion } from '../src/server/eline-seccion'
import { claveNota } from '../src/lib/notas-seguras'

const uso = { entrada:500, salida:190, razonamiento:0 }
const actividad = 'Explicar un procedimiento en parejas con un dibujo y comparar las soluciones.'
const preparar = async (f:readonly Foco[])=>({actividades:f.map(()=>actividad),uso})
const nada = async ()=>{}
test('P2 · biblioteca y agrupación de 45 casos', async ()=>{
  const r = await ensayar(async focos=>{assert.deepEqual(focos,focosPrueba);return preparar(focos)})
  assert.equal(r.llamadas,1)
  assert.equal(r.borradores.length,45)
  assert.equal(r.borradores.filter(b=>b.origen==='biblioteca').length,6)
  assert(r.borradores.every(b=>b.texto.length<=620))
})
test('Error del segundo lote conserva el primero, registra su consumo y no reintenta',async ()=>{
  const datos=datosPrueba(), ids=datos.estudiantes.map(e=>e.id)
  const guardados=new Map<string,string>(), consumos:(Uso|null)[]=[]
  let n=0
  await assert.rejects(prepararSeccion(datos,ids,'P2',vacia,async u=>{consumos.push(u)},
    async lote=>{lote.forEach((texto,id)=>guardados.set(id,texto))},
    async focos=>{if(++n===2) throw new ErrorEstrategias('rechazado',uso);return preparar(focos)}),/rechazado/)
  assert.equal(n,2)
  assert.equal(guardados.size,39)
  assert.deepEqual(consumos,[uso,uso])
  datos.observaciones=Array.from(guardados,([estudiante_id,observacion_ia])=>({
    estudiante_id,periodo:'P2',observacion_ia,estado:'sugerida',actualizado_en:null,observacion_final:null,
  }))
  const r=await prepararSeccion(datos,ids,'P2',vacia,nada,nada,preparar)
  assert.deepEqual([r.focos,r.llamadas,r.textos.size],[1,1,6])
  assert([...r.textos.keys()].every(id=>!guardados.has(id)))
})
test('Si falla la confirmación de guardado, no solicita el lote siguiente',async ()=>{
  const datos=datosPrueba()
  let n=0
  await assert.rejects(prepararSeccion(datos,datos.estudiantes.map(e=>e.id),'P2',vacia,nada,
    async ()=>{throw Error('guardado rechazado')},async f=>{n++;return preparar(f)}),/guardado rechazado/)
  assert.equal(n,1)
})
test('P4 · omite retirados, existentes y notas pendientes; respeta cero y no aprueba ni toca portada',async ()=>{
  const datos=datosPrueba(),ids=datos.estudiantes.map(e=>e.id)
  for(const [k,v] of datos.notas) if(k.includes('"P2"')) datos.notas.set(k.replace('"P2"','"P4"'),v)
  datos.estudiantes[0].estado='retirado'
  datos.observaciones.push({estudiante_id:ids[1],periodo:'P4',observacion_final:'Texto previo.',estado:'aprobada',actualizado_en:null})
  const clave=(i:number)=>claveNota({estudiante_id:ids[i],asignatura_id:'matematica',periodo:'P4',competencia:'C1'})
  datos.notas.delete(clave(2))
  datos.notas.set(clave(3),0)
  const r=await prepararSeccion(datos,ids,'P4',vacia,nada,nada,preparar)
  assert.equal(r.textos.size,42)
  assert(ids.slice(0,3).every(id=>!r.textos.has(id)))
  assert(r.textos.has(ids[3]))
  assert([...r.textos.values()].every(t=>t.startsWith('P4.') && !/P[123]/.test(t)))
  assert.equal(datos.informes.length,0)
  assert.equal(datos.observaciones.length,1)
})
test('Límite por sección, duplicados y alumnos ajenos',async ()=>{
  const datos=datosPrueba(),ids=datos.estudiantes.map(e=>e.id)
  for(const grupo of [[...ids,'otro'],[ids[0],ids[0]],['otro']])
    await assert.rejects(prepararSeccion(datos,grupo,'P2',vacia,nada,nada,preparar),/selección/)
})
test('Transporte simulado: privacidad, sin secretos en errores y sin fallback',async t=>{
  process.env.VERCEL_ENV='preview'
  process.env.ELINE_GPT5_PRUEBA='1'
  process.env.VERCEL_OIDC_TOKEN='simulada'
  const envios:string[]=[]
  let estado=200,accion=actividad,fin='stop'
  t.mock.method(globalThis,'fetch',async (url:string,op:RequestInit)=>{
    assert.equal(url,'https://ai-gateway.vercel.sh/v1/chat/completions')
    envios.push(String(op.body))
    return new Response(JSON.stringify({privado:'secreto-ficticio',usage:{prompt_tokens:500,completion_tokens:190},
      choices:[{finish_reason:fin,message:{content:JSON.stringify({estrategias:[{id:'F1',actividad:accion}]})}}]}),{status:estado})
  })
  const [f]=focosPrueba
  await assert.rejects(solicitarEstrategias([{...f,area:'Información privada'}]))
  await assert.rejects(solicitarEstrategias([f,f]))
  await assert.rejects(solicitarEstrategias([...focosPrueba,f]))
  await assert.rejects(solicitarEstrategias([Object.assign({...f},{nombre:'No enviar'})]))
  process.env.VERCEL_ENV='production'
  await assert.rejects(solicitarEstrategias([f]))
  process.env.VERCEL_ENV='preview'
  assert.equal(envios.length,0)
  const datos=datosPrueba()
  datos.estudiantes[0].nombres='SecretoPersonal'
  await prepararSeccion(datos,[datos.estudiantes[0].id],'P2',vacia,nada,nada)
  assert(!/SecretoPersonal|ficticio|docente-ficticio|simulada|P2|fortaleza|resumen/.test(envios[0]))
  const req=JSON.parse(envios[0]);assert.equal(req.model,'openai/gpt-5')
  assert.deepEqual(JSON.parse(req.messages[1].content),{solicitudes:[{...f,id:'F1',dimension:'Comunicativa'}]})
  estado=401
  await assert.rejects(solicitarEstrategias([f]),(e:Error)=>e.message==='Gateway HTTP 401')
  estado=200
  for (accion of ['C1: obtuvo 100', 'Explicar a alumno.', 'Comparar notas con el alumno.', 'Leer https://example.com', 'Analizar '+ 'x'.repeat(156)])
    await assert.rejects(solicitarEstrategias([f]),(e:ErrorEstrategias)=>e.uso?.salida===190 && !e.message.includes('secreto-ficticio'))
  accion=actividad;fin='length'
  await assert.rejects(solicitarEstrategias([f]))
  assert.equal(envios.length,8)
})
