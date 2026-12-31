'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ESTADOS, NOMBRES_ESTADOS, esEstado, fechaISO as obtenerFechaISO, marcarPresentes, prepararCambios, rangoEscolar, type EstadoAsistencia, type MapaAsistencia } from './attendance-delta'
import { anoEscolarCerrado } from '../../../lib/ano-escolar'
import { supabase } from '../../../lib/supabase'
import type { CsvRow } from '../../../lib/csv'
import { EXTENSION_MATRIZ_IDENTIFICADA, leerListaParaMatriz, leerMatriz, matrizAsistencia, resolverFilasMatriz } from '../../../lib/matriz-excel'
import DescargarMatriz from '../descargar-matriz'

type Estudiante = {
  id: string
  numero_orden: number | null
  nombre_completo: string | null
  nombres?: string | null
  apellidos?: string | null
  estado: string | null
}
type Seccion = { id: string; grado: string; nivel: string | null; identificador: string; tanda: string | null; ano_escolar: string | null }
const formatoHoyRD = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santo_Domingo', year: 'numeric', month: '2-digit', day: '2-digit' })
const fechaLegible = new Intl.DateTimeFormat('es-DO', { timeZone: 'America/Santo_Domingo', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const plegar = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()
const coloresMarca = {
  P: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  A: 'border-rose-300 bg-rose-50 text-rose-900',
  E: 'border-blue-300 bg-blue-50 text-blue-900',
  T: 'border-amber-300 bg-amber-50 text-amber-900',
  sin: 'border-slate-200 bg-slate-100 text-slate-700',
} as const
type NombreEstudiante = Pick<Estudiante, 'nombres' | 'apellidos' | 'nombre_completo'>

function partesNombreEstudiante(est: NombreEstudiante) {
  // Las fichas antiguas pueden traer solo el formato «Apellidos, Nombres».
  const completo = est.nombre_completo?.trim() ?? ''
  const coma = completo.indexOf(',')
  const nombres = est.nombres?.trim() || (coma >= 0 ? completo.slice(coma + 1).trim() : '')
  const apellidos = est.apellidos?.trim() || (coma >= 0 ? completo.slice(0, coma).trim() : '')
  return { nombres, apellidos, completo, puedeReordenar: coma >= 0 || Boolean(nombres && apellidos) }
}

function nombreVisibleEstudiante(est: NombreEstudiante) {
  const { nombres, apellidos, completo, puedeReordenar } = partesNombreEstudiante(est)
  const ordenado = [nombres, apellidos].filter(Boolean).join(' ')
  return (puedeReordenar ? ordenado || completo : completo || ordenado) || 'Estudiante'
}

function inicialesEstudiante(est: NombreEstudiante) {
  const { nombres, apellidos } = partesNombreEstudiante(est)
  const inicial = (parte: string) => parte.match(/\p{L}/u)?.[0]?.toLocaleUpperCase('es-DO') ?? ''
  return (inicial(nombres) + inicial(apellidos)) || '—'
}
const esRetirado = (est: Estudiante) => est.estado?.trim().toLowerCase() === 'retirado'
const esFinDeSemana = (fecha: string) => [0, 6].includes(new Date(fecha + 'T12:00:00Z').getUTCDay())

export default function Asistencia() {
  const hoy = formatoHoyRD.format(new Date())
  const [anioHoy, mesHoy, diaHoy] = hoy.split('-').map(Number)
  const [estudiantes, setEstudiantes] = useState<Estudiante[]>([])
  const [cargando, setCargando] = useState(true)
  const [listo, setListo] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [importando, setImportando] = useState(false)
  const [mensaje, setMensaje] = useState({ texto: '', tipo: '' })
  const [seccionId, setSeccionId] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [infoSeccion, setInfoSeccion] = useState<Seccion | null>(null)
  const rango = rangoEscolar(infoSeccion?.ano_escolar)
  const anoCerrado = anoEscolarCerrado(infoSeccion?.ano_escolar)
  const [busqueda, setBusqueda] = useState('')
  const [vista, setVista] = useState<'dia' | 'mes'>('dia')
  const [mesActual, setMesActual] = useState(mesHoy - 1)
  const [anioActual, setAnioActual] = useState(anioHoy)
  const [diaActual, setDiaActual] = useState(diaHoy)
  const [asistencia, setAsistencia] = useState<MapaAsistencia>({})
  const [asistenciaBase, setAsistenciaBase] = useState<MapaAsistencia>({})
  const [bloqueos, setBloqueos] = useState<string[]>([])
  const [bloqueosBase, setBloqueosBase] = useState<string[]>([])
  const [ultimoGuardado, setUltimoGuardado] = useState<string | null>(null)
  const [recarga, setRecarga] = useState(0)
  const archivoCsvRef = useRef<HTMLInputElement>(null)
  const guardarEnCurso = useRef(false)
  const importarEnCurso = useRef(false)
  const filasImportadas = useRef(new Map<string, CsvRow>())

  const diasDelMes = new Date(anioActual, mesActual + 1, 0).getDate()
  const arrayDias = Array.from({ length: diasDelMes }, (_, i) => i + 1)
  const inicioMes = obtenerFechaISO(1, mesActual, anioActual)
  const finMes = obtenerFechaISO(diasDelMes, mesActual, anioActual)
  const fechaDia = obtenerFechaISO(diaActual, mesActual, anioActual)
  const mesFuera = Boolean(rango && (finMes < rango.inicio || inicioMes > rango.fin))
  const cambios = useMemo(() => prepararCambios(asistenciaBase, asistencia, bloqueosBase, bloqueos), [asistenciaBase, asistencia, bloqueosBase, bloqueos])
  const totalCambios = cambios.marcas.length + cambios.bloqueos.length
  const ocupada = guardando || importando
  const editable = listo && !ocupada && !anoCerrado && rango !== null && !mesFuera
  const diasBloqueados = new Set([...bloqueos, ...arrayDias.map(dia => obtenerFechaISO(dia, mesActual, anioActual)).filter(esFinDeSemana)])
  const fechaEditable = (fecha: string) => Boolean(rango && fecha >= rango.inicio && fecha <= rango.fin)
  const estudiantesActivos = estudiantes.filter(est => !esRetirado(est))

  useEffect(() => {
    let vigente = true
    let ajustandoMesInicial = false
    async function cargar() {
      try {
        const secId = new URLSearchParams(window.location.search).get('seccion_id') || localStorage.getItem('ultimaSeccionActiva')
        if (!secId) throw new Error('Selecciona una sección en el panel principal.')
        const { data: { session }, error: sesionError } = await supabase.auth.getSession()
        if (sesionError || !session) throw new Error('Inicia sesión para consultar la asistencia.')
        const docenteId = session.user.id
        const { data: sec, error: secError } = await supabase.from('secciones')
          .select('id,grado,nivel,identificador,tanda,ano_escolar').eq('id', secId).eq('user_id', docenteId).single()
        if (secError || !sec) throw new Error('No se encontró una sección autorizada.')
        const intervalo = rangoEscolar(sec.ano_escolar)
        if (vigente && intervalo && (finMes < intervalo.inicio || inicioMes > intervalo.fin)) {
          // Una sección archivada abre dentro de su propio año, no en el mes de hoy.
          const fecha = finMes < intervalo.inicio ? intervalo.inicio : intervalo.fin
          const [anio, mes, dia] = fecha.split('-').map(Number)
          ajustandoMesInicial = true
          setAnioActual(anio)
          setMesActual(mes - 1)
          setDiaActual(dia)
          return
        }
        const [lista, dias] = await Promise.all([
          supabase.from('estudiantes').select('id,numero_orden,nombre_completo,nombres,apellidos,estado')
            .eq('seccion_id', secId).eq('user_id', docenteId).order('numero_orden').range(0, 999),
          supabase.from('dias_bloqueados').select('fecha').eq('seccion_id', secId).gte('fecha', inicioMes).lte('fecha', finMes),
        ])
        if (lista.error || dias.error || lista.data.length >= 1000) throw new Error('No se pudo cargar el registro completo. No se habilitará la edición.')
        const mapa: MapaAsistencia = {}
        for (let offset = 0; ; offset += 500) {
          const { data, error } = await supabase.from('asistencia').select('estudiante_id,fecha,estado')
            .eq('seccion_id', secId).eq('user_id', docenteId).gte('fecha', inicioMes).lte('fecha', finMes)
            .order('fecha').order('estudiante_id').range(offset, offset + 499)
          if (!vigente) return
          if (error) throw new Error('No se pudo cargar la asistencia completa. Intenta de nuevo.')
          for (const fila of data) {
            const clave = fila.estudiante_id + '_' + fila.fecha
            if (mapa[clave] || !esEstado(fila.estado)) throw new Error('Hay marcas duplicadas o inválidas en este mes. No se habilitará la edición.')
            mapa[clave] = fila.estado
          }
          if (data.length < 500) break
          if (offset >= 31500) throw new Error('El registro supera el límite de revisión. No se habilitará la edición.')
        }
        if (!vigente) return
        const fechasBloqueadas = dias.data.map((fila: { fecha: string }) => fila.fecha)
        if (new Set(fechasBloqueadas).size !== fechasBloqueadas.length) throw new Error('Hay días bloqueados duplicados. No se habilitará la edición.')
        setUserId(docenteId)
        setSeccionId(secId)
        setInfoSeccion(sec)
        setEstudiantes(lista.data)
        filasImportadas.current.clear()
        setAsistencia(mapa)
        setAsistenciaBase(mapa)
        setBloqueos(fechasBloqueadas)
        setBloqueosBase(fechasBloqueadas)
        setListo(true)
      } catch (error) {
        if (vigente) setMensaje({ texto: error instanceof Error ? error.message : 'No se pudo cargar la asistencia.', tipo: 'error' })
      } finally {
        if (vigente && !ajustandoMesInicial) setCargando(false)
      }
    }
    void cargar()
    return () => { vigente = false }
  }, [inicioMes, finMes, recarga])

  useEffect(() => {
    if (!totalCambios) return
    const confirmarSalida = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    const confirmarNavegacion = (event: Event) => {
      if (guardarEnCurso.current || importarEnCurso.current) {
        event.preventDefault()
        return
      }
      if (!window.confirm('Tienes cambios de asistencia sin guardar. ¿Salir sin guardarlos?')) event.preventDefault()
    }
    window.addEventListener('beforeunload', confirmarSalida)
    window.addEventListener('eline:antes-navegar', confirmarNavegacion)
    return () => {
      window.removeEventListener('beforeunload', confirmarSalida)
      window.removeEventListener('eline:antes-navegar', confirmarNavegacion)
    }
  }, [totalCambios])

  const normalizarFechaCSV = (valor: string) => {
    const fecha = valor.trim()
    const iso = fecha.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
    if (iso) {
      const [, anio, mes, dia] = iso
      return `${anio}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`
    }

    const fechaLocal = fecha.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/)
    if (fechaLocal) {
      const [, dia, mes, anio] = fechaLocal
      return `${anio}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`
    }

    return ''
  }

  const nombresMeses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
  const inicialesDias = ['D', 'L', 'M', 'X', 'J', 'V', 'S']
  const anosDisponibles = rango ? [...new Set([Number(rango.inicio.slice(0, 4)), Number(rango.fin.slice(0, 4))])] : []
  const mesEnRango = (mes: number, anio: number) => !!rango &&
    obtenerFechaISO(1, mes, anio) <= rango.fin &&
    obtenerFechaISO(new Date(anio, mes + 1, 0).getDate(), mes, anio) >= rango.inicio
  const fechaVecina = (paso: number) => {
    const d = new Date(anioActual, mesActual, diaActual + paso)
    return obtenerFechaISO(d.getDate(), d.getMonth(), d.getFullYear())
  }
  const mesVecino = (paso: number) => {
    const d = new Date(anioActual, mesActual + paso, 1)
    return mesEnRango(d.getMonth(), d.getFullYear())
  }

  const cambiarPeriodo = (nuevoMes: number, nuevoAnio: number, dia?: number) => {
    if (cargando || guardarEnCurso.current || importarEnCurso.current || !mesEnRango(nuevoMes, nuevoAnio)) return
    const cambiaMes = nuevoMes !== mesActual || nuevoAnio !== anioActual
    if (cambiaMes && totalCambios > 0 && !window.confirm('Tienes cambios de asistencia sin guardar. ¿Descartarlos y cambiar de mes?')) return
    if (cambiaMes) {
      setListo(false)
      setAsistencia(asistenciaBase)
      setBloqueos(bloqueosBase)
      setCargando(true)
      setMensaje({ texto: '', tipo: '' })
      setUltimoGuardado(null)
    }
    const limite = new Date(nuevoAnio, nuevoMes + 1, 0).getDate()
    setDiaActual(Math.min(dia ?? diaActual, limite))
    if (cambiaMes) {
      setMesActual(nuevoMes)
      setAnioActual(nuevoAnio)
    }
  }

  const cambiarMes = (direccion: number) => {
    const fecha = new Date(anioActual, mesActual + direccion, 1)
    cambiarPeriodo(fecha.getMonth(), fecha.getFullYear())
  }

  const moverDia = (direccion: number) => {
    const fecha = new Date(anioActual, mesActual, diaActual + direccion)
    cambiarPeriodo(fecha.getMonth(), fecha.getFullYear(), fecha.getDate())
  }
  const irAlMesActual = () => {
    cambiarPeriodo(mesHoy - 1, anioHoy, diaHoy)
  }

  const cambiarDia = (valor: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return
    if (!fechaEditable(valor)) return
    const [anio, mes, dia] = valor.split('-').map(Number)
    cambiarPeriodo(mes - 1, anio, dia)
  }

  const cambiarMarca = (estudianteId: string, fecha: string, estado: EstadoAsistencia | null) => {
    if (!editable || !fechaEditable(fecha) || diasBloqueados.has(fecha)) return
    const clave = estudianteId + '_' + fecha
    setAsistencia(prev => {
      const copia = { ...prev }
      if (estado === null) delete copia[clave]
      else copia[clave] = estado
      return copia
    })
  }

  const alternarAsistencia = (estudianteId: string, fecha: string) => {
    const clave = estudianteId + '_' + fecha
    const estado = asistencia[clave]
    cambiarMarca(estudianteId, fecha, estado ? ESTADOS[ESTADOS.indexOf(estado) + 1] ?? null : 'P')
  }

  const alternarDiaBloqueado = (fecha: string) => {
    if (!editable || !fechaEditable(fecha) || esFinDeSemana(fecha)) return
    if (!diasBloqueados.has(fecha) && Object.keys(asistencia).some(clave => clave.endsWith('_' + fecha))) {
      setMensaje({ texto: 'Este día ya tiene asistencia. Quita las marcas que correspondan antes de bloquearlo.', tipo: 'error' })
      return
    }
    setBloqueos(prev => prev.includes(fecha) ? prev.filter(d => d !== fecha) : [...prev, fecha])
  }

  const totalDiasLaborables = arrayDias.filter(dia => {
    const fecha = obtenerFechaISO(dia, mesActual, anioActual)
    return fechaEditable(fecha) && !diasBloqueados.has(fecha)
  }).length

  const calcularResumenEstudiante = (id: string) => {
    const conteo = { P: 0, A: 0, E: 0, T: 0 }
    for (const dia of arrayDias) {
      const fecha = obtenerFechaISO(dia, mesActual, anioActual)
      const estado = asistencia[id + '_' + fecha]
      if (estado && fechaEditable(fecha) && !diasBloqueados.has(fecha)) conteo[estado]++
    }
    return conteo
  }

  const contarPresentesDia = (fecha: string) => estudiantesActivos.filter(est => asistencia[est.id + '_' + fecha] === 'P').length
  const resumenDia = { P: 0, A: 0, T: 0, E: 0, sin: 0 }
  for (const est of estudiantesActivos) resumenDia[asistencia[est.id + '_' + fechaDia] ?? 'sin']++
  const sinMarcarDia = resumenDia.sin

  const guardarRegistro = async () => {
    if (!editable || !seccionId || !userId || !infoSeccion?.ano_escolar || !totalCambios || guardarEnCurso.current) return
    guardarEnCurso.current = true
    setGuardando(true)
    setMensaje({ texto: 'Guardando cambios de asistencia...', tipo: 'info' })
    try {
      const { data: { session }, error: sesionError } = await supabase.auth.getSession()
      if (sesionError || session?.user.id !== userId) throw new Error('La sesión cambió o venció. Tus cambios siguen pendientes.')
      const identidades = new Set(cambios.marcas.map(x => x.estudiante_id))
      const filas = Array.from(filasImportadas.current).filter(([id]) => identidades.has(id)).map(([,fila])=>fila)
      if (filas.length) resolverFilasMatriz(filas, await leerListaParaMatriz(supabase, seccionId, userId), 'asistencia')
      const { data, error } = await supabase.rpc('eline_guardar_asistencia_cambios', {
        p_seccion_id: seccionId,
        p_ano_escolar: infoSeccion.ano_escolar,
        p_mes: inicioMes,
        p_marcas: cambios.marcas,
        p_bloqueos: cambios.bloqueos,
      })
      if (error) {
        if (error.code === 'PGRST202' || error.code === '42883') throw new Error('El guardado seguro aún no está habilitado. No se enviaron escrituras alternativas; tus cambios siguen pendientes.')
        if (error.code === 'PT409' || error.code === '40001' || error.code === '23505') throw new Error('Hay cambios guardados desde otra sesión. No se aplicó este lote; tus cambios siguen pendientes. Conserva tus cambios antes de recargar.')
        if (error.code === '55000') throw new Error('La sección, el año escolar o un día ya no permiten estos cambios. Tus cambios siguen pendientes.')
        throw new Error('No se confirmó el guardado de asistencia. Tus cambios siguen pendientes.')
      }
      if (data?.marcas !== cambios.marcas.length || data?.bloqueos !== cambios.bloqueos.length) {
        throw new Error('No se pudo confirmar el guardado completo. Tus cambios siguen pendientes.')
      }
      filasImportadas.current.clear()
      setAsistenciaBase(asistencia)
      setBloqueosBase(bloqueos)
      setMensaje({ texto: 'Asistencia guardada correctamente.', tipo: 'exito' })
      setUltimoGuardado(new Date().toLocaleString('es-DO', { timeZone: 'America/Santo_Domingo', dateStyle: 'medium', timeStyle: 'short' }))
    } catch (error) {
      setMensaje({ texto: error instanceof Error ? error.message : 'No se confirmó el guardado. Tus cambios siguen pendientes.', tipo: 'error' })
    } finally {
      guardarEnCurso.current = false
      setGuardando(false)
    }
  }

  const importarAsistenciaCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!editable || !seccionId || !userId || importarEnCurso.current) return
    const file = e.target.files?.[0]
    if (!file) return
    importarEnCurso.current = true
    setImportando(true)

    try {
      const filas = await leerMatriz(file,{tipo:'asistencia',seccion:seccionId,alcance:inicioMes.slice(0,7)})
      const lista = await leerListaParaMatriz(supabase, seccionId, userId, { incluirNombres: true })
      const vinculadas = resolverFilasMatriz(filas, lista, 'asistencia')
      const nuevasIdentidades = new Map<string,CsvRow>()
      const nuevosRegistros: MapaAsistencia = {}
      let aplicadas = 0
      let fechaInvalida = 0
      let otroMes = 0
      let estadoInvalido = 0
      let diaBloqueado = 0
      let celdasVacias = 0

      vinculadas.forEach(({fila: row, alumno: estudiante}) => {
        Object.entries(row).forEach(([columna, valor]) => {
          if (['eline_estudiante_id', 'numero_orden', 'numero_de_orden', 'no_orden', 'no_lista', 'numero_lista', 'numero', 'orden', 'estudiante', 'nombre', 'nombre_completo'].includes(columna)) return

          const estado = valor.trim().toUpperCase()
          if (!estado) {
            celdasVacias++
            return
          }

          const fecha = normalizarFechaCSV(columna)
          const fechaDato = new Date(`${fecha}T00:00:00`)

          if (Number.isNaN(fechaDato.getTime()) || obtenerFechaISO(fechaDato.getDate(), fechaDato.getMonth(), fechaDato.getFullYear()) !== fecha) {
            fechaInvalida++
            return
          }

          if (fechaDato.getMonth() !== mesActual || fechaDato.getFullYear() !== anioActual) {
            otroMes++
            return
          }

          if (!fechaEditable(fecha) || diasBloqueados.has(fecha)) {
            diaBloqueado++
            return
          }

          if (!esEstado(estado)) {
            estadoInvalido++
            return
          }

          const clave = `${estudiante.id}_${fecha}`
          if (Object.hasOwn(nuevosRegistros,clave)) throw new Error('El archivo repite una marca para el mismo estudiante y fecha.')
          nuevosRegistros[clave] = estado
          nuevasIdentidades.set(estudiante.id,row)
          aplicadas++
        })
      })

      if (aplicadas > 0) {
        for (const [id,fila] of nuevasIdentidades) filasImportadas.current.set(id,fila)
        setEstudiantes(lista)
        setAsistencia(prev => ({ ...prev, ...nuevosRegistros }))
      }

      setMensaje({
        texto: `Matriz por estudiante cargada: ${aplicadas} registros aplicados. Celdas vacías ignoradas: ${celdasVacias}. Fecha inválida: ${fechaInvalida}. Otro mes: ${otroMes}. Estado inválido: ${estadoInvalido}. Día bloqueado/no laborable: ${diaBloqueado}. Revisa y presiona Guardar asistencia.`,
        tipo: aplicadas > 0 ? 'exito' : 'error',
      })
    } catch (error) {
      setMensaje({ texto: error instanceof Error ? error.message : 'No se pudo leer la matriz de asistencia.', tipo: 'error' })
    } finally {
      if (archivoCsvRef.current) archivoCsvRef.current.value = ''
      importarEnCurso.current = false
      setImportando(false)
    }
  }
  if (cargando) return <p role="status" className="p-8 text-center text-slate-600">Cargando asistencia…</p>

  if (!listo) return (
    <section className="mx-auto max-w-3xl space-y-4 p-6">
      <h1 className="text-2xl font-bold text-slate-900">Control de asistencia</h1>
      <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 font-medium text-red-800">{mensaje.texto || 'No se pudo cargar la asistencia.'}</p>
      <button type="button" className="min-h-11 rounded-lg border px-4 font-semibold"
        onClick={() => { setCargando(true); setRecarga(v => v + 1) }}>Reintentar</button>
    </section>
  )

  const diaLaborable = fechaEditable(fechaDia) && !diasBloqueados.has(fechaDia)
  const editarDia = editable && diaLaborable
  const btn = 'inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 sm:px-3'
  const tarjeta = 'rounded-2xl border border-slate-200 bg-white shadow-sm'
  const lista = vista === 'dia' ? estudiantesActivos : estudiantes
  const q = plegar(busqueda)
  const visibles = lista.filter(est => plegar(nombreVisibleEstudiante(est)).includes(q)
    || plegar(est.nombre_completo ?? '').includes(q)
    || (est.numero_orden != null && [String(est.numero_orden), String(est.numero_orden).padStart(2, '0')].includes(q)))
  const gradoNumero = infoSeccion?.grado.match(/^\d+/)?.[0]
  const grupo = gradoNumero ? gradoNumero + '.º ' + infoSeccion?.identificador
    : [infoSeccion?.grado, infoSeccion?.identificador].filter(Boolean).join(' ')
  const grupoDetalle = [grupo + (infoSeccion?.nivel ? ' de ' + infoSeccion.nivel.toLowerCase() : ''), infoSeccion?.tanda].filter(Boolean)
  const fechaTexto = fechaLegible.format(new Date(fechaDia + 'T12:00:00Z'))

  return (
    <div className="min-h-full bg-[#f3f7f7] px-3 pb-8 pt-4 sm:px-5 md:px-8">
      <div className="mx-auto max-w-[1480px] space-y-4">
        <header>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h1 className="text-2xl font-bold tracking-tight text-teal-950 sm:text-3xl">Asistencia</h1>
              <p className="mt-1 text-sm text-slate-600">{grupoDetalle.join(' · ')}</p>
            </div>
            <div className="inline-flex rounded-xl bg-slate-200/70 p-1" role="group" aria-label="Vista de asistencia">
              {([['dia', 'Día'], ['mes', 'Mes']] as const).map(([id, titulo]) => (
                <button key={id} type="button" aria-pressed={vista === id} disabled={ocupada}
                  className={'min-h-11 rounded-lg px-3 text-sm font-semibold disabled:opacity-50 ' +
                    (vista === id ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-700 hover:bg-white/70')}
                  onClick={() => setVista(id)}>{titulo}</button>
              ))}
            </div>
          </div>
          {anoCerrado && <p className="mt-2 rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-900">Año escolar inactivo · Solo lectura</p>}
          {(!rango || mesFuera) && <p className="mt-2 rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-900">{mesFuera ? 'Este mes queda fuera del año escolar de la sección. No se registrará asistencia.' : 'No se pudo validar el año escolar. El registro está en modo de solo lectura.'}</p>}
        </header>

        {vista === 'dia' ? <section className={tarjeta + ' space-y-3 p-3 sm:p-4'} aria-label="Controles del día">
          <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
            <button type="button" aria-label="Día anterior" disabled={ocupada || !fechaEditable(fechaVecina(-1))} onClick={() => moverDia(-1)} className={btn}>‹</button>
            <div className="relative min-w-0 rounded-md focus-within:outline-2 focus-within:outline-teal-700">
              <p className="pointer-events-none text-center text-sm font-semibold capitalize text-teal-950 sm:text-base">{fechaTexto}</p>
              <input aria-label="Fecha de asistencia" type="date" value={fechaDia} min={rango?.inicio} max={rango?.fin} disabled={ocupada || !rango}
                onChange={e => cambiarDia(e.target.value)}
                className="absolute inset-0 h-full min-h-6 w-full cursor-pointer opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full" />
            </div>
            <button type="button" aria-label="Día siguiente" disabled={ocupada || !fechaEditable(fechaVecina(1))} onClick={() => moverDia(1)} className={btn}>›</button>
          </div>
          {diaLaborable ? <>
            <button type="button" disabled={!editarDia || !sinMarcarDia}
              onClick={() => setAsistencia(prev => marcarPresentes(prev, estudiantesActivos.map(est => est.id), fechaDia))}
              className="min-h-11 w-full rounded-xl bg-teal-100 px-3 text-sm font-bold text-teal-950 hover:bg-teal-200 disabled:opacity-50">
              Marcar presentes
            </button>
            <dl className="grid grid-cols-3 gap-1.5 min-[370px]:grid-cols-5">
              {([['P', 'Presentes'], ['A', 'Ausentes'], ['T', 'Tardanzas'], ['E', 'Excusas'], ['sin', 'Sin marcar']] as const).map(([id, texto]) =>
                <div key={id} className={'flex min-w-0 flex-col rounded-xl px-1 py-2 text-center ' + coloresMarca[id]}>
                  <dt className="order-2 text-[11px] font-medium min-[480px]:text-xs">{texto}</dt>
                  <dd className="text-xl font-bold tabular-nums">{resumenDia[id]}</dd>
                </div>)}
            </dl>
          </> : <p role="status" className="rounded-lg bg-slate-100 p-2 text-sm text-slate-700">{diasBloqueados.has(fechaDia) ? 'Día no laborable. No se pueden registrar marcas.' : 'Fecha fuera del año escolar. Solo lectura.'}</p>}
          <div className="flex flex-wrap items-center justify-between gap-1">
            <button type="button" className={btn} disabled={ocupada || !fechaEditable(hoy)} onClick={irAlMesActual}>Hoy</button>
            {!esFinDeSemana(fechaDia) && <button type="button" className={btn} disabled={!editable || !fechaEditable(fechaDia)}
              onClick={() => alternarDiaBloqueado(fechaDia)}>{diasBloqueados.has(fechaDia) ? 'Habilitar día' : 'Bloquear día'}</button>}
          </div>
        </section> : <section className={tarjeta + ' space-y-3 p-3 sm:p-4'} aria-label="Controles del mes">
          <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
            <button type="button" aria-label="Mes anterior" disabled={ocupada || !mesVecino(-1)} onClick={() => cambiarMes(-1)} className={btn}>‹</button>
            <select aria-label="Mes y año" value={anioActual + '-' + mesActual} disabled={ocupada || !rango}
              onChange={e => { const [anio, mes] = e.target.value.split('-').map(Number); cambiarPeriodo(mes, anio) }}
              className="min-h-11 min-w-0 w-full rounded-lg border border-transparent bg-white px-1 text-center text-sm font-semibold text-teal-950 sm:text-base">
              {!rango && <option value={anioActual + '-' + mesActual}>Año escolar no disponible</option>}
              {anosDisponibles.map(anio =>
                <optgroup key={anio} label={String(anio)}>
                  {nombresMeses.map((mes, i) => mesEnRango(i, anio)
                    ? <option key={mes} value={anio + '-' + i}>{mes} de {anio}</option> : null)}
                </optgroup>)}
            </select>
            <button type="button" aria-label="Mes siguiente" disabled={ocupada || !mesVecino(1)} onClick={() => cambiarMes(1)} className={btn}>›</button>
          </div>
          <div className="rounded-2xl border border-teal-100 bg-teal-50/70 p-3 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
            <div>
              <p className="text-sm font-bold text-teal-950">Asistencia en Excel</p>
              <p className="mt-0.5 text-xs text-slate-600">Descarga la plantilla del mes o importa la que completaste.</p>
            </div>
            <div className="mt-3 grid grid-cols-1 items-start gap-2 min-[400px]:grid-cols-2 sm:mt-0 sm:flex sm:flex-wrap">
              {listo && !mesFuera && seccionId && userId && <div className="min-w-0">
                <DescargarMatriz modelo={async () => matrizAsistencia(inicioMes.slice(0,7),seccionId,await leerListaParaMatriz(supabase,seccionId,userId),bloqueos)}
                  nombre={'plantilla_asistencia_'+inicioMes.slice(0,7)} disabled={ocupada}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-teal-300 bg-white px-3 py-2 text-center text-sm font-semibold text-teal-900 transition-colors enabled:hover:bg-teal-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-800">
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4" />
                  </svg>
                  <span>Descargar plantilla</span>
                </DescargarMatriz>
              </div>}
              <input type="file" accept={EXTENSION_MATRIZ_IDENTIFICADA} ref={archivoCsvRef} onChange={importarAsistenciaCSV} className="hidden" />
              <button type="button" disabled={!editable} onClick={() => archivoCsvRef.current?.click()}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-transparent bg-teal-800 px-3 py-2 text-center text-sm font-semibold text-white shadow-sm transition-colors enabled:hover:bg-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-800 disabled:opacity-50 sm:w-auto">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 15V3m-4 4 4-4 4 4M5 16v4h14v-4" />
                </svg>
                <span>Importar Excel</span>
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <button type="button" disabled={ocupada || !fechaEditable(hoy)} onClick={irAlMesActual} className={btn}>Mes actual</button>
            <p className="text-xs text-slate-600">{totalDiasLaborables} días laborables</p>
          </div>
          <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600" aria-label="Leyenda de estados de asistencia">
            {ESTADOS.map(st => <li key={st} className="flex items-center gap-1.5"><span className={'inline-flex size-6 items-center justify-center rounded-lg font-bold ' + coloresMarca[st]}>{st}</span>{NOMBRES_ESTADOS[st]}</li>)}
          </ul>
        </section>}

        <section className={tarjeta + ' overflow-hidden'} aria-label={vista === 'dia' ? 'Registro diario' : 'Registro mensual'}>
          <div className="flex items-center gap-2 px-3 py-3 sm:px-4">
            <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 px-3 focus-within:border-teal-700">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0 text-slate-500" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" strokeLinecap="round" /></svg>
              <input type="search" aria-label="Buscar estudiante" value={busqueda} onChange={e => setBusqueda(e.target.value)}
                placeholder="Buscar estudiante" className="min-h-11 min-w-0 flex-1 bg-transparent text-base text-slate-900 outline-none" />
            </label>
            <p aria-live="polite" className="shrink-0 text-xs tabular-nums text-slate-600">{visibles.length} de {lista.length}</p>
          </div>
          <p className="border-y border-slate-100 bg-slate-50 px-3 py-2.5 text-xs text-slate-700 sm:px-4 sm:text-sm">{vista === 'dia'
            ? '«Marcar presentes» solo completa los espacios vacíos. Pulsa la misma marca para quitarla.'
            : 'Pulsa un día para abrir su lista. Cada casilla alterna entre P, A, E, T y vacío.'}</p>
          {!visibles.length ? <p className="px-3 py-4 text-sm text-slate-600">{lista.length ? 'No hay estudiantes que coincidan con la búsqueda.' : 'No hay estudiantes en esta lista.'}</p> : vista === 'dia' ?
            <ul className="divide-y divide-slate-100" aria-label="Lista de asistencia del día">
              {visibles.map(est => {
                const estado = asistencia[est.id + '_' + fechaDia]
                const nombre = nombreVisibleEstudiante(est)
                const iniciales = inicialesEstudiante(est)
                return <li key={est.id} className="space-y-2 px-3 py-3 sm:px-4">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="min-w-6 text-xs font-medium tabular-nums text-slate-600">{est.numero_orden == null ? '—' : String(est.numero_orden).padStart(2, '0')}</span>
                    <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-teal-100 text-xs font-bold text-teal-900">{iniciales}</span>
                    <p className="min-w-0 break-words text-sm font-bold text-teal-950 sm:text-base">{nombre}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 min-[370px]:grid-cols-4" role="group" aria-label={'Asistencia de ' + nombre}>
                    {ESTADOS.map(letra => <button key={letra} type="button" disabled={!editarDia} aria-pressed={estado === letra}
                      aria-label={NOMBRES_ESTADOS[letra] + ' · ' + nombre}
                      className={'min-h-11 rounded-xl border px-1 text-xs font-bold disabled:opacity-60 sm:text-sm ' +
                        (estado === letra ? coloresMarca[letra] : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50')}
                      onClick={() => cambiarMarca(est.id, fechaDia, estado === letra ? null : letra)}>{NOMBRES_ESTADOS[letra]}</button>)}
                  </div>
                </li>
              })}
            </ul> : <div className="max-h-[62dvh] overflow-auto" tabIndex={0} aria-label="Cuadrícula mensual, desliza para ver todas las fechas">
              <table className="w-max min-w-full table-fixed border-separate border-spacing-0 text-sm">
                <thead className="sticky top-0 z-20 bg-slate-100 text-slate-800">
                  <tr>
                    <th scope="col" className="sticky left-0 z-10 w-32 min-w-32 border-b border-r border-slate-200 bg-slate-100 px-2 py-2 text-left text-xs sm:w-48 sm:min-w-48">Estudiante</th>
                    {arrayDias.map(dia => {
                      const fecha = obtenerFechaISO(dia, mesActual, anioActual)
                      const bloqueado = diasBloqueados.has(fecha) || !fechaEditable(fecha)
                      return <th scope="col" key={dia} className={'w-12 min-w-12 border-b border-slate-200 text-center ' + (bloqueado ? 'bg-slate-200 text-slate-600' : 'bg-slate-100')}>
                        <button type="button" className="min-h-11 w-full rounded-sm text-xs font-semibold hover:bg-teal-100"
                          aria-label={'Abrir asistencia del ' + fecha + (bloqueado ? ' · No laborable o fuera de rango' : '')}
                          disabled={ocupada} onClick={() => { cambiarPeriodo(mesActual, anioActual, dia); setVista('dia') }}>
                          <span className="block">{inicialesDias[new Date(anioActual, mesActual, dia).getDay()]}</span>
                          {String(dia).padStart(2, '0')}
                        </button>
                      </th>
                    })}
                    {ESTADOS.map(estado => <th key={estado} scope="col" className="w-11 min-w-11 border-b border-slate-200 p-1" aria-label={NOMBRES_ESTADOS[estado]}>{estado}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {visibles.map(est => {
                    const resumen = calcularResumenEstudiante(est.id)
                    const retirado = esRetirado(est)
                    const nombre = nombreVisibleEstudiante(est)
                    return <tr key={est.id}>
                      <th scope="row" className="sticky left-0 z-10 max-w-32 border-b border-r border-slate-100 bg-white px-2 py-2 text-left text-xs font-semibold text-teal-950 sm:max-w-48">
                        <span className="break-words">{est.numero_orden == null ? '' : String(est.numero_orden).padStart(2, '0') + '. '}{nombre}</span>
                        {retirado && <span className="block text-[10px] text-rose-800">Retirado</span>}
                      </th>
                      {arrayDias.map(dia => {
                        const fecha = obtenerFechaISO(dia, mesActual, anioActual)
                        const bloqueado = diasBloqueados.has(fecha) || !fechaEditable(fecha)
                        const estado = asistencia[est.id + '_' + fecha]
                        return <td key={dia} className={'border-b border-slate-100 p-0.5 text-center ' + (bloqueado ? 'bg-slate-100' : '')}>
                          <button type="button" disabled={!editable || bloqueado || retirado}
                            aria-label={nombre + ', ' + fecha + ': ' + (bloqueado ? 'No laborable o fuera de rango' : estado ? NOMBRES_ESTADOS[estado] : 'Sin marcar')}
                            onClick={() => alternarAsistencia(est.id, fecha)}
                            className={'min-h-11 w-full rounded-lg border text-xs font-bold ' + (bloqueado ? 'border-transparent text-slate-500' : estado ? coloresMarca[estado] : 'border-slate-100 text-slate-600 hover:bg-slate-50')}>
                            {bloqueado ? '—' : estado || ''}
                          </button>
                        </td>
                      })}
                      {ESTADOS.map(estado => <td key={estado} className="border-b border-l border-slate-100 p-1 text-center font-bold">{resumen[estado]}</td>)}
                    </tr>
                  })}
                </tbody>
                <tfoot className="bg-slate-100 text-xs font-semibold">
                  <tr>
                    <th className="sticky left-0 z-10 bg-slate-100 p-2 text-left" scope="row">Presentes del grupo</th>
                    {arrayDias.map(dia => {
                      const fecha = obtenerFechaISO(dia, mesActual, anioActual)
                      return <td key={dia} className="p-2 text-center">{diasBloqueados.has(fecha) || !fechaEditable(fecha) ? '—' : contarPresentesDia(fecha)}</td>
                    })}
                    <td colSpan={4} />
                  </tr>
                </tfoot>
              </table>
            </div>}
        </section>
        {(totalCambios > 0 || mensaje.texto || ultimoGuardado) && <section className={tarjeta + ' sticky bottom-0 z-30 px-3 py-2.5'} aria-label="Guardar asistencia">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className={'text-sm font-semibold ' + (totalCambios ? 'text-amber-800' : 'text-slate-600')} role="status">
                {totalCambios ? totalCambios + (totalCambios === 1 ? ' cambio pendiente' : ' cambios pendientes') : 'Sin cambios pendientes'}
              </p>
              {ultimoGuardado && <p className="text-xs text-slate-600">Último guardado: {ultimoGuardado}</p>}
            </div>
            {totalCambios > 0 && <button type="button" disabled={!editable} onClick={guardarRegistro}
              className="min-h-11 rounded-lg bg-teal-800 px-3 text-sm font-bold text-white hover:bg-teal-900 disabled:opacity-50">
              {guardando ? 'Guardando…' : 'Guardar asistencia'}
            </button>}
          </div>
          {mensaje.texto && <p role={mensaje.tipo === 'error' ? 'alert' : 'status'}
            className={'mt-2 rounded-md px-2 py-1.5 text-sm ' + (mensaje.tipo === 'error' ? 'bg-red-50 text-red-800' : mensaje.tipo === 'exito' ? 'bg-emerald-50 text-emerald-800' : 'bg-blue-50 text-slate-800')}>{mensaje.texto}</p>}
        </section>}
      </div>
    </div>
  )
}
