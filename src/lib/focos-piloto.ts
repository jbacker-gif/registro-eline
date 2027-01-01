import type { Foco } from '../app/dashboard/boletines/biblioteca-estrategias'
import { obtenerAsignaturasBoletin, competencias } from '../app/dashboard/boletines/modelo'
import { gradosBoletin } from './modos-boletin'

const objetivos = ['practicar', 'consolidar', 'revisar'] as const

// Identificador de una categoría curricular, no de una persona.
export function codigoFoco(f: Foco) {
  return [gradosBoletin.indexOf(f.grado) + 1, obtenerAsignaturasBoletin(f.grado).findIndex(a => a.nombre === f.area),
    competencias.indexOf(f.competencia) + 1, objetivos.indexOf(f.objetivo)].join(':')
}

export function focoCatalogo(codigo: string): Foco {
  if (typeof codigo !== 'string' || !/^[1-6]:[0-7]:[1-3]:[0-2]$/.test(codigo)) throw Error('Categoría incorrecta')
  const [g,a,c,o] = codigo.split(':').map(Number)
  const grado = gradosBoletin[g-1]
  const area = obtenerAsignaturasBoletin(grado)[a]?.nombre
  if (!area) throw Error('Área no disponible')
  return {grado, area, competencia:competencias[c-1], objetivo:objetivos[o]}
}
