export const PERIODOS_INFORMES = ['P1', 'P2', 'P3', 'P4'] as const
export type PeriodoInforme = typeof PERIODOS_INFORMES[number]

export const GRADOS_AVANCE = ['1ro', '2do'] as const
export const admiteInformeAvance = (grado: string | null | undefined) =>
  GRADOS_AVANCE.some(candidato => candidato === grado)

export const GRADOS_INFORMES = ['3ro', '4to', '5to', '6to'] as const

export const admiteInformesPortada = (grado: string | null | undefined) =>
  GRADOS_INFORMES.some(candidato => candidato === grado)

export const periodoDeInformes = (valor: string | null | undefined): PeriodoInforme =>
  PERIODOS_INFORMES.find(periodo => periodo === valor) ?? 'P1'

export function paramsDeInformes(seccionId: string, periodo: PeriodoInforme) {
  const params = new URLSearchParams({ periodo })
  if (seccionId) params.set('seccion_id', seccionId)
  return params
}

export const periodoParaGuardarInforme = (tipo: string, periodo: PeriodoInforme): PeriodoInforme =>
  tipo === 'condicion_final' ? 'P4' : periodo

export function paramsDeAvance(seccionId: string, periodo: PeriodoInforme) {
  const params = paramsDeInformes(seccionId, periodo)
  params.set('modo', 'avance')
  return params
}
