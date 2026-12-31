import type { PeriodoBoletin } from './modos-boletin'

type Competencia = 'C1' | 'C2' | 'C3'
type Fila = { id: string; nombre: string; notas: Record<Competencia, Record<PeriodoBoletin, number | null>> }
export type Falta = { materia: string; area: string; periodo: PeriodoBoletin; competencia: Competencia }

export function listarFaltas(filas: Fila[], periodos: readonly PeriodoBoletin[]) {
  const faltas: Falta[] = []
  for (const fila of filas) for (const periodo of periodos) for (const competencia of ['C1', 'C2', 'C3'] as const) {
    if (!Number.isFinite(fila.notas[competencia][periodo])) {
      faltas.push({ materia: fila.id, area: fila.nombre, periodo, competencia })
    }
  }
  return faltas
}

export const notasCompletasParaObservacion = (filas: Fila[], periodo: PeriodoBoletin) =>
  filas.length > 0 && listarFaltas(filas, [periodo]).length === 0

export function separarLoteObservaciones(ids: string[], existentes: string[], incompletos: string[]) {
  const guardados = new Set(existentes)
  const faltantes = new Set(incompletos)
  return {
    nuevos: ids.filter(id => !guardados.has(id) && !faltantes.has(id)),
    guardados: ids.filter(id => guardados.has(id)),
    incompletos: ids.filter(id => !guardados.has(id) && faltantes.has(id)),
  }
}

export type Estado = { id: string; faltas: Falta[]; faltaAprobar: boolean; faltaPortada?: boolean; largos: string[] }
export const listo = (e: Estado) => !e.faltas.length && !e.faltaAprobar && !e.faltaPortada && !e.largos.length
export type Alcance = 'todos' | 'listos' | 'restantes' | 'individual' | 'traslado'

/** La búsqueda de pantalla nunca determina el contenido de un lote. */
export function seleccionarLote<T extends Estado>(filas: T[], alcance: Alcance, ids: string[] = []) {
  if (!filas.length || new Set(filas.map(f => f.id)).size !== filas.length) throw new Error('Verifica la lista de la sección.')
  if (alcance === 'individual' && ids.length !== 1) throw new Error('Selecciona un estudiante.')
  const ambito = alcance === 'restantes' || alcance === 'individual' ? filas.filter(f => ids.includes(f.id)) : filas
  if (ambito !== filas && (!ids.length || ambito.length !== ids.length)) throw new Error('La lista cambió. Revisa de nuevo los estudiantes.')
  const parcial = alcance === 'listos' || alcance === 'restantes'
  const incluidos = parcial ? ambito.filter(listo) : ambito
  const excluidos = parcial ? ambito.filter(f => !listo(f)) : []
  if (!incluidos.length) throw new Error('Todavía no hay boletines listos en esta selección.')
  if (alcance !== 'traslado' && incluidos.some(f => f.faltaPortada)) throw new Error('Aprueba el texto de portada antes de preparar esta selección anual.')
  if (alcance !== 'traslado' && incluidos.some(f => f.faltas.length)) throw new Error('Completa las notas antes de preparar esta selección.')
  return { incluidos, excluidos }
}

export function mismaSeleccion(previa: string[], nueva: string[]) {
  return previa.length === nueva.length && previa.every((id,i) => id === nueva[i])
}

export function formatoPeriodoValido(texto: string) {
  return texto.trim().length <= 620 && texto.trim().split(/\r?\n/).length <= 8
}
