'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { anoEscolarCerrado } from '../../../lib/ano-escolar'
import { admiteInformeAvance, paramsDeAvance, paramsDeInformes } from '../../../lib/contexto-informes'
import { consultarIA, suscribirIA } from '../../../lib/eline-ia-simulacion'
import type { ModoBoletin } from '../../../lib/modos-boletin'
import { mismaSeleccion, notasCompletasParaObservacion } from '../../../lib/revision-boletines'
import { construir, esEstudianteRetirado, etiqueta, periodos, type Datos, type Opciones, type Origen, type Periodo, type RegistroPortada, type Texto } from './modelo'
import { preparar, revisar, type Fila, type Lote, type Solicitud } from './revision'
import { BoletinDePeriodo, BoletinDocumento, EstilosImpresion, claseVistaBoletin, verificarImagenesAnuales } from './documentos'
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
const avisoSalir = 'Hay plantillas temporales sin guardar. ¿Salir y descartarlas?'
const clave = (d: Datos, o: Opciones) => ['eline:boletines:v1',d.usuario,d.seccion.id,d.seccion.ano_escolar,o.modo,o.modo === 'periodo' ? o.periodo : ''].join(':')
const contexto = (d: Datos) => d.seccion.grado.charAt(0) + '.º ' + (d.seccion.identificador || '') + ' · ' + d.seccion.ano_escolar
const ir = (id: string) => requestAnimationFrame(() => {
  const destino = document.getElementById(id)
  destino?.scrollIntoView({ block: 'start' })
  destino?.focus({ preventScroll:true })
})

type Props = {
  origen: Origen; periodoInicial: string | null; anual?: boolean; recuperar?: boolean; herramientas?: ReactNode
}

