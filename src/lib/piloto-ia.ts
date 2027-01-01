import { useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import { consultarIA, cuentaDocente, mostrarTokens, TOKENS_PILOTO } from './eline-ia-simulacion'
import { validarActividad } from '../app/dashboard/boletines/biblioteca-estrategias'

type Saldo = { boletines:boolean; banco:Record<string,string>; usuario:string; saldo:number; recargas:number; retenidos:number; disponible:boolean; ejemplo:string|null }
const evento = 'eline:saldo-piloto'
const valido = (n:unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= TOKENS_PILOTO + 10000

async function consultar(usuario:string, codigos:string[], numero?:number, pedido?:string) {
  const {data:{session}} = await supabase.auth.getSession()
  if (!session || session.user.id !== usuario) throw Error('Actualiza la sesión.')
  if (codigos.length && !consultarIA(cuentaDocente(usuario)).preferencias.activa) throw Error('Asistente desactivado.')
  const respuesta = await fetch('/api/eline-ia', {
    method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(55000),
    headers:{...(numero !== undefined ? {'x-eline-recarga':String(numero)} : {}),...(pedido ? {'x-eline-boletines':'confirmar-estrategias','x-eline-pedido':pedido} : codigos.length ? {'x-eline-prueba':'confirmar-ejemplo'} : {}),'content-type':'application/json',authorization:'Bearer '+session.access_token},
    body:JSON.stringify(codigos),
  })
  if (!respuesta.ok) throw Error('Servicio no disponible.')
  return respuesta.json()
}

// El estado local de sugerencias no autoriza solicitudes al proveedor.
// Solo el botón de prueba llama a esta función; nunca se ejecuta en el montaje.
export async function probarEjemplo(usuario:string) {
  try {
    const r = await consultar(usuario,['4:1:1:0'])
    if(r.estado !== 'ok' || r.actividades?.length !== 1) throw Error()
    return validarActividad(r.actividades[0])
  } finally { window.dispatchEvent(new Event(evento)) }
}

function leerSaldo(usuario:string, r:Awaited<ReturnType<typeof consultar>>): Saldo|null {
  if (r?.estado !== 'piloto' || !valido(r.recargas) || r.recargas>2 ||
      !valido(r.saldo) || r.saldo>TOKENS_PILOTO+5000*r.recargas ||
      !valido(r.retenidos) || r.retenidos>r.saldo) return null
  return {usuario,boletines:r.boletines===true,banco:r.banco??{},saldo:r.saldo,recargas:r.recargas,retenidos:r.retenidos,
    disponible:r.disponible === true,ejemplo:typeof r.ejemplo==='string' ? r.ejemplo : null}
}

export function useSaldoPiloto(usuario:string) {
  const [actual,setActual] = useState<Saldo|null>(null)
  const [pendiente,setPendiente] = useState(false)
  const [mensaje,setMensaje] = useState('')
  const turno = useRef(0)
  const bloqueo = useRef(false)
  useEffect(()=>{
    const actualizar = async () => {
      if (!usuario || bloqueo.current) return
      const n = ++turno.current
      const r = await consultar(usuario,[]).catch(()=>null)
      if (n === turno.current) setActual(leerSaldo(usuario,r))
    }
    void actualizar()
    window.addEventListener(evento,actualizar)
    window.addEventListener('focus',actualizar)
    return ()=>{ turno.current++; window.removeEventListener(evento,actualizar);window.removeEventListener('focus',actualizar) }
  },[usuario])
  const piloto = actual?.usuario === usuario ? actual : null
  async function recargar(numero:number) {
    if (!piloto || bloqueo.current || numero !== piloto.recargas+1 || numero > 2) return
    bloqueo.current=true
    const n=++turno.current
    setPendiente(true)
    setMensaje('Confirmando la recarga…')
    try {
      const r = await consultar(usuario,[],numero)
      const nuevo = leerSaldo(usuario,r)
      if (!nuevo || nuevo.recargas < numero) throw Error()
      if (n !== turno.current) return
      setActual(nuevo)
      setMensaje(r.aplicada === true ? 'Se sumaron 5,000 tokens gratis a tu saldo.' : 'Esa recarga ya estaba aplicada. No se duplicó.')
    } catch {
      // Tras un corte consultar únicamente, sin volver a solicitar ninguna recarga.
      const recuperado = leerSaldo(usuario,await consultar(usuario,[]).catch(()=>null))
      if (n !== turno.current) return
      setActual(recuperado)
      setMensaje(recuperado && recuperado.recargas >= numero ? 'Recarga confirmada al actualizar el saldo.' :
        'No se pudo confirmar la recarga. Actualiza la página para revisar tu saldo.')
    } finally {
      bloqueo.current=false
      if (n === turno.current) setPendiente(false)
    }
  }
  return {piloto,pendiente,mensaje,recargar}
}

// Solo la acción de generar, nunca el montaje, autoriza el envío de focos.
// Se agrupa por necesidad académica, sin comunicar cantidades ni identidades.
export async function completarEstrategias(usuario:string, codigos:string[]) {
  const banco = new Map<string,string>()
  let tokens=0, aviso=''
  if (!codigos.length) return {banco,tokens,aviso}
  const recuperar = async () => {
    const r = leerSaldo(usuario,await consultar(usuario,[]).catch(()=>null))
    if (r?.boletines) for (const c of codigos) {
      if (typeof r.banco[c]==='string') banco.set(c,validarActividad(r.banco[c]))
    }
    return r
  }
  const piloto=await recuperar()
  if (!piloto?.boletines) return {banco,tokens,aviso:'Se usaron sugerencias locales.'}
  const faltan = [...new Set(codigos.filter(c=>!banco.has(c)))].sort()
  if (!faltan.length) return {banco,tokens,aviso:'Estrategias de la biblioteca · 0 tokens.'}
  const maximo = Math.min(Math.ceil(faltan.length/6)*2560,piloto.saldo-piloto.retenidos)
  if (piloto.retenidos || maximo<2560) {
    return {banco,tokens,aviso:'Sin saldo libre suficiente o con una reserva pendiente. Se usó la alternativa local.'}
  }
  const autorizado = window.confirm('Estrategias nuevas: '+faltan.length+'. ¿Consultar a GPT-5? Solo se envían grado, materia, competencia y objetivo, sin nombres ni notas. Se descontará el uso real de las respuestas válidas (máximo '+mostrarTokens(maximo)+' tokens). Cancelar permite continuar sin GPT-5.')
  if (!autorizado) {
    if (!window.confirm('¿Generar los borradores solo con recursos locales y sin gastar tokens?')) throw Error('Generación cancelada.')
    return {banco,tokens,aviso:'Solo recursos locales · 0 tokens.'}
  }
  try {
    for (let i=0;i<faltan.length;i+=6) {
      if(maximo-tokens<2560) { aviso='Saldo limitado. Se completó el resto con sugerencias locales.';break }
      const lote=faltan.slice(i,i+6)
      const r=await consultar(usuario,lote,undefined,crypto.randomUUID())
      if(r.estado!=='ok' || !Array.isArray(r.actividades) || r.actividades.length!==lote.length ||
          !valido(r.tokens) || r.tokens>2560) throw Error()
      lote.forEach((c,j)=>banco.set(c,validarActividad(r.actividades[j])))
      tokens+=r.tokens
    }
  } catch {
    // Si el servidor confirmó antes del corte, recuperar sin generar de nuevo.
    await recuperar().catch(()=>null)
    aviso=codigos.every(c=>banco.has(c)) ? 'Estrategias recuperadas. Consulta el saldo actualizado.' :
      'No se confirmó toda la consulta. Se usaron alternativas locales para las faltantes. Revisa el saldo y las reservas.'
  } finally { window.dispatchEvent(new Event(evento)) }
  return {banco,tokens,aviso:[tokens?'GPT-5 · '+mostrarTokens(tokens)+' tokens confirmados.':'',aviso].filter(Boolean).join(' ') || 'Biblioteca · 0 tokens.'}
}
