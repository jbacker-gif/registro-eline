import { fechasPeriodoBoletin, leerAnoBoletin, obtenerGradoBoletin, type GradoBoletin, type ModoBoletin } from '../../../lib/modos-boletin'
import { asignaturasDeSeccion, normalizarAsignatura } from '../../../lib/asignaturas-notas'
import { admiteInformeAvance } from '../../../lib/contexto-informes'
import { claveNota } from '../../../lib/notas-seguras'

export type Periodo = 'P1' | 'P2' | 'P3' | 'P4'
export type Competencia = 'C1' | 'C2' | 'C3'

export type Estudiante = {
  id: string
  colegio_id?: string | null
  numero_orden?: number | null
  nombre_completo?: string | null
  nombres?: string | null
  apellidos?: string | null
  sigerd_id?: string | null
  seccion_id?: string | null
  estado?: string | null
}

export type Perfil = {
  id: string
  colegio_id?: string | null
  nombre_completo?: string | null
  full_name?: string | null
}

export type Colegio = {
  id: string
  nombre?: string | null
  codigo_centro?: string | null
  telefono_centro?: string | null
  distrito_educativo?: string | null
  regional_educacion?: string | null
  provincia?: string | null
  municipio?: string | null
  tanda?: string | null
}

export type Seccion = {
  id: string
  grado?: string | null
  nivel?: string | null
  identificador?: string | null
  ano_escolar?: string | null
  tanda?: string | null
}

export type Asignatura = {
  id: string
  nombre: string
}


export type RegistroAsistencia = {
  fecha: string
  estado: string
}

export type FilaBoletin = {
  id: string
  nombre: string
  notas: Record<Competencia, Record<Periodo, number | null>>
  recuperaciones: Record<Competencia, Record<Periodo, number | null>>
  finales: Record<Competencia, number | null>
  finalArea: number | null
}

export type ResumenAsistencia = Record<Periodo, { asistencia: number; ausencia: number; excusa: number; tardanza: number }>

export type ObservacionesAprobadas = Partial<Record<Periodo, string>>

export type InformePortada = { periodo: Periodo; tipo: 'observacion_general' | 'condicion_final' | 'informe_avance'; situacion: string | null; observacion_final: string }
export type RegistroPortada = Omit<InformePortada, 'observacion_final'> & {
  id: string
  estudiante_id: string
  estado: string
  actualizado_en: string | null
  observacion_final: string | null
  observacion_ia?: string | null
}
export type RevisionPortada = {
  estudiante_id: string
  contenido: string
  estado: 'sugerida' | 'revisada' | 'aprobada'
}
export const tipoDePortada = (grado: GradoBoletin): 'informe_avance' | 'observacion_general' =>
  admiteInformeAvance(grado) ? 'informe_avance' : 'observacion_general'

export type BoletinGenerado = {
  corteParcial?: string
  periodoDocumento?: Periodo
  informesPortada: InformePortada[]
  observacionesAprobadas: ObservacionesAprobadas
  estudiante: Estudiante
  filasBoletin: FilaBoletin[]
  asistenciaResumen: ResumenAsistencia
  totalDiasTrabajados: number
  infoSeccion: Seccion | null
  infoColegio: Colegio | null
  infoPerfil: Perfil | null
}

export const periodos: Periodo[] = ['P1', 'P2', 'P3', 'P4']
export const competencias: Competencia[] = ['C1', 'C2', 'C3']

const asignaturasPrimerGrado = [
  {
    key: 'lengua-espanola',
    nombre: 'Lengua Española',
    aliases: ['Lengua Espanola', 'Lengua Española'],
  },
  {
    key: 'matematica',
    nombre: 'Matemática',
    aliases: ['Matematica', 'Matemática'],
  },
  {
    key: 'ciencias-sociales',
    nombre: 'Ciencias Sociales',
    aliases: ['Ciencias Sociales'],
  },
  {
    key: 'ciencias-naturaleza',
    nombre: 'Ciencias de la Naturaleza',
    aliases: ['Ciencias de la Naturaleza', 'Ciencias Naturales'],
  },
  {
    key: 'educacion-fisica',
    nombre: 'Educación Física',
    aliases: ['Educacion Fisica', 'Educación Física'],
  },
  {
    key: 'formacion-integral',
    nombre: 'Formación Integral, Humana y Religiosa',
    aliases: [
      'Formacion Integral Humana y Religiosa',
      'Formación Integral Humana y Religiosa',
      'Formacion Integral, Humana y Religiosa',
      'Formación Integral, Humana y Religiosa',
    ],
  },
  {
    key: 'educacion-artistica',
    nombre: 'Educación Artística',
    aliases: ['Educacion Artistica', 'Educación Artística'],
  },
]