export default function PanelBoletines({ origen, periodoInicial, anual, recuperar, herramientas }: Props) {
  const [modo, setModo] = useState<ModoBoletin>(anual || periodoInicial === 'P4' ? 'anual' : 'periodo')
  const [paso, setPaso] = useState<Paso>(recuperar ? 'imprimir' : 'notas')
  const [busquedaNotas, setBusquedaNotas] = useState('')
  const [ultimoLote, setUltimoLote] = useState<string[]>([])
  const [revisionPortadas, setRevisionPortadas] = useState<string[]>([])
  const [portadas, setPortadas] = useState<Record<string,string>>({})
  const [editandoPortada, setEditandoPortada] = useState<Fila | null>(null)
  const [periodo, setPeriodo] = useState<Periodo>(periodos.find(p => p === periodoInicial && p !== 'P4') || 'P1')
  const [revision, setRevision] = useState(0)
  const [datos, setDatos] = useState<Datos | null>(null)
  const [error, setError] = useState('')
  const [consultando, setConsultando] = useState(true)
  const [plantillas, setPlantillas] = useState<Record<string,string>>({})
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
  const temporal = !!(Object.keys(plantillas).length || Object.keys(portadas).length)
  const opciones = useMemo<Opciones>(() => ({ modo, periodo: modo === 'anual' ? 'P4' : periodo, fecha: traslado.fecha, incluir: traslado.incluir }), [modo,periodo,traslado])
  const filas = useMemo(() => datos ? revisar(datos, opciones, traslado.alumno) : [], [datos, opciones, traslado.alumno])
  const usuario = datos?.usuario
  const idLote = datos ? clave(datos,opciones) : ''
  const restantes = seguimiento[idLote] || []
  const anualActivo = modo === 'anual'
  const parcial = modo === 'traslado'
  const periodoEditor = anualActivo ? 'P4' : periodo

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
    const identificador = usuario
    function consultar() {
      try {
        const cuenta = consultarIA(identificador)
        setPreferencias({ activa: cuenta.preferencias.activa, saldo: cuenta.saldo })
      }
      catch { setPreferencias(null) }
    }
    consultar()
    return suscribirIA(consultar)
  }, [usuario])

  useEffect(() => {
    if (!temporal && !loteActivo && !ocupado) return
    const salir = (e: Event) => {
      if (loteActivo || ocupado || !window.confirm(avisoSalir)) e.preventDefault()
    }
    const cerrar = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true }
    window.addEventListener('eline:antes-navegar',salir)
    window.addEventListener('beforeunload',cerrar)
    return () => {
      window.removeEventListener('eline:antes-navegar',salir)
      window.removeEventListener('beforeunload',cerrar)
    }
  },[temporal,loteActivo,ocupado])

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
    ir('bn-pasos')
  }
  function consultar() {
    limpiar()
    setConsultando(true)
    setRevision(v => v+1)
  }
  function cambiar(destino: ModoBoletin, nuevo = periodo) {
    if ((destino === modo && nuevo === periodo) || ocupado || loteActivo || (temporal && !window.confirm(avisoSalir))) return
    limpiar()
    setPlantillas({})
    setPortadas({})
    setRevisionPortadas([])
    setUltimoLote([])
    setBusquedaNotas('')
    setPaso('notas')
    setVista(inicial)
    setDatos(null)
    setConsultando(true)
    setModo(destino)
    setPeriodo(nuevo)
    if (!origen.demo) {
      const url = new URL(window.location.href)
      url.searchParams.set('periodo',destino === 'anual' ? 'P4' : nuevo)
      url.searchParams.delete('volver')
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
  const rutaRevision = '/dashboard/boletines/revision-ia?' + params
  async function generarPortadas() {
    if (bloqueado || historico || !anualActivo) return
    limpiar()
    setOcupado(true)
    try {
      const [vigentes] = await Promise.all([origen.cargar(opciones), origen.verificarCierre?.(actual.seccion)])
      if (clave(vigentes, opciones) !== idLote || vigentes.seccion.grado !== actual.seccion.grado ||
          anoEscolarCerrado(vigentes.seccion.ano_escolar)) throw new Error('Cambió la sesión, la sección o el año. Actualiza Boletines.')
      const nuevas = revisar(vigentes, opciones, '')
      if (!mismaSeleccion(filas.map(f => f.id), nuevas.map(f => f.id))) throw new Error('Cambió la lista de estudiantes. Actualiza Boletines.')
      const tipo = avance ? 'informe_avance' : 'observacion_general'
      const lote = borradoresAnualesPortada(nuevas.map(f => ({ id:f.id, filas:f.boletin.filasBoletin })),
        vigentes.informes, tipo, new Set(Object.keys(portadas)))
      const nuevasPortadas = nuevas.filter(f => lote.borradores['manual-' + f.id])
      setDatos(vigentes)
      setRevisionPortadas(nuevas.filter(f => f.faltaPortada && (f.portada || portadas[f.id] || lote.borradores['manual-' + f.id])).map(f => f.id))
      setPortadas(prev => ({ ...prev, ...Object.fromEntries(nuevasPortadas.map(f => [f.id,lote.borradores['manual-' + f.id]])) }))
      setMensaje('Portadas de P4 sin guardar · ' + nuevasPortadas.length + ' nuevas. Con notas pendientes · ' + lote.incompletos +
        '. Con portada de P4 o borrador previo · ' + lote.omitidos + '. Revisa y aprueba cada una.')
      ir('bn-resultados')
    } catch (e) { fallo(e) }
    finally { setOcupado(false) }
  }
  function cerrarPortada(id: string, informe?: RegistroPortada) {
    limpiar()
    if (informe) {
      setDatos({ ...actual, informes: [...actual.informes.filter(i => i.id !== informe.id), informe] })
      setMensaje(informe.estado === 'aprobada' ? 'Portada de P4 aprobada.' : 'Portada de P4 guardada. Falta aprobarla.')
    }
    setPortadas(prev => {
      const copia = { ...prev }
      delete copia[id]
      return copia
    })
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
    limpiar()
    setDatos({ ...actual, observaciones: [...actual.observaciones.filter(o => o.estudiante_id !== texto.estudiante_id || o.periodo !== texto.periodo),texto] })
    if (texto.periodo === periodoEditor) setPlantillas(prev => {
      const copia = { ...prev }
      delete copia[texto.estudiante_id]
      return copia
    })
    ir(paso === 'resultados' ? 'bn-texto-' + texto.estudiante_id : 'bn-mensaje')
    setMensaje((texto.estado === 'aprobada' ? 'Observación aprobada' : 'Revisión guardada, falta aprobar') + ' · ' + texto.periodo + (origen.demo ? ' · Solo en este ejemplo.' : '.'))
  }
  function textoEliminado(id: string, p: Periodo) {
    const guardada = actual.observaciones.some(o => o.estudiante_id === id && o.periodo === p)
    limpiar()
    setDatos(prev => prev && ({ ...prev, observaciones: prev.observaciones.filter(o => o.estudiante_id !== id || o.periodo !== p) }))
    if (p === periodoEditor) setPlantillas(prev => {
      const copia = { ...prev }
      delete copia[id]
      return copia
    })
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
    return { incompletos, existentes }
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
                <p>Se usan las notas de P1 a P4. Los textos anteriores se conservan. Solo se preparan borradores para quienes aún no tienen portada de P4. Sin consumo de créditos.</p>
                <div className="bn-acciones">
                  <button className="bn-btn bn-primary" onClick={generarPortadas}>Generar borradores de portada por lote</button>
                  {irAImprimir}
                </div>
                {!origen.demo && <a className="bn-link" href={rutaPortada}>Administrar informes y textos anteriores</a>}
              </div>
              <Resultados key={'portadas-' + revisionPortadas.join('-')} titulo={titulo} datos={datos} filas={filas} periodo="P4" portada
                plantillas={portadas} lote={revisionPortadas} editar={abrirPortada} />
            </> : paso === 'resultados' ? <>
              <div className="bn-linea">
                <button className="bn-link" onClick={() => avanzar('observaciones')}><Icono tipo="atras" />Volver al lote</button>
                {anualActivo ? <button className="bn-btn" onClick={() => avanzar('portada')}>Revisar portada de P4</button> : irAImprimir}
              </div>
              <Resultados key="reverso" titulo={titulo} datos={datos} filas={filas} periodo={periodoEditor}
                plantillas={plantillas} lote={ultimoLote} editar={fila => editar(fila,periodoEditor)} />
            </> : <section className="bn-caja bn-paso">
              <div className="bn-linea">
                <div><p className="bn-kicker">{titulo}</p><h2>{elegibles.size} elegibles para observaciones de {periodoEditor}</h2></div>
                <button className="bn-btn" onClick={() => avanzar('resultados')}>Ver y aprobar observaciones</button>
              </div>
              <GeneracionMasivaIA key={modo + periodoEditor} alumnos={filas.map(f => ({
                id:f.id, nombre:etiqueta(f.estudiante), notasCompletas:elegibles.has(f.id),
              }))}
                demo={origen.demo} userId={datos.usuario} periodo={periodoEditor} guardados={guardados} preferencias={preferencias}
                plantillas={plantillas} setPlantillas={setPlantillas} deshabilitado={ocupado} onBusy={setLoteActivo}
                consultarElegibilidad={ids => verificarGeneracion(ids, periodoEditor)}
                onResultado={(ids,aviso) => {
                  setUltimoLote(ids)
                  avanzar('resultados')
                  setMensaje(aviso)
                }} />
              <div className="bn-acciones">
                {anualActivo ? <button className="bn-btn" onClick={() => avanzar('portada')}>Revisar portada de P4</button> : irAImprimir}
                {!origen.demo && <a href={rutaRevision} className="bn-link">Administrar observaciones guardadas</a>}
              </div>
            </section>}
        </fieldset>
      </>}
      {confirmacion && <Confirmacion lote={confirmacion} contexto={titulo} ocupado={ocupado} cancelar={() => setConfirmacion(null)} confirmar={() => comprobar(confirmacion,false)} />}
      {editandoPortada && <EditorPortada fila={editandoPortada} datos={datos} origen={origen} opciones={opciones}
        sugerencia={portadas[editandoPortada.id]} cerrar={() => setEditandoPortada(null)}
        descartar={() => cerrarPortada(editandoPortada.id)} actualizar={informe => cerrarPortada(editandoPortada.id,informe)} />}
      {edicion && (edicion.periodo
        ? <Editor fila={filas.find(f => f.id === edicion.fila.id) ?? edicion.fila} origen={origen} opciones={opciones} datos={datos} periodo={edicion.periodo}
            sugerencia={edicion.periodo === periodoEditor ? plantillas[edicion.fila.id] : undefined} preferencias={preferencias}
            validarGeneracion={async () => {
              const p = edicion.periodo!
              const estado = await verificarGeneracion([edicion.fila.id], p)
              if (estado.incompletos.length) throw new Error('Completa las calificaciones de ' + p + ' antes de generar. No se descontó ningún crédito.')
              if (estado.existentes.length && !datos.observaciones.some(o => o.estudiante_id === edicion.fila.id && o.periodo === p)) {
                throw new Error('Ya hay una observación guardada. Actualiza Boletines.')
              }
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
