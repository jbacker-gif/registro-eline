'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ESTADOS, NOMBRES_ESTADOS, esEstado, fechaISO as obtenerFechaISO, marcarPresentes, prepararCambios, rangoEscolar, type EstadoAsistencia, type MapaAsistencia } from './attendance-delta'
import { anoEscolarCerrado } from '../../../lib/ano-escolar'
import { supabase } from '../../../lib/supabase'
import type { CsvRow } from '../../../lib/csv'
import { EXTENSION_MATRIZ_IDENTIFICADA, leerListaParaMatriz, leerMatriz, matrizAsistencia, resolverFilasMatriz } from '../../../lib/matriz-excel'
import DescargarMatriz from '../descargar-matriz'

type Estudiante = { id: string; numero_orden: number | null; nombre_completo: string | null; estado: string | null }
type Seccion = { id: string; grado: string; identificador: string; tanda: string | null; ano_escolar: string | null }
const formatoHoyRD = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santo_Domingo', year: 'numeric', month: '2-digit', day: '2-digit' })
const fechaLegible = new Intl.DateTimeFormat('es-DO', { timeZone: 'America/Santo_Domingo', weekday: 'long', day: 'numeric', month: 'long' })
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
    async function cargar() {
      try {
        const secId = new URLSearchParams(window.location.search).get('seccion_id') || localStorage.getItem('ultimaSeccionActiva')
        if (!secId) throw new Error('Selecciona una sección en el panel principal.')
        const { data: { session }, error: sesionError } = await supabase.auth.getSession()
        if (sesionError || !session) throw new Error('Inicia sesión para consultar la asistencia.')
        const docenteId = session.user.id
        const { data: sec, error: secError } = await supabase.from('secciones')
          .select('id,grado,identificador,tanda,ano_escolar').eq('id', secId).eq('user_id', docenteId).single()
        if (secError || !sec) throw new Error('No se encontró una sección autorizada.')
        const [lista, dias] = await Promise.all([
          supabase.from('estudiantes').select('id,numero_orden,nombre_completo,estado')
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
        if (vigente) setCargando(false)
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
  const inicialesDias = ['D', 'L', 'M', 'M', 'J', 'V', 'S']
  const anosDisponibles = Array.from({ length: 7 }, (_, i) => anioHoy - 3 + i)

  const cambiarPeriodo = (nuevoMes: number, nuevoAnio: number, dia?: number) => {
    if (cargando || guardarEnCurso.current || importarEnCurso.current) return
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

  const irAlMesActual = () => {
    cambiarPeriodo(mesHoy - 1, anioHoy, diaHoy)
  }

  const cambiarDia = (valor: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return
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
  const sinMarcarDia = estudiantesActivos.filter(est => !asistencia[est.id + '_' + fechaDia]).length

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
        if (error.code === '40001' || error.code === '23505') throw new Error('Hay cambios guardados desde otra sesión. No se aplicó este lote; tus cambios siguen pendientes. Conserva tus cambios antes de recargar.')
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

  const obtenerColorCelda = (estado: string) => {
    if (estado === 'P') return 'bg-emerald-100 text-emerald-700 border-emerald-300'
    if (estado === 'A') return 'bg-red-100 text-red-700 border-red-300'
    if (estado === 'E') return 'bg-amber-100 text-amber-700 border-amber-300'
    if (estado === 'T') return 'bg-orange-100 text-orange-700 border-orange-300'
    return 'bg-white text-transparent border-slate-100'
  }

  const importarAsistenciaCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!editable || !seccionId || !userId || importarEnCurso.current) return
    const file = e.target.files?.[0]
    if (!file) return
    importarEnCurso.current = true
    setImportando(true)

    try {
      const filas = await leerMatriz(file,{tipo:'asistencia',seccion:seccionId,alcance:inicioMes.slice(0,7)})
      const lista = await leerListaParaMatriz(supabase, seccionId, userId)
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

  const editarDia = editable && fechaEditable(fechaDia) && !diasBloqueados.has(fechaDia)
  const deshabilitarFecha = ocupada
  const btnSecundario = 'min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 disabled:opacity-50'
  const campo = 'mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 disabled:opacity-50'
  const etiquetasDia = { ...NOMBRES_ESTADOS, sin: 'Sin marcar' }
  return (
    <div className="min-h-full bg-slate-50 px-4 pb-12 pt-5 md:px-8">
      <div className="mx-auto max-w-[1750px]">
        <header className="mb-4">
          <h1 className="text-2xl font-black text-slate-900">Control de asistencia</h1>
          <p className="mt-1 text-sm font-medium text-slate-600">Sección: {infoSeccion?.grado} {infoSeccion?.identificador} {infoSeccion?.tanda && '· ' + infoSeccion.tanda} {infoSeccion?.ano_escolar && '· ' + infoSeccion.ano_escolar}</p>
          {anoCerrado && <p className="mt-2 rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-900">Año escolar inactivo · Solo lectura</p>}
          {(!rango || mesFuera) && <p className="mt-2 rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-900">{mesFuera ? 'Este mes queda fuera del año escolar de la sección. No se registrará asistencia.' : 'No se pudo validar el año escolar. El registro está en modo de solo lectura.'}</p>}
        </header>

        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Vista de asistencia">
          {([['dia', 'Asistencia de hoy'], ['mes', 'Vista mensual']] as const).map(([id, titulo]) => (
            <button key={id} type="button" aria-pressed={vista === id} disabled={ocupada}
              className={'min-h-11 rounded-lg border px-4 text-sm font-bold disabled:opacity-50 ' +
                (vista === id ? 'border-blue-700 bg-blue-700 text-white' : 'border-slate-300 bg-white text-slate-800')}
              onClick={() => setVista(id)}>{titulo}</button>
          ))}
        </div>

        <section className="sticky top-14 z-40 mb-4 rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm md:top-0" aria-label="Guardar asistencia">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className={'text-sm font-semibold ' + (totalCambios ? 'text-amber-800' : 'text-slate-600')} role="status">
                {totalCambios ? `${totalCambios} ${totalCambios === 1 ? 'cambio pendiente' : 'cambios pendientes'}` : 'Sin cambios pendientes'}
              </p>
              {ultimoGuardado && <p className="text-xs text-slate-600">Último guardado: {ultimoGuardado}</p>}
            </div>
            <button type="button" disabled={!editable || !totalCambios} onClick={guardarRegistro}
              className="min-h-11 rounded-lg bg-blue-700 px-4 text-sm font-bold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50">
              {guardando ? 'Guardando…' : 'Guardar asistencia'}
            </button>
          </div>
          {mensaje.texto && <p role={mensaje.tipo === 'error' ? 'alert' : 'status'}
            className={'mt-2 rounded-md px-3 py-2 text-sm ' + (mensaje.tipo === 'error' ? 'bg-red-50 text-red-800' : mensaje.tipo === 'exito' ? 'bg-emerald-50 text-emerald-800' : 'bg-blue-50 text-slate-800')}>{mensaje.texto}</p>}
        </section>

        {vista === 'dia' ? <>
          <section className="mb-4 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-44 text-sm font-semibold text-slate-700">Fecha de asistencia
                <input type="date" value={fechaDia} disabled={deshabilitarFecha}
                  onChange={e => cambiarDia(e.target.value)} className={campo} />
              </label>
              <button type="button" className={btnSecundario} disabled={deshabilitarFecha} onClick={irAlMesActual}>Hoy</button>
              {!esFinDeSemana(fechaDia) && <button type="button" className={btnSecundario} disabled={!editable || !fechaEditable(fechaDia)}
                onClick={() => alternarDiaBloqueado(fechaDia)}>{diasBloqueados.has(fechaDia) ? 'Habilitar día' : 'Bloquear día'}</button>}
            </div>
            <p className="mt-3 text-sm font-semibold capitalize text-slate-700">{fechaLegible.format(new Date(fechaDia + 'T12:00:00Z'))}</p>
            {diasBloqueados.has(fechaDia) ? <p className="mt-1 text-sm text-slate-600">Día no laborable. No se pueden registrar marcas.</p> : <>
              <p className="mt-1 text-sm text-slate-600">{sinMarcarDia} de {estudiantesActivos.length} estudiantes activos sin marcar.</p>
              <button type="button" disabled={!editarDia || !sinMarcarDia}
                onClick={() => setAsistencia(prev => marcarPresentes(prev, estudiantesActivos.map(est => est.id), fechaDia))}
                className="mt-3 min-h-11 rounded-lg bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50">Marcar a todos presentes</button>
              <p className="mt-2 text-xs text-slate-600">Solo marca estudiantes sin estado. No modifica ausencias, excusas ni tardanzas registradas.</p>
            </>}
          </section>

          {estudiantesActivos.length === 0 && <p className="rounded-xl border bg-white p-4 text-sm text-slate-600">No hay estudiantes activos en esta sección.</p>}
          <ul className="space-y-2" aria-label="Lista de asistencia del día">
            {estudiantesActivos.map(est => {
              const estado = asistencia[est.id + '_' + fechaDia]
              const nombre = est.nombre_completo || 'Estudiante'
              return <li key={est.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3">
                <div>
                  <p className="font-semibold text-slate-900">{est.numero_orden ?? '—'}. {nombre}</p>
                  <p className="text-sm text-slate-600">{estado ? etiquetasDia[estado] : etiquetasDia.sin}</p>
                </div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label={'Asistencia de ' + nombre}>
                  {ESTADOS.map(letra => <button key={letra} type="button" disabled={!editarDia} aria-pressed={estado === letra}
                    aria-label={NOMBRES_ESTADOS[letra] + ' · ' + nombre}
                    className={'h-11 min-w-11 rounded-lg border font-bold disabled:opacity-50 ' +
                      (estado === letra ? obtenerColorCelda(letra) : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100')}
                    onClick={() => cambiarMarca(est.id, fechaDia, letra)}>{letra}</button>)}
                  {estado && <button type="button" disabled={!editarDia} aria-label={'Quitar marca · ' + nombre}
                    className="min-h-11 rounded-lg px-2 text-sm font-semibold text-slate-700 underline disabled:opacity-50"
                    onClick={() => cambiarMarca(est.id, fechaDia, null)}>Quitar</button>}
                </div>
              </li>
            })}
          </ul>
        </> : <>
          <section className="mb-4 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-end gap-3">
              <button type="button" aria-label="Mes anterior" disabled={deshabilitarFecha} onClick={() => cambiarMes(-1)} className={btnSecundario}>‹</button>
              <label className="min-w-28 text-sm font-semibold text-slate-700">Mes
                <select value={mesActual} disabled={deshabilitarFecha} onChange={e => cambiarPeriodo(Number(e.target.value), anioActual)} className={campo}>
                  {nombresMeses.map((mes, index) => <option key={mes} value={index}>{mes}</option>)}
                </select>
              </label>
              <label className="text-sm font-semibold text-slate-700">Año
                <select value={anioActual} disabled={deshabilitarFecha} onChange={e => cambiarPeriodo(mesActual, Number(e.target.value))} className={campo}>
                  {Array.from(new Set([...anosDisponibles, anioActual])).sort((a, b) => a - b).map(anio => <option key={anio} value={anio}>{anio}</option>)}
                </select>
              </label>
              <button type="button" aria-label="Mes siguiente" disabled={deshabilitarFecha} onClick={() => cambiarMes(1)} className={btnSecundario}>›</button>
              <button type="button" disabled={deshabilitarFecha} onClick={irAlMesActual} className={btnSecundario}>Hoy</button>
              {listo && !mesFuera && seccionId && userId && <DescargarMatriz modelo={async () => matrizAsistencia(inicioMes.slice(0,7),seccionId,await leerListaParaMatriz(supabase,seccionId,userId),bloqueos)}
                nombre={'plantilla_asistencia_'+inicioMes.slice(0,7)} className={btnSecundario} disabled={ocupada}>Descargar matriz Excel</DescargarMatriz>}
              <input type="file" accept={EXTENSION_MATRIZ_IDENTIFICADA} ref={archivoCsvRef} onChange={importarAsistenciaCSV} className="hidden" />
              <button type="button" disabled={!editable} onClick={() => archivoCsvRef.current?.click()} className={btnSecundario}>Importar Excel</button>
            </div>
            <p className="mt-3 text-sm font-medium text-slate-700">{totalDiasLaborables} días laborables · P: Presente · A: Ausente · E: Excusa · T: Tardanza</p>
          </section>

          <div className="overflow-x-auto rounded-xl border border-slate-300 bg-white" tabIndex={0} aria-label="Cuadrícula mensual de asistencia, desplázate para ver todas las fechas">
            <table className="w-full min-w-[1400px] table-fixed border-collapse text-sm">
              <thead className="bg-slate-700 text-white">
                <tr>
                  <th scope="col" className="sticky left-0 z-10 w-12 border-r border-slate-600 bg-slate-800 p-2">No.</th>
                  <th scope="col" className="sticky left-12 z-10 w-44 border-r border-slate-600 bg-slate-800 p-2 text-left md:w-56">Estudiante</th>
                  {arrayDias.map(dia => {
                    const fecha = obtenerFechaISO(dia, mesActual, anioActual)
                    const bloqueado = diasBloqueados.has(fecha)
                    return <th scope="col" key={dia} className={'w-11 border-r border-slate-600 p-1 text-center ' + (bloqueado ? 'bg-slate-900' : '')}>
                      <span className="block text-xs">{inicialesDias[new Date(anioActual, mesActual, dia).getDay()]}</span>
                      {dia}
                      {!esFinDeSemana(fecha) && <button type="button" disabled={!editable || !fechaEditable(fecha)}
                        onClick={() => alternarDiaBloqueado(fecha)} aria-label={`${bloqueado ? 'Habilitar' : 'Bloquear'} ${fecha}`}
                        className="block min-h-8 w-full text-[11px] underline disabled:opacity-50">{bloqueado ? 'Abrir' : 'Cerrar'}</button>}
                    </th>
                  })}
                  {ESTADOS.map(estado => <th key={estado} scope="col" className="w-12 p-2" aria-label={NOMBRES_ESTADOS[estado]}>{estado}</th>)}
                </tr>
              </thead>
              <tbody>
                {estudiantes.map((est, i) => {
                  const resumen = calcularResumenEstudiante(est.id)
                  const retirado = esRetirado(est)
                  const nombre = est.nombre_completo || 'Estudiante'
                  const fondo = i % 2 ? 'bg-slate-50' : 'bg-white'
                  return <tr key={est.id} className={fondo}>
                    <td className={'sticky left-0 z-10 border-r border-slate-200 p-2 text-center font-semibold ' + fondo}>{est.numero_orden}</td>
                    <th scope="row" className={'sticky left-12 z-10 truncate border-r border-slate-200 p-2 text-left font-semibold ' + fondo}>{nombre} {retirado && <span className="text-xs text-red-800">Retirado</span>}</th>
                    {arrayDias.map(dia => {
                      const fecha = obtenerFechaISO(dia, mesActual, anioActual)
                      const bloqueado = diasBloqueados.has(fecha) || !fechaEditable(fecha)
                      const estado = asistencia[est.id + '_' + fecha]
                      return <td key={dia} className="border-r border-slate-100 p-0">
                        <button type="button" disabled={!editable || bloqueado || retirado}
                          aria-label={`${nombre}, ${fecha}: ${bloqueado ? 'No laborable' : estado ? NOMBRES_ESTADOS[estado] : 'Sin marcar'}`}
                          onClick={() => alternarAsistencia(est.id, fecha)}
                          className={`h-9 w-full border text-xs font-bold ${bloqueado ? 'bg-slate-100 text-slate-500' : estado ? obtenerColorCelda(estado) : 'border-slate-100 bg-white text-slate-700'}`}>
                          {bloqueado ? '—' : estado || ''}
                        </button>
                      </td>
                    })}
                    {ESTADOS.map(estado => <td key={estado} className="border-l border-slate-200 p-2 text-center font-bold">{resumen[estado]}</td>)}
                  </tr>
                })}
              </tbody>
              <tfoot className="border-t bg-slate-100 font-semibold">
                <tr>
                  <th className="sticky left-0 z-10 bg-slate-100 p-2 text-right" colSpan={2} scope="row">Presentes</th>
                  {arrayDias.map(dia => {
                    const fecha = obtenerFechaISO(dia, mesActual, anioActual)
                    return <td key={dia} className="p-2 text-center">{diasBloqueados.has(fecha) || !fechaEditable(fecha) ? '—' : contarPresentesDia(fecha)}</td>
                  })}
                  <td colSpan={4} />
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="mt-3 text-sm text-slate-600">Pulsa una casilla laborable para alternar su estado. Para tomar lista o elegir un estado directamente, usa la vista diaria.</p>
        </>}
      </div>
    </div>
  )
}
