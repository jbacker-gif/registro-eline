import { useState } from 'react'
import { Faltas, Icono } from './controles'
import { etiqueta, normalizar, type Datos, type Periodo } from './modelo'
import type { Fila } from './revision'

export type Paso = 'notas' | 'observaciones' | 'resultados' | 'portada' | 'imprimir'
type Navegacion = { paso: Paso; anual: boolean; ir: (paso: Paso) => void }

export function Pasos({ paso, anual, ir }: Navegacion) {
  const textos = paso === 'observaciones' || paso === 'resultados'
  const pasos: [Paso,string,boolean][] = anual ? [
    ['notas', 'Revisar P4 y portada', paso !== 'imprimir'],
    ['imprimir', 'Validar e imprimir cierre', paso === 'imprimir'],
  ] : [
    ['notas', 'Calificaciones', paso === 'notas'],
    ['observaciones', 'Observaciones', textos],
    ['imprimir', 'Validar e imprimir', paso === 'imprimir'],
  ]
  return <>
    <nav className="bn-pasos" aria-label="Pasos para preparar boletines">
      {pasos.map(([destino,titulo,activo],i) => <button key={destino} aria-current={activo ? 'step' : undefined}
        onClick={() => ir(destino)}><span>{i + 1}</span>{titulo}</button>)}
    </nav>
    {anual && paso !== 'imprimir' && <div className="bn-periodos" role="group" aria-label="Revisión de P4">
      <button aria-pressed={paso === 'notas'} onClick={() => ir('notas')}>Notas de P4</button>
      <button aria-pressed={textos} onClick={() => ir('observaciones')}>Reverso de P4</button>
      <button aria-pressed={paso === 'portada'} onClick={() => ir('portada')}>Portada de P4</button>
    </div>}
  </>
}

export function Calificaciones({ filas, periodo, continuar, digitar, buscar, cambiar }: {
  filas: Fila[]; periodo: Periodo; continuar: () => void; digitar: (f: Fila) => void
  buscar: string; cambiar: (s: string) => void
}) {
  const grupos = filas.map(fila => ({ fila, faltas: fila.faltas.filter(f => f.periodo === periodo) }))
  const completos = grupos.filter(g => !g.faltas.length)
  const pendientes = grupos.filter(g => g.faltas.length)
  const coincide = ({ fila }: { fila: Fila }) => normalizar(etiqueta(fila.estudiante)).includes(normalizar(buscar))
  const visibles = pendientes.filter(coincide)
  const elegibles = completos.filter(coincide)
  return <section className="bn-caja bn-paso">
    <div className="bn-linea">
      <div>
        <p className="bn-kicker">Calificaciones · {periodo}</p>
        <h2>{completos.length} de {filas.length} con notas completas</h2>
      </div>
      <button className="bn-btn bn-primary" disabled={!completos.length} onClick={continuar}>
        Continuar con {completos.length} {completos.length === 1 ? 'elegible' : 'elegibles'}
      </button>
    </div>
    <p>El cero es válido. Una recuperación no sustituye la nota ordinaria.
      {periodo === 'P4' && ' Para la portada se revisan las notas de los cuatro períodos.'}</p>
    <div className="bn-acciones">
      <label className="bn-buscar"><Icono tipo="buscar" /><input type="search" aria-label="Buscar por nombre o número"
        value={buscar} onChange={e => cambiar(e.target.value)} placeholder="Nombre o número" /></label>
      <span className="bn-sec">La búsqueda solo cambia lo que ves. El lote incluye a todos los elegibles.</span>
    </div>
    {!!pendientes.length && <div className="bn-alerta">
      <h3>Con notas pendientes en {periodo} ({pendientes.length})</h3>
      {!!revisadasVisibles.length && <div className="bn-linea" aria-label="Aprobación múltiple">
      <button type="button" className="bn-btn" onClick={() => setSeleccion(revisadasVisibles)}>Seleccionar revisadas visibles ({revisadasVisibles.length})</button>
      <button type="button" className="bn-btn bn-primary" disabled={!seleccionValida.length} onClick={enviar}>Aprobar seleccionadas ({seleccionValida.length})</button>
    </div>}
    {!!revisadasVisibles.length && <div className="bn-linea" aria-label="Aprobación múltiple">
      <button type="button" className="bn-btn" onClick={() => setSeleccion(revisadasVisibles)}>Seleccionar revisadas visibles ({revisadasVisibles.length})</button>
      <button type="button" className="bn-btn bn-primary" disabled={!seleccionValida.length} onClick={enviar}>Aprobar seleccionadas ({seleccionValida.length})</button>
    </div>}
    {!visibles.length && <p>Sin coincidencias.</p>}
      <ul className="bn-lista" aria-label="Con notas pendientes">{visibles.map(({fila,faltas}) =>
        <li key={fila.id} aria-label={etiqueta(fila.estudiante)}><div className="bn-linea">
          <div><strong>{etiqueta(fila.estudiante)}</strong><Faltas faltas={faltas} /></div>
          <button className="bn-btn bn-small" onClick={() => digitar({ ...fila, faltas })}>Digitar notas</button>
        </div></li>)}</ul>
    </div>}
    <div className="bn-info">
      <h3>Con notas completas en {periodo} ({completos.length})</h3>
      {!elegibles.length && <p>{completos.length ? 'Sin coincidencias.' : 'Completa las notas para continuar.'}</p>}
      <ul className="bn-grupo" aria-label="Con notas completas">{elegibles.map(({fila}) =>
        <li key={fila.id}>{etiqueta(fila.estudiante)}</li>)}</ul>
    </div>
  </section>
}

