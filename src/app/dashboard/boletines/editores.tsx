import { useEffect, useRef, useState } from 'react'
import { claveNota, valorNota } from '../../../lib/notas-seguras'
import { formatoPeriodoValido, notasCompletasParaObservacion, type Falta } from '../../../lib/revision-boletines'
import { generarSugerenciaSimuladaIA } from '../../../lib/eline-ia-simulacion'
import { esEstudianteRetirado, etiqueta, type Datos, type Opciones, type Origen, type Periodo, type Texto } from './modelo'
import type { Fila } from './revision'
import { prepararObservacionesImpresas } from './documentos'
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
  validarGeneracion: () => Promise<void>
  validarGuardado: () => Promise<void>
  eliminado: (id: string, periodo: Periodo) => void
  periodo: Periodo; sugerencia?: string; preferencias: { activa: boolean; saldo: number } | null; actualizar: (texto: Texto) => void
}) {
  const registro = datos.observaciones.find(o => o.estudiante_id === fila.id && o.periodo === periodo)
  const previo = registro?.observacion_final || registro?.observacion_ia || ''
  const notasCompletas = notasCompletasParaObservacion(fila.boletin.filasBoletin, periodo)
  const [plantilla, setPlantilla] = useState(registro || !notasCompletas ? '' : sugerencia || '')
  const [valor, setValor] = useState(previo || plantilla)
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const procesando = useRef(false)
  const texto = valor.trim()
  const sucio = previo !== valor
  const aprobado = registro?.estado === 'aprobada'
  const anual = opciones.modo === 'anual' || (opciones.modo === 'periodo' && periodo === 'P4')
  const cabe = !texto || (anual
    ? !prepararObservacionesImpresas(datos.seccion.grado, { [periodo]: texto }, true).sinEspacio.length
    : formatoPeriodoValido(texto))
  const sinAdaptar = plantilla && texto.replace(/\s+/g,' ') === plantilla.trim().replace(/\s+/g,' ')
  const invalido = guardando || !notasCompletas || !texto || !!sinAdaptar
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
      const resultado = await origen.guardarTexto(datos, {
        estudiante_id: fila.id, periodo, observacion_final: texto, estado: aprobar ? 'aprobada' : 'revisada',
        actualizado_en: registro?.actualizado_en ?? null,
      })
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
      {!aprobado && preferencias?.activa && <button className="bn-link" disabled={guardando || !preferencias.saldo || !notasCompletas} onClick={async () => {
        if (procesando.current || !notasCompletas) return
        if (texto && !window.confirm('¿Reemplazar el texto del editor por una plantilla de prueba?')) return
        procesando.current = true
        setGuardando(true)
        setMensaje('')
        try {
          await validarGeneracion()
          const borrador = generarSugerenciaSimuladaIA(datos.usuario)
          setPlantilla(borrador)
          setValor(borrador)
          setMensaje('')
        } catch (error) { setMensaje(error instanceof Error ? error.message : 'No se pudo generar la plantilla.') }
        finally { procesando.current = false; setGuardando(false) }
      }}>Simular sugerencia · 1 crédito de prueba ({preferencias.saldo} disponibles)</button>}
    </div>
    {!notasCompletas && <p className="bn-alerta">Completa las calificaciones de {periodo} antes de redactar, generar o aprobar la observación.</p>}
    {!!plantilla && <p>La sugerencia es genérica. Adáptala antes de guardarla o aprobarla.</p>}
    <label>Observación del docente
      <textarea disabled={guardando || !notasCompletas} rows={6} value={valor} placeholder="Escribe la observación de este período." onChange={e => setValor(e.target.value)} />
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
