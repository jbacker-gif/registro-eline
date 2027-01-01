import { useEffect, useRef, useState } from 'react'
import { claveNota, valorNota } from '../../../lib/notas-seguras'
import { formatoPeriodoValido, notasCompletasParaObservacion, type Falta } from '../../../lib/revision-boletines'
import { requierePersonalizar } from '../../../lib/observaciones-lote'
import { comprobarCupoSimuladoIA, descontarGuardadasSimuladasIA, generarSugerenciaSimuladaIA } from '../../../lib/eline-ia-simulacion'
import { esEstudianteRetirado, etiqueta, type Datos, type Opciones, type Origen, type Periodo, type RegistroPortada, type Texto } from './modelo'
import type { Fila } from './revision'
import { HistoricoPortada } from './pasos'
import { prepararInformesPortada, prepararObservacionesImpresas } from './documentos'
import { Dialogo } from './controles'

function useAviso(cambios: boolean) {
  useEffect(() => {
    if (!cambios) return
    const aviso = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true }
    window.addEventListener('beforeunload', aviso)
    return () => window.removeEventListener('beforeunload', aviso)
  }, [cambios])
}

type Props = {
  fila: Fila
  datos: Datos
  origen: Origen
  opciones: Opciones
  cerrar: () => void
}

export function Digitar({ fila, origen, datos, opciones, cerrar, actualizar, recordar }: Props & {
  actualizar: () => void; recordar: (e: React.MouseEvent<HTMLAnchorElement>) => void
}) {
  const [valores, setValores] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const clave = (f: Falta) => claveNota({ estudiante_id: fila.id, asignatura_id: f.materia, periodo: f.periodo, competencia: f.competencia })
  const cambios = Object.entries(valores).filter(([,valor]) => valor.trim())
  useAviso(cambios.length > 0)
  const cancelar = () => {
    if (!cambios.length || window.confirm('¿Salir sin guardar las notas de prueba?')) cerrar()
  }
  const destino = (f: Falta) => '/dashboard/calificaciones?' + new URLSearchParams({
    seccion_id: datos.seccion.id, periodo: f.periodo, asignatura_id: f.materia,
    estudiante_id: fila.id, competencia: f.competencia, desde: 'boletines', modo: opciones.modo,
  })
  return <Dialogo titulo="Digitar notas" contexto={etiqueta(fila.estudiante)} cerrar={cancelar}>
    <p>{origen.demo ? 'Ejercicio de digitación. Usa valores de 0 a 100. Las celdas que dejes vacías seguirán pendientes.' :
      'Abre una celda para corregirla en Calificaciones. Guarda allí y vuelve a Boletines para actualizar la lista.'}</p>
    <form onSubmit={e => {
      e.preventDefault()
      if (!origen.corregirEjemplo || !cambios.length) return
      const nuevas = new Map<string, number>()
      for (const [k,valor] of cambios) {
        const n = valorNota(valor)
        if (n == null) return setError('Usa una calificación de 0 a 100.')
        nuevas.set(k,n)
      }
      try { origen.corregirEjemplo(nuevas); actualizar() }
      catch { setError('No se pudieron guardar las notas de prueba.') }
    }}>
      <div className="bn-lista">
        {fila.faltas.map(f => {
          const k = clave(f)
          const titulo = f.area + ' · ' + f.periodo + ' · ' + f.competencia
          return origen.demo ? <label className="bn-linea bn-nota" key={k}>{titulo}
            <input type="number" min="0" max="100" step="any" inputMode="decimal" value={valores[k] || ''}
              placeholder="—" onChange={e => setValores({ ...valores, [k]: e.target.value })} />
          </label> : <a key={k} className="bn-link bn-celda" href={destino(f)} onClick={recordar}>{titulo} →</a>
        })}
      </div>
      {error && <p role="alert" className="bn-alerta">{error}</p>}
      <div className="bn-pie">
        <button type="button" className="bn-btn" onClick={cancelar}>Volver a Boletines</button>
        {origen.demo && <button className="bn-btn bn-primary" disabled={!cambios.length}>Guardar notas</button>}
      </div>
    </form>
  </Dialogo>
}