export function HistoricoPortada({ fila }: { fila: Fila }) {
  if (!fila.anteriores.length) return null
  return <details>
    <summary>Portada anterior ({fila.anteriores.map(i => i.periodo).join(', ')}) · no sustituye P4</summary>
    {fila.anteriores.map(i => <p key={i.id}><b>{i.periodo} · {i.estado}</b> · {i.observacion_final || i.observacion_ia}</p>)}
  </details>
}

type Revision = {
  titulo: string; datos: Datos; filas: Fila[]; periodo: Periodo; portada?: boolean
  lote: string[]; editar: (f: Fila) => void
  aprobables: string[]; aprobar: (ids: string[]) => Promise<void>
}

export function Resultados({ titulo, datos, filas, periodo, portada, lote, editar, aprobables, aprobar }: Revision) {
  const [buscar, setBuscar] = useState('')
  const [seleccion, setSeleccion] = useState<string[]>([])
  const [soloLote, setSoloLote] = useState(lote.length > 0)
  const grupo = soloLote && lote.length ? filas.filter(f => lote.includes(f.id)) : filas
  const visibles = grupo.filter(f => normalizar(etiqueta(f.estudiante)).includes(normalizar(buscar)))
  const revisadasVisibles = visibles.filter(f => aprobables.includes(f.id)).map(f => f.id)
  const seleccionValida = revisadasVisibles.filter(id => seleccion.includes(id))
  const enviar = () => {
    const ids = seleccionValida
    setSeleccion([])
    void aprobar(ids)
  }
  return <section className="bn-caja bn-paso" id="bn-resultados" tabIndex={-1}>
    <div>
      <p className="bn-kicker">{titulo}</p>
      <h2>{portada ? 'Portadas de P4' : 'Resultados de observaciones · ' + periodo} ({grupo.length})</h2>
      <p>Los borradores guardados estarán aquí al regresar. Personaliza cada texto y guarda la revisión. Después puedes seleccionar y aprobar varias revisiones juntas.</p>
    </div>
    <div className="bn-linea">
      {!!lote.length && <div className="bn-periodos" role="group" aria-label="Textos para revisar">
        <button aria-pressed={soloLote} onClick={() => setSoloLote(true)}>{portada ? 'Para revisar' : 'Lote y pendientes'} ({lote.length})</button>
        <button aria-pressed={!soloLote} onClick={() => setSoloLote(false)}>Todos ({filas.length})</button>
      </div>}
      <label className="bn-buscar"><Icono tipo="buscar" /><input type="search" value={buscar}
        aria-label="Buscar resultados" onChange={e => setBuscar(e.target.value)} placeholder="Nombre o número" /></label>
    </div>
    {!visibles.length && <p>{buscar ? 'Sin coincidencias.' : 'No hay textos para esta selección.'}</p>}
    {visibles.map(f => {
      const registro = portada ? f.portada : datos.observaciones.find(o => o.estudiante_id === f.id && o.periodo === periodo)
      const texto = registro?.observacion_final || registro?.observacion_ia
      const aprobada = portada ? !f.faltaPortada : !!f.boletin.observacionesAprobadas[periodo]
      const faltas = portada ? f.faltas : f.faltas.filter(n => n.periodo === periodo)
      return <article key={f.id} className="bn-resultado" aria-label={etiqueta(f.estudiante)}
        id={'bn-texto-' + f.id} tabIndex={-1}>
        <div className="bn-linea"><h3>{etiqueta(f.estudiante)}</h3>
          <span className={'bn-tag ' + (aprobada ? 'bn-ok' : 'bn-warn')}>
            {aprobada ? 'Aprobada' : registro?.estado === 'sugerida' ? 'Borrador guardado' : registro ? 'Pendiente de aprobación' : 'Sin redactar'}
          </span>
        </div>
        {revisadasVisibles.includes(f.id) && <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={seleccionValida.includes(f.id)} onChange={ev => {
            const marcar = ev.target.checked
            setSeleccion(prev => marcar ? [...new Set([...prev, f.id])] : prev.filter(id => id !== f.id))
          }} /> Seleccionar revisión de {etiqueta(f.estudiante)}
        </label>}
        {texto && <p className="bn-texto">{texto}</p>}
        {portada && <HistoricoPortada fila={f} />}
        {faltas.length ? <div className="bn-ambar">Completa las notas antes de editar.<Faltas faltas={faltas} /></div> :
          <button className="bn-btn bn-small" onClick={() => editar(f)}>
            {portada ? 'Revisar portada' : 'Revisar observación'}
          </button>}
      </article>
    })}
  </section>
}
