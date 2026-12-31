export const periodosBoletin = ['P1', 'P2', 'P3', 'P4'] as const
export type PeriodoBoletin = typeof periodosBoletin[number]
export type ModoBoletin = 'periodo' | 'traslado' | 'anual'
export const gradosBoletin = ['1ro', '2do', '3ro', '4to', '5to', '6to'] as const
export type GradoBoletin = typeof gradosBoletin[number]

export function obtenerGradoBoletin(grado?: string | null): GradoBoletin | null {
  return gradosBoletin.find(g => g === grado?.trim().toLowerCase()) ?? null
}

export function leerAnoBoletin(valor?: string | null) {
  const match = valor?.trim().match(/^(20\d{2})\s*[-–/]\s*(20\d{2})$/)
    ?? valor?.trim().match(/^(\d{2})\s*[-–/]\s*(\d{2})$/)
  if (!match) return null
  const inicio = Number(match[1].length === 2 ? '20' + match[1] : match[1])
  const fin = Number(match[2].length === 2 ? '20' + match[2] : match[2])
  return fin === inicio + 1 ? { inicio, fin, texto: inicio + '-' + fin } : null
}

export function fechasPeriodoBoletin(periodo: PeriodoBoletin, inicio: number, fin: number) {
  return {
    P1: [inicio + '-08-01', inicio + '-10-31'],
    P2: [inicio + '-11-01', fin + '-01-31'],
    P3: [fin + '-02-01', fin + '-03-31'],
    P4: [fin + '-04-01', fin + '-06-30'],
  }[periodo]
}

export function claveVistaBoletin(modo: ModoBoletin, seccion: string, ano: string, periodo: PeriodoBoletin, sujeto: string, corte = '', confirmados: readonly PeriodoBoletin[] = []) {
  return JSON.stringify([modo, seccion, ano, modo === 'periodo' ? periodo : null, sujeto,
    modo === 'traslado' ? corte : null, modo === 'traslado' ? [...confirmados].sort() : []])
}

export function faltaNotaBoletin<T extends { nombre: string; notas: Record<'C1' | 'C2' | 'C3', Record<PeriodoBoletin, number | null>> }>(filas: T[], periodos: readonly PeriodoBoletin[]) {
  for (const fila of filas) for (const periodo of periodos) for (const competencia of ['C1', 'C2', 'C3'] as const) {
    if (fila.notas[competencia][periodo] == null || !Number.isFinite(fila.notas[competencia][periodo])) {
      return { area: fila.nombre, periodo, competencia }
    }
  }
  return null
}

export function periodosParaObservaciones(periodosElegidos: PeriodoBoletin[], periodoFijo?: PeriodoBoletin): PeriodoBoletin[] {
  return periodoFijo ? [periodoFijo] : periodosElegidos
}

/** P4 sigue disponible para su observación, pero su impresión es el cierre anual. */
export function esParcialImprimible(periodo: PeriodoBoletin): boolean {
  return periodo !== 'P4'
}

/** Lleva el mismo corte a todas las caras del traslado, sin imprimir períodos futuros. */
export function periodosTrasladoConDatos(ultimo: PeriodoBoletin | null, conDatos: (periodo: PeriodoBoletin) => boolean) {
  if (!ultimo) return []
  const incluidos = periodosBoletin.slice(0, periodosBoletin.indexOf(ultimo) + 1).filter(conDatos)
  return incluidos.length ? incluidos : [ultimo]
}
