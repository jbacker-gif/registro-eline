'use client'

import { Suspense, useEffect, useState, type ReactNode } from 'react'
import { useSearchParams } from 'next/navigation'
import { claveVistaBoletin, faltaNotaBoletin, fechasPeriodoBoletin, esParcialImprimible, periodosTrasladoConDatos, leerAnoBoletin, obtenerGradoBoletin, type GradoBoletin, type ModoBoletin } from '../../../lib/modos-boletin'
import { anoEscolarCerrado } from '../../../lib/ano-escolar'
import './boletin-periodo.css'
import { modelosAnualesMinerd } from './modelos-minerd'
import { supabase } from '../../../lib/supabase'
import { asignaturasDeSeccion, canonizarNotasParaInforme, normalizarAsignatura } from '../../../lib/asignaturas-notas'
import { claveNota, leerNotasSeguras } from '../../../lib/notas-seguras'
import GeneracionMasivaIA from './generacion-masiva-ia'
import { consultarIA, generarSugerenciaSimuladaIA, suscribirIA } from '../../../lib/eline-ia-simulacion'
import { admiteInformeAvance, admiteInformesPortada, paramsDeAvance } from '../../../lib/contexto-informes'
import Link from 'next/link'

type Periodo = 'P1' | 'P2' | 'P3' | 'P4'
type Competencia = 'C1' | 'C2' | 'C3'