const mesesPorPeriodo: Record<Periodo, number[]> = {
  P1: [8, 9, 10],
  P2: [11, 12, 1],
  P3: [2, 3],
  P4: [4, 5, 6],
}

export const obtenerPeriodoAsistencia = (fechaISO: string): Periodo | null => {
  const fecha = new Date(`${fechaISO}T00:00:00Z`)
  const mes = fecha.getUTCMonth() + 1
  return periodos.find(periodo => mesesPorPeriodo[periodo].includes(mes)) || null
}

const esFinDeSemana = (fechaISO: string) => {
  const fecha = new Date(`${fechaISO}T00:00:00Z`)
  const dia = fecha.getUTCDay()
  return dia === 0 || dia === 6
}

const sumarDia = (fechaISO: string) => {
  const fecha = new Date(`${fechaISO}T00:00:00Z`)
  fecha.setUTCDate(fecha.getUTCDate() + 1)
  return fecha.toISOString().slice(0, 10)
}

const contarDiasTrabajados = (inicio: string, fin: string, bloqueados: Set<string>) => {
  let total = 0
  let cursor = inicio

  while (cursor <= fin) {
    if (!esFinDeSemana(cursor) && !bloqueados.has(cursor)) total++
    cursor = sumarDia(cursor)
  }

  return total
}

const normalizarFechaISO = (fecha?: string | null) => fecha ? fecha.slice(0, 10) : ''

const normalizarEstadoAsistencia = (estado?: string | null): 'P' | 'A' | 'E' | 'T' | null => {
  const valor = (estado || '').trim().toUpperCase()
  if (valor === 'P' || valor === 'A' || valor === 'E' || valor === 'T') return valor
  return null
}

const contarEstadoAsistencia = (
  estado: string,
  resumenPeriodo: { asistencia: number; ausencia: number; excusa: number; tardanza: number }
) => {
  const estadoNormalizado = normalizarEstadoAsistencia(estado)
  if (estadoNormalizado === 'P') resumenPeriodo.asistencia += 1
  if (estadoNormalizado === 'A') resumenPeriodo.ausencia += 1
  if (estadoNormalizado === 'E') resumenPeriodo.excusa += 1
  if (estadoNormalizado === 'T') resumenPeriodo.tardanza += 1
}

export const etiquetaGrado: Record<string, string> = {
  '1ro': 'PRIMER GRADO',
  '2do': 'SEGUNDO GRADO',
  '3ro': 'TERCER GRADO',
  '4to': 'CUARTO GRADO',
  '5to': 'QUINTO GRADO',
  '6to': 'SEXTO GRADO',
}

export const usaColumnasRecuperacionPedagogica = (grado: GradoBoletin) =>
  ['3ro', '4to', '5to', '6to'].includes(grado)

export const usaOchoAreasCurriculares = (grado: GradoBoletin) =>
  ['4to', '5to', '6to'].includes(grado)

export const obtenerAsignaturasBoletin = (grado: GradoBoletin) =>
  usaOchoAreasCurriculares(grado) ? asignaturasSegundoCiclo : asignaturasPrimerGrado

export const normalizar = (valor = '') =>
  valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

export const esEstudianteRetirado = (estudiante?: Estudiante | null) =>
  normalizar(estudiante?.estado || '') === 'retirado'

const crearResumenAsistenciaVacio = (): ResumenAsistencia =>
  periodos.reduce((acc, periodo) => {
    acc[periodo] = { asistencia: 0, ausencia: 0, excusa: 0, tardanza: 0 }
    return acc
  }, {} as ResumenAsistencia)

const asignaturasSegundoCiclo = [
  ...asignaturasPrimerGrado.slice(0, 4),
  {
    key: 'lenguas-extranjeras',
    nombre: 'Lenguas Extranjeras (inglés)',
    aliases: [
      'Lenguas Extranjeras',
      'Lenguas Extranjeras (ingles)',
      'Lenguas Extranjeras (inglés)',
      'Ingles',
      'Inglés',
      'Idioma Ingles',
      'Idioma Inglés',
    ],
  },
  ...asignaturasPrimerGrado.slice(4),
]

