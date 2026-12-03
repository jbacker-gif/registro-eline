'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { supabase } from '../../lib/supabase'
import { MINIMO_CONTRASENA, ayudaContrasena } from '../../lib/contrasena'
import { AvisoAcceso, CampoContrasena, principalAcceso, secundarioAcceso } from '../../components/acceso-eline-ui'

const enlaceAcceso = '/?acceso=docente'

export default function RecuperarContrasena() {
  const [password, setPassword] = useState('')
  const [confirmacion, setConfirmacion] = useState('')
  const [verificando, setVerificando] = useState(true)
  const [puedeActualizar, setPuedeActualizar] = useState(false)
  const [cargando, setCargando] = useState(false)
  const [actualizada, setActualizada] = useState(false)
  const [mensaje, setMensaje] = useState({ texto: '', tipo: '' })

  useEffect(() => {
    let activo = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (activo && (event === 'PASSWORD_RECOVERY' || session)) {
        setPuedeActualizar(true)
        setVerificando(false)
      }
    })
    void supabase.auth.getSession().then(({ data: { session } }) => {
      if (!activo) return
      setPuedeActualizar(Boolean(session))
    }).catch(() => {
      if (activo) setPuedeActualizar(false)
    }).finally(() => {
      if (activo) setVerificando(false)
    })
    return () => { activo = false; subscription.unsubscribe() }
  }, [])

  const actualizarContrasena = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!puedeActualizar || cargando || actualizada) return

    if (password.length < MINIMO_CONTRASENA) {
      setMensaje({ texto: ayudaContrasena, tipo: 'error' })
      return
    }
    if (password !== confirmacion) {
      setMensaje({ texto: 'Las contraseñas no coinciden.', tipo: 'error' })
      return
    }

    setCargando(true)
    setMensaje({ texto: 'Actualizando contraseña…', tipo: 'info' })
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
      await supabase.auth.signOut()
      setPassword('')
      setConfirmacion('')
      setActualizada(true)
      setMensaje({ texto: 'Contraseña actualizada. Ya puedes volver a iniciar sesión.', tipo: 'exito' })
    } catch {
      setMensaje({ texto: 'No pudimos actualizar la contraseña. Intenta otra vez o solicita un enlace nuevo.', tipo: 'error' })
    } finally {
      setCargando(false)
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-slate-50 px-4 py-6 sm:py-10">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-sm" aria-labelledby="titulo-recuperar">
        <header className="border-b border-slate-200 p-4 sm:p-6">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-blue-800">
            <Image src="/logo.png" alt="" width={26} height={26} className="rounded-md" /> ELINE
          </div>
          <h1 id="titulo-recuperar" className="text-xl font-bold tracking-tight text-slate-950">Crear nueva contraseña</h1>
          <p className="mt-1 text-sm text-slate-600">{ayudaContrasena}</p>
        </header>
        <div className="space-y-4 p-4 sm:p-6">
          {verificando ? <p className="text-sm text-slate-600" role="status">Verificando enlace…</p> :
            actualizada ? <>
              <AvisoAcceso {...mensaje} />
              <Link href={enlaceAcceso} className={principalAcceso + ' w-full'}>Volver al acceso docente</Link>
            </> : puedeActualizar ? (
              <form className="space-y-4" onSubmit={actualizarContrasena}>
                <CampoContrasena label="Nueva contraseña" value={password} onChange={setPassword}
                  autoComplete="new-password" minLength={MINIMO_CONTRASENA} disabled={cargando} />
                <CampoContrasena label="Confirmar nueva contraseña" value={confirmacion} onChange={setConfirmacion}
                  autoComplete="new-password" minLength={MINIMO_CONTRASENA} disabled={cargando} />
                <AvisoAcceso {...mensaje} />
                <button type="submit" disabled={cargando} className={principalAcceso + ' w-full'}>
                  {cargando ? 'Guardando…' : 'Guardar contraseña'}
                </button>
              </form>
            ) : <>
              <AvisoAcceso tipo="error" texto="El enlace no es válido o ya venció. Puedes solicitar otro desde el acceso docente." />
              <Link href={enlaceAcceso} className={secundarioAcceso + ' w-full'}>Volver al acceso docente</Link>
            </>}
        </div>
      </section>
    </main>
  )
}
