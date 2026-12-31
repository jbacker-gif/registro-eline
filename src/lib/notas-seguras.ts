import type { SupabaseClient } from '@supabase/supabase-js'

export type PeriodoNota = 'P1' | 'P2' | 'P3' | 'P4'
export type CeldaNota = {
  estudiante_id: string
  asignatura_id: string
  periodo: PeriodoNota
  competencia: string
}
export type CambioNota = CeldaNota & { nota_esperada: number | null; nueva_nota: number | null }
type NotaGuardada = CeldaNota & { nota: number | string | null }

export const claveNota = ({ estudiante_id, asignatura_id, periodo, competencia }: CeldaNota) =>
  JSON.stringify([estudiante_id, asignatura_id, periodo, competencia])

export function valorNota(valor: string | number | null | undefined) {
  if (valor === null || valor === undefined || String(valor).trim() === '') return null
  const nota = Number(String(valor).replace(',', '.'))
  return Number.isFinite(nota) && nota >= 0 && nota <= 100 ? nota : undefined
}

export async function leerNotasSeguras(client: SupabaseClient, seccionId: string, userId: string, anoEscolar: string, filtros: {
  asignaturas?: string[]; periodo?: PeriodoNota; estudianteId?: string
  compararOrdinariasDe?: string[]
} = {}) {
  const notas = new Map<string, number | null>()
  if (filtros.compararOrdinariasDe && (!filtros.compararOrdinariasDe.length || !filtros.periodo || !filtros.asignaturas?.length)) return notas
  const pagina = 500
  for (let desde = 0; ; desde += pagina) {
    let consulta = client.from('calificaciones').select('estudiante_id,asignatura_id,periodo,competencia,nota')
      .eq('seccion_id', seccionId).eq('user_id', userId).eq('ano_escolar', anoEscolar)
    if (filtros.asignaturas?.length) consulta = consulta.in('asignatura_id', filtros.asignaturas)
    if (filtros.periodo) consulta = consulta.eq('periodo', filtros.periodo)
    if (filtros.estudianteId) consulta = consulta.eq('estudiante_id', filtros.estudianteId)
    if (filtros.compararOrdinariasDe) consulta = consulta.in('estudiante_id', filtros.compararOrdinariasDe).in('competencia', ['C1','C2','C3'])
    const { data, error } = await consulta.order('estudiante_id').order('asignatura_id')
      .order('periodo').order('competencia').range(desde, desde + pagina - 1)
    if (error || !data) throw new Error('No se pudieron cargar las notas vigentes. No se hicieron cambios.')
    for (const fila of data as NotaGuardada[]) {
      const clave = claveNota(fila)
      const nota = valorNota(fila.nota)
      if (notas.has(clave) || nota === undefined) {
        throw new Error('Hay notas duplicadas o con valores no válidos. No se hicieron cambios; contacta a soporte.')
      }
      notas.set(clave, nota)
    }
    if (data.length < pagina) return notas
  }
}

export async function guardarNotasSeguras(client: SupabaseClient, seccionId: string, anoEscolar: string, cambios: CambioNota[]) {
  if (!seccionId || !anoEscolar || cambios.length === 0) throw new Error('Verifica la sección, el año escolar y los cambios.')
  const { data, error } = await client.rpc('eline_guardar_notas', {
    p_seccion_id: seccionId,
    p_ano_escolar: anoEscolar,
    p_cambios: cambios,
  })
  if (error) {
    if (error.code === 'PGRST202' || error.code === '42883') throw new Error('El guardado seguro aún no está habilitado en este entorno. El borrador sigue disponible aquí.')
    if (error.code === 'PT409' || error.code === '40001' || error.code === '23505') throw new Error('Una nota cambió desde que abriste esta pantalla. No se guardó ninguna. Conserva tu borrador y revisa las notas actuales antes de volver a editar.')
    if (error.code === 'EL001') throw new Error('Hay una nota histórica o sin año confirmado en este lote. No se guardó ninguna nota; consulta con soporte.')
    if (error.code === '55000') throw new Error('El año escolar está cerrado. Las notas son de solo lectura.')
    if (error.code === '42501') throw new Error('No se pudieron confirmar tus permisos para guardar estas notas. No se hicieron cambios.')
    throw new Error('No se confirmó el guardado. Conserva tu borrador y verifica las notas antes de reintentar.')
  }
  if (data !== cambios.length) throw new Error('No se confirmó el guardado de todas las notas. Conserva tu borrador y verifica el registro.')
  return data
}
