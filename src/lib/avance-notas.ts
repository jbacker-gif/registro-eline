import { canonizarNotasParaInforme, type AsignaturaNotas } from './asignaturas-notas'
import { claveNota, type PeriodoNota } from './notas-seguras'

export type EstudianteAvance = { id: string; estado: string | null }
export const estudianteActivoEnAvance = (estudiante: EstudianteAvance) =>
  estudiante.estado?.trim().toLowerCase() !== 'retirado'

export function resumenAvanceNotas(estudiantes: EstudianteAvance[], asignaturas: AsignaturaNotas[],
  periodo: PeriodoNota, notas: ReadonlyMap<string, number | null>) {
  const activos = new Set(estudiantes.filter(estudianteActivoEnAvance).map(estudiante => estudiante.id))
  const vigentes = new Map([...notas].filter(([clave]) => {
    const [estudiante, , p, competencia] = JSON.parse(clave)
    return activos.has(estudiante) && p === periodo && ['C1', 'C2', 'C3'].includes(competencia)
  }))
  const canonicas = canonizarNotasParaInforme(asignaturas, vigentes)
  const materias = asignaturas.map(materia => ({
    ...materia,
    completas: [...activos].filter(estudiante_id => ['C1', 'C2', 'C3'].every(competencia =>
      typeof canonicas.get(claveNota({ estudiante_id, asignatura_id: materia.id, periodo, competencia })) === 'number'
    )).length,
  }))
  const esperado = activos.size * materias.length
  const completas = materias.reduce((suma, materia) => suma + materia.completas, 0)
  // No mostrar 100% mientras quede aunque sea una combinación incompleta.
  const porcentaje = !esperado ? null : completas === esperado ? 100 : Math.min(99, Math.round(100 * completas / esperado))
  return { estudiantes: activos.size, materias, porcentaje,
    materiasAlDia: materias.filter(materia => activos.size > 0 && materia.completas === activos.size).length }
}