export function Editor({ fila, origen, datos, opciones, periodo, sugerencia, preferencias, cerrar, actualizar, eliminado, validarGeneracion, validarGuardado }: Props & {
  validarGeneracion: () => Promise<string | { confirmado:string; detalle?:string } | undefined>
  validarGuardado: () => Promise<void>
  eliminado: (id: string, periodo: Periodo) => void
  periodo: Periodo; sugerencia?: string; preferencias: { activa: boolean; saldo: number } | null; actualizar: (texto: Texto) => void
}) {
  const biblioteca = !origen.demo || (!!origen.ensayoBiblioteca && opciones.modo !== 'traslado')
  const registro = datos.observaciones.find(o => o.estudiante_id === fila.id && o.periodo === periodo)
  const previo = registro?.observacion_final || registro?.observacion_ia || ''
  const notasCompletas = notasCompletasParaObservacion(fila.boletin.filasBoletin, periodo)
  const [plantilla, setPlantilla] = useState(registro || !notasCompletas ? '' : sugerencia || '')
  const [academica, setAcademica] = useState(false)
  const [valor, setValor] = useState(previo || plantilla)
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const procesando = useRef(false)
  const texto = valor.trim()
  const sucio = valor !== (previo || (opciones.modo === 'traslado' ? '' : sugerencia) || '')
  const aprobado = registro?.estado === 'aprobada'
  const anual = opciones.modo === 'anual' || (opciones.modo === 'periodo' && periodo === 'P4')
  const cabe = !texto || (anual
    ? !prepararObservacionesImpresas(datos.seccion.grado, { [periodo]: texto }, true).sinEspacio.length
    : formatoPeriodoValido(texto))
  const sinAdaptar = !academica && requierePersonalizar(texto, plantilla)
  const invalido = guardando || !notasCompletas || !texto || !!sinAdaptar || (academica && !cabe)
  useAviso(sucio || guardando)
  const cancelar = () => {
    if (!guardando && (!sucio || window.confirm('¿Descartar los cambios sin guardar y volver a la lista?'))) cerrar()
  }
  async function guardar(aprobar: boolean) {
    if (procesando.current || invalido || (aprobar && !cabe)) return
    if (!aprobar && aprobado && !window.confirm('Al guardar la revisión, el texto dejará de imprimirse hasta que vuelvas a aprobarlo. ¿Continuar?')) return
    procesando.current = true
    setGuardando(true)
    setMensaje('')
    try {
      await validarGuardado()
      const simulada = academica
      if (simulada) comprobarCupoSimuladoIA(datos.usuario, 1)
      const resultado = await origen.guardarTexto(datos, {
        estudiante_id: fila.id, periodo, observacion_final: texto, estado: aprobar ? 'aprobada' : 'revisada',
        actualizado_en: registro?.actualizado_en ?? null,
      })
      if (simulada) {
        try { descontarGuardadasSimuladasIA(datos.usuario, 1) } catch { /* El guardado ya se confirmó. */ }
      }
      actualizar(resultado)
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : 'No se pudo confirmar el guardado.')
    } finally {
      procesando.current = false
      setGuardando(false)
    }
  }
  async function eliminar() {
    if (procesando.current || guardando || !(registro || plantilla) || esEstudianteRetirado(fila.estudiante)) return
    if (!window.confirm(registro
      ? `¿Eliminar definitivamente la observación de ${periodo} de ${etiqueta(fila.estudiante)}? Se quitará del boletín. Esto no afecta las calificaciones ni otros períodos.`
      : `¿Descartar la sugerencia temporal de ${periodo}? No se guardará en el boletín.`)) return
    procesando.current = true
    setGuardando(true)
    setMensaje('')
    try {
      if (registro) await origen.eliminarTexto(datos, registro)
      eliminado(fila.id, periodo)
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : 'No se pudo confirmar la eliminación.')
    } finally {
      procesando.current = false
      setGuardando(false)
    }
  }
  return <Dialogo titulo={'Observación de ' + periodo} contexto={etiqueta(fila.estudiante)} cerrar={cancelar} ocupado={guardando}>
    <div className="bn-linea">
      <span className="bn-tag">{plantilla ? 'Plantilla temporal' : sucio ? 'Cambios sin guardar' : aprobado ? 'Aprobada' : registro ? 'En revisión' : 'Sin redactar'}</span>
      {!aprobado && ((!registro && !plantilla) || opciones.modo === 'traslado') && preferencias?.activa && <button className="bn-link" disabled={guardando || (!biblioteca && !preferencias.saldo) || !notasCompletas} onClick={async () => {
        if (procesando.current || !notasCompletas) return
        if (texto && !window.confirm('¿Reemplazar el texto del editor por una sugerencia?')) return
        procesando.current = true
        setGuardando(true)
        setMensaje('')
        try {
          const sugerida = await validarGeneracion()
          if(typeof sugerida==='object'){
            setValor(sugerida.confirmado)
            setMensaje('Borrador guardado. Falta tu aprobación. '+(sugerida.detalle??''))
            return
          }
          const borrador = sugerida ?? generarSugerenciaSimuladaIA(datos.usuario)
          setAcademica(sugerida !== undefined)
          setPlantilla(borrador)
          setValor(borrador)
          setMensaje('')
        } catch (error) { setMensaje(error instanceof Error ? error.message : 'No se pudo generar la plantilla.') }
        finally { procesando.current = false; setGuardando(false) }
      }}>{!origen.demo ? 'Generar y guardar borrador' : biblioteca ? 'Generar borrador de prueba' : 'Simular sugerencia · 1 crédito de prueba ('+preferencias.saldo+' disponibles)'}</button>}
    </div>
    {!notasCompletas && <p className="bn-alerta">Completa las calificaciones de {periodo} antes de redactar, generar o aprobar la observación.</p>}
    {registro?.estado === 'sugerida' && <p>Revisa el borrador. Si el texto es correcto, puedes guardar la revisión o aprobarlo sin editarlo.</p>}
    {!!plantilla && <p>{academica ? "Revisa la sugerencia. Puedes guardarla o aprobarla sin editar si estás de acuerdo." : "Revisa y adapta la sugerencia temporal antes de guardarla o aprobarla."}</p>}
    <label>Observación del docente
      <textarea data-rescate={sucio ? periodo : undefined} data-alumno={fila.id} data-grupo={datos.seccion.id} disabled={guardando || !notasCompletas} rows={6} value={valor} placeholder="Escribe la observación de este período." onChange={e => setValor(e.target.value)} />
    </label>
    <p role="status" className={cabe ? 'bn-sec' : 'bn-alerta'}>
      {anual ? 'Reverso anual' : texto.length + '/620 caracteres · máximo 8 líneas'} · {!texto ? 'Falta el texto.' : cabe ? 'El texto cabe en el formato.' : 'El texto no cabe. Resúmelo antes de aprobar.'}
    </p>
    {aprobado && <p>Si guardas una revisión, se retirará la aprobación. Vuelve a aprobar el texto para imprimirlo.</p>}
    {mensaje && <p role="alert" className="bn-alerta">{mensaje}</p>}
    <div className="bn-pie">
      {(registro || plantilla) && !esEstudianteRetirado(fila.estudiante) &&
        <button type="button" className="bn-btn text-red-700" disabled={guardando} onClick={eliminar}>{registro ? 'Eliminar observación' : 'Descartar sugerencia'}</button>}
      <button className="bn-btn" disabled={guardando} onClick={cancelar}>Cancelar</button>
      <button className="bn-btn" disabled={invalido} onClick={() => guardar(false)}>Guardar revisión</button>
      <button className="bn-btn bn-primary" disabled={invalido || !cabe} onClick={() => guardar(true)}>{guardando ? 'Guardando…' : 'Aprobar observación'}</button>
    </div>
  </Dialogo>
}

