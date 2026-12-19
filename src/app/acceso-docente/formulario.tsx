'use client'

import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { AvisoAcceso, CampoContrasena, campoAcceso, labelAcceso, principalAcceso, secundarioAcceso } from '../../components/acceso-eline-ui'

export default function FormularioAcceso({ flotante = false }: { flotante?: boolean }) {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [emailRecuperacion, setEmailRecuperacion] = useState('')
  const [cargando, setCargando] = useState(false)
  const [modoAcceso, setModoAcceso] = useState<'login' | 'recuperacion'>('login')
  const [mensaje, setMensaje] = useState({ texto: '', tipo: '' })
  const enfocarCorreo = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus())

  useEffect(() => {
    if (!flotante || window.parent === window) return
    const manejarEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') window.parent.postMessage({ type: 'adsp:cerrar-acceso' }, window.location.origin)
    }
    window.addEventListener('keydown', manejarEscape)
    return () => window.removeEventListener('keydown', manejarEscape)
  }, [flotante])


  const manejarLogin = async (e: FormEvent) => {
    e.preventDefault()
    if (cargando) return
    setCargando(true)
    setMensaje({ texto: 'Autenticando...', tipo: 'info' })

    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
      setMensaje({ texto: 'Acceso concedido.', tipo: 'exito' })
      setPassword('')
      if (flotante && window.parent !== window) {
        window.parent.postMessage({ type: 'adsp:acceso-confirmado' }, window.location.origin)
      } else {
        router.push('/dashboard')
      }
    } catch {
      setMensaje({ texto: 'No pudimos iniciar sesión. Revisa tu correo y contraseña o recupera el acceso.', tipo: 'error' })
      setCargando(false)
    }
  }

  const manejarRecuperacion = async (e: FormEvent) => {
    e.preventDefault()
    if (cargando) return
    setCargando(true)
    setMensaje({ texto: 'Enviando enlace de recuperación...', tipo: 'info' })

    try {
      const redirectTo = `${window.location.origin}/recuperar-contrasena`
      const { error } = await supabase.auth.resetPasswordForEmail(emailRecuperacion, { redirectTo })
      if (error) throw error
      setMensaje({
        texto: 'Si el correo pertenece a una cuenta activa, recibirá un enlace para crear una nueva contraseña.',
        tipo: 'exito',
      })
    } catch (error) {
      const detalle = error as { code?: string; status?: number }
      setMensaje({
        texto: detalle?.status === 429 || detalle?.code === 'over_email_send_rate_limit'
          ? 'Espera unos minutos antes de pedir otro enlace.'
          : 'No pudimos enviar el enlace. Intenta más tarde. Si el problema continúa, contacta a soporte de ELINE.',
        tipo: 'error',
      })
    } finally {
      setCargando(false)
    }
  }

  const abrirRecuperacion = () => {
    setModoAcceso('recuperacion')
    setEmailRecuperacion(email)
    setPassword('')
    setMensaje({ texto: '', tipo: '' })
    enfocarCorreo('acceso-recuperacion-correo')
  }

  return (
    <section aria-labelledby="titulo-acceso-eline" className={flotante ? "bg-white" : "overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"}>
      <div className="border-b border-slate-200 px-5 py-5 sm:px-7">
        <div className="mb-3 flex items-center gap-2 text-sm font-bold text-blue-800">
          <Image src="/adsp-revision/assets/eline.webp" alt="" width={36} height={36} className="rounded-md" /> ELINE
        </div>
        <h1 id="titulo-acceso-eline" className="text-2xl font-bold tracking-tight">
          {modoAcceso === 'login' ? 'Acceso docente' : 'Recuperar contraseña'}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {modoAcceso === 'login' ? 'Ingresa a tu registro escolar.' : 'Solicita un enlace para recuperar el acceso.'}
        </p>
      </div>
      {modoAcceso === 'login' ? (
        <form method="post" className="space-y-4 p-4 sm:p-6" onSubmit={manejarLogin}>
          <div>
            <label htmlFor="acceso-correo" className={labelAcceso}>Correo de acceso</label>
            <input id="acceso-correo" type="email" autoComplete="username" required value={email} disabled={cargando}
              onChange={e => setEmail(e.target.value)} className={campoAcceso} />
          </div>
          <CampoContrasena label="Contraseña" value={password} onChange={setPassword} autoComplete="current-password" disabled={cargando} />
          <AvisoAcceso {...mensaje} />
          <button type="submit" disabled={cargando} className={principalAcceso + ' w-full'}>
            {cargando ? 'Entrando…' : 'Entrar al registro'}
          </button>
          <button type="button" disabled={cargando} onClick={abrirRecuperacion} className={secundarioAcceso + ' w-full'}>
            Olvidé mi contraseña
          </button>
        </form>
      ) : (
        <form method="post" className="space-y-4 p-4 sm:p-6" onSubmit={manejarRecuperacion}>
          <div>
            <label htmlFor="acceso-recuperacion-correo" className={labelAcceso}>Correo de acceso</label>
            <input id="acceso-recuperacion-correo" type="email" autoComplete="email" required value={emailRecuperacion} disabled={cargando}
              onChange={e => setEmailRecuperacion(e.target.value)} className={campoAcceso} />
          </div>
          <AvisoAcceso {...mensaje} />
          <button type="submit" disabled={cargando} className={principalAcceso + ' w-full'}>
            {cargando ? 'Enviando…' : 'Enviar enlace'}
          </button>
          <button type="button" disabled={cargando} className={secundarioAcceso + ' w-full'}
            onClick={() => { setModoAcceso('login'); setMensaje({ texto: '', tipo: '' }); enfocarCorreo('acceso-correo') }}>
            Volver al acceso
          </button>
        </form>
      )}
    </section>
  )
}