export type Texto = {
  estudiante_id: string
  periodo: Periodo
  estado: string
  observacion_final: string | null
  observacion_ia?: string | null
  actualizado_en: string | null
}
export type Datos = {
  usuario: string
  seccion: Seccion & { grado: GradoBoletin; ano_escolar: string }
  estudiantes: Estudiante[]
  colegio: Colegio | null
  perfil: Perfil | null
  asignaturas: Asignatura[]
  notas: Map<string, number | null>
  observaciones: Texto[]
  informes: RegistroPortada[]
  asistencias: Map<string, RegistroAsistencia[]>
  bloqueados: string[]
}
export type Opciones = {
  modo: ModoBoletin
  periodo: Periodo
  fecha: string
  incluir: Periodo[]
}
export type Origen = {
  // Inyectado únicamente por el ensayo ficticio de Boletines.
  ensayoBiblioteca?: (datos: Datos, ids: string[], periodo: Periodo) => Promise<{
    textos: Map<string,string>; reutilizados: Set<string>; llamadas: number
  }>
  demo: boolean
  cargar: (opciones: Opciones) => Promise<Datos>
  notasAnteriores?: (datos: Datos, ids: string[], periodo: Periodo) => Promise<Datos['notas']>
  guardarTexto: (datos: Datos, texto: Texto) => Promise<Texto>
  verificarCierre?: (seccion: Datos['seccion']) => Promise<void>
  guardarPortada: (datos: Datos, revision: RevisionPortada) => Promise<RegistroPortada>
  eliminarTexto: (datos: Datos, texto: Texto) => Promise<void>
  corregirEjemplo?: (cambios: Map<string, number>) => void
  reiniciar?: () => void
}
export const nombre = (e: Estudiante) => e.nombre_completo || [e.nombres, e.apellidos].filter(Boolean).join(' ') || 'Estudiante'
export const orden = (e: Estudiante) => String(e.numero_orden ?? '—').padStart(2, '0')
export const etiqueta = (e: Estudiante) => orden(e) + ' · ' + nombre(e)

export function rango(ano: string) {
  const curso = leerAnoBoletin(ano)
  if (!curso) throw new Error('El año escolar no tiene un rango válido.')
  return { min: curso.inicio + '-08-01', max: curso.fin + '-06-30' }
}

