import { supabase } from './supabase'

type Destino = { tipo: 'seccion'; id: string } | { tipo: 'estudiante'; id: string; seccion: string }

const motivos: Record<string, string> = {
  notas: 'Hay calificaciones registradas.',
  asistencia: 'Hay asistencia o días bloqueados.',
  matricula: 'La sección tiene estudiantes. Revisa también la lista de retirados.',
  responsable: 'La ficha tiene un responsable vinculado.',
  ficha: 'Hay un retiro, un resultado final o una observación en la ficha.',
  boletines: 'Hay observaciones o informes registrados.',
  equipo: 'Hay registros vinculados a Lista compartida.',
  historial: 'Hay otros registros vinculados.',
  cerrado: 'El año escolar está cerrado y es de solo lectura.',
  cambio: 'La información cambió o ya no está disponible. Actualiza la lista.',
  no_disponible: 'No se pudo verificar el guardado seguro. Actualiza la página.',
}

export async function bajaSegura(destino: Destino, ano?: string | null): Promise<string | null> {
  const alumno = destino.tipo === 'estudiante'
  const sinConfirmar = 'No se confirmó la eliminación. Actualiza la lista antes de volver a intentarlo.'
  if (!ano) return 'No se identificó el año escolar. Actualiza la lista.'
  try {
    const { data, error } = await supabase.rpc('eline_baja_v1', {
      p_tipo: destino.tipo,
      p_seccion: alumno ? destino.seccion : destino.id,
      p_ano: ano,
      p_estudiante: alumno ? destino.id : null,
    })
    if (error || typeof data !== 'string') return sinConfirmar
    if (data === 'eliminado:' + destino.id) return null
    if (!Object.hasOwn(motivos, data)) return sinConfirmar
    const consejo = alumno && ['notas','asistencia','boletines','responsable','equipo','historial'].includes(data)
      ? ' Si salió del curso, usa Retirar para conservar su historial.' : ''
    return 'No se eliminó. ' + motivos[data] + consejo
  } catch {
    return sinConfirmar
  }
}
