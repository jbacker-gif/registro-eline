'use client'

import { useEffect, useState } from 'react'
import { consultaNotasDeSeccion } from '../../lib/notas-seguras'
import { supabase } from '../../lib/supabase'
import { leerAnoBoletin, periodosBoletin } from '../../lib/modos-boletin'
import { etiqueta, type Estudiante, type RegistroPortada, type Texto } from './boletines/modelo'

import { FichaConsulta, tipos, estados } from './ficha-consulta'

export type Pendiente = {grupo:string; alumno:string; titulo:string; texto:string}
type Grupo = {id:string; grado:string; identificador:string; ano_escolar:string; tanda:string}
const campo = 'mt-1 block w-full min-w-0 rounded-xl border border-slate-300 bg-white p-3 text-base text-slate-900'
function Aviso({fallo}:{fallo:boolean}) {
  return <p role="status" className="p-3">{fallo ? 'No se pudo verificar la información completa. Vuelve a cargar la página.' : 'Cargando…'}</p>
}
async function completo<T>(query: PromiseLike<{data:T[]|null;error:unknown;count:number|null}>) {
  const {data,error,count} = await query
  if (error || !data || count !== data.length) throw Error()
  return data
}
const exacto = {count:'exact'} as const

export function Consulta({usuario,inicial,rescate}:{usuario:string;inicial:string;rescate?:Pendiente}) {
  const [grupos,setGrupos] = useState<Grupo[]>()
  const [fallo,error] = useState(false)
  const [seccion,elegir] = useState(inicial)
  useEffect(()=>{
    let vivo=true
    completo<Grupo>(supabase.from('secciones').select('id,grado,identificador,ano_escolar,tanda',exacto)
      .eq('user_id',usuario).eq('nivel','Primaria').order('ano_escolar',{ascending:false}).order('grado').order('identificador'))
      .then(datos=>{if(vivo)setGrupos(datos)}).catch(()=>{if(vivo)error(true)})
    return ()=>{vivo=false}
  },[usuario])
  useEffect(()=>{
    if(!rescate)return
    const aviso=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true}
    window.addEventListener('beforeunload',aviso)
    return ()=>window.removeEventListener('beforeunload',aviso)
  },[rescate])
  const grupo=grupos?.find(g=>g.id===seccion)
  return <main className="mx-auto w-full max-w-3xl space-y-5 p-4 text-slate-900 sm:p-8">
    <header className="rounded-2xl bg-teal-950 p-5 text-white">
      <span className="text-sm font-semibold text-teal-200">ELINE · Primaria</span>
      <h1 className="my-2 text-2xl font-semibold">Solo consulta</h1>
      <p>Edición e impresión en pausa. Aquí solo verás lo guardado. {rescate ? 'Antes de recargar, conserva tu texto pendiente.' : 'Cuando se reanude el servicio, vuelve a cargar la página.'}</p>
    </header>
    <div className="flex flex-wrap justify-between gap-3 text-teal-900 underline">
      <button onClick={()=>location.reload()}>Volver a cargar</button>
      <button onClick={()=>void supabase.auth.signOut({scope:'local'})}>Cerrar sesión</button>
    </div>
    {!grupos ? <Aviso fallo={fallo}/> : <>
      <label className="block font-semibold">Sección
        <select className={campo} value={grupo?.id || ''} onChange={ev=>elegir(ev.target.value)}>
          <option value="">Selecciona una sección</option>
          {grupos.map(g=><option key={g.id} value={g.id}>{g.grado} {g.identificador} · {g.ano_escolar} · {g.tanda}</option>)}
        </select>
      </label>
      {seccion && !grupo && <p role="alert">Sección no disponible para esta cuenta.</p>}
      {grupo && <Lista key={grupo.id} grupo={grupo} usuario={usuario} rescate={grupo.id===rescate?.grupo?rescate:undefined}/>}
    </>}
  </main>
}

