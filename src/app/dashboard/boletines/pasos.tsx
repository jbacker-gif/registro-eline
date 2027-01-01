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
  const [filtro, setFiltro] = useState(portada && lote.length ? 'lote' : 'todas')
  const registros = new Map(datos.observaciones.filter(o => o.periodo === periodo).map(o => [o.estudiante_id,o]))
  const registroDe = (f:Fila) => portada ? f.portada : registros.get(f.id)
  const estadoDe = (f:Fila) => registroDe(f)?.estado ?? 'sin'
  const opciones = [
    { id:'todas', nombre:'Todas', grupo:filas },
    { id:'pendientes', nombre:'Pendientes de aprobación', grupo:filas.filter(f=>['sugerida','revisada'].includes(estadoDe(f))) },
    { id:'sugerida', nombre:'Borradores', grupo:filas.filter(f=>estadoDe(f)==='sugerida') },
    { id:'revisada', nombre:'Revisadas', grupo:filas.filter(f=>estadoDe(f)==='revisada') },
    { id:'aprobada', nombre:'Aprobadas', grupo:filas.filter(f=>estadoDe(f)==='aprobada') },
    { id:'sin', nombre:'Sin observación', grupo:filas.filter(f=>estadoDe(f)==='sin') },
    { id:'rechazada', nombre:'Rechazadas', grupo:filas.filter(f=>estadoDe(f)==='rechazada') },
  ]
  if (lote.length) opciones.push({ id:'lote', nombre:portada?'Para revisar':'Lote y pendientes', grupo:filas.filter(f=>lote.includes(f.id)) })
  const actual = opciones.find(o=>o.id===filtro) ?? opciones[0]
  const visibles = actual.grupo.filter(f => normalizar(etiqueta(f.estudiante)).includes(normalizar(buscar.trim())))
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
      <h2>{portada ? 'Portadas de P4' : 'Revisar y aprobar observaciones'}</h2>
      <p className="bn-sec">Lee cada texto. Puedes aprobarlo sin editar o guardar la revisión y aprobar varios juntos.</p>
    </div>
    <div className="bn-filtros-revision">
      <label>Estado
        <select value={actual.id} onChange={e=>{setFiltro(e.target.value);setSeleccion([])}}>
          {opciones.map(o=><option key={o.id} value={o.id}>{o.nombre} ({o.grupo.length})</option>)}
        </select>
      </label>
      <label>Buscar estudiante
        <input type="search" value={buscar} onChange={e=>{setBuscar(e.target.value);setSeleccion([])}} placeholder="Nombre o número de orden" />
      </label>
    </div>
    <div className="bn-linea">
      <p role="status" className="bn-sec">{periodo} · {visibles.length} de {filas.length} estudiantes</p>
      {(buscar || actual.id!=='todas') && <button type="button" className="bn-link" onClick={()=>{
        setFiltro('todas');setBuscar('');setSeleccion([])
      }}>Ver todas</button>}
      {revisadasVisibles.length > 1 && <button type="button" className="bn-btn bn-small"
        onClick={() => setSeleccion(revisadasVisibles)}>Seleccionar revisadas visibles ({revisadasVisibles.length})</button>}
    </div>
    {!visibles.length && <p>{buscar ? 'No hay coincidencias con esta búsqueda.' : 'No hay observaciones con ese estado en ' + periodo + '.'}</p>}
    {visibles.map(f => {
      const registro = registroDe(f)
      const texto = registro?.observacion_final || registro?.observacion_ia
      const aprobada = portada ? !f.faltaPortada : !!f.boletin.observacionesAprobadas[periodo]
      const faltas = portada ? f.faltas : f.faltas.filter(n => n.periodo === periodo)
      return <article key={f.id} className="bn-resultado" aria-label={etiqueta(f.estudiante)}
        id={'bn-texto-' + f.id} tabIndex={-1}>
        <div className="bn-linea"><h3>{etiqueta(f.estudiante)}</h3>
          <span className={'bn-tag ' + (aprobada ? 'bn-ok' : 'bn-warn')}>
            {aprobada ? 'Aprobada' : registro?.estado === 'sugerida' ? 'Borrador guardado' : registro?.estado === 'rechazada' ? 'Rechazada' : registro ? 'Revisada' : 'Sin observación'}
          </span>
        </div>
        {revisadasVisibles.includes(f.id) && <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={seleccionValida.includes(f.id)} onChange={ev => {
            const marcar = ev.target.checked
            setSeleccion(prev => marcar ? [...new Set([...prev, f.id])] : prev.filter(id => id !== f.id))
          }} aria-label={'Seleccionar revisión de '+etiqueta(f.estudiante)} /> Incluir en la aprobación
        </label>}
        {texto && <p className="bn-texto">{texto}</p>}
        {portada && <HistoricoPortada fila={f} />}
        {faltas.length ? <div className="bn-ambar">Completa las notas antes de editar.<Faltas faltas={faltas} /></div> :
          <button className="bn-btn bn-small" onClick={() => { setSeleccion([]); editar(f) }}>
            {portada ? 'Revisar portada' : 'Revisar observación'}
          </button>}
      </article>
    })}
    {seleccionValida.length > 0 && <div className="bn-aprobar-lote" role="group" aria-label="Aprobación múltiple">
      <button type="button" className="bn-link" onClick={() => setSeleccion([])}>Limpiar selección</button>
      <button type="button" className="bn-btn bn-primary" onClick={enviar}>Aprobar ({seleccionValida.length}) · {periodo}</button>
    </div>}
  </section>
}
