import type { RegistroPortada, Texto } from './boletines/modelo'
import { periodosBoletin } from '../../lib/modos-boletin'

export const tipos = { observacion_general:'Observación general', informe_avance:'Informe de avance', condicion_final:'Condición final' }
export const estados:Record<string,string> = {aprobada:'Aprobada', revisada:'Revisada · sin aprobar', sugerida:'Borrador · sin aprobar', rechazada:'Rechazada'}

type DatosConsulta = {
  periodos: Texto[]
  portadas: RegistroPortada[]
  notas: {id: string | number; periodo: string; asignatura_id: string; competencia: string; nota: number | string | null}[]
  asistencia: {fecha: string; estado: string}[]
  nombres: Map<string,string>
}

function Tarjeta({titulo,fila}:{titulo:string;fila?:Texto|RegistroPortada}) {
  return <article className="rounded-xl border border-slate-200 bg-white p-4">
    <h3 className="font-bold">{titulo}</h3>
    <p className="mt-1 text-sm font-semibold text-teal-800">{fila ? estados[fila.estado] : 'Sin observación guardada'}</p>
    {fila && fila.estado!=='rechazada' && <p className="mt-2 whitespace-pre-wrap wrap-anywhere">{fila.observacion_final ?? fila.observacion_ia}</p>}
  </article>
}

export function FichaConsulta({datos}:{datos:DatosConsulta}) {
  return <section className="space-y-3 wrap-anywhere">
    <h2 className="text-xl font-bold">Observaciones por período</h2>
    {periodosBoletin.map(p=><Tarjeta key={p} titulo={p} fila={datos.periodos.find(t=>t.periodo===p)}/>)}
    <h2 className="text-xl font-bold">Portada</h2>
    {datos.portadas.map(t=><Tarjeta key={t.id} titulo={[tipos[t.tipo],t.periodo,t.situacion].filter(Boolean).join(' · ')} fila={t}/>)}
    {!datos.portadas.length && <p>Sin texto de portada guardado.</p>}
    <details className="rounded-xl bg-white p-4"><summary className="cursor-pointer font-semibold">Calificaciones registradas</summary>
      {datos.notas.map(n=><p key={n.id}>{n.periodo} · {datos.nombres.get(n.asignatura_id)} · {n.competencia}: {n.nota ?? 'Sin nota'}</p>)}
      {!datos.notas.length && <p>Sin calificaciones registradas.</p>}
    </details>
    <details className="rounded-xl bg-white p-4"><summary className="cursor-pointer font-semibold">Asistencia registrada</summary>
      {datos.asistencia.map(a=><p key={a.fecha}>{a.fecha} · {a.estado}</p>)}
      {!datos.asistencia.length && <p>Sin asistencia registrada.</p>}
    </details>
  </section>
}
