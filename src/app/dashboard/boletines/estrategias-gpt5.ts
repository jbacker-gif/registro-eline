// Contrato experimental. No lo importa ninguna pantalla conectada a Supabase.
// ELINE calcula el resumen; GPT-5 solo sugiere una actividad futura.
import { dimensiones, type Analisis } from './evaluacion-academica'
import { formatoPeriodoValido } from '../../../lib/revision-boletines'

export type SolicitudGPT5 = Readonly<{
  id: string
  grado: Analisis['grado']
  area: string
  competencia: string
  dimension: string
  objetivo: Analisis['objetivo']
}>

export const MODELO_GPT5 = 'openai/gpt-5'
export const INSTRUCCIONES_GPT5 = [
  'Eres asesor pedagógico de primaria de República Dominicana.',
  'Para cada solicitud, propone UNA actividad concreta, aplicable en el aula y adecuada al grado, área, competencia y objetivo.',
  'Redacta en español natural, inicia con un verbo en infinitivo, máximo 155 caracteres por actividad.',
  'No describas al estudiante, ni inventes notas, habilidades demostradas, dificultades específicas, conductas, diagnósticos, comparaciones o períodos.',
  'No recibes calificaciones ni datos del estudiante. No incluyas cifras, códigos de competencias, nombres ni información de evaluación.',
  'Devuelve exclusivamente un objeto JSON con la propiedad estrategias, una lista de objetos con exactamente id y actividad. Copia cada id literalmente, sin repetir ni omitir ninguno.',
].join(' ')

export function prepararSolicitudGPT5(casos: ReadonlyMap<string, Analisis>) {
  if (casos.size > 6) throw new Error('El lote experimental admite hasta seis casos.')
  const locales = new Map<string, { clave: string; resumen: string }>()
  const solicitudes: SolicitudGPT5[] = []
  for (const [clave, a] of casos) {
    const id = crypto.randomUUID()
    if (locales.has(id)) throw new Error('Identificador repetido.')
    locales.set(id, { clave, resumen:a.resumen })
    solicitudes.push(Object.freeze({
      id, grado:a.grado, area:a.prioridad.area, competencia:a.prioridad.competencia,
      dimension:dimensiones[a.prioridad.competencia], objetivo:a.objetivo,
    }))
  }
  return { solicitudes:Object.freeze(solicitudes), locales }
}

// Filtro estructural estricto. No equivale a una garantía de exactitud
// pedagógica: el contenido requiere revisión explícita del docente.
export function validarEstrategiasGPT5(
  respuesta: unknown, locales: ReadonlyMap<string, { clave:string; resumen:string }>,
) {
  const fallo = () => new Error('Respuesta GPT-5 rechazada; no se guardaron borradores.')
  if (typeof respuesta !== 'object' || respuesta === null || Array.isArray(respuesta)
    || Object.keys(respuesta).join(',') !== 'estrategias') throw fallo()
  const lista = (respuesta as { estrategias:unknown }).estrategias
  if (!Array.isArray(lista) || lista.length !== locales.size) throw fallo()
  const salida = new Map<string, { actividad:string; texto:string }>()
  const pendientes = new Map(locales)
  for (const item of lista) {
    if (!item || typeof item !== 'object' || Array.isArray(item)
      || Object.keys(item).sort().join(',') !== 'actividad,id'
      || typeof item.id !== 'string' || typeof item.actividad !== 'string') throw fallo()
    const local = pendientes.get(item.id)
    const actividad = item.actividad.trim()
    if (!local || !actividad || actividad.length > 155 || /[\d\r\n<>]/u.test(actividad)
      || !/^[\p{L}]+(?:ar|er|ir)\b/iu.test(actividad)
      || /\b(?:notas?|calificaciones?|per[ií]odos?|diagn[oó]stic\w*|conducta|mejor[oó]|empeor[oó]|demostr[oó]|presenta|obtuvo|carece|fracasa|alumno|estudiante|siempre|nunca)\b/iu.test(actividad)) throw fallo()
    const texto = local.resumen + ' Se recomienda ' + actividad[0].toLocaleLowerCase('es') + actividad.slice(1).replace(/[.!?]+$/u,'') + '.'
    if (texto.length > 620 || !formatoPeriodoValido(texto)) throw fallo()
    salida.set(local.clave, { actividad, texto })
    pendientes.delete(item.id)
  }
  if (pendientes.size !== 0) throw fallo()
  return salida
}
