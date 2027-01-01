'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { anoEscolarCerrado } from '../../../lib/ano-escolar'
import { admiteInformeAvance, paramsDeAvance, paramsDeInformes } from '../../../lib/contexto-informes'
import { publicados, incorporarCambios } from './banco-remoto'
import { completarEstrategias, useSaldoPiloto } from '../../../lib/piloto-ia'
import { focosPendientes, sugerenciasLocales } from './sugerencias-locales'
import { cuentaDocente, consultarIA, mostrarTokens, guardarPreferenciasIA, descontarGuardadasSimuladasIA, comprobarCupoSimuladoIA, suscribirIA } from '../../../lib/eline-ia-simulacion'
import { analizarCasos, prepararBorradores } from './evaluacion-academica'
import { guardarLoteObservaciones } from '../../../lib/observaciones-lote'
import type { ModoBoletin } from '../../../lib/modos-boletin'
import { formatoPeriodoValido, mismaSeleccion, notasCompletasParaObservacion } from '../../../lib/revision-boletines'
import { construir, esEstudianteRetirado, etiqueta, periodos, type Datos, type Opciones, type Origen, type Periodo, type RegistroPortada, type Texto } from './modelo'
import { preparar, revisar, type Fila, type Lote, type Solicitud } from './revision'
import { BoletinDePeriodo, BoletinDocumento, EstilosImpresion, claseVistaBoletin, prepararInformesPortada, prepararObservacionesImpresas, verificarImagenesAnuales } from './documentos'
import { Icono, Confirmacion, Motivos } from './controles'
import { Calificaciones, Pasos, Resultados, type Paso } from './pasos'
import { borradoresAnualesPortada } from './informes-ia/lote-portada'
import { Digitar, Editor, EditorPortada } from './editores'
import { Lista, type Vista } from './lista'
import { Traslado } from './traslado'
import GeneracionMasivaIA from './generacion-masiva-ia'
import './revision.css'

const modos = [
  ['periodo','Por período'], ['anual','P4 y cierre anual'], ['traslado','Traslado por fecha'],
] as const
const inicial: Vista = { filtro:'todos', texto:'' }
const errorDe = (e: unknown) => e instanceof Error ? e.message : 'No se pudo completar la operación. Vuelve a intentarlo.'
const clave = (d: Datos, o: Opciones) => ['eline:boletines:v1',d.usuario,d.seccion.id,d.seccion.ano_escolar,o.modo,o.modo === 'periodo' ? o.periodo : ''].join(':')
const contexto = (d: Datos) => d.seccion.grado.charAt(0) + '.º ' + (d.seccion.identificador || '') + ' · ' + d.seccion.ano_escolar
const ir = (id: string) => requestAnimationFrame(() => {
  const destino = document.getElementById(id)
  destino?.scrollIntoView({ block: 'start' })
  destino?.focus({ preventScroll:true })
})

type Props = {
  origen: Origen; periodoInicial: string | null; anual?: boolean; recuperar?: boolean; revisarAlEntrar?: boolean; herramientas?: ReactNode
}

