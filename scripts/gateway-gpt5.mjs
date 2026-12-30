// Transporte privado de pruebas; no se importa desde Next.js ni habilita rutas.
// Usa la credencial existente que el operador autorice en su entorno local.
export async function consultarGPT5(solicitudes, instrucciones, {credencial, fetchImpl=fetch}={}) {
  if (!credencial) throw new Error('Falta una credencial autorizada de AI Gateway.')
  if (!Array.isArray(solicitudes)||!solicitudes.length||solicitudes.length>6)throw new Error('Lote fuera de límite.')
  const ids=new Set()
  for(const s of solicitudes){
    if(!s||Object.keys(s).sort().join(',')!=='area,competencia,dimension,grado,id,objetivo'
      || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(s.id)
      || ids.has(s.id)||!['1ro','2do','3ro','4to','5to','6to'].includes(s.grado)
      || !['C1','C2','C3'].includes(s.competencia)||!['consolidar','practicar','revisar'].includes(s.objetivo)
      || typeof s.area!=='string'||s.area.length>60||typeof s.dimension!=='string'||s.dimension.length>110)throw new Error('Entrada fuera del contrato.')
    ids.add(s.id)
  }
  const prompt=JSON.stringify(solicitudes)
  if (prompt.length>3500 || typeof instrucciones!=='string'||instrucciones.length>1500)throw new Error('Entrada demasiado extensa.')
  const response=await fetchImpl('https://ai-gateway.vercel.sh/v1/chat/completions',{
    method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+credencial},
    signal:AbortSignal.timeout(60000),redirect:'error',
    body:JSON.stringify({
      model:'openai/gpt-5',messages:[{role:'system',content:instrucciones},{role:'user',content:prompt}],
      max_completion_tokens:2000,reasoning:{effort:'minimal',exclude:true},
      providerOptions:{gateway:{only:['azure']}},
      response_format:{type:'json_schema',json_schema:{name:'estrategias_eline',strict:true,schema:{type:'object',
        properties:{estrategias:{type:'array',items:{type:'object',properties:{id:{type:'string'},actividad:{type:'string'}},
          required:['id','actividad'],additionalProperties:false}}},required:['estrategias'],additionalProperties:false}}},stream:false
    })
  })
  if(!response.ok)throw new Error('AI Gateway rechazó la solicitud ('+response.status+'). No reintentar automáticamente.')
  const payload=await response.json()
  const choice=payload?.choices?.[0]
  if(!choice||choice.finish_reason!=='stop'||typeof choice.message?.content!=='string'||choice.message?.refusal)throw new Error('Respuesta incompleta.')
  const uso=payload.usage
  if(!Number.isSafeInteger(uso?.prompt_tokens)||uso.prompt_tokens<0||!Number.isSafeInteger(uso?.completion_tokens)||uso.completion_tokens<0||uso.completion_tokens>2000)throw new Error('Consumo no verificable.')
  return {respuesta:JSON.parse(choice.message.content),uso:{entrada:uso.prompt_tokens,salida:uso.completion_tokens,
    razonamiento:uso.completion_tokens_details?.reasoning_tokens??null,estimadoUSD:uso.prompt_tokens*0.00000125+uso.completion_tokens*0.00001},
    id:typeof payload.id==='string'?payload.id:null}
}
