'use client'

import Link from 'next/link'
import './panel-docente.css'
import { useEffect, useRef, useState } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { supabase } from '../../lib/supabase'
import Image from 'next/image'
import { NombreDocente } from './nombre-docente'

const menuItems = [
  { label: 'Inicio', ruta: '/dashboard', clave: 'dashboard', requiereSeccion: false, icono: 'home' },
  { label: 'Asistencia', ruta: '/dashboard/asistencia', clave: 'asistencia', requiereSeccion: true, icono: 'calendar' },
  { label: 'Estudiantes', ruta: '/dashboard/estudiantes', clave: 'estudiantes', requiereSeccion: true, icono: 'users' },
  { label: 'Digitar notas', ruta: '/dashboard/calificaciones', clave: 'calificaciones', requiereSeccion: true, icono: 'file' },
  { label: 'Importar notas (Excel)', ruta: '/dashboard/calificaciones-masivas', clave: 'calificaciones-masivas', requiereSeccion: true, icono: 'upload' },
  { label: 'Resumen', ruta: '/dashboard/resumen', clave: 'resumen', requiereSeccion: true, icono: 'report' },
  { label: 'Boletines', ruta: '/dashboard/boletines', clave: 'boletines', requiereSeccion: true, icono: 'file' },
  { label: 'Plantillas', ruta: '/dashboard/plantillas', clave: 'plantillas', requiereSeccion: false, icono: 'download' },
  { label: 'Secciones', ruta: '/dashboard/secciones', clave: 'secciones', requiereSeccion: false, icono: 'layers' },
  { label: 'Configuración IA', ruta: '/dashboard/configuracion-ia', clave: 'configuracion-ia', requiereSeccion: false, icono: 'sparkles' },
  { label: 'Perfil', ruta: '/dashboard/perfil', clave: 'perfil', requiereSeccion: false, icono: 'user' },
]

