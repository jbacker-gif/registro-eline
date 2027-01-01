'use client'

import { useContext, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { AvanceInicio } from './avance-inicio'
import { NombreDocente } from './nombre-docente'
import { BarraDocente } from './barra-docente'
import type { PeriodoNota } from '../../lib/notas-seguras'
import { anoEscolarCerrado } from '../../lib/ano-escolar'
import { useSeccionCurricular } from './use-seccion-curricular'
import { AccesoElineIA } from '../../components/acceso-eline-ia'

const accionesPrincipales = [
  { titulo: 'Asistencia', descripcion: 'Pasa lista hoy', ruta: '/dashboard/asistencia' },
  { titulo: 'Digitar notas', descripcion: 'Elige una materia', ruta: '/dashboard/calificaciones' },
  { titulo: 'Boletines', descripcion: 'Prepara e imprime', ruta: '/dashboard/boletines' },
]
const otrasAcciones = [
  { titulo: 'Estudiantes', descripcion: 'Consulta y organiza tu lista', ruta: '/dashboard/estudiantes', color: 'bg-sky-100 text-sky-800', trazo: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-5 8v-1a5 5 0 0 1 10 0v1m2-13a3 3 0 0 1 0 6m1 2a4 4 0 0 1 3 4v1' },
  { titulo: 'Resumen', descripcion: 'Consulta el avance de la sección', ruta: '/dashboard/resumen', color: 'bg-violet-100 text-violet-800', trazo: 'M4 4v16h16M8 15v-3m4 3V9m4 6V6' },
  { titulo: 'Importar notas', descripcion: 'Carga las notas desde Excel', ruta: '/dashboard/calificaciones-masivas', color: 'bg-emerald-100 text-emerald-800', trazo: 'M4 16v4h16v-4M12 15V4m-4 4 4-4 4 4' },
  { titulo: 'Plantillas Excel', descripcion: 'Descarga el formato de tu sección', ruta: '/dashboard/plantillas', color: 'bg-amber-100 text-amber-800', trazo: 'M4 16v4h16v-4M12 4v11m-4-4 4 4 4-4' },
]

const clavePeriodoInicio = 'eline:periodo-inicio'
let periodoEnMemoria: PeriodoNota = 'P1'
function leerPeriodoInicio(): PeriodoNota {
  try {
    const valor = sessionStorage.getItem(clavePeriodoInicio)
    if (valor === 'P1' || valor === 'P2' || valor === 'P3' || valor === 'P4') return valor
  } catch { /* La selección sigue disponible si el almacenamiento está bloqueado. */ }
  return periodoEnMemoria
}
function guardarPeriodoInicio(periodo: PeriodoNota) {
  periodoEnMemoria = periodo
  try { sessionStorage.setItem(clavePeriodoInicio, periodo) } catch { /* Usar memoria de la pestaña. */ }
  window.dispatchEvent(new Event(clavePeriodoInicio))
}
function escucharPeriodoInicio(avisar: () => void) {
  window.addEventListener(clavePeriodoInicio, avisar)
  return () => window.removeEventListener(clavePeriodoInicio, avisar)
}

const titulo = 'text-lg font-semibold text-slate-950'
const foco = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700'
const boton = 'inline-flex min-h-11 min-w-0 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 ' + foco

export default function Dashboard() {
  const { secciones, seccion, asignaturas, cargando, errorSecciones, errorCatalogo, reintentar, elegirSeccion } =
    useSeccionCurricular('/dashboard')
  const periodo = useSyncExternalStore(escucharPeriodoInicio, leerPeriodoInicio, () => null)
  const nombre = useContext(NombreDocente)
  const nombreCorto = nombre.split(/\s+/)[0]
  const anoCerrado = !!seccion && anoEscolarCerrado(seccion.ano_escolar)
  const rutaModulo = (ruta: string, requiereSeccion: boolean) => {
    if (!requiereSeccion || !seccion) return ruta
    const params = new URLSearchParams({ seccion_id: seccion.id })
    if (periodo && (ruta === '/dashboard/boletines' || ruta === '/dashboard/calificaciones')) params.set('periodo', periodo)
    return ruta + '?' + params
  }

  return (
    <>
      <BarraDocente nombre={nombre} secciones={secciones} seccion={seccion} cargando={cargando}
        errorSecciones={errorSecciones} errorCatalogo={errorCatalogo} reintentar={reintentar}
        elegirSeccion={elegirSeccion} rutaModulo={rutaModulo} />
    <div className="eline-home mx-auto max-w-6xl space-y-5 p-4 md:p-8">
      <header className="eline-hero">
        <p className="eline-eyebrow">ELINE · PANEL DOCENTE</p>
        <h1>{anoCerrado ? 'Archivo del año escolar' : nombreCorto ? `¡Hola, ${nombreCorto}!` : 'Tu registro escolar'}</h1>
        <p>{anoCerrado ? 'Consulta tus registros de años anteriores.' : 'Asistencia, notas y boletines de tu aula en un solo lugar.'}</p>
        {anoCerrado && <p className="eline-archivo">Solo lectura</p>}
        {seccion && <div className="eline-hero-actions">
          <Link href={'/dashboard/asistencia?' + new URLSearchParams({ seccion_id: seccion.id })}>{anoCerrado ? 'Consultar asistencia' : 'Pasar lista'}</Link>
          <Link href={rutaModulo('/dashboard/calificaciones', true)}>{anoCerrado ? 'Consultar notas' : 'Digitar notas'}</Link>
        </div>}
      </header>

      <AccesoElineIA />

      {cargando ? <p role="status" className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">Cargando tus secciones…</p> : errorSecciones ? (
        <section className="rounded-xl border border-rose-200 bg-rose-50 p-4">
          <p role="alert" className="text-sm font-semibold text-rose-900">No se pudieron cargar tus secciones.</p>
          <button type="button" onClick={reintentar} className={'mt-3 ' + boton}>Reintentar</button>
        </section>
      ) : !seccion ? (
        <section className="rounded-xl border border-blue-200 bg-blue-50 p-4">
          <h2 className={titulo}>Configura tu primera sección</h2>
          <p className="mt-1 text-sm text-slate-700">La sección activa conecta la asistencia, las notas y los boletines.</p>
          <Link href="/dashboard/secciones" className={'mt-3 ' + boton}>Configurar sección</Link>
        </section>
      ) : <>
        {periodo && <AvanceInicio seccionId={seccion.id} ano={seccion.ano_escolar} asignaturas={asignaturas}
          periodo={periodo} cambiarPeriodo={guardarPeriodoInicio}
          errorCatalogo={errorCatalogo} reintentarCatalogo={reintentar} />}
        <section aria-labelledby="trabajo-diario">
          <h2 id="trabajo-diario" className={titulo}>Trabajo diario</h2>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {accionesPrincipales.map(accion => (
              <Link key={accion.ruta} href={rutaModulo(accion.ruta, true)}
                className={'eline-card-accion ' + foco}>
                <span className="eline-card-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    {accion.titulo === 'Asistencia' ? <path d="M5 6h14v14H5zM8 3v5m8-5v5M5 10h14m-11 5 2 2 5-5" /> :
                      accion.titulo === 'Digitar notas' ? <path d="M6 19h12M8 15l1-4 7-7 3 3-7 7z" /> : <path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6" />}
                  </svg>
                </span>
                <span className="block text-sm font-bold">{accion.titulo}</span>
                <span className="block text-xs text-slate-600 sm:mt-1">{anoCerrado && accion.titulo !== 'Boletines' ? 'Consultar registro' : accion.descripcion}</span>
              </Link>
            ))}
          </div>
        </section>

        <section aria-labelledby="otras-herramientas" className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5">
          <h2 id="otras-herramientas" className={titulo}>Otras herramientas</h2>
          <ul className="mt-3 grid gap-2 md:grid-cols-2">
            {otrasAcciones.map(accion => <li key={accion.ruta} className="min-w-0">
              <Link href={rutaModulo(accion.ruta, true)}
                className={'flex min-h-14 items-center gap-3 rounded-xl border border-slate-200 px-2.5 py-2 hover:border-teal-600 hover:bg-teal-50 sm:px-3 ' + foco}>
                <span aria-hidden="true" className={'flex size-9 shrink-0 items-center justify-center rounded-lg ' + accion.color}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-5"><path d={accion.trazo} /></svg>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-teal-950">{accion.titulo}</span>
                  <span className="block text-xs text-slate-600">{accion.descripcion}</span>
                </span>
                <span aria-hidden="true" className="shrink-0 text-slate-500">›</span>
              </Link>
            </li>)}
          </ul>
        </section>
      </>}
    </div>
    </>
  )
}
