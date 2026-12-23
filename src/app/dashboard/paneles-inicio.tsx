import Link from 'next/link'
import { esEstado, rangoEscolar, type EstadoAsistencia } from './asistencia/attendance-delta'
import type { EstudianteAvance } from '../../lib/avance-notas'
import type { PeriodoNota } from '../../lib/notas-seguras'
import { supabase } from '../../lib/supabase'

export type AsistenciaInicio = { estado: 'cerrado' | 'no-lectivo' | 'fuera'; } |
  { estado: 'datos'; conteos: Record<EstadoAsistencia | 'N', number>; total: number }

const estadosVisuales = [
  ['P','Presentes','#087f6b'], ['A','Ausentes','#e36b61'], ['T','Tardanzas','#d4991f'],
  ['E','Excusas','#5b78bd'], ['N','Sin registrar','#aebec5'],
] as const
export const hoyInicio = () => new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Santo_Domingo', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date())

export async function leerAsistenciaInicio(seccion: string, docente: string, ano: string, fecha: string,
  cerrada: boolean, activos: EstudianteAvance[]): Promise<AsistenciaInicio> {
  if (cerrada) return { estado: 'cerrado' }
  const rango = rangoEscolar(ano)
  if (!rango || fecha < rango.inicio || fecha > rango.fin) return { estado: 'fuera' }
  if ([0, 6].includes(new Date(fecha + 'T12:00:00Z').getUTCDay())) return { estado: 'no-lectivo' }
  const bloqueo = await supabase.from('dias_bloqueados').select('fecha')
    .eq('seccion_id', seccion).eq('fecha', fecha).limit(1)
  if (bloqueo.error) throw Error('No se pudo verificar el calendario.')
  if (bloqueo.data?.length) return { estado: 'no-lectivo' }
  const ids = new Set(activos.map(e => e.id))
  const marcas = new Map<string, EstadoAsistencia>()
  if (ids.size) for (let offset = 0; ; offset += 500) {
    const r = await supabase.from('asistencia').select('estudiante_id,estado')
      .eq('seccion_id', seccion).eq('user_id', docente).eq('fecha', fecha)
      .order('estudiante_id').range(offset, offset + 499)
    if (r.error || !r.data) throw Error('No se pudo verificar la asistencia.')
    for (const fila of r.data) if (ids.has(fila.estudiante_id)) {
      if (!esEstado(fila.estado) || marcas.has(fila.estudiante_id)) throw Error('Hay marcas duplicadas o no válidas.')
      marcas.set(fila.estudiante_id, fila.estado)
    }
    if (r.data.length < 500) break
  }
  const conteos: Record<EstadoAsistencia | 'N', number> = { P: 0, A: 0, T: 0, E: 0, N: ids.size - marcas.size }
  for (const estado of marcas.values()) conteos[estado] += 1
  return { estado: 'datos', conteos, total: ids.size }
}

export async function leerPendientesInicio(seccion: string, docente: string, ano: string, periodo: PeriodoNota,
  activos: EstudianteAvance[]) {
  const ids = new Set(activos.map(e => e.id))
  const registrados = new Map<string, string>()
  if (ids.size) for (let offset = 0; ; offset += 500) {
    const r = await supabase.from('boletin_observaciones').select('estudiante_id,estado')
      .eq('seccion_id', seccion).eq('user_id', docente).eq('ano_escolar', ano).eq('periodo', periodo)
      .order('estudiante_id').range(offset, offset + 499)
    if (r.error || !r.data) throw Error('No se pudieron verificar los pendientes.')
    for (const fila of r.data) if (ids.has(fila.estudiante_id)) {
      if (registrados.has(fila.estudiante_id)) throw Error('Hay observaciones duplicadas.')
      registrados.set(fila.estudiante_id, fila.estado)
    }
    if (r.data.length < 500) break
  }
  return {
    revisar: [...registrados.values()].filter(estado => estado === 'sugerida' || estado === 'revisada').length,
    sin: ids.size - registrados.size,
  }
}

