import type { PreferenciasIA } from '../../../lib/eline-ia-simulacion'
import { aplicarEstilo } from '../configuracion-ia/estilo'
import { actividades } from './actividades-locales'
import { analizarCasos, redactar } from './evaluacion-academica'
import type { Datos, Periodo } from './modelo'

// Sin API, almacenamiento de expedientes ni transmisión al proveedor.
// Solo se reutiliza la actividad, nunca el texto de otro alumno.
export async function sugerenciasLocales(datos: Datos, ids: string[], periodo: Periodo, estilo: PreferenciasIA) {
  if (!estilo.activa) throw Error('El asistente está desactivado.')
  const casos = analizarCasos(datos, ids, periodo)
  const base = await redactar(casos)
  const textos = new Map<string, string>()
  for (const [id, a] of casos) {
    const ficha = actividades.find(f => f.grado === a.grado && f.area === a.prioridad.area &&
      f.competencia === a.prioridad.competencia && f.objetivo === a.objetivo)
    const actividad = ficha
      ? ficha.actividad[0].toLocaleLowerCase('es') + ficha.actividad.slice(1).replace(/[.!?]+$/u, '') + '.'
      : base.get(id)?.slice(a.resumen.length + 1).replace(/^(?:Para consolidar lo aprendido|Como siguiente actividad), puede /u, '')
    if (!actividad) throw Error('No se pudo preparar una actividad para el período.')
    textos.set(id, aplicarEstilo(a.resumen + ' Se recomienda ' + actividad, estilo))
  }
  return { textos, reutilizados: new Set(textos.keys()), llamadas: 0 }
}
