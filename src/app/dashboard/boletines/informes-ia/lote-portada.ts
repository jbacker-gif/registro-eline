import { listarFaltas } from '../../../../lib/revision-boletines'
import { competencias, periodos, type FilaBoletin } from '../modelo'

type Registro = { estudiante_id: string; tipo: string; periodo: string; estado: string; observacion_final: string | null }
type Fuente = { id: string; filas: FilaBoletin[] }

/** Solo prepara texto editable en memoria; no genera una aprobación ni una decisión académica. */
export function borradoresAnualesPortada(
  fuente: Fuente[], informes: Registro[], tipo: 'informe_avance' | 'observacion_general', editando: ReadonlySet<string>,
) {
  const existentes = new Set(informes.filter(i => i.tipo === tipo &&
    (i.periodo === 'P4' || (i.estado === 'aprobada' && i.observacion_final?.trim())))
    .map(i => i.estudiante_id))
  const borradores: Record<string, string> = {}
  let omitidos = 0, incompletos = 0
  for (const { id, filas } of fuente) {
    if (existentes.has(id) || editando.has(id)) { omitidos++; continue }
    if (!filas.length || listarFaltas(filas, periodos).length) { incompletos++; continue }
    const areas = filas.map(f => ({
      nombre: f.nombre,
      total: periodos.reduce((acum, p) =>
        acum + competencias.reduce((suma, c) => suma + (f.notas[c][p] ?? 0), 0), 0),
    })).sort((a, b) => b.total - a.total)
    const mayor = areas[0], menor = areas[areas.length - 1]
    borradores['manual-' + id] = mayor.total > menor.total
      ? 'En las evaluaciones de P1 a P4, ' + mayor.nombre + ' registró el mayor promedio de las áreas evaluadas. ' +
        'Se sugiere acompañar el aprendizaje en ' + menor.nombre + ' con actividades guiadas y revisar el avance después de practicarlas.'
      : 'Las áreas evaluadas presentan resultados similares en el conjunto de P1 a P4. Se recomienda dar seguimiento a las competencias trabajadas y ajustar los apoyos con base en las evidencias de aula.'
  }
  return { borradores, omitidos, incompletos }
}
