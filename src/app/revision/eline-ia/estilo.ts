import type { PreferenciasIA } from '../../../lib/eline-ia-simulacion'
import { formatoPeriodoValido } from '../../../lib/revision-boletines'

// Solo para las nuevas sugerencias del ejercicio. Los hechos, la actividad
// validada y los textos guardados no se vuelven a generar ni se envían a IA.
export function aplicarEstilo(texto: string, { tono, extension }: PreferenciasIA) {
  const corte = texto.indexOf(' Se recomienda ')
  if (corte < 0) throw Error('Falta la recomendación del ensayo.')
  const resumen = texto.slice(0, corte)
  const actividad = texto.slice(corte + ' Se recomienda '.length)
  const cercano = tono === 'cercano'
  const introduccion = cercano ? ' Para seguir avanzando, puede ' : ' Se recomienda '
  const seguimiento = cercano
    ? ' Después, puede contar qué le resultó más útil.'
    : ' Se sugiere revisar el avance al terminar la actividad.'
  const resultado = resumen + introduccion + actividad + (extension === 'detallada' ? seguimiento : '')
  if (!formatoPeriodoValido(resultado)) throw Error('El texto no cabe en el boletín.')
  return resultado
}