type Estudiante = {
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

type Perfil = {
  id: string
  colegio_id?: string | null
  nombre_completo?: string | null
  full_name?: string | null
}

type Colegio = {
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

type Seccion = {
  id: string
  grado?: string | null
  nivel?: string | null
  identificador?: string | null
  ano_escolar?: string | null
  tanda?: string | null
}

type Asignatura = {
  id: string
  nombre: string
}


type RegistroAsistencia = {
  fecha: string
  estado: string
}

type FilaBoletin = {
  id: string
  nombre: string
  notas: Record<Competencia, Record<Periodo, number | null>>
  recuperaciones: Record<Competencia, Record<Periodo, number | null>>
  finales: Record<Competencia, number | null>
  finalArea: number | null
}

type ResumenAsistencia = Record<Periodo, { asistencia: number; ausencia: number; excusa: number; tardanza: number }>

type ObservacionesAprobadas = Partial<Record<Periodo, string>>

type InformePortada = { periodo: Periodo; tipo: 'observacion_general' | 'condicion_final' | 'informe_avance'; situacion: string | null; observacion_final: string }
type BoletinGenerado = {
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

type ContextoBoletin = {
  perfil: Perfil | null
  seccion: Seccion | null
  colegio: Colegio | null
  asignaturas: Asignatura[]
}

const periodos: Periodo[] = ['P1', 'P2', 'P3', 'P4']
const competencias: Competencia[] = ['C1', 'C2', 'C3']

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

const obtenerPeriodoAsistencia = (fechaISO: string): Periodo | null => {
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

const etiquetaGrado: Record<string, string> = {
  '1ro': 'PRIMER GRADO',
  '2do': 'SEGUNDO GRADO',
  '3ro': 'TERCER GRADO',
  '4to': 'CUARTO GRADO',
  '5to': 'QUINTO GRADO',
  '6to': 'SEXTO GRADO',
}

const usaColumnasRecuperacionPedagogica = (grado: GradoBoletin) =>
  ['3ro', '4to', '5to', '6to'].includes(grado)

const usaOchoAreasCurriculares = (grado: GradoBoletin) =>
  ['4to', '5to', '6to'].includes(grado)

const obtenerAsignaturasBoletin = (grado: GradoBoletin) =>
  usaOchoAreasCurriculares(grado) ? asignaturasSegundoCiclo : asignaturasPrimerGrado

const obtenerImagenBoletin = (grado: GradoBoletin, pagina: 1 | 2) =>
  `/boletines/informe-${grado}-pagina-${pagina}.jpg`

const normalizar = (valor = '') =>
  valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

const esEstudianteRetirado = (estudiante?: Estudiante | null) =>
  normalizar(estudiante?.estado || '') === 'retirado'

const celda = (valor: unknown) => {
  if (valor === null || valor === undefined || valor === '') return ''
  return String(valor)
}

const ultimosDosDigitos = (valor: number | string) => String(valor).slice(-2)

const crearResumenAsistenciaVacio = (): ResumenAsistencia =>
  periodos.reduce((acc, periodo) => {
    acc[periodo] = { asistencia: 0, ausencia: 0, excusa: 0, tardanza: 0 }
    return acc
  }, {} as ResumenAsistencia)

const calcularTotalesAsistencia = (asistenciaResumen: ResumenAsistencia) => {
  const asistencia = periodos.reduce((total, periodo) => total + asistenciaResumen[periodo].asistencia, 0)
  const ausencia = periodos.reduce((total, periodo) => total + asistenciaResumen[periodo].ausencia, 0)
  const excusa = periodos.reduce((total, periodo) => total + asistenciaResumen[periodo].excusa, 0)
  const tardanza = periodos.reduce((total, periodo) => total + asistenciaResumen[periodo].tardanza, 0)
  const totalReportado = asistencia + ausencia + excusa + tardanza

  return {
    asistencia,
    ausencia,
    excusa,
    tardanza,
    totalReportado,
    porcentajeAsistencia: totalReportado > 0 ? Math.round((asistencia / totalReportado) * 100) : 0,
    porcentajeAusencia: totalReportado > 0 ? Math.round((ausencia / totalReportado) * 100) : 0,
  }
}

export default function GeneradorBoletines() {
  return <Suspense fallback={<p className="p-6">Cargando boletines…</p>}><BoletinesConContexto /></Suspense>
}

function BoletinesConContexto() {
  const params = useSearchParams()
  return <PanelBoletines key={params.toString()} />
}

function PanelBoletines() {
  const [estudiantes, setEstudiantes] = useState<Estudiante[]>([])
  const [estudianteSeleccionado, setEstudianteSeleccionado] = useState('')
  const [modo, setModo] = useState<ModoBoletin>('periodo')
  const modoParcial = modo === 'traslado'
  const cierreAnual = modo === 'anual'
  const [periodoDocumento, setPeriodoDocumento] = useState<Periodo>('P1')
  const soloObservacionP4 = modo === 'periodo' && !esParcialImprimible(periodoDocumento)
  const [vistaClave, setVistaClave] = useState('')
  const [grupoActivo, setGrupoActivo] = useState<Seccion | null>(null)
  const [alumnoParcial, setAlumnoParcial] = useState('')
  const [fechaParcial, setFechaParcial] = useState('')
  const [editorParcial, setEditorParcial] = useState<Periodo | null>(null)
  const [periodosConfirmados, setPeriodosConfirmados] = useState<Periodo[]>([])
  const [boletinParcial, setBoletinParcial] = useState<BoletinGenerado | null>(null)
  const [cargandoParcial, setCargandoParcial] = useState(false)
  const [errorParcial, setErrorParcial] = useState('')
  const [filasBoletin, setFilasBoletin] = useState<FilaBoletin[]>([])
  const [asistenciaResumen, setAsistenciaResumen] = useState<ResumenAsistencia>(crearResumenAsistenciaVacio())
  const [totalDiasTrabajadosBoletin, setTotalDiasTrabajadosBoletin] = useState(0)
  const [boletinesSeccion, setBoletinesSeccion] = useState<BoletinGenerado[]>([])
  const [modoSeccionCompleta, setModoSeccionCompleta] = useState(false)
  const [progresoSeccion, setProgresoSeccion] = useState('')
  const [infoSeccion, setInfoSeccion] = useState<Seccion | null>(null)
  const [infoColegio, setInfoColegio] = useState<Colegio | null>(null)
  const [infoPerfil, setInfoPerfil] = useState<Perfil | null>(null)
  const [cargando, setCargando] = useState(true)
  const [cargandoBoletin, setCargandoBoletin] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)
  const [boletinIndividual, setBoletinIndividual] = useState<BoletinGenerado | null>(null)
  const [observacionCargada, setObservacionCargada] = useState('')
  const [errorBoletin, setErrorBoletin] = useState('')
  const [contextoInicial, setContextoInicial] = useState<{ seccionId: string; periodo: Periodo }>({ seccionId: '', periodo: 'P1' })
  const [plantillaDelLote, setPlantillaDelLote] = useState<{ id: string; periodo: Periodo; texto: string } | null>(null)
  const [observacionIA, setObservacionIA] = useState('')
  const [estadoObservacionIA, setEstadoObservacionIA] = useState('')
  const [mensajeIA, setMensajeIA] = useState('')
  const generandoIA = false
  const [preferenciaIA, setPreferenciaIA] = useState<{ activa: boolean; saldo: number } | null>(null)
  const [plantillaIA, setPlantillaIA] = useState('')
  useEffect(() => {
    if (!userId) return
    const consultar = () => {
      try {
        const cuenta = consultarIA(userId)
        setPreferenciaIA({ activa: cuenta.preferencias.activa, saldo: cuenta.saldo })
      } catch { setPreferenciaIA(null) }
    }
    consultar()
    return suscribirIA(consultar)
  }, [userId])
  const [guardandoIA, setGuardandoIA] = useState(false)
  const [loteActivo, setLoteActivo] = useState(false)
  const [revisionObservacion, setRevisionObservacion] = useState(0)
  const [versionObservacion, setVersionObservacion] = useState<string | null>(null)

  useEffect(() => {
    const cargarEstudiantes = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        if (!session) return
        setUserId(session.user.id)

        const params = new URLSearchParams(window.location.search)
        const seccionId = params.get('seccion_id') || localStorage.getItem('ultimaSeccionActiva')
        const solicitado = params.get('periodo') as Periodo
        const periodo = periodos.includes(solicitado) ? solicitado : 'P1'
        setContextoInicial({ seccionId: seccionId || '', periodo })
        setPeriodoDocumento(periodo)
        if (!seccionId) throw new Error('Selecciona una sección en el panel principal.')
        const { data: grupo, error: errorGrupo } = await supabase.from('secciones')
          .select('*').eq('id', seccionId).eq('user_id', session.user.id).maybeSingle()
        if (errorGrupo || !grupo) throw new Error('No se pudo cargar la sección seleccionada.')
        setGrupoActivo(grupo)
        setInfoSeccion(grupo)

        let consulta = supabase
          .from('estudiantes')
          .select('*')
          .eq('user_id', session.user.id)
          .order('numero_orden', { ascending: true })

        if (seccionId) consulta = consulta.eq('seccion_id', seccionId)

        const { data, error } = await consulta
        if (error) throw error
        setEstudiantes(data || [])
      } catch (error) {
        setErrorBoletin(error instanceof Error ? error.message : 'No fue posible cargar la sección.')
      } finally {
        setCargando(false)
      }
    }
    cargarEstudiantes()
  }, [])

  useEffect(() => {
    if (!estudianteSeleccionado) {
      setBoletinIndividual(null)
      setFilasBoletin([])
      setInfoSeccion(null)
      setInfoColegio(null)
      setInfoPerfil(null)
      setObservacionIA('')
      setEstadoObservacionIA('')
      setMensajeIA('')
      return
    }
    generarBoletin(estudianteSeleccionado)
  }, [estudianteSeleccionado, userId, modo, periodoDocumento])

  const periodoObservacion = cierreAnual ? 'P4' : modoParcial ? editorParcial ?? 'P1' : periodoDocumento
  const seccionIA = boletinIndividual?.estudiante.id === estudianteSeleccionado ? boletinIndividual.infoSeccion : null
  const claveObservacion = estudianteSeleccionado && seccionIA?.ano_escolar
    ? [estudianteSeleccionado, seccionIA.id, seccionIA.ano_escolar, periodoObservacion].join('|') : ''
  const observacionLista = Boolean(claveObservacion && observacionCargada === claveObservacion)
  const ocupadoIA = generandoIA || guardandoIA || loteActivo
  const historico = anoEscolarCerrado(grupoActivo?.ano_escolar)
  const invalidarVista = () => {
    setVistaClave('')
    setBoletinParcial(null)
    setBoletinesSeccion([])
    setModoSeccionCompleta(false)
    setProgresoSeccion('')
    setErrorParcial('')
  }
  const cambiarModo = (nuevo: ModoBoletin) => {
    if (nuevo === modo) return
    invalidarVista()
    setErrorBoletin('')
    setEditorParcial(null)
    setEstudianteSeleccionado('')
    setAlumnoParcial('')
    setFechaParcial('')
    setPeriodosConfirmados([])
    setPlantillaDelLote(null)
    setModo(nuevo)
  }
  useEffect(() => {
    if (!ocupadoIA) return
    const antesDeNavegar = (e: Event) => e.preventDefault()
    const antesDeCerrar = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true }
    window.addEventListener('eline:antes-navegar', antesDeNavegar)
    window.addEventListener('beforeunload', antesDeCerrar)
    return () => {
      window.removeEventListener('eline:antes-navegar', antesDeNavegar)
      window.removeEventListener('beforeunload', antesDeCerrar)
    }
  }, [ocupadoIA])

  useEffect(() => {
    let vigente = true
    setObservacionCargada('')
    setVersionObservacion(null)
    setPlantillaIA('')
    setObservacionIA('')
    setEstadoObservacionIA('')
    setMensajeIA('')
    const cargarObservacion = async () => {
      if (!userId || !claveObservacion || !seccionIA?.ano_escolar) return
      const { data, error } = await supabase
        .from('boletin_observaciones')
        .select('observacion_ia,observacion_final,estado,actualizado_en')
        .eq('estudiante_id', estudianteSeleccionado)
        .eq('seccion_id', seccionIA.id)
        .eq('user_id', userId)
        .eq('ano_escolar', seccionIA.ano_escolar)
        .eq('periodo', periodoObservacion)
        .maybeSingle()
      if (!vigente) return
      if (error) {
        setMensajeIA('No fue posible cargar la observación guardada.')
        return
      }
      const pendiente = plantillaDelLote?.id === estudianteSeleccionado && plantillaDelLote.periodo === periodoObservacion ? plantillaDelLote.texto : ''
      const guardada = data?.observacion_final || data?.observacion_ia || ''
      if (!data && pendiente) {
        setPlantillaIA(pendiente)
        setObservacionIA(pendiente)
        setMensajeIA('Plantilla de prueba del lote. Adáptala con información verificada antes de guardar o aprobar.')
      } else {
        setObservacionIA(guardada)
        if (pendiente) setMensajeIA('Este estudiante ya tiene una observación guardada. Se conservó sin cambios.')
      }
      setEstadoObservacionIA(data?.estado || '')
      setVersionObservacion(data?.actualizado_en || null)
      setObservacionCargada(claveObservacion)
    }
    void cargarObservacion()
    return () => { vigente = false }
  }, [claveObservacion, userId, estudianteSeleccionado, periodoObservacion, seccionIA?.id, seccionIA?.ano_escolar, revisionObservacion, plantillaDelLote])

  const actualizarObservacionImprimible = (periodo: Periodo, texto: string | null) => {
    setVistaClave('')
    setBoletinIndividual(actual => {
      if (!actual || actual.estudiante.id !== estudianteSeleccionado || actual.infoSeccion?.id !== seccionIA?.id || actual.infoSeccion?.ano_escolar !== seccionIA?.ano_escolar) return actual
      const observacionesAprobadas = { ...actual.observacionesAprobadas }
      if (texto) observacionesAprobadas[periodo] = texto
      else delete observacionesAprobadas[periodo]
      return { ...actual, observacionesAprobadas }
    })
  }

  const datosEstudiante = estudiantes.find(e => e.id === estudianteSeleccionado)
  const estudiantesActivos = estudiantes.filter(estudiante => !esEstudianteRetirado(estudiante))
  const ultimoPeriodoParcial = obtenerPeriodoAsistencia(fechaParcial)
  const periodosAlCorte = ultimoPeriodoParcial ? periodos.slice(0, periodos.indexOf(ultimoPeriodoParcial) + 1) : []
  const revisarObservacionParcial = (periodo: Periodo) => {
    setBoletinParcial(null)
    setErrorParcial('')
    setEstudianteSeleccionado(alumnoParcial)
    setPlantillaDelLote(null)
    setRevisionObservacion(v => v + 1)
    setEditorParcial(periodo)
    requestAnimationFrame(() => document.getElementById('asistente-observaciones-individual')?.scrollIntoView({block:'start'}))
  }

  const construirBoletin = async (idEstudiante: string, contexto?: ContextoBoletin, corteParcial?: string, incluirObservaciones: Periodo[] = [], periodoInforme?: Periodo, anual = false): Promise<BoletinGenerado | null> => {
    if (!userId) return null
      const estudiante = estudiantes.find(e => e.id === idEstudiante)
      if (!estudiante) return null
      if (!corteParcial && esEstudianteRetirado(estudiante)) return null
      let perfil = contexto?.perfil
      if (!contexto) {
        const { data } = await supabase.from('perfiles').select('*').eq('id', userId).maybeSingle()
        perfil = data || null
      }

      let seccion: Seccion | null = contexto?.seccion || null
      if (!contexto && estudiante?.seccion_id) {
        const { data } = await supabase
          .from('secciones')
          .select('*')
          .eq('id', estudiante.seccion_id)
          .eq('user_id', userId)
          .maybeSingle()
        seccion = data
      }

      if (!seccion?.id || seccion.id !== estudiante.seccion_id || !seccion.ano_escolar) {
        throw new Error('No se pudo identificar la sección y el año escolar del estudiante.')
      }
      if (grupoActivo && (seccion.id !== grupoActivo.id || seccion.ano_escolar !== grupoActivo.ano_escolar)) {
        throw new Error('La sección o el año cambió. Selecciona nuevamente el estudiante.')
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
      if (corteParcial && (corteParcial < fechaInicioAsistencia || corteParcial > fechaFinEscolar || !maxPeriodoParcial)) {
        throw new Error('Elige una fecha dentro del año escolar de una sección de Primaria.')
      }
      const fechaFinAsistencia = corteParcial || fechaFinEscolar
      const estaEnCorte = (periodo: Periodo) =>
        periodoInforme ? periodo === periodoInforme : !maxPeriodoParcial || periodos.indexOf(periodo) <= periodos.indexOf(maxPeriodoParcial)
      const periodosObservacion = periodoInforme ? [periodoInforme] : corteParcial ? incluirObservaciones.filter(estaEnCorte) : periodos
      const { data: observaciones, error: errorObservaciones } = !periodosObservacion.length ? {data: [], error: null} : await supabase
        .from('boletin_observaciones')
        .select('periodo,observacion_final')
        .eq('estudiante_id', idEstudiante)
        .eq('seccion_id', seccion.id)
        .eq('user_id', userId)
        .eq('ano_escolar', seccion.ano_escolar)
        .eq('estado', 'aprobada')
        .in('periodo', periodosObservacion)
      if (errorObservaciones) throw new Error('No fue posible consultar las observaciones aprobadas.')
      const observacionesAprobadas: ObservacionesAprobadas = {}
      for (const item of observaciones || []) {
        if (periodos.includes(item.periodo as Periodo) && typeof item.observacion_final === 'string' && item.observacion_final.trim()) {
          observacionesAprobadas[item.periodo as Periodo] = item.observacion_final.trim()
        }
      }

      let informesPortada: InformePortada[] = []
      const informeAvance = admiteInformeAvance(seccion.grado)
      if (anual && (informeAvance || admiteInformesPortada(seccion.grado))) {
        const {data,error} = await supabase.from('boletin_informes')
          .select('periodo,tipo,situacion,observacion_final')
          .eq('user_id',userId).eq('estudiante_id',idEstudiante).eq('seccion_id',seccion.id)
          .eq('ano_escolar',seccion.ano_escolar).eq('estado','aprobada')
          .in('tipo',informeAvance ? ['informe_avance'] : ['observacion_general','condicion_final'])
        if(error) throw new Error('No fue posible consultar los informes aprobados de portada.')
        informesPortada = (data || []).filter(i => typeof i.observacion_final === 'string' && i.observacion_final.trim()) as InformePortada[]
      }

      let colegio: Colegio | null = contexto?.colegio || null
      if (!contexto) {
        const colegioRelacionado = perfil?.colegio_id || estudiante?.colegio_id
        if (colegioRelacionado) {
          const { data } = await supabase.from('colegios').select('*').eq('id', colegioRelacionado).maybeSingle()
          colegio = data
        } else {
          const { data } = await supabase.from('colegios').select('*').limit(1)
          colegio = data?.[0] || null
        }
      }

      let materias = contexto?.asignaturas || []
      if (!contexto) {
        const { data: asignaturas, error: errAsig } = await supabase.from('asignaturas').select('*')
        if (errAsig) throw errAsig
        materias = (asignaturas || []) as Asignatura[]
      }

      const asignaturasOficiales = obtenerAsignaturasBoletin(gradoBoletin)
      const asignaturasGrupo = asignaturasDeSeccion(materias, { grado: seccion.grado || gradoBoletin, nivel: seccion.nivel })
      const gruposDelBoletin = asignaturasOficiales.map(oficial => asignaturasGrupo.find(grupo =>
        oficial.aliases.some(alias => grupo.aliases.includes(normalizarAsignatura(alias)))))
      const incluidas = gruposDelBoletin.filter(grupo => grupo !== undefined)
      const notas = incluidas.length ? canonizarNotasParaInforme(incluidas,
        await leerNotasSeguras(supabase, seccion.id, userId, seccion.ano_escolar, {
          estudianteId: idEstudiante, asignaturas: incluidas.flatMap(materia => materia.ids),
        })) : new Map<string, number | null>()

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

      const seccionParaAsistencia = seccion || infoSeccion
      const { data: asistencia, error: errorAsistencia } = await supabase
        .from('asistencia')
        .select('fecha, estado')
        .eq('estudiante_id', idEstudiante)
        .eq('user_id', userId)
        .gte('fecha', fechaInicioAsistencia)
        .lte('fecha', fechaFinAsistencia)

      const { data: diasNoLaborables, error: errorDias } = await supabase
        .from('dias_bloqueados')
        .select('fecha')
        .eq('seccion_id', seccionParaAsistencia?.id || estudiante.seccion_id)
        .gte('fecha', fechaInicioAsistencia)
        .lte('fecha', fechaFinAsistencia)

      if (errorAsistencia || errorDias) throw new Error('No se pudo verificar la asistencia al corte. Intenta nuevamente.')
      const resumen = crearResumenAsistenciaVacio()
      const diasBloqueados = new Set((diasNoLaborables || []).map((dia: { fecha: string }) => normalizarFechaISO(dia.fecha)))
      const totalDiasTrabajados = contarDiasTrabajados(fechaInicioAsistencia, fechaFinAsistencia, diasBloqueados)

      const asistenciaPorFecha = new Map<string, 'P' | 'A' | 'E' | 'T'>()

      ;(asistencia as RegistroAsistencia[] | null)?.forEach(registro => {
        const fecha = normalizarFechaISO(registro.fecha)
        if (!fecha || fecha > fechaFinAsistencia || diasBloqueados.has(fecha) || esFinDeSemana(fecha)) return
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

  const prepararBoletinParcial = async () => {
    if (!alumnoParcial || !fechaParcial || cargandoParcial) return
    setCargandoParcial(true)
    setBoletinParcial(null)
    setErrorParcial('')
    try {
      const boletin = await construirBoletin(alumnoParcial, undefined, fechaParcial, periodosConfirmados)
      if (!boletin) throw new Error('No se pudo preparar el boletín parcial.')
      const pendientes = textosQueNoCaben(boletin, false)
      if (pendientes.length) throw new Error('No cabe en el boletín: ' + pendientes.join(', ') +
        '. Revisa y aprueba una versión más breve.')
      setBoletinParcial(boletin)
    } catch (error) {
      setErrorParcial(error instanceof Error ? error.message : 'No se pudo preparar el boletín parcial.')
    } finally {
      setCargandoParcial(false)
    }
  }

  const generarBoletin = async (idEstudiante: string) => {
    if (!userId) return
    setCargandoBoletin(true)
    setBoletinIndividual(null)
    setErrorBoletin('')
    setModoSeccionCompleta(false)
    setBoletinesSeccion([])
    setProgresoSeccion('')
    try {
      const boletin = await construirBoletin(idEstudiante, undefined, undefined, [], modo === 'periodo' ? periodoDocumento : undefined, cierreAnual)
      if (!boletin) throw new Error('No se pudo preparar el boletín.')
      setBoletinIndividual(boletin)
      setInfoPerfil(boletin.infoPerfil)
      setInfoSeccion(boletin.infoSeccion)
      setInfoColegio(boletin.infoColegio)
      setFilasBoletin(boletin.filasBoletin)
      setAsistenciaResumen(boletin.asistenciaResumen)
      setTotalDiasTrabajadosBoletin(boletin.totalDiasTrabajados)
    } catch (error) {
      setErrorBoletin(error instanceof Error ? error.message :
        'No fue posible preparar el boletín. Vuelve a seleccionar el estudiante o intenta más tarde.')
    } finally {
      setCargandoBoletin(false)
    }
  }

  const generarObservacionIA = () => {
    if (historico || !userId || !estudianteSeleccionado || !observacionLista || ocupadoIA || estadoObservacionIA === 'aprobada') return
    if (observacionIA.trim() && !window.confirm('¿Reemplazar el texto del editor por una plantilla de prueba? El texto guardado no cambia.')) return
    try {
      const plantilla = generarSugerenciaSimuladaIA(userId)
      setPlantillaIA(plantilla)
      setObservacionIA(plantilla)
      setMensajeIA('Plantilla de prueba: no analiza los datos del estudiante. Adáptala con información verificada antes de guardar o aprobar.')
    } catch (error) {
      setMensajeIA(error instanceof Error ? error.message : 'No fue posible simular la sugerencia.')
    }
  }

  const guardarRevisionIA = async (aprobar = false) => {
    if (historico || !userId || !estudianteSeleccionado || !observacionIA.trim() || !observacionLista || ocupadoIA || !seccionIA?.ano_escolar) return
    const estudiante = estudiantes.find(e => e.id === estudianteSeleccionado)
    if (!estudiante?.seccion_id || estudiante.seccion_id !== seccionIA.id) return
    if (plantillaIA && observacionIA.trim() === plantillaIA) {
      setMensajeIA('Adapta la plantilla con información del estudiante antes de guardarla.')
      return
    }

    setGuardandoIA(true)
    setMensajeIA('')

    const ahora = new Date().toISOString()
    const cambios = aprobar
      ? {
          observacion_final: observacionIA.trim(),
          estado: 'aprobada',
          aprobado_en: ahora,
          aprobado_por: userId,
          actualizado_en: ahora,
        }
      : {
          observacion_final: observacionIA.trim(),
          estado: 'revisada',
          aprobado_en: null,
          aprobado_por: null,
          actualizado_en: ahora,
        }

    const observaciones = supabase.from('boletin_observaciones')
    const identidad = {
      estudiante_id: estudianteSeleccionado, seccion_id: estudiante.seccion_id, user_id: userId,
      ano_escolar: seccionIA.ano_escolar, periodo: periodoObservacion,
    }
    const consulta = versionObservacion
      ? observaciones.update(cambios).match(identidad).eq('actualizado_en', versionObservacion)
      : observaciones.insert({ ...identidad, ...cambios })
    const { data, error } = await consulta.select('estado,observacion_final,actualizado_en').maybeSingle()

    if (error || !data) {
      setMensajeIA('No se guardó la observación. Si otra sesión la cambió, actualiza antes de volver a intentarlo.')
      setGuardandoIA(false)
      return
    }

    actualizarObservacionImprimible(periodoObservacion, data.estado === 'aprobada' ? data.observacion_final : null)
    setPlantillaIA('')
    setEstadoObservacionIA(data.estado || (aprobar ? 'aprobada' : 'revisada'))
    setVersionObservacion(data.actualizado_en || null)
    setMensajeIA(aprobar ? 'Observación aprobada por el docente.' : 'Revisión guardada.')
    setGuardandoIA(false)
  }

  const boletinesVisibles = modoSeccionCompleta ? boletinesSeccion : boletinIndividual ? [boletinIndividual] : []
  const esperado = claveVistaBoletin(modo, grupoActivo?.id || '', grupoActivo?.ano_escolar || '',
    periodoDocumento, modoSeccionCompleta ? 'seccion' : estudianteSeleccionado)
  const nombreAlumno = (e: Estudiante) => e.nombre_completo || [e.nombres, e.apellidos].filter(Boolean).join(' ') || 'Estudiante'
  const notasFaltantes = boletinesVisibles.flatMap(boletin => {
    const falta = faltaNotaBoletin(boletin.filasBoletin, cierreAnual ? periodos : [periodoDocumento])
    return falta ? [nombreAlumno(boletin.estudiante) + ': ' + falta.area + ' · ' + falta.periodo + ' · ' + falta.competencia] : []
  })
  const faltanNotas = notasFaltantes.length > 0
  const faltanAprobaciones = modo === 'periodo'
    ? boletinesVisibles.filter(b => !b.observacionesAprobadas[periodoDocumento]?.trim()).map(b => nombreAlumno(b.estudiante))
    : []
  const textosPendientes = boletinesVisibles.flatMap(boletin => {
    const textos = textosQueNoCaben(boletin, cierreAnual)
    return textos.length ? [nombreAlumno(boletin.estudiante) + ': ' + textos.join(', ')] : []
  })
  const listaImpresa = new Set(boletinesSeccion.map(b => b.estudiante.id))
  const listaCompleta = listaImpresa.size === boletinesSeccion.length && listaImpresa.size === estudiantesActivos.length &&
    estudiantesActivos.every(e => listaImpresa.has(e.id))
  const contextoValido = Boolean(grupoActivo && boletinesVisibles.length &&
    (modoSeccionCompleta ? listaCompleta : boletinIndividual?.estudiante.id === estudianteSeleccionado) &&
    boletinesVisibles.every(b => b.infoSeccion?.id === grupoActivo.id && b.infoSeccion.ano_escolar === grupoActivo.ano_escolar &&
      (cierreAnual ? b.periodoDocumento === undefined : b.periodoDocumento === periodoDocumento)))
  const vistaVigente = contextoValido && esperado === vistaClave && !errorBoletin && !cargandoBoletin
  const boletinListo = !soloObservacionP4 && vistaVigente && !faltanNotas && !faltanAprobaciones.length && !textosPendientes.length && !ocupadoIA
  const imprimirBoletin = () => { if (boletinListo) window.print() }

  const prepararIndividual = async () => {
    if (soloObservacionP4 || faltanNotas || !contextoValido || !boletinIndividual || ocupadoIA || cargandoBoletin || errorBoletin) return
    try {
      if (cierreAnual) await verificarImagenesAnuales(boletinIndividual.infoSeccion?.grado, boletinIndividual.infoSeccion?.ano_escolar)
      setVistaClave(esperado)
    } catch (error) {
      setVistaClave('')
      setErrorBoletin(error instanceof Error ? error.message : 'No se encontró el modelo anual.')
    }
  }

  const prepararSeccionCompleta = async () => {
    if (soloObservacionP4 || !userId || !grupoActivo || estudiantesActivos.length === 0 || ocupadoIA || cargandoBoletin) return
    setVistaClave('')
    setErrorBoletin('')
    setBoletinIndividual(null)
    setCargandoBoletin(true)
    setModoSeccionCompleta(true)
    setEstudianteSeleccionado('')
    setFilasBoletin([])
    setInfoSeccion(null)
    setInfoColegio(null)
    setInfoPerfil(null)
    setBoletinesSeccion([])
    try {
      const { data: perfil } = await supabase.from('perfiles').select('*').eq('id', userId).maybeSingle()
      let seccion: Seccion | null = null
      const seccionId = estudiantesActivos[0]?.seccion_id
      if (seccionId) {
        const { data } = await supabase
          .from('secciones')
          .select('*')
          .eq('id', seccionId)
          .eq('user_id', userId)
          .maybeSingle()
        seccion = data || null
      }

      if (!seccion || seccion.id !== grupoActivo.id || seccion.ano_escolar !== grupoActivo.ano_escolar ||
          estudiantesActivos.some(e => e.seccion_id !== seccion?.id)) throw new Error('La lista no pertenece a una misma sección y año escolar.')
      if (cierreAnual) await verificarImagenesAnuales(seccion.grado, seccion.ano_escolar)
      let colegio: Colegio | null = null
      const colegioRelacionado = perfil?.colegio_id || estudiantesActivos[0]?.colegio_id
      if (colegioRelacionado) {
        const { data } = await supabase.from('colegios').select('*').eq('id', colegioRelacionado).maybeSingle()
        colegio = data || null
      } else {
        const { data } = await supabase.from('colegios').select('*').limit(1)
        colegio = data?.[0] || null
      }

      const { data: asignaturas, error: errAsig } = await supabase.from('asignaturas').select('*')
      if (errAsig) throw errAsig
      const contexto: ContextoBoletin = {
        perfil: perfil || null,
        seccion,
        colegio,
        asignaturas: (asignaturas || []) as Asignatura[],
      }

      const generados: BoletinGenerado[] = []
      for (const [index, estudiante] of estudiantesActivos.entries()) {
        setProgresoSeccion(`Preparando ${index + 1}/${estudiantesActivos.length}: ${estudiante.nombre_completo || estudiante.nombres || 'Estudiante'}`)
        const boletin = await construirBoletin(estudiante.id, contexto, undefined, [], modo === 'periodo' ? periodoDocumento : undefined, cierreAnual)
        if (!boletin) throw new Error('Faltó preparar un estudiante de la sección.')
        generados.push(boletin)
      }
      setBoletinesSeccion(generados)
      if (generados.some(b => faltaNotaBoletin(b.filasBoletin, cierreAnual ? periodos : [periodoDocumento]))) {
        setProgresoSeccion('No se generó ningún boletín de la sección: hay calificaciones pendientes.')
        return
      }
      setVistaClave(claveVistaBoletin(modo, grupoActivo.id, grupoActivo.ano_escolar || '', periodoDocumento, 'seccion'))
      setProgresoSeccion(`Preparados ${generados.length} boletines de ${estudiantesActivos.length}. Revisa los avisos antes de imprimir.`)
    } catch (error) {
      console.error('No se pudo preparar la sección completa.')
      setBoletinesSeccion([])
      setErrorBoletin(error instanceof Error ?
        error.message + ' No se imprimirá un conjunto incompleto.' :
        'No se pudo preparar la sección completa. No se imprimirá un conjunto incompleto.')
      setProgresoSeccion('No se pudo preparar la seccion completa.')
    } finally {
      setCargandoBoletin(false)
    }
  }

  if (cargando) return <div className="p-10 text-center text-slate-500 font-medium">Cargando base de datos...</div>

  const gradoSeccion = grupoActivo?.grado || infoSeccion?.grado
  const tituloSeccion = gradoSeccion && etiquetaGrado[gradoSeccion]
    ? etiquetaGrado[gradoSeccion]
    : 'Nivel Primario'
  const seccionRevision = grupoActivo?.id || contextoInicial.seccionId
  const mostrarAvance = admiteInformeAvance(gradoSeccion)
  const mostrarInformesPortada = mostrarAvance || admiteInformesPortada(gradoSeccion)
  const periodoRevision = periodoObservacion
  const faltaTraslado = boletinParcial ? faltaNotaBoletin(boletinParcial.filasBoletin, periodosAlCorte) : null
  const consultarExistentesDelLote = async (ids: string[]) => {
    if (!userId || !grupoActivo?.id || !grupoActivo.ano_escolar ||
        !ids.length || ids.some(id => !estudiantesActivos.some(e => e.id === id && e.seccion_id === grupoActivo.id))) {
      throw new Error('Vuelve a seleccionar estudiantes de la sección activa.')
    }
    const { data, error } = await supabase.from('boletin_observaciones')
      .select('estudiante_id').eq('user_id', userId).eq('seccion_id', grupoActivo.id)
      .eq('ano_escolar', grupoActivo.ano_escolar).eq('periodo', periodoObservacion).in('estudiante_id', ids)
    if (error || !data) throw new Error('No se pudo comprobar si ya había observaciones. No se generó el lote.')
    return data.map(row => row.estudiante_id)
  }
  const paramsRevision = new URLSearchParams({ periodo: periodoRevision })
  if (seccionRevision) paramsRevision.set('seccion_id', seccionRevision)
  const hrefRevision = '/dashboard/boletines/revision-ia/?' + paramsRevision.toString()
  const impedirDuranteLote = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (ocupadoIA || cargandoBoletin) e.preventDefault()
  }

  const renderEditorObservacion = (periodo: Periodo, traslado = true) => (
<div id="asistente-observaciones-individual" className="mt-4 scroll-mt-16 rounded-xl border border-violet-200 bg-white p-4 shadow-sm">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-lg font-black text-slate-800">Observación de {periodo}{cierreAnual || soloObservacionP4 ? ' · Cierre anual' : ' · Boletín parcial'}</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Escribe una observación o usa una plantilla de ELINE-IA en modo de prueba. Solo se imprime el texto aprobado.
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                onClick={generarObservacionIA}
                disabled={historico || ocupadoIA || !observacionLista || cargandoBoletin || estadoObservacionIA === 'aprobada' || !preferenciaIA?.activa || !preferenciaIA.saldo}
                className="rounded-md bg-violet-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:bg-violet-300"
              >
                Simular sugerencia · 1 crédito de prueba
              </button>

              {estadoObservacionIA && (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-slate-600">
                  {estadoObservacionIA}
                </span>
              )}
            </div>

            {preferenciaIA?.activa === false && <p className="mt-2 text-sm text-slate-600">Sugerencias desactivadas. Puedes escribir tu observación.</p>}
            {preferenciaIA?.activa && !preferenciaIA.saldo && <p className="mt-2 text-sm text-slate-600">No quedan créditos de prueba. Puedes escribir tu observación o <Link href="/dashboard/configuracion-ia#consumo-ia" className="font-semibold underline">simular una recarga</Link>.</p>}
            <textarea
              aria-label="Observación del docente"
              value={observacionLista ? observacionIA : ''}
              disabled={historico || ocupadoIA || !observacionLista}
              onChange={(e) => setObservacionIA(e.target.value)}
              rows={5}
              placeholder="Escribe aquí la observación del período."
              className="mt-4 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm leading-6 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
            />

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                onClick={() => guardarRevisionIA(false)}
                disabled={historico || ocupadoIA || !observacionLista || !observacionIA.trim()}
                className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Guardar revisión
              </button>
              <button
                onClick={() => guardarRevisionIA(true)}
                disabled={historico || ocupadoIA || !observacionLista || !observacionIA.trim()}
                className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                Aprobar observación
              </button>
            </div>

            {mensajeIA && (
              <div className="mt-3 rounded-lg border border-violet-100 bg-violet-50 p-3 text-sm font-semibold text-violet-900">
                {mensajeIA}
              </div>
            )}

            {traslado && <button type="button" disabled={ocupadoIA} onClick={() => setEditorParcial(null)}
              className="mt-3 min-h-10 rounded-md border border-slate-300 px-3 text-sm font-semibold">Volver al boletín parcial</button>}
            <p className="mt-3 text-xs leading-5 text-slate-500">
              Solo se imprime el texto guardado y aprobado de cada período. Para regenerar una observación aprobada, guarda primero una revisión.
              En revisión, la plantilla es un ejemplo genérico y no usa información del estudiante. El docente conserva la responsabilidad de validar y aprobar el texto.
            </p>
          </div>
  )

  return (
    <div className="boletines-module min-h-full bg-[#f2f7f4] p-3 text-slate-900 sm:p-6 print:bg-white print:p-0">
      <div className="mx-auto mb-6 max-w-5xl print:hidden">
        <header className="report-heading">
          <span className="report-kicker">GESTIÓN DOCENTE · PRIMARIA</span>
          <h1>Boletines</h1>
          <p>Revisa las notas y observaciones antes de preparar el informe de cada estudiante.</p>
          {grupoActivo && <span className="report-context">{tituloSeccion} · {grupoActivo.identificador ? 'Sección ' + grupoActivo.identificador : 'Sin sección'} · {grupoActivo.ano_escolar}</span>}
        </header>
        <div role="group" aria-label="Tipo de boletín" className="report-modes">
          {([
            ['periodo', 'Por período', 'Imprime P1, P2 o P3. En P4, prepara la observación para el cierre anual.'],
            ['traslado', 'Traslado por fecha', 'Genera un boletín de traslado con un corte por fecha.'],
            ['anual', 'Cierre del año escolar', 'Informe oficial MINERD de ambas caras; requiere P1–P4.'],
          ] as const).map(([valor, nombre, detalle]) =>
            <button type="button" key={valor} aria-pressed={modo === valor}
              disabled={cargandoParcial || cargandoBoletin || ocupadoIA}
              onClick={() => cambiarModo(valor)}><strong>{nombre}</strong><span>{detalle}</span></button>)}
        </div>
        {historico && <p role="status" className="mb-3 rounded-lg bg-amber-50 p-3 text-sm">Año cerrado · Solo lectura. Puedes preparar informes sin modificar observaciones.</p>}
        {modo === 'periodo' && <label className="report-period" htmlFor="periodo-documento-boletin"><span>Período del boletín</span>
          <select id="periodo-documento-boletin" aria-label="Período del boletín" value={periodoDocumento} disabled={cargandoBoletin || ocupadoIA} onChange={e => {
            const periodo = e.target.value as Periodo
            invalidarVista()
            setPeriodoDocumento(periodo)
            setPlantillaDelLote(null)
          }}>
            {periodos.map(periodo => <option value={periodo} key={periodo}>{periodo}</option>)}
          </select>
        </label>}
        {soloObservacionP4 && <section className="report-closure" aria-label="Impresión al finalizar P4">
          <div><strong>P4 termina con el boletín anual</strong>
          <p>Revisa aquí la observación de P4. Imprime los cuatro períodos juntos, en las dos caras oficiales del MINERD, desde Cierre del año escolar.</p></div>
          <button type="button" className="report-action" disabled={ocupadoIA || cargandoBoletin} onClick={() => cambiarModo('anual')}>Ir al cierre anual</button>
        </section>}
        {modoParcial && <section aria-labelledby="titulo-parcial" className="rounded-xl border border-emerald-200 bg-white p-4">
          <h2 id="titulo-parcial" className="text-lg font-black">Boletín parcial por traslado</h2>
          <p className="my-2 text-sm text-slate-600">Incluye las notas registradas hasta el período del corte y solo la asistencia hasta la fecha indicada. Las notas se registran por período, no por día. No incluye promedio ni condición anual.</p>
          {editorParcial ? renderEditorObservacion(editorParcial) : <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-bold" htmlFor="boletin-alumno-traslado"><span>Estudiante</span>
              <select id="boletin-alumno-traslado" aria-label="Estudiante" className="mt-1 block min-h-11 w-full rounded-md border border-slate-300 bg-white px-2" value={alumnoParcial}
                disabled={cargandoParcial || cargando} onChange={e => {setAlumnoParcial(e.target.value);setPeriodosConfirmados([]);setBoletinParcial(null);setErrorParcial('')}}>
                <option value="">Selecciona un estudiante</option>
                {estudiantes.map(e => <option key={e.id} value={e.id}>{e.nombre_completo || [e.nombres, e.apellidos].filter(Boolean).join(' ')}{esEstudianteRetirado(e) ? ' (retirado)' : ''}</option>)}
              </select>
            </label>
            <label className="text-sm font-bold">Fecha de corte
              <input type="date" className="mt-1 block min-h-11 w-full rounded-md border border-slate-300 px-2" value={fechaParcial}
                disabled={cargandoParcial} onChange={e => {setFechaParcial(e.target.value);setPeriodosConfirmados([]);setBoletinParcial(null);setErrorParcial('')}} />
            </label>
          </div>
          {alumnoParcial && periodosAlCorte.length > 0 && <fieldset className="mt-4 rounded-lg border border-slate-200 p-3">
            <legend className="px-1 text-sm font-bold">Observaciones aprobadas · períodos cerrados</legend>
            <p className="mb-2 text-sm text-slate-600">Marca solo los períodos que ya cerraste. El PDF reutiliza la observación aprobada de cada P, si existe. No genera ni aprueba textos al imprimir.</p>
            {periodosAlCorte.map(periodo => {
              const confirmado = periodosConfirmados.includes(periodo)
              return <div key={periodo} className="flex flex-wrap items-center gap-3 py-1">
                <label className="flex min-h-10 items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" checked={confirmado} disabled={cargandoParcial}
                    onChange={e => {setPeriodosConfirmados(e.target.checked ? [...periodosConfirmados, periodo] : periodosConfirmados.filter(p => p !== periodo));setBoletinParcial(null);setErrorParcial('')}} />
                  {periodo} cerrado
                </label>
                {confirmado && estudiantesActivos.some(e => e.id === alumnoParcial) &&
                  <button type="button" disabled={cargandoParcial} onClick={() => revisarObservacionParcial(periodo)}
                    className="min-h-10 rounded-md border border-violet-300 px-2 text-sm font-semibold text-violet-800">Generar o revisar observación de {periodo}</button>}
              </div>
            })}
          </fieldset>}
          {faltaTraslado && <p role="status" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm font-semibold text-amber-950">
            Hay calificaciones pendientes (por ejemplo: {faltaTraslado.area} · {faltaTraslado.periodo} · {faltaTraslado.competencia}).
            Puedes imprimir el boletín de traslado con las notas disponibles.
          </p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={prepararBoletinParcial} disabled={!alumnoParcial || !fechaParcial || cargandoParcial}
              className="min-h-11 rounded-lg bg-emerald-800 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{cargandoParcial ? 'Preparando…' : 'Preparar boletín parcial'}</button>
            {boletinParcial && <button type="button" onClick={() => window.print()}
              className="min-h-11 rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white">Imprimir o guardar PDF parcial</button>}
          </div>
          {errorParcial && <p role="alert" className="mt-3 text-sm text-rose-800">{errorParcial}</p>}
          {boletinParcial && <p role="status" className="mt-3 text-sm text-slate-700">Boletín parcial listo. Revisa los períodos incluidos y la fecha de corte antes de imprimir.
            {periodosConfirmados.some(p => !boletinParcial.observacionesAprobadas[p]) &&
              ' Sin observación aprobada en: ' + periodosConfirmados.filter(p => !boletinParcial.observacionesAprobadas[p]).join(', ') + '.'}
          </p>}
          </>}
        </section>}
        {!modoParcial && <>
        <p className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800">
          {tituloSeccion} <span aria-hidden="true">·</span> {cierreAnual ? 'Cierre anual · P1 a P4' : (soloObservacionP4 ? 'Observación para el cierre anual: ' : 'Parcial del período: ') + periodoRevision}
        </p>

        <nav aria-label="Pasos para preparar boletines" className={`mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 ${mostrarInformesPortada ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
          {!historico && <a href="#generar-observaciones" className="flex min-h-11 items-center rounded-lg bg-emerald-800 px-3 py-2.5 text-sm font-bold text-white hover:bg-emerald-900">{modo === 'periodo' ? 'Generar observaciones' : '1. Cara 2: generar observaciones'}</a>}
          {!historico && <Link href={hrefRevision} onClick={impedirDuranteLote} aria-disabled={ocupadoIA || cargandoBoletin} className="flex min-h-11 items-center rounded-lg border border-violet-300 bg-white px-3 py-2.5 text-sm font-bold text-violet-800 aria-disabled:opacity-50">{modo === 'periodo' ? 'Revisar observaciones' : '2. Cara 2: revisar observaciones de P1 a P4'}</Link>}
          {cierreAnual && !historico && mostrarInformesPortada && <a href="#informes-portada" className="flex min-h-11 items-center rounded-lg border border-violet-300 bg-white px-3 py-2.5 text-sm font-bold text-violet-800">3. Cara 1: {mostrarAvance ? 'nivel de avance' : 'portada'}</a>}
          {!soloObservacionP4 && <a href="#imprimir-boletines" className="flex min-h-11 items-center rounded-lg border border-emerald-300 bg-white px-3 py-2.5 text-sm font-bold text-emerald-900">Preparar e imprimir</a>}
        </nav>

        {!historico && <div id="generar-observaciones" className="scroll-mt-16">
          <GeneracionMasivaIA
            alumnos={estudiantesActivos.map(e => ({ id: e.id, nombre: nombreAlumno(e) }))}
            userId={userId}
            key={modo + periodoObservacion}
            periodo={periodoObservacion}
            preferencias={preferenciaIA}
            deshabilitado={generandoIA || guardandoIA || cargandoBoletin}
            consultarExistentes={consultarExistentesDelLote}
            onBusy={setLoteActivo}
            onReview={(id, texto) => {
              if (observacionIA.trim() && !window.confirm('¿Abrir esta plantilla? El texto sin guardar del editor se perderá.')) return
              invalidarVista()
              setPlantillaDelLote({ id, periodo: periodoObservacion, texto })
              setEstudianteSeleccionado(id)
              setRevisionObservacion(v => v + 1)
              requestAnimationFrame(() => document.getElementById('asistente-observaciones-individual')?.scrollIntoView({ block: 'start' }))
            }}
          />
        </div>}

        <section aria-labelledby="titulo-observaciones-individuales" className="mt-4 rounded-xl border border-violet-200 bg-white p-4 shadow-sm">
          <h2 id="titulo-observaciones-individuales" className="text-lg font-black text-slate-800">{modo === 'periodo' ? 'Observación del período · Por estudiante' : 'Cara 2 · Reverso: observaciones por estudiante'}</h2>
          <p className="mt-1 text-sm text-slate-600">{modo === 'periodo' ? (soloObservacionP4 ? 'La observación aprobada de P4 se incluye en el reverso del boletín anual.' : 'Se incluye solo la observación aprobada del período seleccionado.') : 'Aquí se trabaja P4. El reverso conserva las observaciones aprobadas de P1 a P4.'}</p>
          <div className="mt-3 flex flex-col gap-3 md:flex-row md:items-center">
          <label htmlFor="estudiante-boletin" className="text-sm font-bold text-slate-700">Seleccionar estudiante</label>
          <select id="estudiante-boletin"
            className="min-h-11 flex-1 rounded-md border border-slate-300 bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-blue-500"
            value={estudianteSeleccionado}
            disabled={cargandoBoletin || ocupadoIA}
            onChange={(e) => { invalidarVista(); setEstudianteSeleccionado(e.target.value); setPlantillaDelLote(null) }}
          >
            <option value="">Elige un estudiante de la sección activa</option>
            {estudiantesActivos.map(est => (
              <option key={est.id} value={est.id}>{est.numero_orden}. {est.nombre_completo}</option>
            ))}
          </select>
          </div>
          {!soloObservacionP4 && estudianteSeleccionado && faltanNotas && <div role="alert" className="mt-2 text-sm font-semibold text-rose-800">
            <p>No se puede generar el boletín hasta completar estas calificaciones:</p>
            <ul>{notasFaltantes.map((nota, i) => <li key={i}>{nota}</li>)}</ul>
          </div>}
        </section>
        {estudianteSeleccionado && renderEditorObservacion(periodoObservacion, false)}

        {cierreAnual && !historico && mostrarInformesPortada && <section id="informes-portada" aria-labelledby="titulo-informes-portada" className="mt-4 scroll-mt-16 rounded-xl border border-violet-200 bg-white p-4 shadow-sm">
          <h2 id="titulo-informes-portada" className="text-lg font-black text-slate-800">{mostrarAvance ? 'Cara 1 · Portada: nivel de avance' : 'Cara 1 · Portada: avance acumulado'}</h2>
          <p className="mt-2 text-sm text-slate-600">{mostrarAvance ? 'Resume los avances en los aprendizajes y los apoyos que necesita el estudiante. Solo se imprime el texto aprobado en la primera hoja.' : 'El texto aprobado va en la primera cara. Resume lo trabajado desde el inicio del año hasta el corte elegido y se mantiene separado de las observaciones por período del reverso.'}</p>
          <Link href={'/dashboard/boletines/informes-ia/?' + (mostrarAvance ? paramsDeAvance(seccionRevision, periodoRevision) : paramsRevision).toString()}
            onClick={impedirDuranteLote} aria-disabled={ocupadoIA || cargandoBoletin}
            className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-violet-700 px-4 py-2 text-sm font-bold text-white aria-disabled:opacity-50">
            {mostrarAvance ? 'Generar y revisar informes de avance' : 'Generar y revisar la portada'}
          </Link>
        </section>}

        {!soloObservacionP4 && <section id="imprimir-boletines" aria-labelledby="titulo-imprimir-boletines" className="mt-5 scroll-mt-16 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <h2 id="titulo-imprimir-boletines" className="text-lg font-black text-slate-800">Preparar e imprimir</h2>
          <p className="mt-1 text-sm text-slate-600">{cierreAnual
            ? 'Informe oficial MINERD de dos caras. Se requieren las notas de P1 a P4.'
            : 'Un informe de P1, P2 o P3, con las notas, la asistencia y la observación aprobada del período.'}</p>
          {modoSeccionCompleta && faltanNotas && <div role="alert" className="mt-2 text-sm font-semibold text-rose-800">
            <p>No se puede generar el boletín hasta completar estas calificaciones:</p>
            <ul>{notasFaltantes.map((nota, i) => <li key={i}>{nota}</li>)}</ul>
          </div>}
          {faltanAprobaciones.length > 0 && <p role="alert" className="mt-2 text-sm font-semibold text-rose-800">
            Falta aprobar la observación de {periodoDocumento}: {faltanAprobaciones.join(', ')}.
          </p>}
          {textosPendientes.length > 0 && <div role="alert" className="mt-2 text-sm font-semibold text-rose-800">
            <p>Hay textos aprobados que no caben. Revisa y aprueba una versión más breve antes de imprimir.</p>
            <ul>{textosPendientes.map((texto, i) => <li key={i}>{texto}</li>)}</ul>
          </div>}
          <div className="mt-3 flex flex-col gap-3 md:flex-row md:items-center">
          {estudianteSeleccionado && <button type="button" onClick={prepararIndividual}
            disabled={!contextoValido || faltanNotas || cargandoBoletin || ocupadoIA || !!errorBoletin}
            className="report-action">Preparar boletín</button>}
          {estudianteSeleccionado && vistaVigente && (
            <button
              onClick={imprimirBoletin}
              disabled={!boletinListo}
              className="rounded-md bg-slate-900 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-slate-700"
            >
              Imprimir
            </button>
          )}
          {estudiantesActivos.length > 0 && (
            <button
              onClick={prepararSeccionCompleta}
              disabled={cargandoBoletin || ocupadoIA}
              className="rounded-md bg-blue-600 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-300"
            >
              Preparar sección completa
            </button>
          )}
          {modoSeccionCompleta && boletinesSeccion.length > 0 && (
            <button
              onClick={imprimirBoletin}
              disabled={!boletinListo}
              className="rounded-md bg-slate-900 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-slate-700"
            >
              Imprimir sección
            </button>
          )}
          </div>
        </section>}
        {estudiantes.length > 0 && estudiantesActivos.length === 0 && (
          <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm font-semibold text-amber-800">
            No hay estudiantes activos disponibles para generar boletines.
          </div>
        )}
        {errorBoletin && <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{errorBoletin}</div>}
        {progresoSeccion && (
          <div className="mt-3 rounded-lg border border-blue-100 bg-blue-50 p-3 text-sm font-semibold text-blue-800">
            {progresoSeccion}
          </div>
        )}

        </>}
      </div>

      {modoParcial ? (boletinParcial && <div data-modo-boletin="traslado" className="boletin-print-root mx-auto max-w-[1500px] space-y-6 print:max-w-none print:space-y-0">{periodosImpresosTraslado(boletinParcial).map(periodo => <BoletinDePeriodo key={periodo} boletin={boletinParcial} periodo={periodo} traslado />)}</div>) : soloObservacionP4 ? null : cargandoBoletin && boletinesSeccion.length === 0 ? (
        <div className="py-12 text-center text-slate-500">Generando informe...</div>
      ) : vistaVigente ? (
        <div className={claseVistaBoletin(boletinListo)}>
          {boletinesVisibles.map(boletin => cierreAnual
            ? <BoletinDocumento key={boletin.estudiante.id} cierreAnual boletin={boletin} />
            : <BoletinDePeriodo key={boletin.estudiante.id} periodo={periodoDocumento} boletin={boletin} />)}
        </div>
      ) : null}

      <style jsx global>{`
        .boletin-page,
        .boletin-page * {
          print-color-adjust: exact;
          -webkit-print-color-adjust: exact;
        }

        .official-template-page {
          position: relative;
          aspect-ratio: 2048 / 1581;
          width: 100%;
          overflow: hidden;
          background: #fff;
        }

        .template-bg {
          position: absolute;
          inset: 0;
          z-index: 0;
          display: block;
          width: 100%;
          height: 100%;
          object-fit: fill;
          image-rendering: auto;
          user-select: none;
        }

        .observaciones-impresas {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          z-index: 2;
          pointer-events: none;
          font-family: Arial, Helvetica, sans-serif;
          fill: #111827;
        }

        .template-text,
        .template-grade {
          position: absolute;
          z-index: 1;
          color: #111827;
          font-family: Arial, Helvetica, sans-serif;
          line-height: 1;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .template-text {
          font-size: clamp(7px, 1.8vw, 28px);
          font-weight: 600;
          transform: translateY(-72%);
        }

        .template-grade {
          min-width: 2.8%;
          text-align: center;
          font-size: clamp(7px, 1.5vw, 50px);
          font-weight: 700;
          transform: translate(-50%, -50%);
        }

        @media print {
          @page {
            size: letter landscape;
            margin: 0;
          }

          html,
          body {
            background: #fff !important;
            height: auto !important;
            margin: 0 !important;
            overflow: visible !important;
          }

          body {
            display: block !important;
            min-height: 0 !important;
          }

          .boletines-module {
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
          }

          body * {
            visibility: hidden !important;
          }

          .boletin-print-root,
          .boletin-print-root * {
            visibility: visible !important;
          }

          .overflow-hidden,
          .overflow-x-hidden,
          .overflow-y-auto {
            overflow: visible !important;
          }

          aside,
          nav,
          button,
          .fixed,
          .print\\:hidden {
            display: none !important;
          }

          main,
          .boletin-print-root {
            display: block !important;
            width: auto !important;
            max-width: none !important;
            height: auto !important;
            margin: 0 !important;
            padding: 0 !important;
          }

          .boletin-page {
            display: block;
            margin: 0;
            break-inside: avoid;
            page-break-inside: avoid;
            box-shadow: none !important;
          }

          /* Separar hojas existentes, sin pedir un salto al final. */
          .boletin-page + .boletin-page {
            page-break-before: always;
            break-before: page;
          }

          /* Solo el arte oficial necesita cubrir la cara completa. */
          .boletin-page.official-template-page {
            aspect-ratio: auto;
            width: 11in;
            height: 8.5in;
            overflow: hidden !important;
          }

          .boletin-print-root.boletin-no-imprimible { display: none !important; }
        }
      `}</style>
    </div>
  )
}

const claseVistaBoletin = (imprimible: boolean) =>
  'boletin-print-root mx-auto max-w-[1500px] space-y-6 print:max-w-none print:space-y-0' + (imprimible ? '' : ' boletin-no-imprimible')

const tieneNotasAnuales = (boletin: BoletinGenerado) =>
  !boletin.corteParcial && boletin.filasBoletin.length > 0 && boletin.filasBoletin.every(fila => fila.finalArea !== null)

const informesParaImprimir = (boletin: BoletinGenerado, cierreAnual: boolean) =>
  cierreAnual && tieneNotasAnuales(boletin) ? boletin.informesPortada
    : boletin.informesPortada.filter(informe => informe.tipo !== 'condicion_final')

const periodosImpresosTraslado = (boletin: BoletinGenerado) => periodosTrasladoConDatos(
  obtenerPeriodoAsistencia(boletin.corteParcial || ''),
  p => boletin.filasBoletin.some(f => competencias.some(c => f.notas[c][p] !== null))
    || Object.values(boletin.asistenciaResumen[p]).some(Boolean) || Boolean(boletin.observacionesAprobadas[p]),
)

function textosQueNoCaben(boletin: BoletinGenerado, cierreAnual: boolean) {
  if (boletin.periodoDocumento || boletin.corteParcial) {
    const incluidos = boletin.periodoDocumento ? [boletin.periodoDocumento] : periodosImpresosTraslado(boletin)
    return incluidos.flatMap(p => {
      const texto = boletin.observacionesAprobadas[p] || ''
      return texto.length > 620 || texto.split('\n').length > 8 ? ['Observación · ' + p] : []
    })
  }
  const grado = obtenerGradoBoletin(boletin.infoSeccion?.grado)
  if (!grado) return ['No hay un modelo del grado seleccionado']
  return [
    ...prepararObservacionesImpresas(grado, boletin.observacionesAprobadas, cierreAnual).sinEspacio.map(p => 'Reverso · ' + p),
    ...prepararInformesPortada(grado, informesParaImprimir(boletin, cierreAnual), cierreAnual).sinEspacio.map(t => 'Portada · ' + t),
  ]
}

function BoletinDePeriodo({ boletin, periodo, traslado = false }: { boletin: BoletinGenerado; periodo: Periodo; traslado?: boolean }) {
  const seccion = boletin.infoSeccion
  const estudiante = boletin.estudiante
  const grado = obtenerGradoBoletin(seccion?.grado)
  const asistencia = boletin.asistenciaResumen[periodo]
  const texto = boletin.observacionesAprobadas[periodo]
  if (!traslado && !esParcialImprimible(periodo)) return null
  const titulo = traslado ? 'Boletín parcial por traslado' : 'Informe de aprendizaje'
  const tieneAsistencia = Object.values(asistencia).some(Boolean)
  return <article className="boletin-page report-paper" aria-label={titulo + ' · ' + periodo} data-modo-boletin={traslado ? 'traslado' : 'periodo'}>
    <header className="report-paper-head">
      <div><small>{boletin.infoColegio?.nombre || 'Centro educativo no registrado'}</small><h2>{titulo}</h2></div>
      <span>{traslado ? periodo : 'Parcial de período · ' + periodo}</span>
    </header>
    <div className="report-paper-student">
      <strong>{estudiante.nombre_completo || [estudiante.nombres, estudiante.apellidos].filter(Boolean).join(' ')}</strong>
      <span>{grado ? etiquetaGrado[grado] : 'Primaria'} · Sección {seccion?.identificador} · Año {seccion?.ano_escolar}</span>
      {traslado && <span className="report-cutoff">Asistencia al <strong>{boletin.corteParcial?.split('-').reverse().join('/')}</strong> · Calificaciones disponibles por período al generar el boletín.</span>}
    </div>
    <div className="report-paper-table">
      <table>
        <thead><tr><th scope="col">Asignatura</th>{competencias.map(c => <th scope="col" key={c}>{c}</th>)}<th scope="col">Promedio</th></tr></thead>
        <tbody>{boletin.filasBoletin.map(fila => {
          const notas = competencias.map(c => fila.notas[c][periodo] === null ? null :
            fila.recuperaciones[c][periodo] ?? fila.notas[c][periodo])
          const promedio = notas.every((n): n is number => n !== null)
            ? Math.round(notas.reduce((total, nota) => total + nota, 0) / notas.length) : null
          return <tr key={fila.id}><th scope="row">{fila.nombre}</th>
            {notas.map((nota, i) => <td key={competencias[i]}>{nota ?? '—'}</td>)}<td><strong>{promedio ?? '—'}</strong></td></tr>
        })}</tbody>
      </table>
    </div>
    <div className="report-paper-attendance" aria-label={'Asistencia de ' + periodo}>
      {traslado && !tieneAsistencia ? <span>Sin asistencia registrada en {periodo} al corte.</span> : <>
        <span>Presencias <strong>{asistencia.asistencia}</strong></span>
        <span>Ausencias <strong>{asistencia.ausencia}</strong></span>
        <span>Tardanzas <strong>{asistencia.tardanza}</strong></span>
      </>}
    </div>
    {(!traslado || texto) && <section className="report-paper-note">
      <h3>Observación · {periodo}</h3>
      <p>{texto || 'Sin observación aprobada.'}</p>
    </section>}
    <footer><span>Docente · {boletin.infoPerfil?.nombre_completo || boletin.infoPerfil?.full_name || 'Sin registrar'}</span>
      <span>{traslado ? 'No acredita resultados finales.' : 'No incluye el cierre anual.'}</span></footer>
  </article>
}

async function verificarImagenesAnuales(codigo?: string | null, ano?: string | null) {
  const grado = obtenerGradoBoletin(codigo)
  if (!grado) throw new Error('No hay un modelo MINERD para el grado seleccionado.')
  if (leerAnoBoletin(ano)?.texto !== '2026-2027') {
    throw new Error('No hay un modelo MINERD verificado para el año ' + (ano || 'seleccionado') + '.')
  }
  await Promise.all(([1, 2] as const).map(pagina => new Promise<void>((resolver, rechazar) => {
    const imagen = new window.Image()
    imagen.onload = () => resolver()
    imagen.onerror = () => rechazar(new Error('No se pudo cargar la cara ' + pagina + ' del modelo MINERD de ' + grado + '.'))
    imagen.src = modelosAnualesMinerd[grado].imagenes[pagina - 1]
  })))
}

function BoletinDocumento({ boletin, cierreAnual = false }: { boletin: BoletinGenerado; cierreAnual?: boolean }) {
  const gradoActual = obtenerGradoBoletin(boletin.infoSeccion?.grado)
  if (!gradoActual) return null
  const anoEscolar = leerAnoBoletin(boletin.infoSeccion?.ano_escolar)
  if (!anoEscolar) return null
  const modelo = cierreAnual ? modelosAnualesMinerd[gradoActual] : null
  const layoutCalificaciones = modelo?.calificaciones ?? obtenerLayoutCalificaciones(gradoActual)
  const layoutAsistencia = modelo?.asistencia ?? obtenerLayoutAsistencia(gradoActual)
  const layoutPortada = modelo?.portada ?? obtenerLayoutPortada(gradoActual)
  const observacionX = modelo?.observacionX ?? 126
  const totalesAsistencia = calcularTotalesAsistencia(boletin.asistenciaResumen)
  const corte = boletin.corteParcial
  const observaciones = prepararObservacionesImpresas(gradoActual, boletin.observacionesAprobadas, cierreAnual)
  const mostrarFinales = cierreAnual && tieneNotasAnuales(boletin)
  const portada = prepararInformesPortada(gradoActual, informesParaImprimir(boletin, cierreAnual), cierreAnual)

  return (
    <>
      <section data-modo-boletin={cierreAnual ? "anual" : "traslado"} className="boletin-page official-template-page official-cover-page bg-white shadow-sm print:shadow-none">
        <TemplateImage src={modelo?.imagenes[0] ?? obtenerImagenBoletin(gradoActual, 1)} alt={`Formato oficial boletin ${gradoActual} pagina 1`} />
        {corte && <div style={{position:'absolute',left:'3%',top:'1%',zIndex:3,fontSize:'clamp(7px,1.2vw,17px)',fontWeight:700,background:'#fff',color:'#172554',padding:'0 3px'}}>
          Boletín parcial por traslado · Corte: {corte.split('-').reverse().join('/')}
        </div>}
        <TemplateText {...layoutPortada.anoInicio}>{ultimosDosDigitos(anoEscolar.inicio)}</TemplateText>
        <TemplateText {...layoutPortada.anoFin}>{ultimosDosDigitos(anoEscolar.fin)}</TemplateText>
        <TemplateText {...layoutPortada.seccion}>{boletin.infoSeccion?.identificador}</TemplateText>
        <TemplateText {...layoutPortada.numeroOrden}>{boletin.estudiante.numero_orden}</TemplateText>
        <TemplateText {...layoutPortada.nombres}>{boletin.estudiante.nombres}</TemplateText>
        <TemplateText {...layoutPortada.apellidos}>{boletin.estudiante.apellidos}</TemplateText>
        <TemplateText {...layoutPortada.sigerd}>{boletin.estudiante.sigerd_id}</TemplateText>
        <TemplateText {...layoutPortada.docente}>{boletin.infoPerfil?.nombre_completo || boletin.infoPerfil?.full_name}</TemplateText>
        <TemplateText {...layoutPortada.centro}>{boletin.infoColegio?.nombre}</TemplateText>
        <TemplateText {...layoutPortada.codigoCentro}>{boletin.infoColegio?.codigo_centro}</TemplateText>
        <TemplateText {...layoutPortada.tanda}>{boletin.infoSeccion?.tanda || boletin.infoColegio?.tanda}</TemplateText>
        <TemplateText {...layoutPortada.telefono}>{boletin.infoColegio?.telefono_centro}</TemplateText>
        <TemplateText {...layoutPortada.distrito}>{boletin.infoColegio?.distrito_educativo}</TemplateText>
        <TemplateText {...layoutPortada.regional}>{boletin.infoColegio?.regional_educacion}</TemplateText>
        <TemplateText {...layoutPortada.provincia}>{boletin.infoColegio?.provincia}</TemplateText>
        <TemplateText {...layoutPortada.municipio}>{boletin.infoColegio?.municipio}</TemplateText>
        <svg className="observaciones-impresas" viewBox="0 0 1408 1086" aria-label="Informes aprobados de portada">
          {portada.marca && <path d={portada.marca} fill="none" stroke="#111827" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"/>}
          {portada.bloques.map(b=><text key={b.titulo} x={b.x} y={b.y} fontSize={b.tamano}>
            {b.lineas.map((linea,i)=><tspan key={i} x={b.x} dy={i===0?0:b.paso}>{linea}</tspan>)}
          </text>)}
        </svg>
      </section>

      <section className="boletin-page official-template-page official-grades-page bg-white shadow-sm print:shadow-none">
        <TemplateImage src={modelo?.imagenes[1] ?? obtenerImagenBoletin(gradoActual, 2)} alt={`Formato oficial boletin ${gradoActual} pagina 2`} />
        {boletin.filasBoletin.map((fila, rowIndex) => (
          <TemplateGradeRow key={fila.id} fila={mostrarFinales ? fila : {...fila, finales: { C1: null, C2: null, C3: null }, finalArea: null}} rowIndex={rowIndex} layout={layoutCalificaciones} />
        ))}
        {periodos.map((periodo, index) => (
          <div key={periodo}>
            <TemplateGrade left={layoutAsistencia.columnLefts.asistencia} top={layoutAsistencia.rowTops[index]}>{corte && !Object.values(boletin.asistenciaResumen[periodo]).some(Boolean) ? null : boletin.asistenciaResumen[periodo].asistencia}</TemplateGrade>
            <TemplateGrade left={layoutAsistencia.columnLefts.ausencia} top={layoutAsistencia.rowTops[index]}>{corte && !Object.values(boletin.asistenciaResumen[periodo]).some(Boolean) ? null : boletin.asistenciaResumen[periodo].ausencia}</TemplateGrade>
          </div>
        ))}
        <TemplateGrade left={layoutAsistencia.columnLefts.porcentajeAsistencia} top={layoutAsistencia.totalTop}>{!corte && totalesAsistencia.totalReportado ? `${totalesAsistencia.porcentajeAsistencia}%` : ''}</TemplateGrade>
        <TemplateGrade left={layoutAsistencia.columnLefts.porcentajeAusencia} top={layoutAsistencia.totalTop}>{!corte && totalesAsistencia.totalReportado ? `${totalesAsistencia.porcentajeAusencia}%` : ''}</TemplateGrade>
        <svg className="observaciones-impresas" viewBox="0 0 1408 1086" aria-label="Observaciones aprobadas por período">
          {observaciones.celdas.map(celda => (
            <text key={celda.periodo} x={observacionX} y={celda.y} fontSize={celda.tamano}>
              {celda.lineas.map((linea, index) => <tspan key={index} x={observacionX} dy={index === 0 ? 0 : celda.tamano * 1.12}>{linea}</tspan>)}
            </text>
          ))}
        </svg>
      </section>
    </>
  )
}

// Portada: coordenadas en el mismo sistema 1408 × 1086 que la plantilla oficial.
type CajaPortada = {x:number; ancho:number; primeraLinea:number; paso:number; filas:number}
type BloquePortada = {titulo:string;x:number;y:number;tamano:number;paso:number;lineas:string[]}
// Coordenadas de las líneas de "Información sobre el nivel de avance" en las portadas 1.º y 2.º.
const cajasAvance: Partial<Record<GradoBoletin,CajaPortada>> = {
  '1ro': {x:65,ancho:604,primeraLinea:414,paso:31.3,filas:17},
  '2do': {x:69,ancho:594,primeraLinea:391,paso:26.6,filas:20},
}
const cajasPortada: Partial<Record<GradoBoletin,{general:CajaPortada;final:CajaPortada;marcaY:number;marcaX:number[]}>> = {
  '3ro': {general:{x:63,ancho:590,primeraLinea:617,paso:26.5,filas:12},final:{x:63,ancho:590,primeraLinea:499,paso:29,filas:2},marcaY:389,marcaX:[89,284,481]},
  '4to': {general:{x:69,ancho:592,primeraLinea:619,paso:26.5,filas:12},final:{x:69,ancho:592,primeraLinea:500,paso:29,filas:2},marcaY:390,marcaX:[95,291,488]},
  '5to': {general:{x:72,ancho:592,primeraLinea:640,paso:26.5,filas:12},final:{x:72,ancho:592,primeraLinea:521,paso:28,filas:2},marcaY:410,marcaX:[98,294,491]},
  '6to': {general:{x:73,ancho:592,primeraLinea:620,paso:26.5,filas:12},final:{x:73,ancho:592,primeraLinea:502,paso:28,filas:2},marcaY:392,marcaX:[99,295,492]},
}
function prepararInformesPortada(grado:GradoBoletin,informes:InformePortada[],anual=false){
  const bloques:BloquePortada[]=[]
  const sinEspacio:string[]=[]
  let marca:string|null=null
  const caja=anual ? modelosAnualesMinerd[grado].cajasPortada : cajasPortada[grado]
  const cajaAvance=anual ? modelosAnualesMinerd[grado].cajaAvance : cajasAvance[grado]
  if(!caja&&!cajaAvance)return {bloques,sinEspacio,marca}
  const general=informes.filter(i=>i.tipo==='observacion_general').sort((a,b)=>periodos.indexOf(b.periodo)-periodos.indexOf(a.periodo))[0]
  const final=informes.find(i=>i.tipo==='condicion_final'&&i.periodo==='P4'&&['Promovido','Aplazado','Repitente'].includes(i.situacion||''))
  const ctx=typeof document==='undefined'?null:document.createElement('canvas').getContext('2d')
  const colocar=(titulo:string,texto:string,z:CajaPortada)=>{
    for(const tamano of [17,16,15,14,13]){
      if(!ctx)break
      ctx.font=tamano+'px Arial'
      const lineas:string[]=[]
      let linea='',valido=true
      for(const palabra of texto.trim().split(/\s+/)){
        if(ctx.measureText(palabra).width>z.ancho){valido=false;break}
        const siguiente=linea?linea+' '+palabra:palabra
        if(ctx.measureText(siguiente).width>z.ancho){lineas.push(linea);linea=palabra}else linea=siguiente
      }
      if(linea)lineas.push(linea)
      if(valido&&lineas.length<=z.filas){bloques.push({titulo,x:z.x,y:z.primeraLinea,tamano,paso:z.paso,lineas});return}
    }
    sinEspacio.push(titulo)
  }
  if(cajaAvance){
    const avance=informes.filter(i=>i.tipo==='informe_avance').sort((a,b)=>periodos.indexOf(b.periodo)-periodos.indexOf(a.periodo))[0]
    if(avance)colocar('Información sobre el nivel de avance · '+avance.periodo,avance.observacion_final,cajaAvance)
  }
  if(caja&&general)colocar('Avance acumulado',general.observacion_final,caja.general)
  if(caja&&final){
    colocar('Condición final',final.observacion_final,caja.final)
    const indice=['Promovido','Aplazado','Repitente'].indexOf(final.situacion||'')
    if(indice>=0){const x=caja.marcaX[indice],y=caja.marcaY;marca='M '+(x-5)+' '+y+' l 5 5 l 9 -11'}
  }
  return {bloques,sinEspacio,marca}
}

// Coordenadas de las celdas de observaciones de las plantillas oficiales (página 2).
// Primer grado: límites medidos en la captura de la plantilla de ELINE; validar en Preview.
const filasObservaciones: Record<GradoBoletin, number[]> = {
  '1ro': [545, 601, 658, 715, 772],
  '2do': [538, 609, 681, 752, 824],
  '3ro': [543, 613, 683, 753, 824],
  '4to': [591, 649, 707, 766, 824],
  '5to': [582, 642, 702, 762, 823],
  '6to': [587, 645, 703, 761, 819],
}
function prepararObservacionesImpresas(grado: GradoBoletin, aprobadas: ObservacionesAprobadas, anual=false) {
  const celdas: { periodo: Periodo; y: number; tamano: number; lineas: string[] }[] = []
  const sinEspacio: Periodo[] = []
  const bordes = anual ? modelosAnualesMinerd[grado].observaciones : filasObservaciones[grado]
  const ancho = anual ? modelosAnualesMinerd[grado].observacionAncho : 1228
  const ctx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null
  for (const [i, periodo] of periodos.entries()) {
    const texto = aprobadas[periodo]
    if (!texto) continue
    if (!bordes || !ctx) { sinEspacio.push(periodo); continue }
    let ajuste: { periodo: Periodo; y: number; tamano: number; lineas: string[] } | null = null
    for (const tamano of [17, 16, 15, 14]) {
      ctx.font = `${tamano}px Arial`
      const lineas: string[] = []
      let linea = ''
      let cabe = true
      for (const palabra of texto.trim().split(/\s+/)) {
        if (ctx.measureText(palabra).width > ancho) { cabe = false; break }
        const siguiente = linea ? linea + ' ' + palabra : palabra
        if (ctx.measureText(siguiente).width > ancho) { lineas.push(linea); linea = palabra }
        else linea = siguiente
      }
      if (linea) lineas.push(linea)
      if (grado === '1ro') {
        // Centrar el bloque por sus métricas reales, manteniendo margen de las líneas divisorias.
        const medidas = lineas.map(linea => ctx.measureText(linea))
        const ascenso = Math.max(tamano * 0.8, ...medidas.map(m => m.actualBoundingBoxAscent || 0))
        const descenso = Math.max(tamano * 0.22, ...medidas.map(m => m.actualBoundingBoxDescent || 0))
        const altoTexto = ascenso + descenso + Math.max(0, lineas.length - 1) * tamano * 1.12
        const altoFila = bordes[i + 1] - bordes[i]
        if (cabe && lineas.length > 0 && altoTexto <= altoFila - 8) {
          ajuste = { periodo, y: bordes[i] + (altoFila - altoTexto) / 2 + ascenso, tamano, lineas }
          break
        }
      } else if (cabe && lineas.length * tamano * 1.12 <= bordes[i + 1] - bordes[i] - 9) {
        ajuste = { periodo, y: bordes[i] + tamano + 3, tamano, lineas }
        break
      }
    }
    if (ajuste) celdas.push(ajuste)
    else sinEspacio.push(periodo)
  }
  return { celdas, sinEspacio }
}

type GradeLayout = {
  rowTops: number[]
  columnLefts: number[]
  incluyeRecuperacionPedagogica: boolean
}

type AttendanceLayout = {
  rowTops: number[]
  totalTop: number
  columnLefts: {
    asistencia: number
    ausencia: number
    porcentajeAsistencia: number
    porcentajeAusencia: number
  }
}

type TemplatePosition = {
  left: number
  top: number
  width: number
}

type CoverLayout = {
  anoInicio: TemplatePosition
  anoFin: TemplatePosition
  seccion: TemplatePosition
  numeroOrden: TemplatePosition
  nombres: TemplatePosition
  apellidos: TemplatePosition
  sigerd: TemplatePosition
  docente: TemplatePosition
  centro: TemplatePosition
  codigoCentro: TemplatePosition
  tanda: TemplatePosition
  telefono: TemplatePosition
  distrito: TemplatePosition
  regional: TemplatePosition
  provincia: TemplatePosition
  municipio: TemplatePosition
}

const coverLayoutBasico: CoverLayout = {
  anoInicio: { left: 72.2, top: 50.25, width: 12 },
  anoFin: { left: 81.4, top: 50.25, width: 12 },
  seccion: { left: 59.8, top: 54.65, width: 17 },
  numeroOrden: { left: 84.5, top: 54.65, width: 14 },
  nombres: { left: 61.6, top: 57.6, width: 35 },
  apellidos: { left: 61.6, top: 61.3, width: 35 },
  sigerd: { left: 78.6, top: 64.95, width: 18 },
  docente: { left: 59.5, top: 68.05, width: 37 },
  centro: { left: 65.2, top: 71.8, width: 31 },
  codigoCentro: { left: 65.2, top: 75.15, width: 31 },
  tanda: { left: 58.4, top: 78.45, width: 38 },
  telefono: { left: 66.8, top: 82, width: 29 },
  distrito: { left: 67.1, top: 85.4, width: 29 },
  regional: { left: 69.4, top: 89.15, width: 27 },
  provincia: { left: 61, top: 92.35, width: 34 },
  municipio: { left: 61.5, top: 95.76, width: 35 },
}

const coverLayoutSegundo: CoverLayout = {
  anoInicio: { left: 73.00, top: 51.50, width: 6.4 },
  anoFin: { left: 82.0, top: 51.50, width: 6.4 },
  seccion: { left: 60.70, top: 55.50, width: 12.5 },
  numeroOrden: { left: 85.2, top: 55.50, width: 12.5 },
  nombres: { left: 62.5, top: 58.80, width: 35.2 },
  apellidos: { left: 62.6, top: 62.00, width: 35.2 },
  sigerd: { left: 79.9, top: 65.42, width: 18 },
  docente: { left: 60.8, top: 68.56, width: 37 },
  centro: { left: 66.3, top: 71.80, width: 31.5 },
  codigoCentro: { left: 67, top: 75.10, width: 30.8 },
  tanda: { left: 59.35, top: 78.38, width: 38.5 },
  telefono: { left: 67.8, top: 81.68, width: 30 },
  distrito: { left: 67, top: 85.00, width: 30.8 },
  regional: { left: 70.1, top: 88.21, width: 27.7 },
  provincia: { left: 61.6, top: 91.44, width: 36.2 },
  municipio: { left: 61.7, top: 94.64, width: 36.1 },
}

const coverLayoutTercero: CoverLayout = {
  anoInicio: { left: 72.95, top: 50.00, width: 6.4 },
  anoFin: { left: 81.85, top: 50.00, width: 6.4 },
  seccion: { left: 59.7, top: 54.29, width: 12.5 },
  numeroOrden: { left: 85.1, top: 54.29, width: 12.5 },
  nombres: { left: 62.4, top: 57.57, width: 35.2 },
  apellidos: { left: 62.55, top: 60.70, width: 35.2 },
  sigerd: { left: 79.8, top: 64.00, width: 18 },
  docente: { left: 60.7, top: 67.20, width: 37 },
  centro: { left: 66.2, top: 70.48, width: 31.5 },
  codigoCentro: { left: 66.9, top: 73.77, width: 30.8 },
  tanda: { left: 59.2, top: 77.00, width: 38.5 },
  telefono: { left: 67.7, top: 80.27, width: 30 },
  distrito: { left: 66.9, top: 83.5, width: 30.8 },
  regional: { left: 70, top: 86.78, width: 27.7 },
  provincia: { left: 61.5, top: 90.06, width: 36.2 },
  municipio: { left: 61.6, top: 93.29, width: 36.1 },
}

const coverLayoutCuarto: CoverLayout = {
  anoInicio: { left: 72.95, top: 50.20, width: 6.4 },
  anoFin: { left: 81.85, top: 50.20, width: 6.4 },
  seccion: { left: 59.7, top: 54.53, width: 12.5 },
  numeroOrden: { left: 85.1, top: 54.53, width: 12.5 },
  nombres: { left: 62.4, top: 57.56, width: 35.2 },
  apellidos: { left: 62.55, top: 60.86, width: 35.2 },
  sigerd: { left: 79.8, top: 64.10, width: 18 },
  docente: { left: 60.7, top: 67.39, width: 37 },
  centro: { left: 66.2, top: 70.63, width: 31.5 },
  codigoCentro: { left: 66.9, top: 73.93, width: 30.8 },
  tanda: { left: 59.2, top: 77.22, width: 38.5 },
  telefono: { left: 67.7, top: 80.46, width: 30 },
  distrito: { left: 66.9, top: 83.76, width: 30.8 },
  regional: { left: 70, top: 86.90, width: 27.7 },
  provincia: { left: 61.5, top: 90.29, width: 36.2 },
  municipio: { left: 61.6, top: 93.68, width: 36.1 },
}

const coverLayoutQuinto: CoverLayout = {
  anoInicio: { left: 72.95, top: 50.09, width: 6.4 },
  anoFin: { left: 81.85, top: 50.09, width: 6.4 },
  seccion: { left: 59.7, top: 54.33, width: 12.5 },
  numeroOrden: { left: 85.1, top: 54.33, width: 12.5 },
  nombres: { left: 62.4, top: 57.62, width: 35.2 },
  apellidos: { left: 62.55, top: 60.92, width: 35.2 },
  sigerd: { left: 79.8, top: 64.16, width: 18 },
  docente: { left: 60.7, top: 67.45, width: 37 },
  centro: { left: 66.2, top: 70.69, width: 31.5 },
  codigoCentro: { left: 66.9, top: 73.98, width: 30.8 },
  tanda: { left: 59.2, top: 77.42, width: 38.5 },
  telefono: { left: 67.7, top: 80.52, width: 30 },
  distrito: { left: 66.9, top: 83.81, width: 30.8 },
  regional: { left: 70, top: 87.05, width: 27.7 },
  provincia: { left: 61.5, top: 90.35, width: 36.2 },
  municipio: { left: 61.6, top: 93.58, width: 36.1 },
}

const coverLayoutSexto: CoverLayout = {
  anoInicio: { left: 72.95, top: 50.24, width: 6.4 },
  anoFin: { left: 81.85, top: 50.24, width: 6.4 },
  seccion: { left: 59.7, top: 54.48, width: 12.5 },
  numeroOrden: { left: 85.1, top: 54.48, width: 12.5 },
  nombres: { left: 62.4, top: 57.77, width: 35.2 },
  apellidos: { left: 62.55, top: 61.01, width: 35.2 },
  sigerd: { left: 79.8, top: 64.31, width: 18 },
  docente: { left: 60.7, top: 67.61, width: 37 },
  centro: { left: 66.2, top: 70.85, width: 31.5 },
  codigoCentro: { left: 66.9, top: 74.15, width: 30.8 },
  tanda: { left: 59.2, top: 77.39, width: 38.5 },
  telefono: { left: 67.7, top: 80.68, width: 30 },
  distrito: { left: 66.9, top: 83.92, width: 30.8 },
  regional: { left: 70, top: 87.22, width: 27.7 },
  provincia: { left: 61.5, top: 90.52, width: 36.2 },
  municipio: { left: 61.6, top: 93.76, width: 36.1 },
}

const obtenerLayoutPortada = (grado: GradoBoletin) =>
  grado === '2do'
    ? coverLayoutSegundo
    : grado === '3ro'
      ? coverLayoutTercero
      : grado === '4to'
        ? coverLayoutCuarto
        : grado === '5to'
          ? coverLayoutQuinto
          : grado === '6to'
            ? coverLayoutSexto
            : coverLayoutBasico

const gradeRowTopsBasico = [18.37, 22.93, 27.62, 32.37, 36.97, 41.62, 46.32]
const gradeColumnLeftsBasico = [
  23.54, 28.35, 33.16, 37.97,
  42.78, 47.6, 52.4, 57.22,
  62.03, 66.84, 71.65, 76.46,
  80.85, 84.81, 88.76, 92.71,
]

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
const gradeRowTopsConRecuperacion = [18.88, 23.27, 27.67, 32.07, 36.46, 40.86, 45.25]
const gradeColumnLeftsConRecuperacion = [
  21.07, 23.58, 26.09, 28.61, 31.13, 33.66, 36.16, 38.67,
  41.2, 43.71, 46.23, 48.75, 51.26, 53.78, 56.29, 58.8,
  61.33, 63.84, 66.35, 68.88, 71.39, 73.91, 76.42, 78.94,
  81.67, 84.6, 87.55, 90.5,
]
const gradeLayoutBasico: GradeLayout = {
  rowTops: gradeRowTopsBasico,
  columnLefts: gradeColumnLeftsBasico,
  incluyeRecuperacionPedagogica: false,
}
const gradeLayoutSegundo: GradeLayout = {
  rowTops: [18.83, 23.24, 27.65, 32.06, 36.47, 40.89, 45.3],
  columnLefts: [
    25.67, 30.09, 34.52, 38.94,
    43.34, 47.75, 52.17, 56.59,
    61, 65.42, 69.84, 74.24,
    78.57, 82.84, 87.11, 91.36,
  ],
  incluyeRecuperacionPedagogica: false,
}
const gradeLayoutConRecuperacion: GradeLayout = {
  rowTops: gradeRowTopsConRecuperacion,
  columnLefts: gradeColumnLeftsConRecuperacion,
  incluyeRecuperacionPedagogica: true,
}
const gradeLayoutSegundoCiclo: GradeLayout = {
  rowTops: [18.8, 23.22, 27.63, 32.05, 36.47, 40.89, 45.32, 49.7],
  columnLefts: gradeColumnLeftsConRecuperacion,
  incluyeRecuperacionPedagogica: true,
}
const obtenerLayoutCalificaciones = (grado: GradoBoletin) => {
  if (grado === '2do') return gradeLayoutSegundo
  if (usaOchoAreasCurriculares(grado)) return gradeLayoutSegundoCiclo
  if (usaColumnasRecuperacionPedagogica(grado)) return gradeLayoutConRecuperacion
  return gradeLayoutBasico
}
const attendanceLayoutBasico: AttendanceLayout = {
  rowTops: [82.27, 86.1, 90, 93.97],
  totalTop: 88.17,
  columnLefts: {
    asistencia: 10.77,
    ausencia: 17.16,
    porcentajeAsistencia: 23.62,
    porcentajeAusencia: 30.08,
  },
}
const attendanceLayoutSegundo: AttendanceLayout = {
  rowTops: [85.77, 88.93, 92.09, 95.27],
  totalTop: 90.52,
  columnLefts: {
    asistencia: 11.75,
    ausencia: 18.02,
    porcentajeAsistencia: 24.29,
    porcentajeAusencia: 30.56,
  },
}
const attendanceLayoutTercero: AttendanceLayout = {
  rowTops: [85.61, 88.78, 91.93, 95.08],
  totalTop: 90.36,
  columnLefts: {
    asistencia: 11.78,
    ausencia: 18.04,
    porcentajeAsistencia: 24.3,
    porcentajeAusencia: 30.56,
  },
}
const attendanceLayoutCuarto: AttendanceLayout = {
  rowTops: [85.78, 88.96, 92.13, 95.28],
  totalTop: 90.55,
  columnLefts: {
    asistencia: 11.78,
    ausencia: 18.04,
    porcentajeAsistencia: 24.3,
    porcentajeAusencia: 30.56,
  },
}
const attendanceLayoutQuinto: AttendanceLayout = {
  rowTops: [85.84, 89.01, 92.17, 95.34],
  totalTop: 90.58,
  columnLefts: {
    asistencia: 11.76,
    ausencia: 18.01,
    porcentajeAsistencia: 24.28,
    porcentajeAusencia: 30.54,
  },
}
const attendanceLayoutSexto: AttendanceLayout = {
  rowTops: [85.95, 89.13, 92.31, 95.49],
  totalTop: 90.72,
  columnLefts: {
    asistencia: 11.78,
    ausencia: 18.03,
    porcentajeAsistencia: 24.28,
    porcentajeAusencia: 30.54,
  },
}
const obtenerLayoutAsistencia = (grado: GradoBoletin) =>
  grado === '2do'
    ? attendanceLayoutSegundo
    : grado === '3ro'
      ? attendanceLayoutTercero
      : grado === '4to'
        ? attendanceLayoutCuarto
        : grado === '5to'
          ? attendanceLayoutQuinto
          : grado === '6to'
            ? attendanceLayoutSexto
            : attendanceLayoutBasico

function TemplateImage({ src, alt }: { src: string; alt: string }) {
  return <img className="template-bg" src={src} alt={alt} draggable={false} />
}

function TemplateText({
  children,
  left,
  top,
  width,
}: {
  children: ReactNode
  left: number
  top: number
  width: number
}) {
  return (
    <span className="template-text" style={{ left: `${left}%`, top: `${top}%`, width: `${width}%` }}>
      {celda(children)}
    </span>
  )
}

function TemplateGrade({
  children,
  left,
  top,
}: {
  children: ReactNode
  left: number
  top: number
}) {
  return (
    <span className="template-grade" style={{ left: `${left}%`, top: `${top}%` }}>
      {celda(children)}
    </span>
  )
}

function TemplateGradeRow({
  fila,
  rowIndex,
  layout,
}: {
  fila: FilaBoletin
  rowIndex: number
  layout: GradeLayout
}) {
  const valoresPeriodo = layout.incluyeRecuperacionPedagogica
    ? competencias.flatMap(competencia =>
        periodos.flatMap(periodo => [
          fila.notas[competencia][periodo],
          fila.recuperaciones[competencia][periodo],
        ])
      )
    : competencias.flatMap(competencia => periodos.map(periodo => fila.notas[competencia][periodo]))

  const valores = [
    ...valoresPeriodo,
    ...competencias.map(competencia => fila.finales[competencia]),
    fila.finalArea,
  ]

  return (
    <>
      {valores.map((valor, columnIndex) => (
        <TemplateGrade
          key={`${fila.id}-${columnIndex}`}
          left={layout.columnLefts[columnIndex]}
          top={layout.rowTops[rowIndex]}
        >
          {valor}
        </TemplateGrade>
      ))}
    </>
  )
}