function Icono({ tipo }: { tipo: string }) {
  if (tipo === 'home') return <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10.5 12 3l9 7.5M5.25 9.75V21h13.5V9.75" />
  if (tipo === 'calendar') return <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 3v3m8-3v3M4 10h16M5 6h14a1 1 0 0 1 1 1v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a1 1 0 0 1 1-1Z" />
  if (tipo === 'users') return <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 19a4 4 0 0 0-8 0m13 0a4 4 0 0 0-6-3.46M15 7a3 3 0 1 1 0 6m-6-1a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
  if (tipo === 'upload') return <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 16V4m0 0 4 4m-4-4-4 4M5 20h14" />
  if (tipo === 'report') return <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm7 1v5h5M9 13h6M9 17h6" />
  if (tipo === 'file') return <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 3h7l5 5v13H8a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Zm7 0v6h5" />
  if (tipo === 'download') return <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v11m0 0 4-4m-4 4-4-4M5 19h14" />
  if (tipo === 'sparkles') return <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="m12 3 .9 2.7a4 4 0 0 0 2.5 2.5L18 9l-2.6.8a4 4 0 0 0-2.5 2.5L12 15l-.9-2.7a4 4 0 0 0-2.5-2.5L6 9l2.6-.8a4 4 0 0 0 2.5-2.5L12 3Zm6 11 .5 1.5A2.3 2.3 0 0 0 20 17l-1.5.5A2.3 2.3 0 0 0 17 19l-.5-1.5A2.3 2.3 0 0 0 15 16l1.5-.5A2.3 2.3 0 0 0 18 14Z" />
  if (tipo === 'user') return <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.75 7.5a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.5 21a7.5 7.5 0 0 1 15 0" />
  return <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9Z" />
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const [menuAbierto, setMenuAbierto] = useState(false)
  const menuMovil = useRef<HTMLDialogElement>(null)

  const cerrarMenu = () => menuMovil.current?.close()
  const abrirMenu = () => {
    if (!menuMovil.current?.open) menuMovil.current?.showModal()
    setMenuAbierto(true)
  }

  useEffect(() => {
    const escritorio = window.matchMedia('(min-width: 80rem)')
    const ajustar = () => { if (escritorio.matches) menuMovil.current?.close() }
    escritorio.addEventListener('change', ajustar)
    return () => escritorio.removeEventListener('change', ajustar)
  }, [])
  const [nombre, setNombre] = useState('')
  const [validandoSesion, setValidandoSesion] = useState(true)

  useEffect(() => {
    const validarSesion = async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) {
        router.replace('/')
        return
      }
      setValidandoSesion(false)
      const { data: perfil } = await supabase.from('perfiles').select('nombre_completo').eq('id', session.user.id).maybeSingle()
      setNombre(typeof perfil?.nombre_completo === 'string' ? perfil.nombre_completo.trim() : '')
    }

    validarSesion()
  }, [router])

  const cerrarSesion = async () => {
    if (!window.dispatchEvent(new Event('eline:antes-navegar', { cancelable: true }))) return
    cerrarMenu()
    await supabase.auth.signOut()
    localStorage.removeItem('ultimaSeccionActiva')
    router.push('/')
  }

  const navegarConContexto = (ruta: string, requiereSeccion = false) => {
    if (!window.dispatchEvent(new Event('eline:antes-navegar', { cancelable: true }))) return
    const params = new URLSearchParams(window.location.search)
    const seccionId = params.get('seccion_id') || localStorage.getItem('ultimaSeccionActiva')

    if (requiereSeccion && !seccionId) {
      alert('Primero selecciona una sección en el panel principal.')
      router.push('/dashboard')
      cerrarMenu()
      return
    }

    if (requiereSeccion && seccionId) {
      const destino = new URLSearchParams({ seccion_id: seccionId })
      const periodo = params.get('periodo')
      if (ruta === '/dashboard/boletines' && (pathname === ruta || pathname.startsWith(ruta + '/')) && periodo && /^P[1-4]$/.test(periodo)) {
        destino.set('periodo', periodo)
      }
      router.push(ruta + '?' + destino.toString())
    } else {
      router.push(ruta)
    }
    cerrarMenu()
  }

  if (validandoSesion) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-medium text-slate-500">
        Verificando sesión...
      </div>
    )
  }

  const iniciales = nombre.split(/\s+/).slice(0, 2).map(parte => parte[0] || '').join('').toUpperCase()
  const grupos = [
    { titulo: 'Mi aula', claves: ['dashboard', 'asistencia', 'estudiantes', 'secciones'] },
    { titulo: 'Evaluación', claves: ['calificaciones', 'boletines', 'resumen'] },
    { titulo: 'Herramientas', claves: ['calificaciones-masivas', 'plantillas', 'configuracion-ia', 'perfil'] },
  ]
  const activo = (ruta: string) => pathname === ruta || (ruta !== '/dashboard' && pathname.startsWith(ruta + '/'))
  const enlace = ({ ruta, label, icono, requiereSeccion }: (typeof menuItems)[number], corto?: string) => (
    <button key={ruta} type="button" aria-current={activo(ruta) ? 'page' : undefined}
      onClick={() => navegarConContexto(ruta, requiereSeccion)} className="eline-nav-link">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"><Icono tipo={icono} /></svg>
      <span>{corto || label}</span>
    </button>
  )
  const enlaces = (
    <nav className="eline-nav flex-1 overflow-y-auto overscroll-contain" aria-label="Navegación principal">
      {grupos.map(grupo => <div className="eline-nav-grupo" key={grupo.titulo}>
        <p>{grupo.titulo}</p>
        {grupo.claves.map(clave => {
          const item = menuItems.find(item => item.clave === clave)
          return item && enlace(item)
        })}
      </div>)}
    </nav>
  )

  const marca = (
    <div className="flex items-center gap-3">
      <Image src="/eline-panel/eline.webp" alt="" width={34} height={34} className="rounded-md object-contain" />
      <div>
        <p className="eline-brand text-sm font-bold">ELINE</p>
        <p className="eline-nav-muted text-xs">Panel docente</p>
      </div>
    </div>
  )

  const salir = (
    <div className="eline-nav-foot shrink-0 p-3">
      <Link href="/dashboard/perfil" onClick={event => { event.preventDefault(); navegarConContexto('/dashboard/perfil') }} className="eline-profile"><span aria-hidden="true">{iniciales || <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><Icono tipo="user" /></svg>}</span><b>{nombre || 'Perfil docente'}</b></Link>
      <button type="button" onClick={cerrarSesion}
        className="eline-signout">
        Cerrar sesión
      </button>
    </div>
  )

  return (
    <div className="eline-shell flex h-dvh min-h-0 flex-col overflow-hidden bg-slate-50 text-slate-900 xl:flex-row print:block print:h-auto print:overflow-visible print:bg-white">
      <header className="eline-header z-30 flex min-h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 xl:hidden print:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <Image src="/eline-panel/eline.webp" alt="" width={26} height={26} className="rounded-md object-contain" />
          <span className="eline-brand text-sm font-bold">ELINE</span>
        </div>
        <button type="button" onClick={abrirMenu}
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md px-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-700"
          aria-label="Abrir menú" aria-expanded={menuAbierto} aria-controls="menu-docente-movil">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" className="h-5 w-5">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 7h16M4 12h16M4 17h16" />
          </svg>
          Menú
        </button>
      </header>

      <dialog id="menu-docente-movil" ref={menuMovil} onClose={() => setMenuAbierto(false)}
        aria-label="Menú docente" onClick={event => { if (event.target === event.currentTarget) cerrarMenu() }}
        className="eline-drawer fixed inset-y-0 left-0 right-auto m-0 h-dvh max-h-none w-72 max-w-[calc(100vw-2rem)] border-0 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/40 print:hidden">
        <div className="flex h-full min-h-0 flex-col">
          <div className="eline-nav-head flex shrink-0 items-center justify-between gap-2 border-b p-3">
            {marca}
            <button type="button" onClick={cerrarMenu} className="eline-drawer-close flex size-11 items-center justify-center rounded-md" aria-label="Cerrar menú">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" className="size-5">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          {enlaces}
          {salir}
        </div>
      </dialog>

      <aside className="eline-sidebar hidden min-h-0 w-64 shrink-0 flex-col border-r border-slate-200 bg-white xl:flex print:hidden">
        <div className="eline-nav-head shrink-0 border-b px-4 py-5">{marca}</div>
        {enlaces}
        {salir}
      </aside>

      <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden print:block print:overflow-visible"><NombreDocente.Provider value={nombre}>{children}</NombreDocente.Provider></main>
      <nav className="eline-quick-nav xl:hidden print:hidden" aria-label="Acceso rápido">
        {[[0, 'Inicio'], [1, 'Asistencia'], [3, 'Notas'], [6, 'Boletines']].map(([i, corto]) => enlace(menuItems[Number(i)], String(corto)))}
        <button type="button" className="eline-nav-link" onClick={abrirMenu} aria-controls="menu-docente-movil" aria-expanded={menuAbierto}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          <span>Más</span>
        </button>
      </nav>
    </div>
  )
}