export function construir(datos: Datos, opciones: Opciones, estudiante: Estudiante): BoletinGenerado {
  const { seccion, colegio, perfil, asignaturas: materias, notas } = datos
  const idEstudiante = estudiante.id
  const periodoInforme = opciones.modo === 'periodo' ? opciones.periodo : undefined
  const anual = opciones.modo === 'anual'
  const corteParcial = opciones.modo === 'traslado' ? opciones.fecha : undefined
  const incluirObservaciones = opciones.incluir
  if (estudiante.seccion_id !== seccion.id || (!corteParcial && esEstudianteRetirado(estudiante))) {
    throw new Error('El estudiante no corresponde a esta selección.')
  }
  const gradoBoletin = obtenerGradoBoletin(seccion.grado)
  if (!gradoBoletin || /secund/i.test(seccion.nivel || '')) {
    throw new Error('No hay un modelo disponible para el grado seleccionado.')
  }
  const ano = leerAnoBoletin(seccion.ano_escolar)
  if (!ano) throw new Error('El año escolar no tiene un rango válido.')
  const { inicio, fin } = ano
  const [fechaInicioAsistencia, fechaFinEscolar] = periodoInforme
    ? fechasPeriodoBoletin(periodoInforme, inicio, fin)
    : [`${inicio}-08-01`, `${fin}-06-30`]
  const maxPeriodoParcial = corteParcial ? obtenerPeriodoAsistencia(corteParcial) : null
  if (opciones.modo === 'traslado' && (!corteParcial || corteParcial < fechaInicioAsistencia || corteParcial > fechaFinEscolar || !maxPeriodoParcial)) {
    throw new Error('Elige una fecha dentro del año escolar de una sección de Primaria.')
  }
  const fechaFinAsistencia = corteParcial || fechaFinEscolar
  const estaEnCorte = (periodo: Periodo) =>
    periodoInforme ? periodo === periodoInforme : !maxPeriodoParcial || periodos.indexOf(periodo) <= periodos.indexOf(maxPeriodoParcial)
  const periodosObservacion = periodoInforme ? [periodoInforme] : corteParcial ? incluirObservaciones.filter(estaEnCorte) : periodos
  const observacionesAprobadas: ObservacionesAprobadas = {}
  for (const obs of datos.observaciones) {
    if (obs.estudiante_id === idEstudiante && periodosObservacion.includes(obs.periodo) && obs.estado === 'aprobada' && obs.observacion_final?.trim()) {
      observacionesAprobadas[obs.periodo] = obs.observacion_final.trim()
    }
  }
  // Solo el texto final aprobado del cierre llega al documento. Los anteriores
  // y los borradores siguen disponibles para el docente en datos.informes.
  const tipo = tipoDePortada(gradoBoletin)
  const informesPortada: InformePortada[] = []
  if (anual) for (const i of datos.informes) {
    if (i.estudiante_id !== idEstudiante || i.periodo !== 'P4' || i.estado !== 'aprobada' || !i.observacion_final?.trim()) continue
    if (i.tipo === tipo || (tipo === 'observacion_general' && i.tipo === 'condicion_final')) {
      informesPortada.push({ tipo: i.tipo, periodo: i.periodo, situacion: i.situacion, observacion_final: i.observacion_final.trim() })
    }
  }
  informesPortada.sort((a,b) => a.tipo.localeCompare(b.tipo))
  const asignaturasOficiales = obtenerAsignaturasBoletin(gradoBoletin)
  const asignaturasGrupo = asignaturasDeSeccion(materias, { grado: seccion.grado || gradoBoletin, nivel: seccion.nivel })
  const gruposDelBoletin = asignaturasOficiales.map(oficial => asignaturasGrupo.find(grupo =>
    oficial.aliases.some(alias => grupo.aliases.includes(normalizarAsignatura(alias)))))
  const filas = asignaturasOficiales.map((asignaturaOficial, indice) => {
    const materia = gruposDelBoletin[indice]
    const porCompetencia: Record<Competencia, Record<Periodo, number | null>> = {
      C1: { P1: null, P2: null, P3: null, P4: null },
      C2: { P1: null, P2: null, P3: null, P4: null },
      C3: { P1: null, P2: null, P3: null, P4: null },
    }
    const recuperaciones: Record<Competencia, Record<Periodo, number | null>> = {
      C1: { P1: null, P2: null, P3: null, P4: null },
      C2: { P1: null, P2: null, P3: null, P4: null },
      C3: { P1: null, P2: null, P3: null, P4: null },
    }

    competencias.forEach(competencia => {
      periodos.forEach(periodo => {
        if (!materia || !estaEnCorte(periodo)) return
        const celda = { estudiante_id: idEstudiante, asignatura_id: materia.id, periodo, competencia }
        porCompetencia[competencia][periodo] = notas.get(claveNota(celda)) ?? null
        if (usaColumnasRecuperacionPedagogica(gradoBoletin)) {
          recuperaciones[competencia][periodo] = notas.get(claveNota({ ...celda, competencia: `${competencia}_RP` })) ?? null
        }
      })
    })

    const finales = competencias.reduce((acc, competencia) => {
      if (!anual || !periodos.every(periodo => porCompetencia[competencia][periodo] !== null)) {
        acc[competencia] = null
        return acc
      }
      const valores = periodos
        .map(periodo => recuperaciones[competencia][periodo] ?? porCompetencia[competencia][periodo])
        .filter((nota): nota is number => typeof nota === 'number' && !Number.isNaN(nota))

      acc[competencia] = valores.length > 0
        ? Math.round(valores.reduce((total, nota) => total + nota, 0) / valores.length)
        : null

      return acc
    }, {} as Record<Competencia, number | null>)

    const valoresFinales = competencias
      .map(competencia => finales[competencia])
      .filter((nota): nota is number => typeof nota === 'number' && !Number.isNaN(nota))

    return {
      id: materia?.id || asignaturaOficial.key,
      nombre: asignaturaOficial.nombre,
      notas: porCompetencia,
      recuperaciones,
      finales,
      finalArea: valoresFinales.length === competencias.length
        ? Math.round(valoresFinales.reduce((total, nota) => total + nota, 0) / valoresFinales.length)
        : null,
    }
  })

  const asistencia = datos.asistencias.get(idEstudiante) || []
  const diasBloqueados = new Set(datos.bloqueados)
  const resumen = crearResumenAsistenciaVacio()
  const totalDiasTrabajados = contarDiasTrabajados(fechaInicioAsistencia, fechaFinAsistencia, diasBloqueados)

  const asistenciaPorFecha = new Map<string, 'P' | 'A' | 'E' | 'T'>()

  asistencia.forEach(registro => {
    const fecha = normalizarFechaISO(registro.fecha)
    if (!fecha || fecha < fechaInicioAsistencia || fecha > fechaFinAsistencia || diasBloqueados.has(fecha) || esFinDeSemana(fecha)) return
    const estado = normalizarEstadoAsistencia(registro.estado)
    if (!estado) return
    asistenciaPorFecha.set(fecha, estado)
  })

  asistenciaPorFecha.forEach((estado, fecha) => {
    const periodo = obtenerPeriodoAsistencia(fecha)
    if (!periodo) return
    contarEstadoAsistencia(estado, resumen[periodo])
  })

  return {
    estudiante,
    corteParcial,
    periodoDocumento: periodoInforme,
    informesPortada,
    observacionesAprobadas,
    filasBoletin: filas,
    asistenciaResumen: resumen,
    totalDiasTrabajados,
    infoSeccion: seccion || null,
    infoColegio: colegio || null,
    infoPerfil: perfil || null,
  }
}
