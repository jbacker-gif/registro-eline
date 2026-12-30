import { registerHooks } from 'node:module'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
registerHooks({resolve(s,c,next){if(c.parentURL?.endsWith('.ts')&&/^(?:\.{1,2}\/)+[a-z0-9/-]+$/i.test(s))return next(s+'.ts',c);return next(s,c)}})
const {crearEjemplo,origenEjemplo}=await import('../src/app/revision/boletines/ejemplo.ts')
const {generarEnsayo,conMuestra,origenIntegrado,claveBanco,bancoLocal}=await import('../src/app/revision/boletines/biblioteca/ensayo.ts')
const {vacia,proponer,moderar}=await import('../src/app/dashboard/boletines/biblioteca-estrategias.ts')
const semillas=JSON.parse(await readFile(new URL('../src/app/revision/estrategias-gpt5/resultados.json',import.meta.url),'utf8'))
const datos=crearEjemplo('5to',true)
const ids=datos.estudiantes.map(e=>e.id)
const foco=semillas.find(x=>x.clave==='F13')
const actividad='Describir un paisaje del barrio y explicar qué llama la atención.'
test('40 en P2: cero válido; cuatro incompletos, un retiro y tres previos se omiten',async()=>{
 assert.equal(ids.length,40)
 const original=structuredClone(datos)
 const sin=await generarEnsayo(datos,ids,'P2',vacia)
 const con=await generarEnsayo(datos,ids,'P2',conMuestra(vacia))
 assert.equal(sin.textos.size,32)
 assert.equal(con.textos.size,32)
 assert.equal(sin.llamadas,6)
 assert.equal(con.llamadas,3)
 assert.equal(con.reutilizados.size,17)
 assert.ok(con.textos.has(ids[0]))
 assert.deepEqual(ids.filter(id=>!con.textos.has(id)),[7,31,34,35,36,37,38,39].map(i=>'ejemplo-'+i))
 for(const [id,t] of con.textos){
  assert.ok(t.startsWith('P2.')&&t.length<=620&&!/\bC[123]\b/.test(t))
  assert.equal(t.split(' Se recomienda ')[0],sin.textos.get(id).split(' Se recomienda ')[0])
 }
 assert.deepEqual(datos,original)
 await assert.rejects(generarEnsayo(crearEjemplo('5to'),ids,'P2',vacia))
 assert.equal(origenEjemplo('5to').ensayoBiblioteca,undefined)
})
test('un pendiente nunca reemplaza una validada; retiro anula la sugerencia',async()=>{
 let b=proponer(vacia,foco,actividad,true)
 const id=b.fichas[0].id
 const resultado=()=>generarEnsayo(datos,[ids[0],ids[1]],'P2',conMuestra(b))
 assert.doesNotMatch((await resultado()).textos.get(ids[0]),/paisaje/)
 b=moderar(b,id,'validada',true)
 const x=await resultado()
 assert.equal(x.llamadas,0)
 assert.match(x.textos.get(ids[0]),/paisaje/)
 assert.doesNotMatch(x.textos.get(ids[1]),/paisaje/)
 b=moderar(b,id,'retirada',true)
 assert.equal((await resultado()).reutilizados.has(ids[0]),false)
})
test('la corrección aprobada solo pasa al banco como actividad pendiente con autorización; no se envían hechos ni identidad',async()=>{
 for(const consent of [false,true]){
 const mem=new Map()
 globalThis.localStorage={getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)}
 const conectar=()=>origenIntegrado(semillas,()=>({muestra:false,consiente:consent}),()=>{})
 const origen=conectar(),d=await origen.cargar()
 const {textos}=await origen.ensayoBiblioteca(d,[ids[0]],'P2')
 const ia=textos.get(ids[0])
 await origen.guardarTexto(d,{estudiante_id:ids[0],periodo:'P2',observacion_ia:ia,observacion_final:null,estado:'sugerida'})
 const recuperado=await conectar().cargar()
 assert.equal(recuperado.observaciones.find(o=>o.estudiante_id===ids[0]&&o.periodo==='P2').observacion_ia,ia)
 const final=ia.split(' Se recomienda ')[0]+' Se recomienda '+actividad[0].toLowerCase()+actividad.slice(1)
 const cambio={estudiante_id:ids[0],periodo:'P2',observacion_final:final,estado:'revisada'}
 await origen.guardarTexto(recuperado,cambio)
 assert.equal(mem.has(claveBanco),false)
 const revisado=await origen.cargar()
 await origen.guardarTexto(revisado,{...cambio,estado:'aprobada'})
 assert.equal(mem.has(claveBanco),consent)
 const banco=bancoLocal(semillas)
 if(consent){
  const f=banco.fichas.at(-1)
  assert.equal(f.estado,'pendiente');assert.equal(f.actividad,actividad)
  assert.doesNotMatch(mem.get(claveBanco),/Abril|ejemplo-1|P2\.|observacion_final/)
  const otra=await generarEnsayo(d,[ids[4]],'P2',banco)
  assert.equal(otra.reutilizados.size,0)
  const aprobada=await generarEnsayo(d,[ids[4]],'P2',moderar(banco,f.id,'validada',true))
  assert.match(aprobada.textos.get(ids[4]),/paisaje/)
 }
 assert.equal((await origen.ensayoBiblioteca(await origen.cargar(),[ids[0]],'P2')).textos.size,0)
 }
 delete globalThis.localStorage
})