const panel = 'min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm'
const foco = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700'
export function PanelAsistenciaInicio({ asistencia, error, enlace }: { asistencia?: AsistenciaInicio; error?: boolean; enlace: string }) {
  const d = asistencia?.estado === 'datos' ? asistencia : null
  const porcentaje = d && d.total && d.conteos.N < d.total ? Math.round((d.conteos.P + d.conteos.T) / d.total * 100) : null
  let inicio = 0
  const segmentos = d?.total ? estadosVisuales.flatMap(([key, , color]) => {
    const tramo = d.conteos[key] / d.total * 100
    if (!tramo) return []
    const ascenso = inicio
    inicio += tramo
    return [color + ' ' + ascenso + '% ' + inicio + '%']
  }) : []
  return <section aria-labelledby="inicio-asistencia" className={panel}>
    <div className="p-4 sm:p-5">
      <h2 id="inicio-asistencia" className="text-lg font-bold tracking-tight text-teal-950">Asistencia de hoy</h2>
      {d && d.total > 0 ? <>
        <div className="mt-4 grid grid-cols-[minmax(4.75rem,7rem)_minmax(0,1fr)] items-center gap-3 sm:gap-5">
          <div className="aspect-square rounded-full p-[10%]" style={{ background: segmentos.length ? 'conic-gradient(' + segmentos.join(',') + ')' : '#e4ebe9' }}>
            <div className="flex h-full flex-col items-center justify-center rounded-full bg-white text-center">
              <strong className="text-lg leading-none text-teal-950 sm:text-2xl">{porcentaje == null ? '—' : porcentaje + '%'}</strong>
              <span className="mt-1 text-[11px] text-slate-600">En aula</span>
            </div>
          </div>
          <dl className="min-w-0 space-y-1.5 text-sm text-slate-700">
            {estadosVisuales.filter(([key]) => key !== 'N' || d.conteos.N > 0).map(([key, etiqueta, color]) => <div key={key} className="flex items-center justify-between gap-1">
              <dt className="flex min-w-0 items-center gap-1.5"><span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ background: color }} />{etiqueta}</dt>
              <dd className="font-semibold tabular-nums">{d.conteos[key]}</dd>
            </div>)}
          </dl>
        </div>
        {porcentaje !== null && <p className="mt-3 text-xs text-slate-600">En aula: presentes y tardanzas sobre los estudiantes activos.</p>}
      </> : <p className="mt-3 text-sm text-slate-600" role={error ? 'alert' : 'status'}>{error ? 'No se pudo verificar la asistencia de hoy.' :
        asistencia?.estado === 'cerrado' ? 'Esta sección es de un año escolar cerrado.' :
        asistencia?.estado === 'no-lectivo' ? 'Hoy no hay clases registrables para esta sección.' :
        asistencia?.estado === 'fuera' ? 'Hoy está fuera del calendario de esta sección.' :
        d ? 'No hay estudiantes activos.' : 'Consultando asistencia…'}</p>}
    </div>
    <Link href={enlace} className={'block border-t border-slate-100 p-3 text-center text-sm font-bold text-teal-800 hover:bg-teal-50 ' + foco}>Ver registro <span aria-hidden="true">→</span></Link>
  </section>
}

type Tarea = { titulo: string; detalle: string; href: string; color: string; simbolo: string }
export function PanelPendientesInicio({ tareas, espera, omitidos, periodo }: {
  tareas: Tarea[]; espera: boolean; omitidos: boolean; periodo: PeriodoNota
}) {
  return <section aria-labelledby="inicio-pendientes" className={panel + ' p-4 sm:p-5'}>
    <div className="flex items-baseline justify-between gap-2">
      <h2 id="inicio-pendientes" className="text-lg font-bold tracking-tight text-teal-950">Pendientes <span className="text-xs font-medium text-slate-600">· {periodo}</span></h2>
      {!espera && !omitidos && <span aria-label={tareas.length + ' tipos de pendientes'} className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-slate-700">{tareas.length}</span>}
    </div>
    {!!tareas.length && <ul className="mt-2 divide-y divide-slate-100">
      {tareas.map(tarea => <li key={tarea.titulo}><Link href={tarea.href} className={'flex min-h-14 items-center gap-3 rounded-md py-2 hover:bg-teal-50 ' + foco}>
        <span aria-hidden="true" className={'grid size-9 shrink-0 place-items-center rounded-lg text-lg font-bold ' + tarea.color}>{tarea.simbolo}</span>
        <span className="min-w-0 flex-1"><strong className="block text-sm text-teal-950">{tarea.titulo}</strong><span className="block text-sm text-slate-600">{tarea.detalle}</span></span>
        <span aria-hidden="true" className="text-slate-500">›</span>
      </Link></li>)}
    </ul>}
    {(espera || omitidos || !tareas.length) && <p role={omitidos ? 'alert' : 'status'} className="mt-3 text-sm text-slate-600">
      {omitidos ? 'No se pudieron verificar todos los pendientes del período.' : espera ? 'Consultando pendientes…' : 'No hay pendientes de notas ni observaciones para este período.'}
    </p>}
  </section>
}
