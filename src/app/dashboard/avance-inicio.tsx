'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { anoEscolarCerrado } from '../../lib/ano-escolar'
import { hoyInicio, leerAsistenciaInicio, leerPendientesInicio, PanelAsistenciaInicio, PanelPendientesInicio, type AsistenciaInicio } from './paneles-inicio'
import { supabase } from '../../lib/supabase'
import { leerNotasSeguras, type PeriodoNota } from '../../lib/notas-seguras'
import { normalizarAsignatura, type AsignaturaNotas } from '../../lib/asignaturas-notas'
import { estudianteActivoEnAvance, resumenAvanceNotas, type EstudianteAvance } from '../../lib/avance-notas'

type Props = {
  seccionId: string
  ano: string | null
  asignaturas: AsignaturaNotas[]
  errorCatalogo: boolean
  reintentarCatalogo: () => void
  periodo: PeriodoNota
  cambiarPeriodo: (periodo: PeriodoNota) => void
}
type Resultado = {
  clave: string
  estudiantes: number | null
  avance: ReturnType<typeof resumenAvanceNotas> | null
  error: 'lista' | 'notas' | null
}
const periodos = ['P1','P2','P3','P4'] as const
const foco = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700'

// La identidad visual depende de la asignatura, no de su posición en la lista.
const iconosMaterias = new Map<string, { color: string; trazo: string }>([
  ['lengua_espanola', { color: 'bg-blue-100 text-blue-800', trazo: 'M12 6v15m0-15C9 4 5 4 3 5v13c3-1 6-1 9 2 3-3 6-3 9-2V5c-2-1-6-1-9 1Z' }],
  ['matematica', { color: 'bg-violet-100 text-violet-800', trazo: 'M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm2 4h8m-8 4h.1m3.9 0h.1m3.9 0h.1M8 14h.1m3.9 0h.1m3.9 0h.1M8 17h.1m3.9 0h.1m3.9 0h.1' }],
  ['ciencias_sociales', { color: 'bg-amber-100 text-amber-800', trazo: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM4 9h4l3 3v3l2 2v4m7-14-4 2-1 3 2 2h3' }],
  ['ciencias_de_la_naturaleza', { color: 'bg-emerald-100 text-emerald-800', trazo: 'M20 4c1 4 1 10-3 13a7 7 0 0 1-10-1c-2-3-1-7 3-9 3-1 7 0 10-3ZM3 21c2-4 5-7 10-9' }],
  ['ingles', { color: 'bg-pink-100 text-pink-800', trazo: 'M3 5h12M9 3v2M5 8c1.5 3 4 5 7 6m1-9c-.5 4-4 8-9 10m9 6 4.5-10 4.5 10m-7.5-3h6' }],
  ['educacion_fisica', { color: 'bg-cyan-100 text-cyan-800', trazo: 'm9 15 6-6M4 14l6 6m4-16 6 6M3 17l4 4m10-18 4 4M4 14l-1 3m7 3-3 1m7-17 3-1m3 7 1-3' }],
  ['educacion_artistica', { color: 'bg-orange-100 text-orange-800', trazo: 'M12 3a9 9 0 0 0 0 18h.5a1.5 1.5 0 0 0 .8-2.8 1.5 1.5 0 0 1 .8-2.7H17a4 4 0 0 0 4-4C21 6.8 17 3 12 3ZM7 11h.1M9.5 7.5h.1m4.8-.2h.1m3 3h.1' }],
  ['formacion_integral_humana_y_religiosa', { color: 'bg-indigo-100 text-indigo-800', trazo: 'M17 16l3-3a5 5 0 0 0-7-7l-5 5 1 1a2 2 0 0 0 3 0l2-2 4 4a2 2 0 0 1 0 2l-4 4a2 2 0 0 1-3 0l-7-7a5 5 0 0 1 7-7l1 1m0 9 3 3m-1-5 3 3' }],
])

function prioridadAsignaturaInicio(nombre: string) {
  switch (normalizarAsignatura(nombre)) {
    case 'lengua_espanola': return 0
    case 'matematica': return 1
    default: return 2
  }
}

function IconoAsignatura({ nombre }: { nombre: string }) {
  const clave = normalizarAsignatura(nombre)
  const icono = iconosMaterias.get(clave === 'frances' ? 'ingles' : clave) ?? {
    color: 'bg-slate-100 text-slate-700',
    trazo: 'M12 6v15m0-15C9 4 5 4 3 5v13c3-1 6-1 9 2 3-3 6-3 9-2V5c-2-1-6-1-9 1Z',
  }
  return <span aria-hidden="true" className={'flex size-9 shrink-0 items-center justify-center rounded-xl ' + icono.color}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" className="size-5">
      <path d={icono.trazo} />
    </svg>
  </span>
}

async function leerEstudiantes(seccionId: string, userId: string): Promise<EstudianteAvance[]> {
  const lista: EstudianteAvance[] = []
  for (let desde = 0; ; desde += 500) {
    const { data, error } = await supabase.from('estudiantes').select('id,estado')
      .eq('seccion_id', seccionId).eq('user_id', userId).order('id').range(desde, desde + 499)
    if (error || !data) throw Error('No se pudo cargar la lista de estudiantes.')
    lista.push(...data)
    if (data.length < 500) return lista
  }
}


async function contarAprobadas(seccionId: string, userId: string, ano: string, periodo: PeriodoNota, activos: EstudianteAvance[]) {
  if (!activos.length) return 0
  const inscritos = new Set(activos.map(e => e.id))
  const aprobadas = new Set<string>()
  for (let desde = 0; ; desde += 500) {
    const { data, error } = await supabase.from('boletin_observaciones').select('estudiante_id')
      .eq('seccion_id', seccionId).eq('user_id', userId).eq('ano_escolar', ano)
      .eq('periodo', periodo).eq('estado', 'aprobada')
      .not('observacion_final', 'is', null).neq('observacion_final', '')
      .order('estudiante_id').range(desde, desde + 499)
    if (error || !data) throw Error('No se pudieron cargar las observaciones.')
    for (const fila of data) if (inscritos.has(fila.estudiante_id)) aprobadas.add(fila.estudiante_id)
    if (data.length < 500) return aprobadas.size
  }
}

export function AvanceInicio({ seccionId, ano, asignaturas, errorCatalogo, reintentarCatalogo, periodo, cambiarPeriodo }: Props) {
  const [intento, setIntento] = useState(0)
  const [dato, setDato] = useState<Resultado | null>(null)
  const [progresoBoletin, setProgresoBoletin] = useState<{ clave: string; aprobadas: number | null; error: boolean } | null>(null)
  const [asistencia, setAsistencia] = useState<{ clave: string; dato?: AsistenciaInicio; error?: boolean }>()
  const [pendientes, setPendientes] = useState<{ clave: string; dato?: Awaited<ReturnType<typeof leerPendientesInicio>>; error?: boolean }>()
  const cerrado = anoEscolarCerrado(ano)
  const hoy = hoyInicio()
  const claveHoy = JSON.stringify([seccionId, ano, hoy, intento, cerrado])
  const clave = JSON.stringify([seccionId, ano, periodo, intento, errorCatalogo, asignaturas.map(m => m.ids)])
  const resultado = dato?.clave === clave ? dato : null
  const estudiantes = resultado?.estudiantes ?? null
  const avance = resultado?.avance ?? null
  const materiasOrdenadas = avance?.materias.slice().sort((a, b) =>
    prioridadAsignaturaInicio(a.nombre) - prioridadAsignaturaInicio(b.nombre)) ?? []
  const observaciones = progresoBoletin?.clave === clave ? progresoBoletin : null

  useEffect(() => {
    let vigente = true
    const mostrar = (estudiantes: number | null, avance: Resultado['avance'], error: Resultado['error']) => {
      if (vigente) setDato({ clave, estudiantes, avance, error })
    }
    async function cargar() {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        if (!session || !vigente) throw Error('No se pudo validar el acceso.')
        const activos = (await leerEstudiantes(seccionId, session.user.id)).filter(estudianteActivoEnAvance)
        if (!vigente) return
        if (ano) {
          void leerAsistenciaInicio(seccionId, session.user.id, ano, hoy, cerrado, activos).then(
            dato => { if (vigente) setAsistencia({ clave: claveHoy, dato }) },
            () => { if (vigente) setAsistencia({ clave: claveHoy, error: true }) },
          )
          if (!cerrado) void leerPendientesInicio(seccionId, session.user.id, ano, periodo, activos).then(
            dato => { if (vigente) setPendientes({ clave, dato }) },
            () => { if (vigente) setPendientes({ clave, error: true }) },
          )
          void contarAprobadas(seccionId, session.user.id, ano, periodo, activos).then(
            aprobadas => { if (vigente) setProgresoBoletin({ clave, aprobadas, error: false }) },
            () => { if (vigente) setProgresoBoletin({ clave, aprobadas: null, error: true }) },
          )
        }
        try {
          if (!ano || errorCatalogo || !asignaturas.length) { mostrar(activos.length, null, null); return }
          const notas = activos.length ? await leerNotasSeguras(supabase, seccionId, session.user.id, ano,
            { periodo, asignaturas: asignaturas.flatMap(m => m.ids) }) : new Map()
          mostrar(activos.length, resumenAvanceNotas(activos, asignaturas, periodo, notas), null)
        } catch {
          mostrar(activos.length, null, 'notas')
        }
      } catch {
        mostrar(null, null, 'lista')
      }
    }
    void cargar()
    return () => { vigente = false }
  }, [clave, claveHoy, seccionId, ano, periodo, asignaturas, errorCatalogo, cerrado, hoy])

  const ficha = 'min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4'
  const urlNotas = (id: string) => '/dashboard/calificaciones?' + new URLSearchParams({
    seccion_id: seccionId, asignatura_id: id, periodo,
  })
  const hoyVisible = asistencia?.clave === claveHoy ? asistencia : undefined
  const pendientesVisibles = pendientes?.clave === clave ? pendientes : undefined
  const tareas = []
  const materiaPendiente = avance?.materias.filter(materia => materia.completas < avance.estudiantes)
    .sort((a, b) => a.completas - b.completas)[0]
  const conPeriodo = new URLSearchParams({ seccion_id: seccionId, periodo })
  const conSeccion = new URLSearchParams({ seccion_id: seccionId })
  if (materiaPendiente && avance) tareas.push({ titulo: 'Completar notas', detalle: materiaPendiente.nombre + ' · ' +
    (avance.estudiantes - materiaPendiente.completas) + ' sin completar', href: urlNotas(materiaPendiente.id),
    color: 'bg-teal-100 text-teal-900', simbolo: '✓' })
  if (pendientesVisibles?.dato?.revisar) tareas.push({ titulo: 'Revisar observaciones',
    detalle: pendientesVisibles.dato.revisar + ' pendientes de aprobación', href: '/dashboard/boletines/revision-ia/?' + conPeriodo,
    color: 'bg-amber-100 text-amber-900', simbolo: '✎' })
  if (pendientesVisibles?.dato?.sin) tareas.push({ titulo: 'Escribir observaciones',
    detalle: pendientesVisibles.dato.sin + ' sin observación registrada', href: '/dashboard/boletines?' + conPeriodo,
    color: 'bg-violet-100 text-violet-900', simbolo: '▤' })
  return <section aria-label="Resumen de la sección" className="space-y-3">
    <div className="grid grid-cols-2 gap-2 min-[380px]:grid-cols-3 sm:gap-3">
      <Link href={'/dashboard/estudiantes?' + new URLSearchParams({ seccion_id: seccionId })}
        className={ficha + ' block hover:border-teal-600 ' + foco}>
        <span aria-hidden="true" className="mb-2 inline-flex size-9 items-center justify-center rounded-xl bg-sky-100 text-sky-800">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5"><circle cx="10" cy="8" r="3" /><path d="M4 19a6 6 0 0 1 12 0m1-13a3 3 0 0 1 0 6m2 3a4 4 0 0 1 2 4" strokeLinecap="round" /></svg>
        </span>
        <strong className="block text-2xl font-bold text-teal-950">{estudiantes ?? '—'}</strong>
        <span className="block text-sm font-medium text-slate-700">Estudiantes activos</span>
      </Link>
      <div className={ficha}>
        <span aria-hidden="true" className="mb-2 inline-flex size-9 items-center justify-center rounded-xl bg-violet-100 text-violet-800">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5"><path d="M4 4v16h16M8 15v-2m4 2V9m4 6V6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
        <strong className="block text-2xl font-bold text-teal-950">{avance?.porcentaje != null ? avance.porcentaje + '%' : '—'}</strong>
        <span className="block text-sm font-medium text-slate-700">Notas completas · {periodo}</span>
      </div>

      <div className="col-span-2 min-w-0 min-[380px]:col-span-1">
        <Link href={'/dashboard/boletines?' + new URLSearchParams({ seccion_id: seccionId, periodo })}
          className={ficha + ' block h-full hover:border-teal-600 ' + foco}>
          <span aria-hidden="true" className="mb-2 inline-flex size-9 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5"><path d="M6 3h8l4 4v14H6zM14 3v5h4m-9 7 2 2 4-4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
          <strong className="block text-2xl font-bold tabular-nums text-teal-950">{observaciones?.aprobadas != null && estudiantes != null && estudiantes > 0
            ? <>{observaciones.aprobadas}<span className="text-sm font-semibold text-slate-600">/{estudiantes}</span></> : '—'}</strong>
          <span className="block break-words text-xs font-medium text-slate-700 sm:text-sm">Observaciones aprobadas · {periodo}</span>
          {observaciones?.error && <span className="block text-xs text-rose-800">No se pudo verificar</span>}
        </Link>
      </div>
    </div>
    <section aria-labelledby="asignaturas-titulo" className={ficha}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 id="asignaturas-titulo" className="text-lg font-bold tracking-tight text-teal-950">Mis asignaturas</h2>
          {avance && <p className="text-sm text-slate-600">{avance.materiasAlDia} de {avance.materias.length} con todas las notas</p>}
        </div>
        <select aria-label="Período de las notas" value={periodo}
          onChange={e => cambiarPeriodo(e.target.value as PeriodoNota)}
          className={'min-h-11 rounded-lg border border-slate-300 bg-white px-2 text-sm font-semibold text-teal-950 sm:px-3 ' + foco}>
          {periodos.map((p, i) => <option key={p} value={p}>{i + 1}.º período</option>)}
        </select>
      </div>
      {(errorCatalogo || resultado?.error) ? <div className="mt-3">
        <p role="alert" className="text-sm text-rose-900">{errorCatalogo ? 'No se pudieron cargar las asignaturas.' :
          resultado?.error === 'lista' ? 'No se pudo cargar la lista de estudiantes.' : 'No se pudo verificar el avance de notas.'}</p>
        <button type="button" onClick={errorCatalogo ? reintentarCatalogo : () => setIntento(n => n + 1)}
          className={'mt-2 min-h-11 rounded-lg border border-slate-300 px-3 text-sm ' + foco}>Reintentar</button>
      </div> : !resultado ? <p role="status" className="mt-3 text-sm text-slate-600">Cargando el avance de {periodo}…</p> :
        !asignaturas.length ? <p className="mt-3 text-sm text-slate-600">No hay asignaturas configuradas para este grado.</p> :
        !ano ? <p className="mt-3 text-sm text-slate-600">No se pudo confirmar el año escolar de esta sección.</p> :
        !avance?.estudiantes ? <p className="mt-3 text-sm text-slate-600">Esta sección no tiene estudiantes activos.</p> : <>
          <p className="mt-2 text-xs text-slate-600">Se cuenta un estudiante por materia cuando tiene C1, C2 y C3 del período.</p>
          <ul className="mt-2 divide-y divide-slate-200 border-t border-slate-200">
            {materiasOrdenadas.map(materia => <li key={materia.id}>
              <Link href={urlNotas(materia.id)} className={'flex min-h-14 items-center gap-2 rounded-md py-2 hover:bg-teal-50 sm:gap-3 ' + foco}>
                <IconoAsignatura nombre={materia.nombre} />
                <span className="min-w-0 flex-1 break-words text-sm font-semibold text-teal-950">{materia.nombre}</span>
                <span className={'shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums ' + (materia.completas === avance.estudiantes ? 'text-teal-800' : 'text-slate-700')}>
                  <span className="sr-only">Estudiantes con notas completas: </span>{materia.completas}/{avance.estudiantes}
                </span>
                <span aria-hidden="true" className="shrink-0 text-slate-500">›</span>
              </Link>
            </li>)}
          </ul>
        </>}
      <Link href={'/dashboard/resumen?' + new URLSearchParams({ seccion_id: seccionId, vista: 'resumen-final' })}
        className={'mt-3 block border-t border-slate-100 pt-3 text-center text-sm font-bold text-teal-800 hover:underline ' + foco}>Ver resumen de calificaciones <span aria-hidden="true">→</span></Link>
    </section>
    <div className={'grid items-start gap-3 ' + (cerrado ? '' : 'lg:grid-cols-2')}>
      <PanelAsistenciaInicio asistencia={hoyVisible?.dato} error={hoyVisible?.error || resultado?.error === 'lista' || !ano}
        enlace={'/dashboard/asistencia?' + conSeccion} />
      {!cerrado && <PanelPendientesInicio tareas={tareas} periodo={periodo}
        espera={!resultado || !pendientesVisibles} omitidos={!!(resultado?.error || pendientesVisibles?.error || errorCatalogo || !ano)} />}
    </div>
  </section>
}