export default function PanelBoletines({ origen, periodoInicial, anual, recuperar, revisarAlEntrar, herramientas }: Props) {
  const [modo, setModo] = useState<ModoBoletin>(anual || periodoInicial === 'P4' ? 'anual' : 'periodo')
  const [paso, setPaso] = useState<Paso>(recuperar ? 'imprimir' : revisarAlEntrar ? 'resultados' : 'notas')
  const [busquedaNotas, setBusquedaNotas] = useState('')
  const [ultimoLote, setUltimoLote] = useState<string[]>([])
  const [editandoPortada, setEditandoPortada] = useState<Fila | null>(null)
  const [periodo, setPeriodo] = useState<Periodo>(periodos.find(p => p === periodoInicial && p !== 'P4') || 'P1')
  const [revision, setRevision] = useState(0)
  const [datos, setDatos] = useState<Datos | null>(null)
  const [error, setError] = useState('')
  const [consultando, setConsultando] = useState(true)
  const [loteActivo, setLoteActivo] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [vista, setVista] = useState<Vista>(inicial)
  const [seguimiento, setSeguimiento] = useState<Record<string,string[]>>({})
  const [traslado, setTraslado] = useState({ alumno: origen.demo ? 'ejemplo-31' : '', fecha: origen.demo ? '2026-12-15' : '', incluir: [] as Periodo[] })
  const [edicion, setEdicion] = useState<{fila: Fila; periodo?: Periodo} | null>(null)
  const [confirmacion, setConfirmacion] = useState<Lote | null>(null)
  const [previa, setPrevia] = useState<Lote | null>(null)
  const [impresionAbierta, setImpresionAbierta] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [preferencias, setPreferencias] = useState<{ activa: boolean; saldo: number } | null>(null)
  const regreso = useRef(recuperar)
  const opciones = useMemo<Opciones>(() => ({ modo, periodo: modo === 'anual' ? 'P4' : periodo, fecha: traslado.fecha, incluir: traslado.incluir }), [modo,periodo,traslado])
  const filas = useMemo(() => datos ? revisar(datos, opciones, traslado.alumno) : [], [datos, opciones, traslado.alumno])
  const usuario = datos?.usuario
  const {piloto} = useSaldoPiloto(origen.demo ? '' : usuario ?? '')
  const idLote = datos ? clave(datos,opciones) : ''
  const restantes = seguimiento[idLote] || []
  const anualActivo = modo === 'anual'
  const parcial = modo === 'traslado'
  const periodoEditor = anualActivo ? 'P4' : periodo
  const asistenteLocal = !origen.demo
  const lotesHabilitados = origen.demo || (!!usuario && !!datos && !parcial && !anoEscolarCerrado(datos.seccion.ano_escolar))

  useEffect(() => {
    let vigente = true
    const consulta: Opciones = { modo, periodo: modo === 'anual' ? 'P4' : periodo, fecha:'', incluir:[] }
    origen.cargar(consulta).then(d => {
      if (!vigente) return
      const k = clave(d,consulta)
      if (!origen.demo) {
        try {
          const ids = JSON.parse(sessionStorage.getItem(k) || '[]')
          if (Array.isArray(ids) && ids.every(id => typeof id === 'string')) setSeguimiento(s => ({ ...s, [k]: ids }))
          if (regreso.current) {
            const antes = JSON.parse(sessionStorage.getItem(k + ':vista') || 'null')
            if (antes && typeof antes.texto === 'string' && typeof antes.filtro === 'string') setVista(antes)
            if (antes?.paso === 'notas') setPaso('notas')
            sessionStorage.removeItem(k + ':vista')
            setMensaje('Se volvió a consultar la sección. Comprueba las notas y los pendientes.')
            ir(antes?.paso === 'notas' ? 'bn-pasos' : 'bn-lista')
          }
        } catch { /* Si se bloquea el almacenamiento, se conserva el estado en memoria. */ }
      }
      regreso.current = false
      setDatos(d)
      setConsultando(false)
    }).catch(e => {
      if (!vigente) return
      setDatos(null)
      setError(errorDe(e))
      setConsultando(false)
    })
    return () => { vigente = false }
  }, [origen,modo,periodo,revision])

  useEffect(() => {
    if (!usuario) return
    const identificador = origen.demo ? usuario : cuentaDocente(usuario)
    function consultar() {
      try {
        const cuenta = consultarIA(identificador)
        setPreferencias({ activa: cuenta.preferencias.activa, saldo: cuenta.saldo })
      }
      catch { setPreferencias(null) }
    }
    consultar()
    return suscribirIA(consultar)
  }, [usuario, origen.demo])

  useEffect(() => {
    if (!loteActivo && !ocupado) return
    const salir = (e: Event) => {
      e.preventDefault()
    }
    const cerrar = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true }
    window.addEventListener('eline:antes-navegar',salir)
    window.addEventListener('beforeunload',cerrar)
    return () => {
      window.removeEventListener('eline:antes-navegar',salir)
      window.removeEventListener('beforeunload',cerrar)
    }
  },[loteActivo,ocupado])

  function limpiar() {
    setImpresionAbierta(false)
    setMensaje('')
    setError('')
    setPrevia(null)
    setConfirmacion(null)
    setEdicion(null)
    setEditandoPortada(null)
  }
  function avanzar(destino: Paso) {
    limpiar()
    setPaso(destino)
    if (!origen.demo && (destino==='resultados' || paso==='resultados')) {
      const url = new URL(window.location.href)
      if (destino==='resultados') url.searchParams.set('revisar','1')
      else url.searchParams.delete('revisar')
      url.searchParams.delete('volver')
      window.history.replaceState(null,'',url)
    }
    ir('bn-pasos')
  }
  function consultar() {
    limpiar()
    setConsultando(true)
    setRevision(v => v+1)
  }
  function cambiar(destino: ModoBoletin, nuevo = periodo) {
    if ((destino === modo && nuevo === periodo) || ocupado || loteActivo) return
    limpiar()
    setUltimoLote([])
    setBusquedaNotas('')
    setPaso(paso === 'resultados' && destino !== 'traslado' ? 'resultados' : 'notas')
    setVista(inicial)
    setDatos(null)
    setConsultando(true)
    setModo(destino)
    setPeriodo(nuevo)
    if (!origen.demo) {
      const url = new URL(window.location.href)
      url.searchParams.set('periodo',destino === 'anual' ? 'P4' : nuevo)
      url.searchParams.delete('volver')
      if (paso==='resultados' && destino!=='traslado') url.searchParams.set('revisar','1')
      else url.searchParams.delete('revisar')
      if (destino === 'anual') url.searchParams.set('modo','anual')
      else url.searchParams.delete('modo')
      window.history.replaceState(null,'',url)
    }
  }
  if (consultando) return <p className="p-8 text-center text-teal-950" role="status">Revisando notas y observaciones…</p>
  if (!datos) return <section className="bn p-8"><p role="alert" className="bn-alerta">{error}</p><button className="bn-btn" onClick={consultar}>Reintentar</button></section>
  const actual = datos
  const historico = anoEscolarCerrado(datos.seccion.ano_escolar)
  const bloqueado = loteActivo || ocupado
  const titulo = contexto(datos) + ' · ' + (anualActivo ? 'Cierre anual' : parcial ? 'Traslado' : periodo)
  const elegibles = new Set(filas.filter(f => notasCompletasParaObservacion(f.boletin.filasBoletin, periodoEditor)).map(f => f.id))
  const guardados = new Set(datos.observaciones.filter(o => o.periodo === periodoEditor && elegibles.has(o.estudiante_id)).map(o => o.estudiante_id))
  const pendientesGuardados = filas.filter(f => datos.observaciones.some(o => o.estudiante_id === f.id &&
    o.periodo === periodoEditor && ['sugerida','revisada'].includes(o.estado))).map(f => f.id)
  const observacionesParaRevisar = [...new Set([...ultimoLote, ...pendientesGuardados])]
  const portadasParaRevisar = filas.filter(f => f.portada && f.faltaPortada).map(f => f.id)
  const textoAprobable = (f: Fila, registro?: Texto) => {
    const texto = registro?.observacion_final?.trim()
    if (registro?.estado !== 'revisada' || !texto ||
        !notasCompletasParaObservacion(f.boletin.filasBoletin, periodoEditor)) return false
    return anualActivo
      ? !prepararObservacionesImpresas(actual.seccion.grado, { [periodoEditor]:texto }, true).sinEspacio.length
      : formatoPeriodoValido(texto)
  }
  const portadaAprobable = (f: Fila) => {
    const texto = f.portada?.observacion_final?.trim()
    return f.portada?.estado === 'revisada' && !!texto && !f.faltas.length &&
      !prepararInformesPortada(actual.seccion.grado,
        [{ tipo:f.tipoPortada, periodo:'P4', situacion:null, observacion_final:texto }], true).sinEspacio.length
  }
  const imprimir = historico || paso === 'imprimir' || !filas.length
  const irAImprimir = <button className="bn-btn" onClick={() => avanzar('imprimir')}>
    {anualActivo ? 'Validar e imprimir cierre' : 'Validar e imprimir ' + periodo}
  </button>
  const abrirNotas = (fila: Fila) => { limpiar(); setEdicion({ fila }) }
  const abrirPortada = (fila: Fila) => { limpiar(); setEditandoPortada(fila) }
  const params = paramsDeInformes(datos.seccion.id,periodoEditor)
  if (anualActivo) params.set('modo_boletin','anual')
  const avance = admiteInformeAvance(datos.seccion.grado)
  const paramsPortada = avance ? paramsDeAvance(datos.seccion.id,'P4') : new URLSearchParams(params)
  paramsPortada.set('modo_boletin','anual')
  const rutaPortada = '/dashboard/boletines/informes-ia?' + paramsPortada
  async function cargarVigente() {
    const vigentes = await origen.cargar(opciones)
    if (clave(vigentes, opciones) !== idLote || vigentes.seccion.grado !== actual.seccion.grado ||
        anoEscolarCerrado(vigentes.seccion.ano_escolar)) throw new Error('Cambió la sesión, la sección o el año. Actualiza Boletines.')
    return vigentes
  }

  function actualizarTextos(textos: Texto[]) {
    if (!textos.length) return
    setDatos(prev => prev && ({ ...prev, observaciones: [
      ...prev.observaciones.filter(o => !textos.some(t => t.estudiante_id === o.estudiante_id && t.periodo === o.periodo)), ...textos,
    ] }))
  }
  function actualizarPortadas(informes: RegistroPortada[]) {
    if (!informes.length) return
    setDatos(prev => prev && ({ ...prev, informes: [...prev.informes.filter(i => !informes.some(t => t.id === i.id)), ...informes] }))
  }

  async function simular(vigentes: Datos, ids: string[], p: Periodo) {
    const biblioteca = origen.demo && origen.ensayoBiblioteca
    if (origen.demo && !biblioteca) comprobarCupoSimuladoIA(vigentes.usuario, ids.length)
    // El período anterior se consulta solo al simular. No se incorpora a la vista ni a la impresión.
    const previas = opciones.modo === 'periodo' && p !== 'P1' && origen.notasAnteriores
      ? await origen.notasAnteriores(vigentes, ids, p) : null
    const contexto = previas ? { ...vigentes, notas:new Map([...previas, ...vigentes.notas]) } : vigentes
    const adicionales = asistenteLocal ? await publicados() : []
    const resultado = asistenteLocal
      ? await sugerenciasLocales(contexto, ids, p, consultarIA(cuentaDocente(vigentes.usuario)).preferencias,
        adicionales, anualActivo && p==='P4' ? s=>!prepararObservacionesImpresas(vigentes.seccion.grado,{P4:s},true).sinEspacio.length : undefined)
      : biblioteca ? await biblioteca(contexto,ids,p) : {
      textos:await prepararBorradores(contexto,ids,p), reutilizados:new Set<string>(), llamadas:0,
    }
    const { textos, reutilizados } = resultado
    if (biblioteca && ids.length > reutilizados.size) comprobarCupoSimuladoIA(vigentes.usuario, ids.length - reutilizados.size)
    if (textos.size !== ids.length) throw new Error('Cambió la selección. Actualiza la lista antes de generar.')
    if (p === 'P4') for (const texto of textos.values()) {
      if (prepararObservacionesImpresas(vigentes.seccion.grado, { P4:texto }, true).sinEspacio.length) {
        throw new Error('El borrador no cabe en el reverso. Revisa la observación de P4 manualmente.')
      }
    }
    return resultado
  }

  async function guardarBorradores(ids: string[]) {
    if (!lotesHabilitados) throw new Error('El guardado por lote aún no está habilitado en esta sección.')
    const preparar = async () => {
      const vigentes = await cargarVigente()
      const nuevas = revisar(vigentes, opciones, '')
      const elegibles = ids.filter(id => nuevas.some(f => f.id === id &&
        notasCompletasParaObservacion(f.boletin.filasBoletin, periodoEditor)) &&
        !vigentes.observaciones.some(o => o.estudiante_id === id && o.periodo === periodoEditor))
      setDatos(vigentes)
      if (!elegibles.length) return { guardadas:[] as string[], sinConfirmar:[] as string[], descontadas:0 }
      if (asistenteLocal) {
        const guardadas: string[] = []
        const activa = () => consultarIA(cuentaDocente(vigentes.usuario)).preferencias.activa
        if(!activa()) throw Error('El asistente está desactivado.')
        const p=periodoEditor
        const casos=analizarCasos(vigentes,elegibles,p)
        if(casos.size!==elegibles.length) throw Error('Actualiza la lista antes de generar.')
        const faltan=focosPendientes(casos)
        const resultado=await completarEstrategias(vigentes.usuario,faltan)
        if (!activa()) throw Error('Se desactivó el asistente. No se guardaron borradores.')
        // Una consulta puede tardar. Volver a cotejar notas, sección y textos
        // sin sobrescribir el trabajo realizado en otra pestaña durante la espera.
        const alDia = faltan.length ? await cargarVigente() : vigentes
        const ahora = analizarCasos(alDia,elegibles,p)
        if (elegibles.some(id=>JSON.stringify(casos.get(id))!==JSON.stringify(ahora.get(id))))
          throw Error('Cambiaron las notas o los borradores. Actualiza la lista. Las estrategias confirmadas se conservan.')
        const previas = opciones.modo==='periodo' && p!=='P1' && origen.notasAnteriores
          ? await origen.notasAnteriores(alDia,elegibles,p) : null
        const contexto=previas?{...alDia,notas:new Map([...previas,...alDia.notas])}:alDia
        const {textos}=await sugerenciasLocales(contexto,elegibles,p,consultarIA(cuentaDocente(vigentes.usuario)).preferencias,
          await publicados(), anualActivo && p==='P4' ? s=>!prepararObservacionesImpresas(vigentes.seccion.grado,{P4:s},true).sinEspacio.length : undefined,
          resultado.banco)
        if (textos.size!==elegibles.length || (p==='P4' && [...textos.values()].some(t=>
          prepararObservacionesImpresas(alDia.seccion.grado,{P4:t},true).sinEspacio.length)))
          throw Error('Revisa los borradores antes de continuar. Las estrategias confirmadas se conservan.')
        for (const id of elegibles) {
          if (!activa()) break
          try {
            const guardado=await origen.guardarTexto(alDia,{
              estudiante_id:id,periodo:p,observacion_final:null,observacion_ia:textos.get(id)!,
              estado:'sugerida',actualizado_en:null,
            })
            if (guardado.estudiante_id!==id || guardado.periodo!==p ||
                guardado.estado!=='sugerida' || guardado.observacion_ia!==textos.get(id))
              throw Error('No se pudo confirmar la sugerencia.')
            guardadas.push(id)
            actualizarTextos([guardado])
          } catch {
            if (!guardadas.length) throw Error('No se confirmó el guardado. Actualiza la lista antes de reanudar. Las estrategias confirmadas se conservan.')
            break
          }
        }
        return {guardadas,sinConfirmar:elegibles.filter(id=>!guardadas.includes(id)),descontadas:resultado.tokens,
          detalle:resultado.aviso || 'Biblioteca local · 0 tokens.'}
      }
      const { textos, reutilizados, llamadas } = await simular(vigentes, elegibles, periodoEditor)
      let descontadas = 0
      const resultado = await guardarLoteObservaciones(elegibles, id =>
        origen.guardarTexto(vigentes, { estudiante_id:id, periodo:periodoEditor, observacion_final:null,
          observacion_ia:textos.get(id)!, estado:'sugerida', actualizado_en:null }),
        guardada => {
          actualizarTextos([guardada])
          // El saldo de prueba no es transaccional con Supabase. Primero se confirma el texto.
          if (asistenteLocal || reutilizados.has(guardada.estudiante_id)) return
          try { descontarGuardadasSimuladasIA(vigentes.usuario,1); descontadas++ } catch { /* No se pierde ni se borra el borrador. */ }
        })
      return { guardadas:resultado.guardadas.map(o => o.estudiante_id), sinConfirmar:resultado.sinConfirmar, descontadas,
        biblioteca:origen.demo && origen.ensayoBiblioteca ? {
          reutilizadas:resultado.guardadas.filter(o=>reutilizados.has(o.estudiante_id)).length,
          solicitadas:elegibles.length-reutilizados.size, llamadas,
        } : undefined }
    }
    // Serializa lotes de la misma cuenta en las pestañas que comparten el saldo simulado.
    return typeof navigator !== 'undefined' && navigator.locks
      ? navigator.locks.request('eline:observaciones-lote:' + actual.usuario, preparar) : preparar()
  }

  async function generarPortadas() {
    if (!lotesHabilitados || bloqueado || historico || !anualActivo) return
    if (asistenteLocal && (!preferencias?.activa || !window.confirm('¿Guardar como borradores las portadas pendientes con calificaciones completas? No se aprobarán automáticamente.'))) return
    limpiar()
    setOcupado(true)
    try {
      const [vigentes] = await Promise.all([cargarVigente(), origen.verificarCierre?.(actual.seccion)])
      const nuevas = revisar(vigentes, opciones, '')
      if (!mismaSeleccion(filas.map(f => f.id), nuevas.map(f => f.id))) throw new Error('Cambió la lista de estudiantes. Actualiza Boletines.')
      const tipo = avance ? 'informe_avance' : 'observacion_general'
      const lote = borradoresAnualesPortada(nuevas.map(f => ({ id:f.id, filas:f.boletin.filasBoletin })),
        vigentes.informes, tipo, new Set())
      setDatos(vigentes)
      const resultado = await guardarLoteObservaciones(nuevas.filter(f => lote.borradores['manual-' + f.id]).map(f => f.id), id => {
          if (asistenteLocal && !consultarIA(cuentaDocente(vigentes.usuario)).preferencias.activa) throw Error('Asistente desactivado.')
          return origen.guardarPortada(vigentes, { estudiante_id:id, contenido:lote.borradores['manual-' + id], estado:'sugerida' })
        }, guardada => actualizarPortadas([guardada]))
      setMensaje('Borradores de portada guardados · ' + resultado.guardadas.length + '. Sin guardado confirmado · ' +
        resultado.sinConfirmar.length + '. Con notas pendientes · ' + lote.incompletos + '. Omitidos por texto previo · ' + lote.omitidos +
        '. Revisa y personaliza los borradores antes de aprobarlos.')
      ir('bn-resultados')
    } catch (e) { fallo(e) }
    finally { setOcupado(false) }
  }

  async function aprobarSeleccion(ids: string[], portada: boolean) {
    if (!lotesHabilitados || bloqueado || historico || !ids.length || (portada && !anualActivo)) return
    if (!window.confirm('¿Aprobar únicamente los ' + ids.length + ' textos revisados que seleccionaste?')) return
    limpiar()
    setOcupado(true)
    try {
      const vigentes = await cargarVigente()
      const nuevas = revisar(vigentes, opciones, '')
      setDatos(vigentes)
      const confirmadas: Texto[]=[]
      const resultado = await guardarLoteObservaciones(ids, async id => {
        const fila = nuevas.find(f => f.id === id)
        const previa = filas.find(f => f.id === id)
        if (!fila || !previa) throw new Error('La lista cambió.')
        if (portada) {
          if (!portadaAprobable(fila) || !fila.portada || !previa.portada || fila.portada.id !== previa.portada.id ||
              fila.portada.actualizado_en !== previa.portada.actualizado_en ||
              fila.portada.observacion_final !== previa.portada.observacion_final) throw new Error('La portada cambió.')
          const guardada = await origen.guardarPortada(vigentes, {
            estudiante_id:id, contenido:fila.portada.observacion_final!.trim(), estado:'aprobada',
          })
          actualizarPortadas([guardada])
        } else {
          const registro = vigentes.observaciones.find(o => o.estudiante_id === id && o.periodo === periodoEditor)
          const previo = actual.observaciones.find(o => o.estudiante_id === id && o.periodo === periodoEditor)
          if (!registro || !previo || !textoAprobable(fila, registro) || registro.actualizado_en !== previo.actualizado_en ||
              registro.observacion_final !== previo.observacion_final || previo.estado !== 'revisada') throw new Error('El texto cambió.')
          const guardada = await origen.guardarTexto(vigentes, { ...registro, estado:'aprobada' })
          actualizarTextos([guardada])
          confirmadas.push(guardada)
        }
        return id
      })
      if(asistenteLocal && preferencias?.activa && !historico && !parcial && !portada)
        incorporarCambios(vigentes.observaciones,confirmadas,vigentes.usuario)
      setMensaje('Aprobadas · ' + resultado.guardadas.length + '. ' +
        (resultado.sinConfirmar.length ? 'Sin aprobación confirmada · ' + resultado.sinConfirmar.length + '. Revisa la lista antes de reintentar.' : ''))
    } catch (e) { fallo(e) }
    finally { setOcupado(false) }
  }

  function cerrarPortada(id: string, informe?: RegistroPortada) {
    limpiar()
    if (informe) {
      actualizarPortadas([informe])
      setMensaje(informe.estado === 'aprobada' ? 'Portada de P4 aprobada.' : 'Portada de P4 guardada. Falta aprobarla.')
    }
    ir(paso === 'portada' ? 'bn-texto-' + id : 'bn-mensaje')
  }
  function seguir(ids: string[]) {
    setSeguimiento(s => ({ ...s,[idLote]:ids }))
    if (!ids.length && vista.filtro === 'restantes') setVista(inicial)
    if (!origen.demo) {
      try {
        if (ids.length) sessionStorage.setItem(idLote,JSON.stringify(ids))
        else sessionStorage.removeItem(idLote)
      } catch { setMensaje('Seguimiento disponible solo mientras mantengas abierta esta vista.') }
    }
  }
  function editar(fila: Fila, per: Periodo) {
    if (historico) return
    limpiar()
    setEdicion({ fila, periodo:per })
  }
  function textoGuardado(texto: Texto) {
    if(asistenteLocal && preferencias?.activa && !historico && !parcial && texto.estado==='aprobada')
      incorporarCambios(actual.observaciones,[texto],actual.usuario)
    limpiar()
    setDatos({ ...actual, observaciones: [...actual.observaciones.filter(o => o.estudiante_id !== texto.estudiante_id || o.periodo !== texto.periodo),texto] })
    ir(paso === 'resultados' ? 'bn-texto-' + texto.estudiante_id : 'bn-mensaje')
    setMensaje((texto.estado === 'aprobada' ? 'Observación aprobada' : 'Revisión guardada, falta aprobar') + ' · ' + texto.periodo + (origen.demo ? ' · Solo en este ejemplo.' : '.'))
  }
  function textoEliminado(id: string, p: Periodo) {
    const guardada = actual.observaciones.some(o => o.estudiante_id === id && o.periodo === p)
    limpiar()
    setDatos(prev => prev && ({ ...prev, observaciones: prev.observaciones.filter(o => o.estudiante_id !== id || o.periodo !== p) }))
    ir('bn-mensaje')
    setMensaje((guardada ? 'Observación eliminada' : 'Sugerencia descartada') + ' · ' + p + (origen.demo ? ' · Solo en este ejemplo.' : '.'))
  }
  function fallo(e: unknown) {
    limpiar()
    setError(errorDe(e))
    ir('bn-mensaje')
  }
  function solicitar(solicitud: Solicitud) {
    if (bloqueado) return
    if (restantes.length && (solicitud.alcance === 'todos' || solicitud.alcance === 'listos') &&
        !window.confirm('Ya hay un lote en seguimiento. Esta selección puede repetir boletines. Para imprimir únicamente los pendientes, cancela y usa «Preparar solo los resueltos». ¿Continuar con la nueva selección?')) return
    limpiar()
    try {
      const lote = preparar(filas,solicitud,opciones)
      if (solicitud.alcance === 'listos' || solicitud.alcance === 'restantes') setConfirmacion(lote)
      else void comprobar(lote,false)
    } catch (e) { fallo(e) }
  }
  async function verificarGeneracion(ids: string[], periodoObjetivo: Periodo, refrescar = true) {
    const vigentes = await origen.cargar(opciones)
    if (clave(vigentes, opciones) !== idLote || vigentes.seccion.grado !== actual.seccion.grado ||
        anoEscolarCerrado(vigentes.seccion.ano_escolar)) {
      throw new Error('Cambió la sesión, la sección o el año. Actualiza Boletines.')
    }
    const incompletos = ids.filter(id => {
      const alumno = vigentes.estudiantes.find(e => e.id === id && (parcial || !esEstudianteRetirado(e)))
      if (!alumno) throw new Error('Cambió la lista de estudiantes. Actualiza Boletines.')
      return !notasCompletasParaObservacion(construir(vigentes, opciones, alumno).filasBoletin, periodoObjetivo)
    })
    const existentes = vigentes.observaciones.filter(o => o.periodo === periodoObjetivo && ids.includes(o.estudiante_id)).map(o => o.estudiante_id)
    if (!refrescar) for (const id of ids) {
      const registro = (d: Datos) => d.observaciones.find(o => o.estudiante_id === id && o.periodo === periodoObjetivo)
      const antes = registro(actual), ahora = registro(vigentes)
      if (antes?.estado !== ahora?.estado || antes?.actualizado_en !== ahora?.actualizado_en) {
        throw new Error('La observación cambió en otra sesión. Copia tu texto y actualiza la sección.')
      }
    }
    if (refrescar) setDatos(vigentes)
    return { incompletos, existentes, vigentes }
  }
  async function comprobar(lote: Lote, imprimir: boolean) {
    if (bloqueado) return
    setOcupado(true)
    try {
      const nuevos = await origen.cargar(opciones)
      if (clave(nuevos,opciones) !== idLote) {
        setDatos(null)
        throw new Error('Cambió la sesión, la sección o el año. Actualiza Boletines.')
      }
      const nuevas = revisar(nuevos,opciones,traslado.alumno)
      setDatos(nuevos)
      const completo = lote.solicitud.alcance !== 'individual' && !parcial
      if (completo && !mismaSeleccion(filas.map(f => f.id),nuevas.map(f => f.id))) {
        throw new Error('La lista de estudiantes cambió. Vuelve a confirmar la selección.')
      }
      const vigente = preparar(nuevas,lote.solicitud,opciones)
      if (lote.firma !== vigente.firma) throw new Error('Los datos cambiaron. Actualizamos la lista. Vuelve a preparar y confirmar los boletines.')
      if (anualActivo) await verificarImagenesAnuales(nuevos.seccion.grado,nuevos.seccion.ano_escolar)
      if (imprimir) {
        if (!vigente.imprimible) throw new Error('Hay pendientes que impiden imprimir.')
        // El navegador no indica si se canceló. Solo la confirmación docente modifica el seguimiento.
        window.print()
        setImpresionAbierta(true)
      } else {
        setConfirmacion(null)
        setPrevia(vigente)
        ir('bn-previa')
      }
    } catch (e) { fallo(e) }
    finally { setOcupado(false) }
  }
  const verLista = () => {
    setPrevia(null)
    setImpresionAbierta(false)
    ir(parcial ? 'bn-inicio' : restantes.length ? 'bn-seguimiento' : 'bn-lista')
  }
  const desdeLote = previa?.solicitud.alcance === 'listos' || previa?.solicitud.alcance === 'restantes' ||
    (previa?.solicitud.alcance === 'todos' && restantes.length > 0)
  return <div className="boletines-module bn-modulo">
    <div className="bn print:hidden">
      {herramientas}
      <div role="status" aria-live="polite" id="bn-mensaje" tabIndex={-1}>
        {error && <div className="bn-alerta" role="alert">{error} <button className="bn-link" onClick={consultar}>Actualizar lista</button></div>}
        {mensaje && <p className="bn-info">{mensaje}</p>}
        {ocupado && <p className="bn-info">Comprobando los datos antes de continuar…</p>}
      </div>
      {previa ? <section id="bn-previa" className="bn-caja bn-previa" tabIndex={-1}>
        <div className="bn-linea">
          <button className="bn-link" onClick={verLista} disabled={ocupado}><Icono tipo="atras" />Volver a {parcial ? 'traslado' : 'la sección'}</button>
          <span className="bn-kicker">{titulo}</span>
        </div>
        <div className="bn-linea">
          <div><h1>Vista previa</h1>
            <p>{previa.incluidos.length} {previa.incluidos.length === 1 ? 'estudiante' : 'estudiantes'} · {previa.paginas} {previa.paginas === 1 ? 'página' : 'páginas'} · Carta horizontal{anualActivo ? ' · Activa doble cara' : ''}</p>
          </div>
          <button className="bn-btn bn-primary" onClick={() => comprobar(previa,true)} disabled={ocupado || !previa.imprimible}>
            <Icono tipo="imprimir" />{parcial ? 'Imprimir o guardar PDF parcial' : 'Imprimir o guardar PDF'}
          </button>
        </div>
        {desdeLote && !!previa.excluidos.length && <p className="bn-alerta">Fuera de este lote ({previa.excluidos.length}) · {previa.excluidos.map(f => etiqueta(f.estudiante)).join(', ')}. Al confirmar que terminaste, los verás en «Pendientes del lote».</p>}
        {impresionAbierta && desdeLote && <div className="bn-info">
          <h3>¿Guardaste o imprimiste los boletines de esta selección?</h3>
          <p>Si cancelaste el diálogo, vuelve sin confirmar. La selección seguirá disponible.</p>
          <div className="bn-acciones">
            <button className="bn-btn bn-primary" disabled={ocupado} onClick={() => {
              seguir(previa.excluidos.map(f => f.id))
              setPrevia(null)
              setImpresionAbierta(false)
              setMensaje('Seguimiento actualizado. Quedan ' + previa.excluidos.length + ' por resolver.')
              ir('bn-mensaje')
            }}>Marcar como completados ({previa.incluidos.length})</button>
            <button className="bn-btn" disabled={ocupado} onClick={verLista}>Cancelé · Volver sin confirmar</button>
          </div>
        </div>}
        {parcial && !!previa.incluidos[0].faltas.length && <p className="bn-alerta">Traslado con notas pendientes. Se permite imprimir con la información disponible.</p>}
        {!previa.imprimible && <div className="bn-alerta">
          <h3>Antes de imprimir</h3>
          {previa.incluidos.filter(f => f.faltaAprobar || f.largos.length).map(f => <div key={f.id}>
            <b>{etiqueta(f.estudiante)}</b><Motivos fila={f} />
          </div>)}
          <button className="bn-link" onClick={verLista}>Volver a revisar los textos</button>
        </div>}
      </section> : <>
        <header className="bn-linea bn-cabecera" id="bn-inicio" tabIndex={-1}>
          <div><p className="bn-kicker">Primaria · {contexto(datos)}</p><h1>Boletines</h1></div>
          <button className="bn-btn" disabled={bloqueado} onClick={consultar}><Icono tipo="actualizar" />Actualizar</button>
        </header>
        {asistenteLocal && !historico && !parcial && preferencias && <div className="bn-linea bn-caja" style={{marginBottom:12}}>
          <div><h2>ELINE-IA</h2><p className="bn-sec">{preferencias.activa ? (piloto?.boletines ? 'Primero se usa la biblioteca. Si falta una estrategia, podrás confirmar el uso de GPT-5.' : 'Sugerencias locales. Sin consumo de tokens.') : 'Solo redacción manual. Se conservan tus textos.'}</p>{piloto && <p className="bn-sec">{mostrarTokens(piloto.saldo-piloto.retenidos)} tokens disponibles{piloto.retenidos ? ' · '+mostrarTokens(piloto.retenidos)+' reservados' : ''}</p>}</div>
          <button type="button" role="switch" aria-label="Sugerencias de ELINE-IA" aria-checked={preferencias.activa}
            disabled={bloqueado} className={'bn-btn'+(preferencias.activa?' bn-primary':'')} onClick={()=>{
              try{
                const config=consultarIA(cuentaDocente(actual.usuario)).preferencias
                guardarPreferenciasIA(cuentaDocente(actual.usuario),{...config,activa:!config.activa})
              }catch{setError('No se pudo cambiar la preferencia en este navegador.')}
            }}>
              <span aria-hidden="true" className={'flex h-5 w-9 rounded-full p-0.5 '+(preferencias.activa?'justify-end bg-teal-100':'justify-start bg-slate-300')}>
                <span className={'h-4 w-4 rounded-full '+(preferencias.activa?'bg-teal-800':'bg-slate-700')}/>
              </span>
              {preferencias.activa?'Activada':'Desactivada'}
            </button>
        </div>}
        <div className="bn-modos" role="group" aria-label="Tipo de boletín">
          {modos.map(([valor,tituloModo]) => <button key={valor} disabled={bloqueado} aria-pressed={modo === valor} onClick={() => cambiar(valor)}>
            <Icono tipo={valor} />{tituloModo}
          </button>)}
        </div>
        {historico && <p className="bn-alerta">Año cerrado · Solo consulta e impresión.</p>}
        {modo === 'periodo' && <div className="bn-linea bn-selector">
          <div role="group" aria-label="Período del boletín" className="bn-periodos">
            <b>Período</b>
            {periodos.filter(p => p !== 'P4').map(p => <button aria-pressed={periodo === p} key={p} onClick={() => cambiar('periodo',p)} disabled={bloqueado}>{p}</button>)}
          </div>
          <span className="bn-sec">Una hoja por estudiante · Carta horizontal</span>
        </div>}
        <fieldset disabled={bloqueado} className="bn-trabajo" id="bn-pasos" tabIndex={-1}>
          {!parcial && !historico && !!filas.length && <Pasos paso={paso} anual={anualActivo} ir={avanzar} />}
          {parcial ? <Traslado datos={datos} opciones={opciones} fila={filas[0]} alumno={traslado.alumno} bloqueado={historico}
            actualizar={(alumno,fecha,incluir) => { limpiar(); setTraslado({ alumno,fecha,incluir }) }}
            editar={editar} preparar={() => solicitar({ alcance:'traslado',ids:[traslado.alumno] })} /> :
            imprimir ? <Lista datos={datos} opciones={opciones} filas={filas} vista={vista} filtrar={setVista}
              restantes={restantes} quitar={() => { if (window.confirm('¿Cerrar el seguimiento de esta selección? Los datos del alumnado se conservan.')) seguir([]) }}
              historico={historico} abrirNotas={abrirNotas} editar={editar} solicitar={solicitar} portada={abrirPortada} /> :
            paso === 'notas' ? <Calificaciones filas={filas} periodo={periodoEditor} continuar={() => avanzar('observaciones')}
              digitar={abrirNotas} buscar={busquedaNotas} cambiar={setBusquedaNotas} /> :
            paso === 'portada' ? <>
              <div className="bn-caja bn-paso">
                <h2>Portada de P4 · {avance ? 'Informe de avance' : 'Observación general'}</h2>
                <p>Se usan las notas de P1 a P4. Los textos anteriores se conservan. Solo se preparan borradores para quienes aún no tienen portada de P4. Sin consumo de IA.</p>
                <div className="bn-acciones">
                  {lotesHabilitados && (!asistenteLocal || preferencias?.activa) && <button className="bn-btn bn-primary" onClick={generarPortadas}>Generar borradores de portada por lote</button>}
                  {irAImprimir}
                </div>
                {!origen.demo && <a className="bn-link" href={rutaPortada}>Administrar informes y textos anteriores</a>}
              </div>
              <Resultados key={idLote + ':portada'} titulo={titulo} datos={datos} filas={filas} periodo="P4" portada
                lote={portadasParaRevisar} editar={abrirPortada} aprobables={lotesHabilitados ? filas.filter(portadaAprobable).map(f => f.id) : []} aprobar={ids => aprobarSeleccion(ids,true)} />
            </> : paso === 'resultados' ? <>
              <div className="bn-linea">
                <button className="bn-link" onClick={() => avanzar('observaciones')}><Icono tipo="atras" />Volver al lote</button>
                {anualActivo ? <button className="bn-btn" onClick={() => avanzar('portada')}>Revisar portada de P4</button> : irAImprimir}
              </div>
              <Resultados key={idLote + ':reverso'} titulo={titulo} datos={datos} filas={filas} periodo={periodoEditor}
                lote={observacionesParaRevisar} editar={fila => editar(fila,periodoEditor)}
                aprobables={lotesHabilitados ? filas.filter(f => textoAprobable(f, datos.observaciones.find(o => o.estudiante_id === f.id && o.periodo === periodoEditor))).map(f => f.id) : []} aprobar={ids => aprobarSeleccion(ids,false)} />
            </> : <section className="bn-caja bn-paso">
              <div className="bn-linea">
                <div><p className="bn-kicker">{titulo}</p><h2>{elegibles.size} elegibles para observaciones de {periodoEditor}</h2></div>
                <button className="bn-btn" onClick={() => avanzar('resultados')}>Revisar y aprobar observaciones{pendientesGuardados.length ? ' (' + pendientesGuardados.length + ' pendientes)' : ''}</button>
              </div>
              {asistenteLocal && !preferencias?.activa ? <p className="bn-info">ELINE-IA está desactivada. En «Revisar y aprobar observaciones» puedes redactar y revisar manualmente.</p> :
              lotesHabilitados ? <GeneracionMasivaIA asistenteLocal={asistenteLocal} key={modo + periodoEditor} alumnos={filas.map(f => ({
                id:f.id, nombre:etiqueta(f.estudiante), notasCompletas:elegibles.has(f.id),
              }))}
                biblioteca={origen.demo && !!origen.ensayoBiblioteca} demo={origen.demo} userId={datos.usuario} periodo={periodoEditor} guardados={guardados} preferencias={preferencias}
                guardarBorradores={guardarBorradores} deshabilitado={ocupado} onBusy={setLoteActivo}
                consultarElegibilidad={ids => verificarGeneracion(ids, periodoEditor)}
                onResultado={(ids,aviso) => {
                  setUltimoLote(ids)
                  avanzar('resultados')
                  setMensaje(aviso)
                  if(asistenteLocal)ir('bn-mensaje')
                }} /> : <p>Redacta, revisa y aprueba la observación de cada estudiante.</p>}
              <div className="bn-acciones">
                {anualActivo ? <button className="bn-btn" onClick={() => avanzar('portada')}>Revisar portada de P4</button> : irAImprimir}
              </div>
            </section>}
        </fieldset>
      </>}
      {confirmacion && <Confirmacion lote={confirmacion} contexto={titulo} ocupado={ocupado} cancelar={() => setConfirmacion(null)} confirmar={() => comprobar(confirmacion,false)} />}
      {editandoPortada && <EditorPortada fila={editandoPortada} datos={datos} origen={origen} opciones={opciones}
        cerrar={() => setEditandoPortada(null)}
        descartar={() => cerrarPortada(editandoPortada.id)} actualizar={informe => cerrarPortada(editandoPortada.id,informe)} />}
      {edicion && (edicion.periodo
        ? <Editor fila={filas.find(f => f.id === edicion.fila.id) ?? edicion.fila} origen={origen} opciones={opciones} datos={datos} periodo={edicion.periodo}
            preferencias={asistenteLocal && (parcial || historico) ? null : preferencias}
            validarGeneracion={async () => {
              const p = edicion.periodo!
              const estado = await verificarGeneracion([edicion.fila.id], p)
              if (estado.incompletos.length) throw new Error('Completa las calificaciones de ' + p + ' antes de generar. No se descontó saldo.')
              if (estado.existentes.length && !datos.observaciones.some(o => o.estudiante_id === edicion.fila.id && o.periodo === p)) {
                throw new Error('Ya hay una observación guardada. Actualiza Boletines.')
              }
              if (parcial || !lotesHabilitados) return
              const id = edicion.fila.id
              if (asistenteLocal || (origen.demo && origen.ensayoBiblioteca)) {
                const r=await guardarBorradores([id])
                if(!r.guardadas.includes(id)) throw new Error('No se confirmó el borrador. Actualiza antes de reintentar.')
                const guardado=(await cargarVigente()).observaciones.find(o=>o.estudiante_id===id && o.periodo===p)
                if(!guardado?.observacion_ia || guardado.estado!=='sugerida') throw new Error('Actualiza para revisar el borrador guardado.')
                return { confirmado:guardado.observacion_ia, detalle:'detalle' in r ? r.detalle : undefined }
              }
              const { textos } = await simular(estado.vigentes, [id], p)
              return textos.get(id)!
            }}
            validarGuardado={async () => {
              const p = edicion.periodo!
              const estado = await verificarGeneracion([edicion.fila.id], p, false)
              if (estado.incompletos.length) throw new Error('Completa las calificaciones de ' + p + ' antes de guardar o aprobar.')
            }}
            cerrar={() => setEdicion(null)} actualizar={textoGuardado} eliminado={textoEliminado} />
        : <Digitar fila={edicion.fila} origen={origen} datos={datos} opciones={opciones} cerrar={() => setEdicion(null)}
            actualizar={consultar} recordar={() => {
              try { sessionStorage.setItem(idLote + ':vista',JSON.stringify({ ...vista, paso })) } catch { /* La sección y el período se mantienen en el enlace. */ }
            }} />)}
    </div>
    {previa && <div className={claseVistaBoletin(previa.imprimible)} data-ejemplo={origen.demo || undefined}>
      {previa.incluidos.map(f => anualActivo
        ? <BoletinDocumento key={f.id} cierreAnual boletin={f.boletin} />
        : f.incluidos.map(p => <BoletinDePeriodo key={f.id + p} boletin={f.boletin} periodo={p} traslado={parcial} />))}
    </div>}
    <EstilosImpresion />
  </div>
}
