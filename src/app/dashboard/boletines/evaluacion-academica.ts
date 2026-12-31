import { claveNota } from '../../../lib/notas-seguras'
import { formatoPeriodoValido } from '../../../lib/revision-boletines'
import { obtenerGradoBoletin, type GradoBoletin } from '../../../lib/modos-boletin'
import { construir, esEstudianteRetirado, type Datos, competencias, obtenerAsignaturasBoletin, periodos, usaColumnasRecuperacionPedagogica,
  type Competencia, type FilaBoletin, type Periodo } from './modelo'

export const dimensiones = {
  C1: 'Comunicativa',
  C2: 'Pensamiento Lógico, Creativo y Crítico; Resolución de Problemas; Tecnológica y Científica',
  C3: 'Ética y Ciudadana; Desarrollo Personal y Espiritual; Ambiental y de la Salud',
} as const

// El código C1/C2/C3 identifica el grupo de evaluación internamente, no es un
// término para las familias. Describimos el grupo sin afirmar logros específicos.
export const competenciasParaFamilias = {
  C1: 'la comunicación',
  C2: 'el pensamiento lógico, creativo y crítico, la resolución de problemas, la ciencia y la tecnología',
  C3: 'la ética y ciudadanía, el desarrollo personal y espiritual, el cuidado del ambiente y la salud',
} as const

export type EntradaAcademica = {
  grado: GradoBoletin
  periodo: Periodo
  retirado: boolean
  existente: boolean
  filas: Pick<FilaBoletin, 'id' | 'nombre' | 'notas' | 'recuperaciones'>[]
}

const valida = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100

// Los modelos publican intervalos enteros. No redondear una nota para asignar una banda.
export function nivel(v: number) {
  if (!valida(v)) return null
  if (v < 65) return 'insuficiente'
  if (v <= 76) return 'en proceso'
  if (v >= 77 && v <= 88) return 'logrado'
  if (v >= 89) return 'destacado'
  return null
}

type Lectura = {
  area: string
  competencia: Competencia
  ordinaria: number
  recuperacion: number | null
  valor: number
  nivel: ReturnType<typeof nivel>
  tendencia: 'subió' | 'bajó' | 'se mantuvo' | null
}
export type Analisis = {
  estado: 'elegible'
  grado: GradoBoletin
  periodo: Periodo
  lecturas: Lectura[]
  fortaleza?: Lectura
  prioridad: Lectura
  objetivo: 'consolidar' | 'practicar' | 'revisar'
  resumen: string
}

type Resultado = Analisis | { estado: 'retirado' | 'existente' | 'invalido' | 'incompleto'; motivos: string[] }

