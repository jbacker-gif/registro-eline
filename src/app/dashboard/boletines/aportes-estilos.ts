// Diccionario cerrado: solo se puede proponer una estructura, nunca una frase libre.
export const inicios = ['Resultado', 'Prioridad', 'Actividad', 'Evolución', 'Acompañamiento']
export const invitaciones = [
  'Una idea para ponerlo en práctica es', 'Le invito a', 'Puede probar lo siguiente:',
  'Para continuar, le sugiero', 'Como próximo reto, podría', 'Propongo',
  'Un primer paso sería', 'Para ampliar la práctica, sugiero',
  'Le animo a', 'En el aula, una opción es', 'Podría empezar por', 'Como ejemplo, puede',
] as const

export function esAporte(n:unknown): n is number {
  return typeof n==='number' && Number.isInteger(n) && n>=101 && n<=160
}
export function descifrar(n:number) {
  if(!esAporte(n)) throw Error('Estilo no disponible')
  return {tipo:(n-101)%5,enlace:Math.floor((n-101)/5)}
}
export function detectar(original:string,edicion:string) {
  const limpiar=(t:string)=>t.trim().replace(/^P[1-4][.:]?\s*/i,'').toLowerCase().replace(/\s+/g,' ')
  const antes=limpiar(original), texto=limpiar(edicion)
  if(!antes||!texto||antes===texto)return null
  const primera=texto.split(/[.!?]/)[0]
  const hallada=invitaciones.findIndex(i=>texto.includes(i.toLowerCase())&&!antes.includes(i.toLowerCase()))
  const tipoInicio=(primera:string)=>/^(?:como actividad|una actividad|puede practicar|le invito|propongo|le animo|para practicar|puede probar)/.test(primera)?2:
    /\b(?:subi[oó]|baj[oó]|mantuvo|anterior|mejor[oó])\b/.test(primera)?3:
    /\b(?:practicar|necesita|reforzar|prioridad|meta)\b/.test(primera)?1:
    /\b(?:familia|casa|acompañar)\b/.test(primera)?4:
    /\b(?:logr[oó]|buen|mejor|fortaleza|sobresale|destaca)\b/.test(primera)?0:null
  const tipo=tipoInicio(primera)
  const cambioInicio=tipo!==null && tipo!==tipoInicio(antes.split(/[.!?]/)[0])
  return {tipo,enlace:hallada<0?null:hallada,cambioInicio}
}