function Lista({grupo,usuario,rescate}:{grupo:Grupo;usuario:string;rescate?:Pendiente}) {
  const [lista,setLista]=useState<Estudiante[]>()
  const [id,elegir]=useState(rescate?.alumno || '')
  const [fallo,error]=useState(false)
  useEffect(()=>{
    let vivo=true
    completo<Estudiante>(supabase.from('estudiantes').select('id,numero_orden,nombres,apellidos,nombre_completo',exacto)
      .match({user_id:usuario,seccion_id:grupo.id}).order('numero_orden').order('id'))
      .then(datos=>{if(vivo)setLista(datos)}).catch(()=>{if(vivo)error(true)})
    return ()=>{vivo=false}
  },[grupo.id,usuario])
  if(!lista)return <Aviso fallo={fallo}/>
  if(!lista.length)return <p>Sin estudiantes en esta sección.</p>
  return <>
    <label className="block font-semibold">Estudiante
      <select className={campo} value={id} onChange={ev=>elegir(ev.target.value)}>
        <option value="">Selecciona un estudiante</option>
        {lista.map(e=><option value={e.id} key={e.id}>{etiqueta(e)}</option>)}
      </select>
    </label>
    {rescate && rescate.alumno===id && lista.some(e=>e.id===id) &&
      <aside className="rounded-xl border border-amber-400 bg-amber-50 p-4">
        <h2 className="font-bold">{rescate.titulo} · Texto sin confirmar</h2>
        <p>Solo está en esta pestaña. Cópialo antes de recargar y compáralo con la versión guardada.</p>
        <p className="mt-2 whitespace-pre-wrap wrap-anywhere">{rescate.texto}</p>
      </aside>}
    {lista.some(e=>e.id===id) && <Detalle key={id} grupo={grupo} usuario={usuario} estudiante={id}/>}
  </>
}

async function leer(grupo:Grupo,usuario:string,estudiante:string) {
  const ano=leerAnoBoletin(grupo.ano_escolar)
  if(!ano)throw Error()
  const alumno={user_id:usuario,seccion_id:grupo.id,estudiante_id:estudiante}
  const curso={...alumno,ano_escolar:grupo.ano_escolar}
  const campos='estudiante_id,actualizado_en,periodo,estado,observacion_final,observacion_ia'
  const [periodos,portadas,notas,asistencia,materias]=await Promise.all([
    completo<Texto>(supabase.from('boletin_observaciones').select(campos,exacto).match(curso)),
    completo<RegistroPortada>(supabase.from('boletin_informes').select('id,tipo,situacion,estudiante_id,actualizado_en,periodo,estado,observacion_final,observacion_ia',exacto).match(curso).order('periodo')),
    completo(consultaNotasDeSeccion(supabase,grupo.id,usuario,grupo.ano_escolar,true).eq('estudiante_id',estudiante).order('periodo').order('asignatura_id').order('competencia')),
    completo(supabase.from('asistencia').select('fecha,estado',exacto).match(alumno).gte('fecha',ano.inicio+'-08-01').lte('fecha',ano.fin+'-06-30').order('fecha')),
    completo(supabase.from('asignaturas').select('id,nombre',exacto)),
  ])
  const actual=await supabase.auth.getUser()
  if(actual.error || actual.data.user?.id!==usuario)throw Error()
  if(new Set(periodos.map(t=>t.periodo)).size!==periodos.length)throw Error()
  for(const fila of [...periodos,...portadas]) {
    if(!periodosBoletin.includes(fila.periodo) || !Object.hasOwn(estados,fila.estado) ||
       (fila.estado==='aprobada' && !fila.observacion_final?.trim()))throw Error()
  }
  for(const fila of portadas)if(!Object.hasOwn(tipos,fila.tipo))throw Error()
  const nombres=new Map(materias.map(m=>[m.id,m.nombre]))
  if(notas.some(n=>!nombres.has(n.asignatura_id)))throw Error()
  return {periodos,portadas,notas,asistencia,nombres}
}

function Detalle({grupo,usuario,estudiante}:{grupo:Grupo;usuario:string;estudiante:string}) {
  const [datos,setDatos]=useState<Awaited<ReturnType<typeof leer>>>()
  const [fallo,error]=useState(false)
  useEffect(()=>{
    let vivo=true
    leer(grupo,usuario,estudiante).then(r=>{if(vivo)setDatos(r)}).catch(()=>{if(vivo)error(true)})
    return ()=>{vivo=false}
  },[grupo,usuario,estudiante])
  if(!datos)return <Aviso fallo={fallo}/>
  return <FichaConsulta datos={datos}/>
}
