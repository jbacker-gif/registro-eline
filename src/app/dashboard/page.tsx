'use client'

import { useContext, useState } from 'react'
import Link from 'next/link'
import { NombreDocente } from './nombre-docente'
import { anoEscolarCerrado } from '../../lib/ano-escolar'
import { useSeccionCurricular, type SeccionCurricular } from './use-seccion-curricular'

const accionesPrincipales = [
  { titulo: 'Asistencia', descripcion: 'Pasa lista hoy', ruta: '/dashboard/asistencia' },
  { titulo: 'Digitar notas', descripcion: 'Elige una materia', ruta: '/dashboard/calificaciones' },
  { titulo: 'Boletines', descripcion: 'Prepara e imprime', ruta: '/dashboard/boletines' },
]
const otrasAcciones = [
  { titulo: 'Estudiantes', ruta: '/dashboard/estudiantes' },
  { titulo: 'Resumen', ruta: '/dashboard/resumen' },
  { titulo: 'Importar notas (Excel)', ruta: '/dashboard/calificaciones-masivas' },
  { titulo: 'Plantillas Excel', ruta: '/dashboard/plantillas' },
]

const normalizarBusqueda = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const titulo = 'text-lg font-semibold text-slate-950'
const foco = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700'
const boton = 'inline-flex min-h-11 min-w-0 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 ' + foco

export default function Dashboard() {
  const { secciones, seccion, asignaturas, cargando, errorSecciones, errorCatalogo, reintentar, elegirSeccion } =
    useSeccionCurricular('/dashboard')
  const nombre = useContext(NombreDocente)
  const nombreCorto = nombre.split(/\s+/)[0]
  const [busqueda, setBusqueda] = useState('')
  const terminos = normalizarBusqueda(busqueda).trim().split(/\s+/).filter(Boolean)
  const coincidencias = secciones.filter(sec => {
    const texto = normalizarBusqueda([sec.grado, sec.identificador, sec.tanda, sec.ano_escolar].join(' '))
    return terminos.every(termino => texto.includes(termino))
  })
  const vigentes = coincidencias.filter(sec => !anoEscolarCerrado(sec.ano_escolar))
  const historicas = coincidencias.filter(sec => anoEscolarCerrado(sec.ano_escolar))
  const anoCerrado = !!seccion && anoEscolarCerrado(seccion.ano_escolar)

  const botonesSecciones = (lista: SeccionCurricular[]) => (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {lista.map(sec => (
        <button key={sec.id} type="button" aria-pressed={sec.id === seccion?.id} onClick={() => elegirSeccion(sec.id)}
          className={'min-h-11 min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-left text-slate-900 hover:border-blue-500 aria-pressed:border-blue-700 aria-pressed:bg-blue-50 ' + foco}>
          <span className="text-sm font-semibold">{sec.grado} {sec.identificador}</span>
          {sec.id === seccion?.id && <span className="ml-2 text-xs font-semibold text-blue-800">Seleccionada</span>}
          <span className="mt-0.5 block text-xs text-slate-600">{[sec.tanda, sec.ano_escolar].filter(Boolean).join(' · ')}</span>
        </button>
      ))}
    </div>
  )

  return (
    <div className="eline-home mx-auto max-w-6xl space-y-5 p-4 md:p-8">
      <header className="eline-hero">
        <p className="eline-eyebrow">ELINE · PANEL DOCENTE</p>
        <h1>{anoCerrado ? 'Archivo del año escolar' : nombreCorto ? `¡Hola, ${nombreCorto}!` : 'Tu registro escolar'}</h1>
        <p>{anoCerrado ? 'Consulta tus registros de años anteriores.' : 'Asistencia, notas y boletines de tu aula en un solo lugar.'}</p>
        {seccion && <p aria-live="polite" className="eline-contexto">
          <strong>Sección {seccion.grado} {seccion.identificador}</strong>
          {[seccion.tanda, seccion.ano_escolar].filter(Boolean).map(dato => <span key={dato}> · {dato}</span>)}
          {anoCerrado && <span> · Solo lectura</span>}
        </p>}
        {seccion && <div className="eline-hero-actions">
          <Link href={'/dashboard/asistencia?' + new URLSearchParams({ seccion_id: seccion.id })}>{anoCerrado ? 'Consultar asistencia' : 'Pasar lista'}</Link>
          <Link href={'/dashboard/calificaciones?' + new URLSearchParams({ seccion_id: seccion.id })}>{anoCerrado ? 'Consultar notas' : 'Digitar notas'}</Link>
        </div>}
      </header>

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
        <section aria-labelledby="trabajo-diario">
          <h2 id="trabajo-diario" className={titulo}>Trabajo diario</h2>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {accionesPrincipales.map(accion => (
              <Link key={accion.ruta} href={accion.ruta + '?' + new URLSearchParams({ seccion_id: seccion.id })}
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

        <section aria-labelledby="selector-seccion" className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="selector-seccion" className={titulo}>Cambiar sección</h2>
            {secciones.length > 3 && <input type="search" aria-label="Buscar sección"
              placeholder="Buscar grado, tanda o año" value={busqueda} onChange={e => setBusqueda(e.target.value)}
              className={'min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm sm:w-64 ' + foco} />}
          </div>
          {botonesSecciones(vigentes)}
          {historicas.length > 0 && <details key={terminos.length ? 'busqueda' : 'lista'} open={terminos.length > 0 || historicas.some(sec => sec.id === seccion.id)}>
            <summary className={'mt-2 min-h-11 cursor-pointer rounded-md px-1 py-3 text-sm font-semibold text-slate-700 ' + foco}>
              Años anteriores · Solo lectura
            </summary>
            {botonesSecciones(historicas)}
          </details>}
          {coincidencias.length === 0 && <p role="status" className="text-sm text-slate-600">No hay secciones que coincidan con la búsqueda.</p>}
        </section>

        <section aria-labelledby="asignaturas-titulo">
          <h2 id="asignaturas-titulo" className={titulo}>Asignaturas de la sección</h2>
          {errorCatalogo ? <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 p-3">
            <p role="alert" className="text-sm text-rose-900">No se pudieron cargar las asignaturas.</p>
            <button type="button" onClick={reintentar} className={'mt-2 ' + boton}>Reintentar</button>
          </div> : asignaturas.length === 0 ? <p className="mt-1 text-sm text-slate-600">No hay asignaturas configuradas para este grado.</p> :
            <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {asignaturas.map(materia => <li key={materia.id} className="min-w-0">
                <Link href={'/dashboard/calificaciones?' + new URLSearchParams({ seccion_id: seccion.id, asignatura_id: materia.id })}
                  className={boton + ' w-full justify-start text-left'}>{materia.nombre}</Link>
              </li>)}
            </ul>}
        </section>

        <section aria-labelledby="otras-herramientas">
          <h2 id="otras-herramientas" className={titulo}>Otras herramientas</h2>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {otrasAcciones.map(accion => <Link key={accion.ruta}
              href={accion.ruta + '?' + new URLSearchParams({ seccion_id: seccion.id })} className={boton}>{accion.titulo}</Link>)}
          </div>
        </section>
      </>}
    </div>
  )
}
