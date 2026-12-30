'use client'
import { useEffect, useState } from 'react'
import resultados from '../estrategias-gpt5/resultados.json'
import { leerBiblioteca, proponer, moderar, buscar, coincide, resolverConBiblioteca, type Biblioteca, type Ficha, type Foco } from '../../dashboard/boletines/biblioteca-estrategias'
import { dimensiones, type Analisis } from '../../dashboard/boletines/evaluacion-academica'

const STORAGE='eline-biblioteca-ficticia-v1'
const casos=resultados.map(r=>({...r,grado:r.grado as Foco['grado'],competencia:r.competencia as Foco['competencia'],objetivo:r.objetivo as Foco['objetivo']}))
const inicial=()=>leerBiblioteca({version:1,fichas:casos.map(r=>({id:'inicial-'+r.clave,grado:r.grado,area:r.area,competencia:r.competencia,objetivo:r.objetivo,actividad:r.actividad.trim(),origen:'propuesta-inicial',estado:'pendiente'}))})
const etiqueta=(f:Foco)=>f.grado+' · '+f.area+' · '+f.competencia+' · '+f.objetivo
const btn='min-h-11 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:bg-slate-400'
const secundario='min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 disabled:opacity-50'
export default function BibliotecaEjemplo(){
  const [b,setB]=useState<Biblioteca>(inicial)
  const [listo,setListo]=useState(false)
  const [caso,setCaso]=useState(casos[0].clave)
  const [actividad,setActividad]=useState(casos[0].actividad)
  const [consiente,setConsiente]=useState(false)
  const [revisado,setRevisado]=useState<string|null>(null)
  const [filtro,setFiltro]=useState('todas')
  const [todos,setTodos]=useState(false)
  const [mensaje,setMensaje]=useState('')
  const [vista,setVista]=useState<{texto:string;origen:string;llamadas:number}|null>(null)
  const actual=casos.find(x=>x.clave===caso)!
  useEffect(()=>{
    try {const guardado=window.localStorage.getItem(STORAGE); if(guardado)setB(leerBiblioteca(JSON.parse(guardado)))}
    catch {setMensaje('No se pudo recuperar el banco guardado. Reinicia el ensayo para guardar nuevos cambios.');return}
    setListo(true)
  },[])
  function guardar(siguiente:Biblioteca,msg:string){
    try{
      if(!listo)throw new Error('El almacenamiento no está disponible. Reinicia el ensayo.')
      window.localStorage.setItem(STORAGE,JSON.stringify(siguiente))
      setB(siguiente);setMensaje(msg);setVista(null);setRevisado(null)
    }catch(e){setMensaje(e instanceof Error?e.message:'No se guardó el cambio.')}
  }
  function aportar(){
    try{const siguiente=proponer(b,actual,actividad,consiente);guardar(siguiente,'Aporte guardado como pendiente. Todavía no se utiliza para generar observaciones.');setConsiente(false)}
    catch(e){setMensaje(e instanceof Error?e.message:'Aporte rechazado.')}
  }
  function cambiar(f:Ficha,a:'validada'|'rechazada'|'retirada'){
    try{guardar(moderar(b,f.id,a,revisado===f.id),'Ficha '+a+'. Cambio guardado en este navegador.')}
    catch(e){setMensaje(e instanceof Error?e.message:'No se modificó la ficha.')}
  }
  async function probar(){
    try{
      const analisis={grado:actual.grado,prioridad:{area:actual.area,competencia:actual.competencia},objetivo:actual.objetivo,resumen:actual.resumen} as Analisis
      const r=await resolverConBiblioteca(new Map([[actual.clave,analisis]]),b,async lote=>({estrategias:lote.map(s=>({id:s.id,actividad:actual.actividad}))}))
      const x=r.resultado.get(actual.clave)!
      setVista({texto:x.texto,origen:x.origen,llamadas:r.solicitudesProveedor});setMensaje('')
    }catch(e){setMensaje(e instanceof Error?e.message:'No se pudo generar el ejemplo.')}
  }
  const pendientes=b.fichas.filter(f=>f.estado==='pendiente').length
  const validadas=b.fichas.filter(f=>f.estado==='validada').length
  const disponibles=buscar(b,actual).length
  return <main className="min-h-screen bg-slate-100 px-4 py-6 text-slate-900 sm:px-8">
    <div className="mx-auto max-w-6xl space-y-5">
      <header className="rounded-2xl bg-slate-900 p-5 text-white sm:p-8">
        <a className="text-sm text-emerald-200 underline" href="/revision/estrategias-gpt5">Volver a las estrategias de GPT-5</a>
        <p className="mt-4 text-xs font-bold uppercase tracking-wider text-emerald-300">ADSP · ELINE-IA · Ensayo privado</p>
        <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Biblioteca de estrategias pedagógicas</h1>
        <p className="mt-3 max-w-3xl text-slate-200">Aprender de las correcciones de los maestros, sin volver a pagar por redactar la misma observación. Las propuestas requieren validación antes de reutilizarse.</p>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[[b.fichas.length,'Fichas del ensayo'],[pendientes,'Pendientes'],[validadas,'Validadas en la simulación']].map(([v,l])=><div key={l} className="rounded-xl bg-slate-800 p-3"><b className="block text-2xl text-emerald-300">{v}</b><span className="text-sm">{l}</span></div>)}
        </div>
      </header>
      <aside className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"><b>Solo datos ficticios.</b> Los 18 ejemplos iniciales son propuestas de GPT-5, no correcciones aprobadas por docentes reales. Los dos roles que ves son simulados; el banco se conserva exclusivamente en este navegador. No escribas nombres, datos de estudiantes ni observaciones reales. No hay llamadas ni cobros de IA, ni conexión a Supabase.</aside>
      <p role="status" className="sticky top-2 z-20 rounded-lg bg-slate-900 p-3 text-sm text-white shadow-sm">{mensaje||'Los aportes permanecen pendientes hasta su revisión.'}</p>
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-bold">1. Docente · revisar y aportar</h2>
        <label className="mt-3 block text-sm font-semibold">Caso ficticio
          <select className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 p-2" value={caso} onChange={e=>{const x=casos.find(c=>c.clave===e.target.value)!;setCaso(x.clave);setActividad(x.actividad);setConsiente(false);setVista(null);setMensaje('')}}>
            {casos.map(c=><option key={c.clave} value={c.clave}>{c.clave} · {etiqueta(c)}</option>)}
          </select>
        </label>
        <p className="mt-2 text-sm text-slate-600">{dimensiones[actual.competencia]}</p>
        <div className="mt-4 rounded-lg bg-slate-100 p-3 text-sm"><b>Texto académico (no se incorpora a la biblioteca)</b><p className="mt-1">{actual.resumen}</p></div>
        <div className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm"><b>Actividad original de GPT-5</b><p className="mt-1">{actual.actividad}</p></div>
        <label className="mt-4 block text-sm font-semibold">Propuesta general corregida (sin información personal)
          <textarea className="mt-1 block min-h-28 w-full rounded-lg border border-slate-300 p-3 text-base font-normal" value={actividad} maxLength={155} onChange={e=>{setActividad(e.target.value);setConsiente(false)}}/>
        </label>
        <p className="text-right text-xs text-slate-600">{actividad.length}/155 caracteres</p>
        <div className="mt-3 rounded-lg border border-slate-200 p-3 text-sm"><b>Vista previa de redacción</b><p>{actual.resumen} Se recomienda {actividad.slice(0,1).toLocaleLowerCase('es')+actividad.slice(1).replace(/[.!?]+$/u,'')}.</p></div>
        <label className="mt-4 flex items-start gap-3 text-sm"><input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-emerald-700" checked={consiente} onChange={e=>setConsiente(e.target.checked)}/>Autorizo aportar únicamente esta actividad general ficticia, sin información personal, para revisión de ADSP. Guardar o aprobar el boletín no implica aportar a la biblioteca.</label>
        <button className={btn+' mt-4'} disabled={!listo||!consiente} onClick={aportar}>Enviar propuesta a revisión</button>
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-bold">2. ADSP · curación del banco (simulada)</h2>
        <p className="mt-1 text-sm text-slate-600">Revisa que la actividad corresponda al grado, asignatura y competencia; sea viable en el aula, no invente resultados y no identifique a nadie. Solo las validadas pueden reutilizarse.</p>
        <label className="my-3 block text-sm font-semibold">Filtrar por estado
          <select className="ml-2 min-h-11 rounded-lg border border-slate-300 p-2" value={filtro} onChange={e=>{setFiltro(e.target.value);setRevisado(null)}}><option value="todas">Todas</option>{['pendiente','validada','rechazada','retirada'].map(s=><option value={s} key={s}>{s}</option>)}</select>
        </label>
        <label className="mb-3 flex items-center gap-2 text-sm"><input type="checkbox" className="size-5 accent-emerald-700" checked={todos} onChange={e=>{setTodos(e.target.checked);setRevisado(null)}}/>Mostrar todos los contextos del banco (no solo el caso seleccionado)</label>
        <div className="grid gap-3 lg:grid-cols-2">
          {b.fichas.filter(f=>(todos||coincide(f,actual))&&(filtro==='todas'||f.estado===filtro)).map(f=><article key={f.id} className="min-w-0 rounded-lg border border-slate-200 p-3">
            <div className="flex flex-wrap items-center gap-2 text-xs"><span className="rounded bg-emerald-100 px-2 py-1 font-bold text-emerald-900">{f.estado}</span><span>{f.origen==='aporte-docente'?'Aporte ficticio':'Propuesta inicial GPT-5'}</span></div>
            <p className="mt-2 text-sm font-semibold">{etiqueta(f)}</p><p className="mt-2 break-words text-sm">{f.actividad}</p>
            {(f.estado==='pendiente'||f.estado==='validada')&&<><label className="mt-3 flex items-start gap-2 text-xs"><input type="checkbox" checked={revisado===f.id} onChange={e=>setRevisado(e.target.checked?f.id:null)} className="size-5 shrink-0 accent-emerald-700"/>{f.estado==='pendiente'?'Confirmo revisión pedagógica y de privacidad (simulada).':'Confirmo retiro de esta actividad.'}</label><div className="mt-2 flex flex-wrap gap-2">
              {f.estado==='pendiente'?<><button disabled={!listo||revisado!==f.id} className={btn} onClick={()=>cambiar(f,'validada')}>Validar</button><button disabled={!listo||revisado!==f.id} className={secundario} onClick={()=>cambiar(f,'rechazada')}>Rechazar</button></>:<button disabled={!listo||revisado!==f.id} className={secundario} onClick={()=>cambiar(f,'retirada')}>Retirar</button>}
            </div></>}
          </article>)}
        </div>
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-bold">3. Volver a generar para el mismo contexto</h2>
        <p className="mt-2 text-sm">{etiqueta(actual)} · {disponibles} actividad(es) validada(s) compatible(s).</p>
        <button className={btn+' mt-3'} onClick={probar}>Probar selección sin gastar tokens</button>
        {vista&&<div className="mt-3 rounded-lg bg-emerald-50 p-4 text-sm"><b>{vista.origen==='biblioteca'?'Actividad recuperada de la biblioteca · 0 llamadas al proveedor':'Sin coincidencia: se utilizaría el proveedor en una sola llamada'}</b><p className="mt-2">{vista.texto}</p><p className="mt-2 text-xs">{vista.llamadas} solicitud(es) simulada(s) al proveedor · 0 tokens reales. {vista.origen==='proveedor'?'Se muestra una respuesta previa, no una generación nueva.':''} El docente conserva la aprobación final.</p></div>}
      </section>
      <button className={secundario} onClick={()=>{if(window.confirm('¿Restablecer las 18 propuestas ficticias y eliminar las aportaciones de este navegador?')){try{window.localStorage.removeItem(STORAGE);setB(inicial());setListo(true);setVista(null);setRevisado(null);setMensaje('Ensayo restablecido.')}catch{setMensaje('No se pudo restablecer.')}}}}>Restablecer ensayo</button>
    </div>
  </main>
}
