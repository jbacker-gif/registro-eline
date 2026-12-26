import { leerAnoBoletin } from '../../../lib/modos-boletin'
import { listo } from '../../../lib/revision-boletines'
import { etiqueta, normalizar, nombre, orden, periodos, type Datos, type Opciones, type Periodo } from './modelo'
import { type Fila, type Solicitud } from './revision'
import { EstadoFila, Motivos, Icono } from './controles'

export type Filtro = 'todos' | 'pendientes' | 'listos' | 'notas' | 'textos' | 'avisos' | 'restantes'
export type Vista = { texto: string; filtro: Filtro }
type Props = {
  datos: Datos; opciones: Opciones; filas: Fila[]; vista: Vista; filtrar: (v: Vista) => void
  restantes: string[]; quitar: () => void; historico: boolean; abrirNotas: (f: Fila) => void
  editar: (f: Fila,p: Periodo) => void; solicitar: (s: Solicitud) => void; portada: string
}

export function Lista({ datos, opciones, filas, vista, filtrar, restantes, quitar, historico, abrirNotas, editar, solicitar, portada }: Props) {
  const anual = opciones.modo === 'anual'
  const p = anual ? 'P4' : opciones.periodo
  const soloTexto = !anual && p === 'P4'
  const preparado = (f: Fila) => soloTexto ? !f.faltaAprobar && !f.largos.length : listo(f)
  const listos = filas.filter(preparado).length
  const pendientes = filas.length - listos
  const notas = filas.filter(f => f.faltas.length).length
  const textos = filas.filter(f => f.faltaAprobar || f.faltaPortada || f.largos.length).length
  const avisos = filas.filter(f => f.avisos.length).length
  const retenidos = filas.filter(f => restantes.includes(f.id))
  const resueltos = retenidos.filter(preparado).length
  const buscar = normalizar(vista.texto)
  const filtradas = filas.filter(f => {
    if (buscar && !normalizar(etiqueta(f.estudiante)).includes(buscar)) return false
    switch (vista.filtro) {
      case 'listos': return preparado(f)
      case 'pendientes': return !preparado(f)
      case 'notas': return f.faltas.length > 0
      case 'textos': return f.faltaAprobar || f.faltaPortada || f.largos.length > 0
      case 'avisos': return f.avisos.length > 0
      case 'restantes': return restantes.includes(f.id)
      default: return true
    }
  }).sort((a,b) => Number(preparado(a)) - Number(preparado(b)))
  const cambiar = (filtro: Filtro) => filtrar({ texto: '', filtro })
  const solicitarGrupo = (alcance: Solicitud['alcance']) => solicitar({ alcance, ids: alcance === 'restantes' ? restantes : [] })
  const sinModelo = anual && leerAnoBoletin(datos.seccion.ano_escolar)?.texto !== '2026-2027'
  if (!filas.length) return <p className="bn-caja">No hay estudiantes activos. Para consultar un retirado, elige «Traslado por fecha».</p>
  return <>
    {soloTexto && <div className="bn-info"><b>En P4 solo se revisan las observaciones.</b> Para imprimir, elige «Cierre anual». Se incluirán los cuatro períodos.</div>}
    {sinModelo && <p className="bn-alerta" role="alert">No hay un modelo anual verificado para {datos.seccion.ano_escolar}.</p>}
    <section className="bn-caja bn-resumen" aria-label="Resumen de la sección">
      <div className="bn-metricas">
        <p className="bn-kicker">{soloTexto ? 'Observaciones de P4' : 'Preparación de la sección'}</p>
        <h2>{listos} de {filas.length} {soloTexto ? (listos === 1 ? 'aprobada' : 'aprobadas') : (listos === 1 ? 'listo' : 'listos') + ' para imprimir'}</h2>
        <div className="bn-barra"><span style={{ width: (100 * listos / filas.length) + '%' }} /></div>
        <div className="bn-leyenda">
          <button onClick={() => cambiar('listos')}><i />{listos} {soloTexto ? (listos === 1 ? 'aprobada' : 'aprobadas') : listos === 1 ? 'listo' : 'listos'}</button>
          <button onClick={() => cambiar('pendientes')}><i />{pendientes} {pendientes === 1 ? 'pendiente' : 'pendientes'}</button>
        </div>
        {!soloTexto && !!pendientes && <p className="bn-sec">
          {notas > 0 && <span>Con notas pendientes: {notas}</span>}{!!notas && !!textos && ' · '}
          {textos > 0 && <span>Con textos por revisar: {textos}</span>}
        </p>}
      </div>
      {!soloTexto && <div className="bn-botones-lote">
        {pendientes > 0 && <button className="bn-btn bn-primary" disabled={!listos || sinModelo} onClick={() => solicitarGrupo('listos')}>
          <Icono tipo="imprimir" />{listos ? listos === 1 ? 'Imprimir solo 1 listo' : 'Imprimir solo los ' + listos + ' listos' : 'Sin boletines listos'}
        </button>}
        <button className={'bn-btn' + (!pendientes ? ' bn-primary' : '')} disabled={!!notas || sinModelo} onClick={() => solicitarGrupo('todos')}>Preparar sección completa</button>
        {pendientes > 0 && <p className="bn-sec">{notas ? 'Completa las notas para preparar toda la sección.' : 'Puedes ver la sección completa. Revisa los textos para imprimirla.'}</p>}
      </div>}
    </section>
    {!!restantes.length && <div className="bn-info" id="bn-seguimiento" tabIndex={-1}>
      <h3>Pendientes del lote · {resueltos} de {restantes.length} {resueltos === 1 ? 'listo' : 'listos'}</h3>
      <p>Esta lista conserva a quienes quedaron fuera de la selección anterior. Comprueba qué documentos ya guardaste o imprimiste.</p>
      <div className="bn-acciones">
        <button className="bn-link" onClick={() => cambiar('restantes')}>Ver pendientes del lote</button>
        <button className="bn-btn bn-primary" disabled={!resueltos || retenidos.length !== restantes.length || sinModelo} onClick={() => solicitarGrupo('restantes')}>Preparar solo los resueltos ({resueltos})</button>
        <button className="bn-link" onClick={quitar}>Cerrar seguimiento</button>
      </div>
    </div>}
    {anual && <div className="bn-info">
      <h3>Portada y reverso · P1 a P4</h3>
      <p>Se requieren todas las notas y el texto de portada aprobado. Las observaciones faltantes del reverso se muestran como aviso. Cada boletín ocupa dos páginas. Selecciona doble cara en la impresora.</p>
      {!historico && portada && <a href={portada + '#lote-portada'} className="bn-btn bn-primary"><Icono tipo="nota" />Generar borradores de portada por lote</a>}
      {!!avisos && <button className="bn-link" onClick={() => cambiar('avisos')}>Ver avisos de cierre ({avisos})</button>}
    </div>}
    <section className="bn-caja bn-alumnos" id="bn-lista" aria-label="Estudiantes de la sección">
      <div className="bn-linea bn-herramientas">
        <h2>Estudiantes <span>{filtradas.length}</span></h2>
        <div className="bn-acciones">
          <label className="bn-buscar"><Icono tipo="buscar" /><input type="search" aria-label="Buscar por nombre o número" placeholder="Nombre o número" value={vista.texto} onChange={e => filtrar({ ...vista, texto: e.target.value })} /></label>
          <select aria-label="Filtrar estudiantes" value={vista.filtro} onChange={e => filtrar({ ...vista, filtro: e.target.value as Filtro })}>
            <option value="todos">Todos</option><option value="pendientes">Pendientes</option>
            <option value="listos">{soloTexto ? 'Aprobadas' : 'Listos'}</option>
            {!soloTexto && <option value="notas">Faltan notas</option>}
            <option value="textos">Revisar texto</option>
            {anual && <option value="avisos">Avisos de cierre</option>}
            {!!restantes.length && <option value="restantes">Pendientes del lote</option>}
          </select>
        </div>
      </div>
      {(vista.texto || vista.filtro !== 'todos') && <p className="bn-filtro">El filtro solo cambia la lista en pantalla. <button className="bn-link" onClick={() => cambiar('todos')}>Quitar filtros</button></p>}
      <div className="bn-fila bn-titulos" aria-hidden="true"><span>Estudiante</span><span>Estado</span><span>{anual ? 'Portada y reverso' : 'Detalle'}</span><span>Acciones</span></div>
      {!filtradas.length && <div className="bn-vacio"><h3>{vista.filtro === 'pendientes' && !pendientes ? 'Ya no hay pendientes.' : 'Sin resultados para esta búsqueda.'}</h3><button className="bn-link" onClick={() => cambiar('todos')}>Mostrar todos</button></div>}
      <ul className="bn-rows" aria-label="Listado de estudiantes">
        {filtradas.map(f => {
          const registro = datos.observaciones.find(o => o.estudiante_id === f.id && o.periodo === p)
          return <li className="bn-fila" key={f.id} aria-label={etiqueta(f.estudiante)}>
            <div className="bn-nombre"><span>{orden(f.estudiante)}</span><b>{nombre(f.estudiante)}</b></div>
            <div><EstadoFila fila={f} soloTexto={soloTexto} /></div>
            <div className="bn-detalle">
              {!soloTexto && <Motivos fila={f} />}
              {!anual && !f.largos.length && (!f.faltaAprobar || soloTexto || registro) &&
                <p>{f.faltaAprobar ? registro ? 'En revisión' : 'Sin redactar' : 'Observación aprobada'}</p>}
              {anual && <>
                {f.portada && <p><b>Portada</b> · Texto aprobado de {f.portada.periodo}</p>}
                {f.avisos.length > 0 && <p className="bn-ambar">{f.avisos[0].startsWith('Sin texto') ? f.avisos[0] : 'Revisar portada'}</p>}
                <div className="bn-periodos">{periodos.map(per => <button key={per} disabled={historico}
                  title={f.boletin.observacionesAprobadas[per] ? 'Aprobada' : 'Sin aprobación'}
                  aria-label={'Revisar ' + per + ' de ' + nombre(f.estudiante)}
                  onClick={() => editar(f,per)}>{per} {f.boletin.observacionesAprobadas[per] ? '✓' : '–'}</button>)}</div>
                {!historico && !portada && f.portada && <details><summary>Ver avance de portada</summary><p>{f.portada.observacion_final}</p></details>}
                {!historico && portada && <a className="bn-link" href={portada}>Revisar portada</a>}
              </>}
            </div>
            <div className="bn-acciones bn-funciones">
              {!historico && !soloTexto && !!f.faltas.length && <button className="bn-btn bn-small" onClick={() => abrirNotas(f)}>Digitar notas</button>}
              {!historico && !anual && <button className={f.faltaAprobar || f.largos.length ? 'bn-btn bn-small' : 'bn-link'}
                onClick={() => editar(f,p)}>{f.faltaAprobar || f.largos.length ? 'Revisar observación' : 'Observación'}</button>}
              {!soloTexto && !f.faltas.length && !f.faltaPortada && <button className="bn-link" disabled={sinModelo} onClick={() => solicitar({ alcance:'individual', ids:[f.id] })}>
                <Icono tipo="ver" />Vista previa</button>}
              {historico && !!f.faltas.length && <span>Solo lectura</span>}
            </div>
          </li>
        })}
      </ul>
    </section>
  </>
}