export function evaluar(entrada: EntradaAcademica): Resultado {
  const { grado, periodo, filas } = entrada
  if (entrada.retirado) return { estado:'retirado', motivos:[] }
  if (entrada.existente) return { estado:'existente', motivos:[] }
  if (obtenerGradoBoletin(grado) !== grado || !periodos.includes(periodo) || !Array.isArray(filas)) {
    return { estado:'invalido', motivos:['Grado o período inválido'] }
  }
  const areas = obtenerAsignaturasBoletin(grado)
  if (filas.length !== areas.length || new Set(filas.map(f => f.id)).size !== filas.length ||
      filas.some(f => !f.id || !areas.some(a => a.nombre === f.nombre))) {
    return { estado:'invalido', motivos:['Catálogo de áreas incompatible con el grado'] }
  }
  const anterior = periodos[periodos.indexOf(periodo) - 1]
  const faltas: string[] = []
  const invalidas: string[] = []
  const lecturas: Lectura[] = []
  for (const { nombre: area } of areas) {
    const fila = filas.find(f => f.nombre === area)
    if (!fila) return { estado:'invalido', motivos:[area] }
    for (const competencia of competencias) {
      const ordinaria = fila.notas?.[competencia]?.[periodo]
      const clave = [area, periodo, competencia].join(' · ')
      if (!valida(ordinaria)) {
        if (ordinaria == null || String(ordinaria).trim() === '') faltas.push(clave)
        else invalidas.push(clave)
        continue
      }
      const rp = usaColumnasRecuperacionPedagogica(grado) && ordinaria < 65
        ? fila.recuperaciones?.[competencia]?.[periodo] : null
      if (rp != null && !valida(rp)) {
        invalidas.push(clave + ' · RP')
        continue
      }
      const previa = anterior ? fila.notas[competencia][anterior] : null
      const valor = rp ?? ordinaria
      lecturas.push({
        area, competencia, ordinaria, recuperacion: rp ?? null, valor, nivel: nivel(valor),
        tendencia: !valida(previa) ? null : ordinaria > previa ? 'subió' : ordinaria < previa ? 'bajó' : 'se mantuvo',
      })
    }
  }
  if (invalidas.length) return { estado:'invalido', motivos:[...invalidas, ...faltas] }
  if (faltas.length) return { estado:'incompleto', motivos:faltas }

  // Los empates conservan el orden de las áreas del modelo y luego C1, C2, C3.
  const fortaleza = lecturas.filter(l => l.nivel === 'destacado' || l.nivel === 'logrado')
    .sort((a,b) => b.valor - a.valor)[0]
  const necesidad = lecturas.filter(l => l.nivel === 'insuficiente' || l.nivel === 'en proceso')
    .sort((a,b) => a.valor - b.valor)[0]
  const duda = lecturas.find(l => !l.nivel)
  const prioridad = necesidad ?? duda ?? fortaleza
  const objetivo = necesidad ? 'practicar' : duda ? 'revisar' : 'consolidar'
  const explicar = (l: Lectura, accion: string) =>
    'En ' + l.area + ', ' + accion + competenciasParaFamilias[l.competencia] +
    (l.recuperacion !== null ? ', según la recuperación' : '') + '.'
  const frases = [periodo + '.']
  if (fortaleza) frases.push(explicar(fortaleza, 'se observa fortaleza en '))
  if (necesidad) frases.push(explicar(necesidad, 'conviene reforzar '))
  else if (duda) frases.push(explicar(duda, 'conviene revisar la valoración de '))
  if (prioridad.tendencia) {
    // La última competencia mencionada es siempre la prioridad; la tendencia se
    // refiere solo a la calificación ordinaria comparable, no al comportamiento.
    frases.push('En esta competencia, la nota sin recuperación ' +
      prioridad.tendencia + ' frente al período anterior.')
  }
  return { estado:'elegible', grado, periodo, lecturas, fortaleza, prioridad, objetivo, resumen:frases.join(' ') }
}

// El proveedor solo puede elegir entre dos acciones prospectivas verificables.
// El resumen, las notas y la relación de IDs con estudiantes permanecen locales.
type Solicitud = {
  id: string
  grado: GradoBoletin
  area: string
  competencia: Competencia
  dimension: string
  objetivo: Analisis['objetivo']
  opciones: readonly [string, string]
}
export type ProveedorEstrategias = (lote: readonly Readonly<Solicitud>[]) => Promise<unknown>

function opciones(a: Analisis): readonly [string, string] {
  const inicial = ['1ro','2do','3ro'].includes(a.grado)
  const actividad = {
    C1: inicial ? ['explicar una idea con un dibujo', 'contar un ejemplo con sus palabras']
      : ['resumir una idea y explicarla con un ejemplo', 'preparar una exposición breve con ideas clave'],
    C2: inicial ? ['comparar dos ejemplos con apoyo visual', 'ordenar los pasos de una actividad con tarjetas']
      : ['comparar dos procedimientos y justificar la elección', 'formular una pregunta y contrastar posibles respuestas'],
    C3: inicial ? ['proponer acuerdos para una tarea en parejas', 'comentar cómo cuidar los materiales de una actividad']
      : ['analizar una decisión en un caso y proponer alternativas', 'acordar responsabilidades para un proyecto en equipo'],
  }[a.prioridad.competencia]
  const inicio = a.objetivo === 'consolidar' ? 'Para consolidar lo aprendido, puede ' : 'Como siguiente actividad, puede '
  return [inicio + actividad[0] + '.', inicio + actividad[1] + '.']
}

