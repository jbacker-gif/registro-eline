'use client'

import { useState } from 'react'
import Link from 'next/link'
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
    <div className="mx-auto max-w-6xl space-y-5 p-4 md:p-8">
      <header>
        <p className="text-sm font-semibold text-blue-800">Panel docente</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">Registro escolar</h1>
        {seccion && <p aria-live="polite" className="mt-1 text-sm text-slate-700">
          <span className="font-semibold">Sección {seccion.grado} {seccion.identificador}</span>
          {[seccion.tanda, seccion.ano_escolar].filter(Boolean).map(dato => <span key={dato}> · {dato}</span>)}
          {anoCerrado && <span className="ml-2 inline-block rounded bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-900">Año cerrado · Solo lectura</span>}
        </p>}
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
                className={'flex min-h-12 min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-0.5 rounded-lg border border-blue-200 bg-white px-3 py-2.5 text-blue-900 hover:bg-blue-50 sm:block sm:px-4 sm:py-3 ' + foco}>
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
