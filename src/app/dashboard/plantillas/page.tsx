'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { leerListaParaMatriz, matrizAsistencia, matrizEstudiantes, matrizNotas, nombreLibroNotas } from '../../../lib/matriz-excel'
import DescargarMatriz from '../descargar-matriz'
import { supabase } from '../../../lib/supabase'
import { anoEscolarCerrado } from '../../../lib/ano-escolar'
import { useSeccionCurricular } from '../use-seccion-curricular'

const card = 'flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5'
const boton = 'inline-flex min-h-11 items-center justify-center rounded-lg bg-blue-700 px-4 py-2 text-center text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700'
const campo = 'min-h-11 min-w-0 w-full rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100'
const resumen = 'mt-1 text-sm leading-6 text-slate-600'
const mesActual = () => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Santo_Domingo', year: 'numeric', month: '2-digit',
}).format(new Date())

export default function Plantillas() {
  const { secciones, seccion, asignaturas, cargando, errorSecciones, errorCatalogo, reintentar, elegirSeccion } =
    useSeccionCurricular('/dashboard/plantillas')
  const [mes, setMes] = useState(mesActual)
  const [periodo, setPeriodo] = useState('P1')
  const notas = !!asignaturas.length
  const seccionId = seccion?.id
  const listaVigente = async (id: string) => {
    const { data: { session }, error } = await supabase.auth.getSession()
    if (error || !session) throw new Error('Sesión no disponible.')
    return leerListaParaMatriz(supabase, id, session.user.id)
  }
  const [lista, setLista] = useState<{ seccion: string; intento: number; alumnos?: Awaited<ReturnType<typeof leerListaParaMatriz>> } | null>(null)
  const [intentoLista, setIntentoLista] = useState(0)
  useEffect(() => {
    let vigente = true
    if (!seccionId) return
    const cargar = async () => {
      try {
        const alumnos = await listaVigente(seccionId)
        if (vigente) setLista({ seccion: seccionId, intento: intentoLista, alumnos })
      } catch {
        if (vigente) setLista({ seccion: seccionId, intento: intentoLista })
      }
    }
    void cargar()
    return () => { vigente = false }
  }, [seccionId, intentoLista])
  const actual = lista?.seccion === seccionId && lista?.intento === intentoLista ? lista : null
  const alumnos = actual?.alumnos
  const errorLista = actual && !alumnos ? 'No se pudo cargar la lista de estudiantes para las plantillas.' : ''
  const asistencia = alumnos && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) ? matrizAsistencia(mes, seccionId, alumnos) : null
  const listaNotas = !cargando && !errorCatalogo && !errorSecciones && seccion

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 md:p-8">
      <header>
        <p className="text-sm font-semibold text-blue-800">Recursos del docente</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">Plantillas Excel</h1>
        <p className={resumen}>Descarga las matrices Excel de tu sección con la lista de estudiantes incluida. No cambies sus nombres ni números de lista.</p>
      </header>

      <section className="rounded-xl border border-slate-200 bg-white p-4" aria-label="Sección para la plantilla de notas">
        {cargando ? <p role="status" className={resumen}>Cargando tus secciones…</p> : errorSecciones ? <>
          <p role="alert" className="text-sm font-semibold text-rose-900">No se pudieron cargar tus secciones.</p>
          <button type="button" onClick={reintentar} className={'mt-3 ' + boton}>Reintentar</button>
        </> : secciones.length ? <>
          <label htmlFor="plantillas-seccion" className="mb-1 block text-sm font-semibold text-slate-900">Sección para las plantillas</label>
          <select id="plantillas-seccion" className={campo + ' max-w-sm'} value={seccion?.id ?? ''} onChange={e => elegirSeccion(e.target.value)}>
            {secciones.map(sec => <option key={sec.id} value={sec.id}>
              {[sec.grado + ' ' + sec.identificador, sec.tanda, sec.ano_escolar, anoEscolarCerrado(sec.ano_escolar) && 'Año cerrado'].filter(Boolean).join(' · ')}
            </option>)}
          </select>
        </> : <p className="text-sm text-slate-700">
          Para generar una plantilla de notas, <Link href="/dashboard/secciones" className="font-semibold text-blue-800 underline">crea tu primera sección</Link>.
        </p>}
      </section>

      {errorLista && <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-rose-900">
        <p>{errorLista}</p><button type="button" onClick={() => setIntentoLista(v => v + 1)} className={boton}>Reintentar lista</button>
      </div>}
      {seccionId && !alumnos && !errorLista && <p role="status" className={resumen}>Cargando la lista para las plantillas…</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <section className={card}>
          <h2 className="text-lg font-semibold text-slate-950">Calificaciones</h2>
          <p className={resumen}>Un libro por período con una pestaña por asignatura. Completa solo las que necesites.</p>
          {listaNotas && notas ? <p className="my-3 text-sm font-medium text-blue-800">
            {seccion.grado} {seccion.identificador} · {asignaturas.length} {asignaturas.length === 1 ? 'asignatura' : 'asignaturas'}
          </p> : !cargando && <p className="my-3 text-sm text-slate-600">
            {errorSecciones || errorCatalogo ? 'La plantilla por grado no está disponible.' : !seccion ? 'Selecciona una sección para generarla.' : 'No hay asignaturas configuradas para este grado.'}
          </p>}
          {errorCatalogo && !errorSecciones && !cargando && <button type="button" onClick={reintentar} className={boton + ' mt-auto'}>Reintentar asignaturas</button>}
          {listaNotas && notas && alumnos && <>
            <label htmlFor="plantillas-periodo" className="mb-1 block text-sm font-semibold">Período de las notas</label>
            <select id="plantillas-periodo" value={periodo} onChange={e=>setPeriodo(e.target.value)} className={campo + ' mb-3'}>
              {['P1','P2','P3','P4'].map(p=><option key={p}>{p}</option>)}
            </select>
            <DescargarMatriz modelo={async () => matrizNotas(asignaturas,seccion.id,periodo,seccion.grado,await listaVigente(seccion.id),seccion)} nombre={nombreLibroNotas(seccion,periodo)}
              className={boton+' mt-auto'}>Descargar Excel de calificaciones</DescargarMatriz>
          </>}
        </section>

        <section className={card}>
          <h2 className="text-lg font-semibold text-slate-950">Asistencia</h2>
          <p className={resumen}>Una fila por estudiante y una columna por día de lunes a viernes. Usa P, A, E o T. Importa el archivo desde el mismo mes en Asistencia.</p>
          <div className="my-3">
            <label htmlFor="plantillas-mes" className="mb-1 block text-sm font-semibold text-slate-900">Mes de asistencia</label>
            <input id="plantillas-mes" type="month" className={campo} value={mes} onChange={e => setMes(e.target.value)} />
          </div>
          {asistencia && asistencia.columnas.length > 3 && seccionId ? <DescargarMatriz modelo={async () => matrizAsistencia(mes,seccionId,await listaVigente(seccionId))} nombre={'plantilla_asistencia_' + mes} className={boton + ' mt-auto'}>Descargar Excel de asistencia</DescargarMatriz>
            : alumnos && <p role="status" className="text-sm text-slate-600">Elige un mes válido para descargar.</p>}
        </section>

        <section className={card}>
          <h2 className="text-lg font-semibold text-slate-950">Estudiantes</h2>
          <p className={resumen + ' mb-3'}>Agrega estudiantes nuevos con sus datos académicos y de contacto, sin reemplazar expedientes existentes.</p>
          <DescargarMatriz modelo={matrizEstudiantes(seccion?.id)} nombre="plantilla_estudiantes" className={boton + ' mt-auto'}>Descargar Excel de estudiantes</DescargarMatriz>
        </section>
      </div>
    </div>
  )
}
