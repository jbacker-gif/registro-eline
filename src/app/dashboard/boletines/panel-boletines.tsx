'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { anoEscolarCerrado } from '../../../lib/ano-escolar'
import { admiteInformeAvance, paramsDeAvance, paramsDeInformes } from '../../../lib/contexto-informes'
import { consultarIA, suscribirIA } from '../../../lib/eline-ia-simulacion'
import type { ModoBoletin } from '../../../lib/modos-boletin'
import { mismaSeleccion, notasCompletasParaObservacion } from '../../../lib/revision-boletines'
import { construir, esEstudianteRetirado, etiqueta, periodos, type Datos, type Opciones, type Origen, type Periodo, type Texto } from './modelo'
import { preparar, revisar, type Fila, type Lote, type Solicitud } from './revision'
import { BoletinDePeriodo, BoletinDocumento, EstilosImpresion, claseVistaBoletin, verificarImagenesAnuales } from './documentos'
import { Icono, Confirmacion, Motivos } from './controles'
import { Digitar, Editor } from './editores'
import { Lista, type Vista } from './lista'
import { Traslado } from './traslado'
import GeneracionMasivaIA from './generacion-masiva-ia'
import './revision.css'

const modos = [
  ['periodo','Por período'], ['traslado','Traslado por fecha'], ['anual','Cierre anual'],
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
  const [modo, setModo] = useState<ModoBoletin>(anual ? 'anual' : 'periodo')
  const [periodo, setPeriodo] = useState<Periodo>(periodos.find(p => p === periodoInicial) || 'P1')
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
  const temporal = Object.keys(plantillas).length > 0
  const opciones = useMemo<Opciones>(() => ({ modo, periodo, fecha: traslado.fecha, incluir: traslado.incluir }), [modo,periodo,traslado])
  const filas = useMemo(() => datos ? revisar(datos, opciones, traslado.alumno) : [], [datos, opciones, traslado.alumno])
  const usuario = datos?.usuario
  const idLote = datos ? clave(datos,opciones) : ''
  const restantes = seguimiento[idLote] || []
  const anualActivo = modo === 'anual'
  const parcial = modo === 'traslado'
  const periodoEditor = anualActivo ? 'P4' : periodo

  useEffect(() => {
    let vigente = true
    const consulta = { modo, periodo, fecha:'', incluir:[] }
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
            sessionStorage.removeItem(k + ':vista')
            setMensaje('Se volvió a consultar la sección. Comprueba las notas y los pendientes.')
            ir('bn-lista')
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
    setVista(inicial)
    setDatos(null)
    setConsultando(true)
    setModo(destino)
    setPeriodo(nuevo)
    if (!origen.demo) {
      const url = new URL(window.location.href)
      url.searchParams.set('periodo',nuevo)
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
  const guardados = new Set(datos.observaciones.filter(o => o.periodo === periodoEditor).map(o => o.estudiante_id))
  const params = paramsDeInformes(datos.seccion.id,periodoEditor)
  if (anualActivo) params.set('modo_boletin','anual')
  const avance = admiteInformeAvance(datos.seccion.grado)
  const paramsPortada = avance ? paramsDeAvance(datos.seccion.id,'P4') : new URLSearchParams(params)
  paramsPortada.set('modo_boletin','anual')
  const rutaPortada = '/dashboard/boletines/informes-ia?' + paramsPortada
  const rutaRevision = '/dashboard/boletines/revision-ia?' + params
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
    ir('bn-mensaje')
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
    if (clave(vigentes, opciones) !== idLote || anoEscolarCerrado(vigentes.seccion.ano_escolar)) {
      throw new Error('Cambió la sesión, la sección o el año. Actualiza Boletines.')
    }
    const incompletos = ids.filter(id => {
      const alumno = vigentes.estudiantes.find(e => e.id === id && (parcial || !esEstudianteRetirado(e)))
      if (!alumno) throw new Error('Cambió la lista de estudiantes. Actualiza Boletines.')
      return !notasCompletasParaObservacion(construir(vigentes, opciones, alumno).filasBoletin, periodoObjetivo)
    })
    const existentes = vigentes.observaciones.filter(o => o.periodo === periodoObjetivo && ids.includes(o.estudiante_id)).map(o => o.estudiante_id)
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
        window.print()
        setImpresionAbierta(true)
      } else {
        if (vigente.solicitud.alcance === 'listos' && vigente.excluidos.length) seguir(vigente.excluidos.map(f => f.id))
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
  const desdeLote = previa?.solicitud.alcance === 'listos' || previa?.solicitud.alcance === 'restantes'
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
        {desdeLote && !!previa.excluidos.length && <p className="bn-alerta">Fuera de este lote ({previa.excluidos.length}) · {previa.excluidos.map(f => etiqueta(f.estudiante)).join(', ')}. Encontrarás estos casos en «Pendientes del lote».</p>}
        {impresionAbierta && previa.solicitud.alcance === 'restantes' && <div className="bn-info">
          <h3>¿Guardaste o imprimiste los boletines de esta selección?</h3>
          <p>Si cancelaste, conserva el seguimiento. Solo se retirarán los casos que confirmes aquí.</p>
          <div className="bn-acciones">
            <button className="bn-btn bn-primary" onClick={() => {
              seguir(previa.excluidos.map(f => f.id))
              setPrevia(null)
              setImpresionAbierta(false)
              setMensaje('Seguimiento actualizado. Quedan ' + previa.excluidos.length + ' por resolver.')
              ir('bn-mensaje')
            }}>Marcar como completados ({previa.incluidos.length})</button>
            <button className="bn-btn" onClick={verLista}>Conservar seguimiento</button>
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
        {anualActivo && previa.incluidos.some(f => f.avisos.length) &&
          <details open={previa.incluidos.length === 1}><summary>Avisos del cierre · se puede imprimir</summary>
            <ul className="bn-lista">{previa.incluidos.filter(f => f.avisos.length).map(f => <li key={f.id}><b>{etiqueta(f.estudiante)}</b> · {f.avisos.join('. ')}</li>)}</ul>
          </details>}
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
            {periodos.map(p => <button aria-pressed={periodo === p} key={p} onClick={() => cambiar('periodo',p)} disabled={bloqueado}>{p}</button>)}
          </div>
          {periodo === 'P4' ?
            <button className="bn-link" disabled={bloqueado} onClick={() => cambiar('anual')}>Ir al cierre anual <span aria-hidden="true">→</span></button> :
            <span className="bn-sec">Una hoja por estudiante · Carta horizontal</span>}
        </div>}
        <fieldset disabled={bloqueado} className="bn-trabajo">
          {parcial ? <Traslado datos={datos} opciones={opciones} fila={filas[0]} alumno={traslado.alumno} bloqueado={historico}
            actualizar={(alumno,fecha,incluir) => { limpiar(); setTraslado({ alumno,fecha,incluir }) }}
            editar={editar} preparar={() => solicitar({ alcance:'traslado',ids:[traslado.alumno] })} /> :
            <Lista datos={datos} opciones={opciones} filas={filas} vista={vista} filtrar={setVista}
              restantes={restantes} quitar={() => { if (window.confirm('¿Cerrar el seguimiento de esta selección? Los datos del alumnado se conservan.')) seguir([]) }}
              historico={historico} abrirNotas={fila => { limpiar(); setEdicion({ fila }) }}
              editar={editar} solicitar={solicitar} portada={origen.demo ? '' : rutaPortada} />}
        </fieldset>
        {!parcial && !historico && !!filas.length && <section className="bn-caja bn-opciones">
          <h2>Observaciones y plantillas</h2>
          {!origen.demo && <div className="bn-acciones">
            <a href={rutaRevision} className="bn-link">{anualActivo ? 'Revisar observaciones de P1 a P4' : 'Revisar y aprobar observaciones'}</a>
            {anualActivo && <a href={rutaPortada} className="bn-link">Editar y aprobar textos de portada</a>}
          </div>}
          <GeneracionMasivaIA key={modo + periodoEditor} alumnos={filas.map(f => ({ id:f.id, nombre:etiqueta(f.estudiante), notasCompletas:notasCompletasParaObservacion(f.boletin.filasBoletin, periodoEditor) }))}
            demo={origen.demo} userId={datos.usuario} periodo={periodoEditor} guardados={guardados} preferencias={preferencias}
            plantillas={plantillas} setPlantillas={setPlantillas} deshabilitado={ocupado} onBusy={setLoteActivo}
            consultarElegibilidad={ids => verificarGeneracion(ids, periodoEditor)}
            onReview={id => { const f = filas.find(f => f.id === id); if (f) editar(f,periodoEditor) }} />
        </section>}
      </>}
      {confirmacion && <Confirmacion lote={confirmacion} contexto={titulo} ocupado={ocupado} cancelar={() => setConfirmacion(null)} confirmar={() => comprobar(confirmacion,false)} />}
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
              try { sessionStorage.setItem(idLote + ':vista',JSON.stringify(vista)) } catch { /* La sección y el período se mantienen en el enlace. */ }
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