export function EditorPortada({ fila, origen, datos, cerrar, sugerencia, actualizar, descartar }: Props & {
  sugerencia?: string; actualizar: (i: RegistroPortada) => void; descartar: () => void
}) {
  const actual = fila.portada
  const plantilla = actual ? '' : sugerencia || ''
  const inicial = actual?.observacion_final || actual?.observacion_ia || plantilla
  const [valor,setValor] = useState(inicial)
  const [ocupado,setOcupado] = useState(false)
  const [error,setError] = useState('')
  const enCurso = useRef(false)
  const tipo = fila.tipoPortada
  const avance = tipo === 'informe_avance'
  const limite = avance ? 1100 : 1600
  const aprobado = actual?.estado === 'aprobada' && !!actual.observacion_final?.trim()
  const contenido = valor.trim()
  const cabe = !contenido || !prepararInformesPortada(datos.seccion.grado,
    [{ tipo, periodo:'P4', situacion:null, observacion_final:contenido }],true).sinEspacio.length
  const sinAdaptar = requierePersonalizar(contenido, plantilla)
  const deshabilitado = ocupado || !!fila.faltas.length
  const invalido = deshabilitado || !contenido || contenido.length > limite || sinAdaptar
  const requiereRevision = actual && !['revisada','sugerida'].includes(actual.estado)
  useAviso(ocupado || valor !== inicial)
  function cancelar() {
    if (!enCurso.current && (valor === inicial || window.confirm('¿Descartar los cambios de esta portada?'))) cerrar()
  }
  async function guardar(estado: 'revisada' | 'aprobada') {
    if (enCurso.current || invalido || (estado === 'aprobada' && (requiereRevision || !cabe))) return
    if (aprobado && !window.confirm('¿Reabrir esta portada? El cierre quedará pendiente hasta aprobarla otra vez.')) return
    if (estado === 'aprobada' && !window.confirm('¿Apruebas esta portada de P4 para el cierre anual?')) return
    enCurso.current = true
    setOcupado(true)
    setError('')
    try {
      actualizar(await origen.guardarPortada(datos, { estudiante_id:fila.id, contenido, estado }))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar la portada.')
    } finally {
      setOcupado(false)
      enCurso.current = false
    }
  }
  return <Dialogo titulo="Portada de P4" contexto={etiqueta(fila.estudiante)} cerrar={cancelar} ocupado={ocupado}>
    <HistoricoPortada fila={fila} />
    {fila.faltas.length > 0 && <p className="bn-alerta">Completa las notas de P1 a P4 para editar la portada de cierre.</p>}
    {actual?.estado === 'sugerida' && <p>Revisa el borrador. Si el texto es correcto, puedes guardar la revisión o aprobarlo sin editarlo.</p>}
    {plantilla && <p>Personaliza la plantilla temporal antes de guardar o aprobar.</p>}
    <label>{avance ? 'Informe de avance' : 'Observación general'}
      <textarea data-rescate={valor !== inicial ? 'Portada de P4' : undefined} data-alumno={fila.id} data-grupo={datos.seccion.id} rows={6} maxLength={limite} value={valor} disabled={deshabilitado || aprobado} onChange={e => setValor(e.target.value)} />
    </label>
    <p className={cabe ? 'bn-sec' : 'bn-alerta'}>{contenido.length}/{limite} caracteres · {cabe ? 'Portada MINERD' : 'Resúmelo para que quepa en la portada.'}</p>
    {actual?.estado === 'rechazada' && <p>Guarda una revisión antes de aprobar el informe rechazado.</p>}
    {error && <p role="alert" className="bn-alerta">{error}</p>}
    <div className="bn-pie">
      {!!plantilla && <button className="bn-link" disabled={ocupado} onClick={() => {
        if (window.confirm('¿Descartar esta plantilla de portada sin guardar?')) descartar()
      }}>Descartar plantilla</button>}
      <button className="bn-btn" disabled={ocupado} onClick={cancelar}>Cancelar</button>
      <button className="bn-btn" disabled={invalido} onClick={() => guardar('revisada')}>{aprobado ? 'Reabrir revisión' : 'Guardar revisión'}</button>
      {!aprobado && <button className="bn-btn bn-primary" disabled={invalido || !!requiereRevision || !cabe} onClick={() => guardar('aprobada')}>Aprobar portada</button>}
    </div>
  </Dialogo>
}
