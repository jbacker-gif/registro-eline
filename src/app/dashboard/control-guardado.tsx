'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { supabase } from '../../lib/supabase'
import { Consulta, type Pendiente } from './respaldo'

type Estado = { modo: 'activo' | 'consulta'; usuario: string } | { modo: 'espera' | 'error' | 'salir' }

// Solo decide qué presentar. El bloqueo de escrituras es responsabilidad de PostgreSQL.
export function ControlGuardado({children}: {children: React.ReactNode}) {
  const [estado, cambiar] = useState<Estado>({modo: 'espera'})
  const [rescate, conservar] = useState<Pendiente>()
  useEffect(() => {
    let vigente = true
    let turno = 0
    let cuenta = ''
    let cerrado = false
    let enConsulta = false
    const cerrar = () => {
      conservar(undefined)
      cerrado = true
      turno++
      cambiar({modo: 'salir'})
    }
    const proteger = () => {
      const campo = document.querySelector<HTMLTextAreaElement>('dialog[open] textarea[data-rescate]')
      if (!campo?.value.trim()) return
      const {grupo, alumno, rescate} = campo.dataset
      if (grupo && alumno && rescate) {
        conservar({grupo, alumno, titulo:rescate, texto:campo.value})
        enConsulta = true
      }
    }
    const comprobar = async () => {
      if (!vigente || cerrado) return
      const n = ++turno
      const actual = () => vigente && n === turno
      const plazo = window.setTimeout(() => {
        if (actual()) { turno++; proteger(); cambiar({modo: 'error'}) }
      }, 10000)
      try {
        const sesion = await supabase.auth.getSession()
        if (!actual()) return
        const id = sesion.data.session?.user.id
        if (!id || (cuenta && cuenta !== id)) return cerrar()
        cuenta = id
        const [identidad, control] = await Promise.all([
          supabase.auth.getUser(), supabase.rpc('eline_guardado_activo'),
        ])
        if (!actual()) return
        if (identidad.error || identidad.data.user?.id !== id || control.error ||
            typeof control.data !== 'boolean') throw Error()
        // Al reabrir no se devuelve un editor obsoleto: el docente recarga.
        if (!control.data) proteger()
        enConsulta ||= !control.data
        cambiar({modo: enConsulta ? 'consulta' : 'activo', usuario: id})
      } catch {
        if (actual()) { proteger(); cambiar({modo: 'error'}) }
      } finally { clearTimeout(plazo) }
    }
    const { data: {subscription} } = supabase.auth.onAuthStateChange((evento, sesion) => {
      if (evento === 'SIGNED_OUT' || (cuenta && sesion?.user.id !== cuenta)) cerrar()
    })
    const volver = (ev: PageTransitionEvent) => { if (ev.persisted) location.reload() }
    const visible = () => { if (!document.hidden) void comprobar() }
    void comprobar()
    const timer = setInterval(visible, 30000)
    window.addEventListener('focus', comprobar)
    window.addEventListener('pageshow', volver)
    document.addEventListener('visibilitychange', visible)
    return () => {
      vigente = false
      subscription.unsubscribe()
      clearInterval(timer)
      window.removeEventListener('focus', comprobar)
      window.removeEventListener('pageshow', volver)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [])
  if (estado.modo === 'activo') return children
  return <>
    <style>{'@media print { html body { display:none !important } }'}</style>
    {estado.modo === 'consulta'
      ? <Suspense fallback={<p>Verificando la sección…</p>}><Lectura usuario={estado.usuario} rescate={rescate}/></Suspense>
      : <main className="mx-auto p-6 text-slate-900" role="status">
        {estado.modo === 'espera' ? 'Verificando el guardado…' :
          estado.modo === 'salir' ? <a href="/acceso-docente">Sesión cerrada o modificada. Volver al acceso docente</a> :
          <>No se pudo verificar el guardado. Edición e impresión bloqueadas. {rescate ? 'Mantén la pestaña abierta para recuperar el texto al reconectar.' : <button className="underline" onClick={()=>location.reload()}>Reintentar</button>}</>}
      </main>}
  </>
}

function Lectura({usuario,rescate}: {usuario:string;rescate?:Pendiente}) {
  const seccion = useSearchParams().get('seccion_id') || ''
  return <Consulta key={usuario+':'+seccion} usuario={usuario} inicial={seccion} rescate={rescate}/>
}
