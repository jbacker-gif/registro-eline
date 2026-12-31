import { esEstudianteRetirado, etiqueta, obtenerPeriodoAsistencia, periodos, rango, type Datos, type Opciones, type Periodo } from './modelo'
import type { Fila } from './revision'
import { ListaAlumnos, Motivos } from './controles'

type Props = {
  datos: Datos; opciones: Opciones; fila?: Fila; alumno: string; bloqueado: boolean
  actualizar: (id: string, fecha: string, incluir: Periodo[]) => void
  editar: (fila: Fila, periodo: Periodo) => void; preparar: () => void
}
export function Traslado({ datos, opciones, fila, alumno, actualizar, editar, preparar, bloqueado }: Props) {
  const { fecha, incluir } = opciones
  const { min,max } = rango(datos.seccion.ano_escolar)
  const valida = fecha >= min && fecha <= max
  const ultimo = valida ? obtenerPeriodoAsistencia(fecha) : null
  const posibles = ultimo ? periodos.slice(0,periodos.indexOf(ultimo)+1) : []
  return <section className="bn-caja bn-traslado">
    <h2>Traslado por fecha</h2>
    <p>El corte incluye la asistencia de ese día. Las calificaciones son las vigentes al generar el boletín, aunque se hayan corregido después del corte.</p>
    <div className="bn-campos">
      <ListaAlumnos estudiantes={datos.estudiantes} id={alumno} elegir={id => actualizar(id,fecha,[])} />
      <label>Fecha de corte<input type="date" min={min} max={max} value={fecha} onChange={e => actualizar(alumno,e.target.value,[])} /></label>
    </div>
    {fecha && !valida && <p role="alert" className="bn-alerta">Selecciona una fecha entre {min.split('-').reverse().join('/')} y {max.split('-').reverse().join('/')}.</p>}
    {fila && <>
      <fieldset>
        <legend>Incluir observaciones aprobadas</legend>
        <p>Marca únicamente los períodos ya cerrados. Las casillas controlan el texto, sin modificar las calificaciones.</p>
        {posibles.map(p => <div className="bn-linea" key={p}>
          <label className="bn-check"><input type="checkbox" checked={incluir.includes(p)}
            onChange={e => actualizar(alumno,fecha,e.target.checked ? [...incluir,p] : incluir.filter(v => v !== p))} />
            {p} cerrado</label>
          {incluir.includes(p) && <span>{fila.boletin.observacionesAprobadas[p] ? 'Aprobada' : 'Sin texto aprobado'}</span>}
          {incluir.includes(p) && !bloqueado && !esEstudianteRetirado(fila.estudiante) &&
            <button className="bn-link" onClick={() => editar(fila,p)}>Revisar {p}</button>}
        </div>)}
      </fieldset>
      <div className="bn-info">
        <h3>{etiqueta(fila.estudiante)} · Asistencia al {fecha.split('-').reverse().join('/')}</h3>
        <ul>{fila.incluidos.map(p => {
          const razones = [
            fila.boletin.filasBoletin.some(f => Object.values(f.notas).some(n => n[p] !== null)) && 'notas',
            Object.values(fila.boletin.asistenciaResumen[p]).some(Boolean) && 'asistencia',
            fila.boletin.observacionesAprobadas[p] && 'observación aprobada',
          ].filter(Boolean)
          return <li key={p}><b>{p}</b> · {razones.join(', ') || 'período del corte sin registros'}</li>
        })}</ul>
      </div>
      {fila.faltas.length > 0 && <div className="bn-alerta" role="status">
        <b>Puedes emitir el traslado con notas pendientes.</b> Cada nota faltante aparecerá con un guion y el promedio del área quedará en blanco.
        <details open={fila.faltas.length <= 4}><summary>Ver pendientes ({fila.faltas.length})</summary><Motivos fila={fila} /></details>
      </div>}
      {fila.largos.length > 0 && <p role="alert" className="bn-alerta">Resume el texto o desmarca su período para continuar. {fila.largos.join(', ')}</p>}
    </>}
    <button className="bn-btn bn-primary" disabled={!fila || !!fila.largos.length} onClick={preparar}>Preparar boletín parcial</button>
  </section>
}
