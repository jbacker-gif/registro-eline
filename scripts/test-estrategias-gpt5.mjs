import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
registerHooks({resolve(s,ctx,next){if(ctx.parentURL?.endsWith('.ts')&&/^(?:\.{1,2}\/)+[a-z/-]+$/i.test(s))return next(s+'.ts',ctx);return next(s,ctx)}})
const { prepararSolicitudGPT5,validarEstrategiasGPT5 }=await import('../src/app/dashboard/boletines/estrategias-gpt5.ts')
const casos=new Map([['alumno-secreto',{grado:'5to',periodo:'P2',prioridad:{area:'Matemática',competencia:'C2',ordinaria:62},objetivo:'practicar',resumen:'P2. En Matemática, conviene reforzar el pensamiento lógico, creativo y crítico, la resolución de problemas, la ciencia y la tecnología.'}]])
const preparado=prepararSolicitudGPT5(casos)
const [sol]=preparado.solicitudes
const valido={estrategias:[{id:sol.id,actividad:'Resolver problemas de reparto con material concreto y explicar el procedimiento.'}]}
test('solo sale un foco y un ID opaco',()=>{
  assert.deepEqual(Object.keys(sol).sort(),['area','competencia','dimension','grado','id','objetivo'])
  const {id,...foco}=sol
  assert.match(id,/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i)
  assert.doesNotMatch(JSON.stringify(foco),/alumno-secreto|P2|62|resumen|ordinaria/)
  assert.ok(Object.isFrozen(sol))
})
test('ensambla exclusivamente el texto académico local y una sugerencia',()=>{
  assert.equal(validarEstrategiasGPT5(valido,preparado.locales).get('alumno-secreto').texto,
    'P2. En Matemática, conviene reforzar el pensamiento lógico, creativo y crítico, la resolución de problemas, la ciencia y la tecnología. Se recomienda resolver problemas de reparto con material concreto y explicar el procedimiento.')
})
test('rechaza faltantes, desconocidos, falsos hechos, campos añadidos y largo excesivo',()=>{
  for(const r of [null,[],{}, {...valido,extra:true},{estrategias:[]},{estrategias:[{...valido.estrategias[0],id:'desconocido'}]},
    {estrategias:[{...valido.estrategias[0],nota:90}]}, {estrategias:[...valido.estrategias,...valido.estrategias]},
    ...['Obtuvo 77','Resolver 2 ejercicios','Demostró excelente conducta','Reforzar\notra','Resolver '+ 'x'.repeat(150),'Resolver <script>','Resolver dificultades que presenta'].map(actividad=>({estrategias:[{id:sol.id,actividad}]}))])
    assert.throws(()=>validarEstrategiasGPT5(r,preparado.locales))
})
test('límite seis y sin truncar texto',()=>{
  assert.throws(()=>prepararSolicitudGPT5(new Map(Array.from({length:7},(_,i)=>[String(i),casos.values().next().value]))))
  assert.throws(()=>validarEstrategiasGPT5(valido,new Map([[sol.id,{clave:'x',resumen:'x'.repeat(610)}]])))
})
test('transporte acotado: modelo fijo, sin reintentos ni envío de datos locales',async()=>{
  const {consultarGPT5}=await import('./gateway-gpt5.mjs')
  let llamadas=0
  const res=await consultarGPT5(preparado.solicitudes,'Solo datos ficticios',{credencial:'fake-test',fetchImpl:async(url,opts)=>{
    llamadas++; assert.equal(url,'https://ai-gateway.vercel.sh/v1/chat/completions')
    const b=JSON.parse(opts.body)
    assert.equal(b.model,'openai/gpt-5');assert.equal(b.max_completion_tokens,2000)
    assert.equal(b.reasoning.effort,'minimal');assert.doesNotMatch(opts.body,/alumno-secreto|ordinaria|P2/)
    assert.deepEqual(b.response_format.json_schema.schema.required,['estrategias'])
    return {ok:true,json:async()=>({id:'fake',choices:[{finish_reason:'stop',message:{content:JSON.stringify(valido)}}],usage:{prompt_tokens:200,completion_tokens:350,completion_tokens_details:{reasoning_tokens:100}}})}
  }})
  assert.equal(llamadas,1)
  assert.deepEqual(res.respuesta,valido)
  assert.equal(res.uso.razonamiento,100)
  assert.ok(Math.abs(res.uso.estimadoUSD-0.00375)<1e-9)
  for(const status of [401,402,429,503])await assert.rejects(consultarGPT5(preparado.solicitudes,'prueba',{credencial:'fake-test',fetchImpl:async()=>{llamadas++;return {ok:false,status}}}),/rechazó/)
  assert.equal(llamadas,5)
  await assert.rejects(consultarGPT5(preparado.solicitudes,'prueba',{fetchImpl:async()=>assert.fail('No enviar sin credencial')}))
  await assert.rejects(consultarGPT5([{...sol,nota:80}],'prueba',{credencial:'fake-test',fetchImpl:async()=>assert.fail('No enviar datos adicionales')}))
})