export const simulador: ProveedorEstrategias = async lote =>
  lote.map(({ id }) => ({ id, opcion:'A' }))

function exigir(condicion: boolean): asserts condicion {
  if (!condicion) throw new Error('Respuesta de estrategias inválida. No se guardó ningún borrador del lote.')
}

export async function redactar(
  casos: ReadonlyMap<string, Analisis>, proveedor: ProveedorEstrategias = simulador,
): Promise<Map<string, string>> {
  const salida = new Map<string, string>()
  if (!casos.size) return salida
  const locales = new Map<string, { clave:string; resumen:string; opciones:readonly [string,string] }>()
  const lote: Solicitud[] = []
  for (const [clave, a] of casos) {
    const id = crypto.randomUUID()
    exigir(!locales.has(id))
    const acciones = Object.freeze(opciones(a))
    locales.set(id,{ clave, resumen:a.resumen, opciones:acciones })
    const { area, competencia } = a.prioridad
    lote.push(Object.freeze({ id, grado:a.grado, area, competencia, dimension:dimensiones[competencia],
      objetivo:a.objetivo, opciones:acciones }))
  }
  const respuesta = await proveedor(Object.freeze(lote))
  if (!Array.isArray(respuesta)) throw new Error('Se esperaba una lista de estrategias.')
  exigir(respuesta.length === casos.size)
  for (const item of respuesta) {
    exigir(!!item && typeof item === 'object' && !Array.isArray(item) &&
      Object.keys(item).sort().join(',') === 'id,opcion' && typeof item.id === 'string' &&
      (item.opcion === 'A' || item.opcion === 'B'))
    const local = locales.get(item.id)
    if (!local) throw new Error('Identificador repetido o ajeno al lote.')
    locales.delete(item.id)
    const texto = local.resumen + ' ' + local.opciones[item.opcion === 'A' ? 0 : 1]
    exigir(texto.length <= 620 && texto.split(/\r\n?|\n/).length <= 8 && formatoPeriodoValido(texto))
    salida.set(local.clave, texto)
  }
  exigir(locales.size === 0)
  return salida
}

// Usa el catálogo y los identificadores canónicos de Boletines. La comparación
// aprovecha únicamente datos disponibles en la misma sección y año.
export function analizarCasos(
  datos: Datos, ids: readonly string[], periodo: Periodo,
) {
  const casos = new Map<string, Analisis>()
  const anterior = periodos[periodos.indexOf(periodo) - 1]
  for (const id of new Set(ids)) {
    const e = datos.estudiantes.find(a => a.id === id)
    if (!e || esEstudianteRetirado(e) || datos.observaciones.some(o => o.estudiante_id === id && o.periodo === periodo)) continue
    const filas = construir(datos,{ modo:'periodo', periodo, fecha:'', incluir:[] },e).filasBoletin
    if (anterior) for (const fila of filas) for (const competencia of competencias) {
      fila.notas[competencia][anterior] = datos.notas.get(claveNota({
        estudiante_id:id, asignatura_id:fila.id, competencia, periodo:anterior,
      })) ?? null
    }
    const resultado = evaluar({ grado:datos.seccion.grado, periodo, filas, retirado:false, existente:false })
    if (resultado.estado === 'elegible') casos.set(id, resultado)
    else if (resultado.estado === 'invalido') throw new Error('Revisa las calificaciones de ' + resultado.motivos.join(', ') + '.')
  }
  return casos
}

export async function prepararBorradores(
  datos: Datos, ids: readonly string[], periodo: Periodo, proveedor?: ProveedorEstrategias,
) {
  return redactar(analizarCasos(datos,ids,periodo), proveedor)
}
