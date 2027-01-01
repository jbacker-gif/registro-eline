import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { consultarIA, cuentaDocente } from './eline-ia-simulacion'
import { validarActividad } from '../app/dashboard/boletines/biblioteca-estrategias'

type Saldo = { usuario:string; saldo:number; retenidos:number; disponible:boolean; ejemplo:string|null }
const evento = 'eline:saldo-piloto'
const valido = (n:unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 20000

async function consultar(usuario:string, codigos:string[]) {
  const {data:{session}} = await supabase.auth.getSession()
  if (!session || session.user.id !== usuario) throw Error('Actualiza la sesión.')
  if (codigos.length && !consultarIA(cuentaDocente(usuario)).preferencias.activa) throw Error('Asistente desactivado.')
  const respuesta = await fetch('/api/eline-ia', {
    method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(55000),
    headers:{...(codigos.length ? {'x-eline-prueba':'confirmar-ejemplo'} : {}),'content-type':'application/json',authorization:'Bearer '+session.access_token},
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

export function useSaldoPiloto(usuario?:string) {
  const [actual,setActual] = useState<Saldo|null>(null)
  useEffect(()=>{
    if (!usuario) return
    let turno = 0
    const actualizar = async () => {
      const n = ++turno
      const r = await consultar(usuario,[]).catch(()=>null)
      if (n !== turno) return
      setActual(r?.estado === 'piloto' && valido(r.saldo) && valido(r.retenidos) && r.retenidos<=r.saldo
        ? {usuario,saldo:r.saldo,retenidos:r.retenidos,disponible:r.disponible === true,ejemplo:typeof r.ejemplo==='string' ? r.ejemplo : null} : null)
    }
    void actualizar()
    window.addEventListener(evento,actualizar)
    window.addEventListener('focus',actualizar)
    return ()=>{ turno++; window.removeEventListener(evento,actualizar);window.removeEventListener('focus',actualizar) }
  },[usuario])
  return actual?.usuario === usuario ? actual : null
}
