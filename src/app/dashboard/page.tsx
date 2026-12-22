'use client'

import { useContext, useRef, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { NombreDocente } from './nombre-docente'
import { menuItems } from './navegacion-docente'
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
  const dialogo = useRef<HTMLDialogElement>(null)
  const [panel, setPanel] = useState<'seccion' | 'buscar' | 'avisos'>('seccion')
  const [busquedaGlobal, setBusquedaGlobal] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const terminos = normalizarBusqueda(busqueda).trim().split(/\s+/).filter(Boolean)
  const coincidencias = secciones.filter(sec => {
    const texto = normalizarBusqueda([sec.grado, sec.identificador, sec.tanda, sec.ano_escolar].join(' '))
    return terminos.every(termino => texto.includes(termino))
  })
  const vigentes = coincidencias.filter(sec => !anoEscolarCerrado(sec.ano_escolar))
  const historicas = coincidencias.filter(sec => anoEscolarCerrado(sec.ano_escolar))
  const anoCerrado = !!seccion && anoEscolarCerrado(seccion.ano_escolar)


  const iniciales = nombre.split(/\s+/).slice(0, 2).map(parte => parte[0] || '').join('').toUpperCase()
  const terminosGlobales = normalizarBusqueda(busquedaGlobal).trim().split(/\s+/).filter(Boolean)
  const resultados = menuItems.filter(item => (!item.requiereSeccion || seccion) &&
    terminosGlobales.every(termino => normalizarBusqueda(item.label).includes(termino)))
  const coincidenciasGlobales = terminosGlobales.length ? secciones.filter(sec => {
    const texto = normalizarBusqueda([sec.grado, sec.identificador, sec.nivel, sec.tanda, sec.ano_escolar].join(' '))
    return terminosGlobales.every(termino => texto.includes(termino))
  }) : []
  const avisos = cargando ? [] : [
    ...(errorSecciones ? ['No se pudieron cargar tus secciones.'] : []),
    ...(!errorSecciones && !seccion ? ['Configura tu primera sección para empezar.'] : []),
    ...(seccion && errorCatalogo ? ['No se pudieron cargar las asignaturas de esta sección.'] : []),
  ]
  const abrirPanel = (opcion: typeof panel) => {
    setPanel(opcion)
    setBusqueda('')
    setBusquedaGlobal('')
    dialogo.current?.showModal()
  }
  const cerrarPanel = () => dialogo.current?.close()
  const seleccionarSeccion = (id: string) => { elegirSeccion(id); cerrarPanel() }
  const rutaModulo = (ruta: string, requiereSeccion: boolean) =>
    requiereSeccion && seccion ? ruta + '?' + new URLSearchParams({ seccion_id: seccion.id }) : ruta
  const control = 'relative inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-teal-950 hover:bg-teal-50 ' + foco

  const botonesSecciones = (lista: SeccionCurricular[]) => (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {lista.map(sec => (
        <button key={sec.id} type="button" aria-pressed={sec.id === seccion?.id} onClick={() => seleccionarSeccion(sec.id)}
          className={'min-h-11 min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-left text-slate-900 hover:border-blue-500 aria-pressed:border-blue-700 aria-pressed:bg-blue-50 ' + foco}>
          <span className="text-sm font-semibold">{sec.grado} {sec.identificador}</span>
          {sec.id === seccion?.id && <span className="ml-2 text-xs font-semibold text-blue-800">Seleccionada</span>}
          <span className="mt-0.5 block text-xs text-slate-600">{[sec.tanda, sec.ano_escolar].filter(Boolean).join(' · ')}</span>
        </button>
      ))}
    </div>
  )

  return (
    <>
    <div className="sticky top-0 z-20 border-b border-slate-200 bg-white print:hidden">
      <div className="mx-auto flex min-h-16 max-w-6xl items-center gap-1 px-2 sm:gap-2 sm:px-4 md:px-8">
        <Image src="/eline-panel/eline.webp" alt="ELINE" width={32} height={32} className="size-8 shrink-0 object-contain xl:hidden" />
        <button type="button" onClick={() => abrirPanel('seccion')} aria-label={seccion ? 'Cambiar sección: ' + seccion.grado + ' ' + seccion.identificador : 'Elegir sección'}
          aria-haspopup="dialog" className={'flex min-h-11 min-w-0 flex-1 items-center gap-1 rounded-lg px-1.5 text-left text-teal-950 hover:bg-teal-50 sm:px-3 ' + foco}>
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold sm:text-base">{seccion ? [seccion.grado, seccion.identificador, seccion.nivel && 'de ' + seccion.nivel.toLowerCase()].filter(Boolean).join(' ') : cargando ? 'Cargando secciones…' : 'Elegir sección'}</span>
            {seccion && <span className="block truncate text-xs text-slate-600" title={[seccion.tanda, seccion.ano_escolar, anoCerrado && 'Solo lectura'].filter(Boolean).join(' · ')}>{[seccion.tanda, seccion.ano_escolar, anoCerrado && 'Solo lectura'].filter(Boolean).join(' · ')}</span>}
          </span>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4 shrink-0"><path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <button type="button" onClick={() => abrirPanel('buscar')} aria-label="Buscar en ELINE" title="Buscar en ELINE" aria-haspopup="dialog" className={control}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-6"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" strokeLinecap="round" /></svg>
        </button>
        <button type="button" onClick={() => abrirPanel('avisos')} aria-label={avisos.length ? 'Notificaciones, ' + avisos.length + ' avisos' : 'Notificaciones'} title="Notificaciones" aria-haspopup="dialog" className={control}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-6"><path d="M18 8a6 6 0 0 0-12 0c0 6-3 7-3 9h18c0-2-3-3-3-9m-8 12a2 2 0 0 0 4 0" strokeLinecap="round" strokeLinejoin="round" /></svg>
          {avisos.length > 0 && <span aria-hidden="true" className="absolute top-2 right-2 size-2.5 rounded-full border border-white bg-orange-500" />}
        </button>
        <Link href="/dashboard/perfil" aria-label="Perfil docente" title="Perfil docente" className={control}>
          <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-full bg-teal-100 text-xs font-bold">{iniciales || <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5"><circle cx="12" cy="7.5" r="3.5" /><path d="M5 21a7 7 0 0 1 14 0" strokeLinecap="round" /></svg>}</span>
        </Link>
      </div>
    </div>
    <dialog ref={dialogo} onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); cerrarPanel() } }} aria-labelledby="inicio-panel-titulo" className="fixed inset-0 m-auto max-h-[min(80dvh,40rem)] w-[92vw] max-w-lg overflow-auto rounded-2xl border border-slate-200 bg-white p-4 text-slate-900 shadow-xl backdrop:bg-slate-950/45 print:hidden">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="inicio-panel-titulo" className={titulo}>{panel === 'seccion' ? 'Cambiar sección' : panel === 'buscar' ? 'Buscar en ELINE' : 'Notificaciones'}</h2>
        <button type="button" onClick={cerrarPanel} className={boton}>Cerrar</button>
      </div>
      {panel === 'seccion' ? (
        cargando ? <p role="status">Cargando tus secciones…</p> : errorSecciones ?
          <button type="button" onClick={reintentar} className={boton}>Reintentar carga de secciones</button> : !secciones.length ?
            <Link href="/dashboard/secciones" onClick={cerrarPanel} className={boton}>Configurar sección</Link> : <>
          {secciones.length > 3 && <div className="mb-3">
            <input type="search" aria-label="Buscar sección"
              placeholder="Buscar grado, tanda o año" value={busqueda} onChange={e => setBusqueda(e.target.value)}
              className={'min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm sm:w-64 ' + foco} />
          </div>}
          {botonesSecciones(vigentes)}
          {historicas.length > 0 && <details key={terminos.length ? 'busqueda' : 'lista'} open={terminos.length > 0 || historicas.some(sec => sec.id === seccion?.id)}>
            <summary className={'mt-2 min-h-11 cursor-pointer rounded-md px-1 py-3 text-sm font-semibold text-slate-700 ' + foco}>
              Años anteriores · Solo lectura
            </summary>
            {botonesSecciones(historicas)}
          </details>}
          {coincidencias.length === 0 && <p role="status" className="text-sm text-slate-600">No hay secciones que coincidan con la búsqueda.</p>}

            </>
      ) : panel === 'buscar' ? <>
        <input type="search" aria-label="Buscar módulos o secciones" placeholder="Ej.: asistencia, notas o 5to A"
          value={busquedaGlobal} onChange={e => setBusquedaGlobal(e.target.value)} className={'mb-3 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-base ' + foco} />
        <p className="mb-2 text-sm text-slate-600">Encuentra módulos de ELINE y tus secciones.</p>
        <ul className="grid gap-2">
          {resultados.map(item => <li key={item.ruta}><Link href={rutaModulo(item.ruta, item.requiereSeccion)} onClick={cerrarPanel} className={boton + ' w-full justify-start'}>{item.label}</Link></li>)}
          {coincidenciasGlobales.map(sec => <li key={sec.id}><button type="button" onClick={() => seleccionarSeccion(sec.id)} className={boton + ' w-full justify-start text-left'}>
            {[sec.grado, sec.identificador, sec.tanda, sec.ano_escolar].filter(Boolean).join(' · ')}{anoEscolarCerrado(sec.ano_escolar) && ' · Solo lectura'}
          </button></li>)}
        </ul>
        {!resultados.length && !coincidenciasGlobales.length && <p role="status" className="text-sm text-slate-600">No hay coincidencias.</p>}
      </> : cargando ? <p role="status">Cargando avisos…</p> : avisos.length ?
        <ul className="list-disc space-y-2 pl-5 text-sm text-slate-700">{avisos.map(aviso => <li key={aviso}>{aviso}</li>)}</ul> :
        <p className="text-sm text-slate-600">No tienes avisos por ahora.</p>}
    </dialog>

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
    </>
  )
}
