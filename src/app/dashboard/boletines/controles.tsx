import { useEffect, useRef, type ReactNode } from 'react'
import { etiqueta, type Estudiante } from './modelo'
import { listo } from '../../../lib/revision-boletines'
import type { Fila, Lote } from './revision'

const trazos = {
  nota: 'M14 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-9M9 15l1-4 9-9 3 3-9 9z',
  imprimir: 'M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM17 11.5h1',
  esperar: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
  ver: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  buscar: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  cerrar: 'M6 6l12 12M18 6 6 18',
  listo: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
  actualizar: 'M3 11a9 9 0 0 1 15-6l3 3m0-6v6h-6M21 13a9 9 0 0 1-15 6l-3-3m0 6v-6h6',
  periodo: 'M4 5h16v16H4zM8 2v6m8-6v6M4 11h16M8 16h3',
  traslado: 'M4 5h12l-3-3m3 3-3 3M20 19H8l3 3m-3-3 3-3M4 12h16',
  anual: 'M5 3h10l4 4v14H5zM14 3v5h5M9 12h6M9 16h6',
  atras: 'M20 12H4m7-7-7 7 7 7',
}

export function Icono({ tipo }: { tipo: keyof typeof trazos }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={trazos[tipo]} /></svg>
}

export function Dialogo({ titulo, contexto, cerrar, children, ocupado }: {
  titulo: string; contexto: string; cerrar: () => void; children: ReactNode; ocupado?: boolean
}) {
  const dialogo = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialogo.current!
    el.showModal()
    return () => el.close()
  }, [])
  return <dialog ref={dialogo} className="bn-dialogo" aria-labelledby="bn-titulo" aria-describedby="bn-contexto"
    onCancel={e => { e.preventDefault(); if (!ocupado) cerrar() }}>
    <div className="bn-linea">
      <div><p id="bn-contexto" className="bn-kicker">{contexto}</p><h2 id="bn-titulo">{titulo}</h2></div>
      <button type="button" aria-label="Cerrar" disabled={ocupado} className="bn-btn bn-icon" onClick={cerrar}><Icono tipo="cerrar" /></button>
    </div>
    {children}
  </dialog>
}

export function Motivos({ fila }: { fila: Fila }) {
  return <>
    <Faltas faltas={fila.faltas} />
    {fila.faltaPortada && <p>{!fila.portada ? 'Falta redactar' : !fila.portada.observacion_final?.trim() && !fila.portada.observacion_ia?.trim()
      ? 'Falta completar y aprobar' : 'Falta aprobar'} {fila.tipoPortada === 'informe_avance' ? 'el informe de avance' : 'la observación general'} de portada de P4.</p>}
    {fila.faltaAprobar && !!fila.sinRedactar.length && <p>Falta redactar y aprobar la observación de {fila.sinRedactar.join(', ')}.</p>}
    {fila.faltaAprobar && !!fila.pendientes.length && <p>Falta aprobar la observación de {fila.pendientes.join(', ')}.</p>}
    {fila.largos.length > 0 && <p>Texto demasiado largo. {fila.largos.join(', ')}</p>}
  </>
}

export function Faltas({ faltas }: { faltas: Fila['faltas'] }) {
  return faltas.length > 0 && <ul className="bn-faltas">
      {[...new Set(faltas.map(f => f.area))].map(area =>
        <li key={area}><b>{area}</b> · {faltas.filter(f => f.area === area).map(f => f.periodo + ' ' + f.competencia).join(', ')}</li>)}
    </ul>
}

export function Confirmacion({ lote, contexto, ocupado, cancelar, confirmar }: {
  lote: Lote; contexto: string; ocupado: boolean; cancelar: () => void; confirmar: () => void
}) {
  const { incluidos, excluidos } = lote
  return <Dialogo titulo="Confirmar selección" contexto={contexto} ocupado={ocupado} cerrar={cancelar}>
    <p>Prepararás <b>{incluidos.length} {incluidos.length === 1 ? 'boletín' : 'boletines'}</b> en {lote.paginas} {lote.paginas === 1 ? 'página' : 'páginas'}. Podrás revisar el documento antes de imprimir.</p>
    {!!excluidos.length && <div className="bn-alerta">
      <h3>Quedan fuera de este lote ({excluidos.length})</h3>
      <ul className="bn-lista">{excluidos.map(f => <li key={f.id}><strong>{etiqueta(f.estudiante)}</strong><Motivos fila={f} /></li>)}</ul>
      <p>Cuando confirmes que imprimiste o guardaste el lote, podrás retomar estos casos en «Pendientes del lote».</p>
    </div>}
    <details><summary>Ver estudiantes incluidos ({incluidos.length})</summary>
      <ul className="bn-lista">{incluidos.map(f => <li key={f.id}>{etiqueta(f.estudiante)}</li>)}</ul>
    </details>
    <div className="bn-pie">
      <button className="bn-btn" disabled={ocupado} onClick={cancelar}>Cancelar</button>
      <button className="bn-btn bn-primary" disabled={ocupado} onClick={confirmar}>{ocupado ? 'Comprobando…' : 'Confirmar y preparar'}</button>
    </div>
  </Dialogo>
}

export function EstadoFila({ fila }: { fila: Fila }) {
  const ok = listo(fila)
  return <span className={'bn-tag ' + (ok ? 'bn-ok' : 'bn-warn')}>
    <Icono tipo={ok ? 'listo' : 'esperar'} />
    {ok ? 'Listo' : fila.faltas.length ? 'Faltan notas' : fila.faltaPortada ? 'Falta portada' : fila.largos.length ? 'Resumir texto' : 'Por aprobar'}
  </span>
}

export function ListaAlumnos({ estudiantes, id, elegir }: { estudiantes: Estudiante[]; id: string; elegir: (id: string) => void }) {
  return <label>Estudiante
    <select value={id} onChange={e => elegir(e.target.value)}>
      <option value="">Selecciona un estudiante</option>
      {estudiantes.map(e => <option key={e.id} value={e.id}>{etiqueta(e)}{e.estado?.trim().toLowerCase() === 'retirado' ? ' (retirado)' : ''}</option>)}
    </select>
  </label>
}
