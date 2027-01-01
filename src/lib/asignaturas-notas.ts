type FilaCatalogo = { id: string; nombre: string }
type SeccionCurricular = { grado: string; nivel?: string | null }
export type AsignaturaNotas = { id: string; ids: string[]; nombre: string; aliases: string[] }

export const normalizarAsignatura = (valor: string) => valor.normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')

// Los siete campos del boletín de Primaria y el Inglés en 4.º–6.º. No se cambia el boletín.
const areas = [
  ['Lengua Española', 'Lengua Espanola', 'lengua', 'espanol', 'espanola'],
  ['Matemática', 'Matematica', 'matematicas'],
  ['Ciencias Sociales', 'Ciencias Sociales', 'sociales', 'Cs Sociales', 'C. Sociales'],
  ['Ciencias de la Naturaleza', 'Ciencias de la Naturaleza', 'naturales', 'ciencias_naturales', 'Cs Naturales', 'C. Naturales'],
  ['Educación Física', 'Educacion Fisica', 'fisica', 'Edu. Fisica', 'Ed. Fisica'],
  ['Formación Integral, Humana y Religiosa', 'Formacion Integral Humana y Religiosa', 'formacion_humana', 'formacion_integral', 'religion', 'f_i_h_r', 'FIHR', 'Humana y Religiosa'],
  ['Educación Artística', 'Educacion Artistica', 'artistica', 'Edu. Artistica', 'Ed. Artistica'],
  ['Inglés', 'Lenguas Extranjeras (inglés)', 'lenguas_extranjeras', 'lengua_extranjera_ingles', 'idioma_ingles'],
  ['Francés', 'Lenguas Extranjeras - Frances'],
  ['Salida Optativa', 'Salida Optativa', 'optativa'],
] as const

const gradosPrimaria = ['1ro', '2do', '3ro', '4to', '5to', '6to']

export function asignaturasDeSeccion(catalogo: FilaCatalogo[], seccion: SeccionCurricular): AsignaturaNotas[] {
  // Las secciones de Primaria antiguas pueden no tener nivel. No aplicar su
  // malla a un nivel distinto que use los mismos nombres ordinales.
  const primaria = !seccion.nivel || normalizarAsignatura(seccion.nivel) === 'primaria'
  const grado = gradosPrimaria.indexOf(seccion.grado.trim().toLowerCase())
  if (primaria && grado < 0) return []
  const grupos = new Map<string, FilaCatalogo[]>()
  const definiciones = areas.map(([nombre, preferida, ...alternativas]) => ({
    nombre, preferida, aliases: [...new Set([nombre, preferida, ...alternativas].map(normalizarAsignatura))],
  }))
  for (const fila of catalogo) {
    const slug = normalizarAsignatura(fila.nombre)
    const i = definiciones.findIndex(area => area.aliases.includes(slug))
    if (primaria && (i < 0 || i > (grado < 3 ? 6 : 7))) continue
    const clave = i < 0 ? slug : definiciones[i].aliases[0]
    const grupo = grupos.get(clave) ?? []
    if (!grupo.some(item => item.id === fila.id)) grupo.push(fila)
    grupos.set(clave, grupo)
  }

  return [...grupos].map(([clave, filas]) => {
    const area = definiciones.find(item => item.aliases[0] === clave)
    // Usar el nombre histórico del boletín, si existe, para celdas aún sin nota.
    // Las celdas ya existentes conservan su ID real aunque sea de otro alias.
    const ordenadas = filas.slice().sort((a, b) =>
      Number(b.nombre === area?.preferida) - Number(a.nombre === area?.preferida)
      || a.id.localeCompare(b.id))
    return {
      id: ordenadas[0].id,
      ids: ordenadas.map(fila => fila.id),
      nombre: area?.nombre ?? ordenadas[0].nombre,
      aliases: area?.aliases ?? [clave],
    }
  }).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
}

// Preferencia de trabajo del propietario. Los informes oficiales conservan la
// malla completa; esta selección no otorga permisos ni cambia notas guardadas.
export function areasPrimaria(grado: string): string[] {
  const i = gradosPrimaria.indexOf(grado)
  return i < 0 ? [] : areas.slice(0, i < 3 ? 7 : 8).map(area => area[0])
}

export function asignaturasDocente(catalogo: FilaCatalogo[], seccion: SeccionCurricular & { areas_docente?: string[] | null }) {
  const malla = asignaturasDeSeccion(catalogo, seccion)
  const elegidas = seccion.areas_docente
  return elegidas == null ? malla : malla.filter(a => elegidas.includes(a.nombre))
}

export function resolverAsignaturaDeCelda(asignatura: AsignaturaNotas, existe: (id: string) => boolean): string {
  const conNota = asignatura.ids.filter(existe)
  if (conNota.length > 1) {
    throw new Error('Hay notas duplicadas en ' + asignatura.nombre + '. No se cambió ningún dato; contacta a soporte.')
  }
  return conNota[0] ?? asignatura.id
}

export class ConflictoNotaInforme extends Error {
  constructor(nombre: string, periodo: string, competencia: string) {
    super('Hay notas duplicadas en ' + nombre + ' (' + periodo + ' · ' + competencia +
      '). El informe no elegirá una por su cuenta. Consulta con soporte; no se cambió ningún dato.')
  }
}

// Recibe las celdas ya validadas por leerNotasSeguras, dentro de una sola
// sección y año. Solo agrupa las claves de lectura de los informes.
export function canonizarNotasParaInforme(asignaturas: AsignaturaNotas[], notas: ReadonlyMap<string, number | null>) {
  const porId = new Map(asignaturas.flatMap(materia => materia.ids.map(id => [id, materia] as const)))
  const resultado = new Map<string, number | null>()
  for (const [clave, valor] of notas) {
    const [estudiante, id, periodo, competencia] = JSON.parse(clave) as [string, string, string, string]
    const asignatura = porId.get(id)
    if (!asignatura) continue
    const canonica = JSON.stringify([estudiante, asignatura.id, periodo, competencia])
    if (resultado.has(canonica)) throw new ConflictoNotaInforme(asignatura.nombre, periodo, competencia)
    resultado.set(canonica, valor)
  }
  return resultado
}
