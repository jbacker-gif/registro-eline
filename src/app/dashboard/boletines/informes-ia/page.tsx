'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { GRADOS_AVANCE, GRADOS_INFORMES, PERIODOS_INFORMES, paramsDeAvance, paramsDeInformes, periodoDeInformes, periodoParaGuardarInforme, type PeriodoInforme as Periodo } from '../../../../lib/contexto-informes'
import { supabase } from '../../../../lib/supabase'

type Tipo = 'observacion_general'|'condicion_final'|'informe_avance'
type Situacion = 'Promovido'|'Aplazado'|'Repitente'
type Estado = 'sugerida'|'revisada'|'aprobada'|'rechazada'
type Alumno = { id:string; numero_orden:number|null; nombre_completo:string|null; nombres:string|null; apellidos:string|null; estado:string|null; resultado_final:string|null }
type Seccion = { id:string; grado:string; identificador:string; ano_escolar:string; tanda:string|null }
type Informe = { id:string; estudiante_id:string; tipo:Tipo; periodo:Periodo; situacion:Situacion|null; estado:Estado; observacion_ia:string; observacion_final:string|null; actualizado_en:string; proveedor_ia:string|null; modelo_ia:string|null }
type Resultado = { alumno:string; estado:'guardada'|'omitida'|'error'; mensaje:string }
const SITUACIONES:Situacion[]=['Promovido','Aplazado','Repitente']
const MODELOS:Record<string,string>={openai:'gpt-6-luna',gemini:'gemini-3.8-flash',anthropic:'claude-haiku-5-5'}
const CAMPOS='id,estudiante_id,tipo,periodo,situacion,estado,observacion_ia,observacion_final,actualizado_en,proveedor_ia,modelo_ia'
const nombre=(a:Alumno)=>a.nombre_completo||[a.nombres,a.apellidos].filter(Boolean).join(' ')||'Estudiante'
const texto=(i:Informe)=>i.observacion_final??i.observacion_ia
const pendiente=(i:Informe)=>i.estado==='sugerida'||i.estado==='revisada'
const fechaRD=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Santo_Domingo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
const comun='inline-flex min-h-11 items-center justify-center rounded-lg px-3 py-2 text-center text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700 disabled:opacity-50'
const btn=comun+' border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
const prim=comun+' bg-violet-700 text-white hover:bg-violet-800'
const campo='mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-normal text-slate-950 outline-none focus:ring-2 focus:ring-violet-500'
const limite=(t:Tipo)=>t==='condicion_final'?240:t==='informe_avance'?1100:1600

export default function InformesIA(){
 const [userId,setUserId]=useState('')
 const [secciones,setSecciones]=useState<Seccion[]>([])
 const [seccionId,setSeccionId]=useState('')
 const [alumnos,setAlumnos]=useState<Alumno[]>([])
 const [informes,setInformes]=useState<Informe[]>([])
 const [avance,setAvance]=useState(false)
 const [avanceDisponible,setAvanceDisponible]=useState<boolean|null>(null)
 const [tipo,setTipo]=useState<Tipo>('observacion_general')
 const [periodo,setPeriodo]=useState<Periodo>('P1')
 const [filtro,setFiltro]=useState('todos')
 const [buscar,setBuscar]=useState('')
 const [generar,setGenerar]=useState<string[]>([])
 const [aprobar,setAprobar]=useState<string[]>([])
 const [situaciones,setSituaciones]=useState<Record<string,Situacion|''>>({})
 const [ediciones,setEdiciones]=useState<Record<string,string>>({})
 const [config,setConfig]=useState<{proveedor:string;modelo:string}|null>(null)
 const [cargando,setCargando]=useState(true)
 const [listo,setListo]=useState(false)
 const [cerrado,setCerrado]=useState(true)
 const [ocupado,setOcupado]=useState(false)
 const [accion,setAccion]=useState('')
 const [error,setError]=useState('')
 const [mensaje,setMensaje]=useState('')
 const [resultados,setResultados]=useState<Resultado[]>([])
 const [revision,setRevision]=useState(0)
 const lock=useRef(false)
 const stop=useRef(false)
 const vivo=useRef(true)
 useEffect(()=>{vivo.current=true;return()=>{vivo.current=false;stop.current=true}},[])
 useEffect(()=>{
  let vigente=true
  void(async()=>{try{
   const {data:{session}}=await supabase.auth.getSession()
   if(!session)throw Error('Inicia sesión.')
   const q=new URLSearchParams(window.location.search),modoAvance=q.get('modo')==='avance'
   if(!vigente)return
   setAvance(modoAvance)
   if(modoAvance){
    setTipo('informe_avance')
    void fetch('/api/ia/boletin-informe',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({consulta:'capacidad_informe_avance'})})
     .then(async r=>r.ok&&(await r.json())?.informe_avance===true)
     .then(disponible=>{if(vigente)setAvanceDisponible(disponible)})
     .catch(()=>{if(vigente)setAvanceDisponible(false)})
   }
   const r=await supabase.from('secciones').select('id,grado,identificador,ano_escolar,tanda').eq('user_id',session.user.id).eq('nivel','Primaria').in('grado',modoAvance?GRADOS_AVANCE:GRADOS_INFORMES).order('ano_escolar',{ascending:false}).order('grado')
   if(r.error)throw Error('No se pudieron consultar las secciones.')
   if(!vigente)return
   const lista=(r.data||[]) as Seccion[],preferida=q.get('seccion_id')||localStorage.getItem('ultimaSeccionActiva')
   setPeriodo(periodoDeInformes(q.get('periodo')))
   setUserId(session.user.id);setSecciones(lista);setSeccionId(lista.find(s=>s.id===preferida)?.id||((!modoAvance||!preferida)&&lista.length===1?lista[0].id:''))
  }catch(e){if(vigente)setError(e instanceof Error?e.message:'No se pudo iniciar.')}finally{if(vigente)setCargando(false)}})()
  return()=>{vigente=false}
 },[])
 const seccion=secciones.find(s=>s.id===seccionId)
 useEffect(()=>{
  let vigente=true
  setListo(false);setCerrado(true);setAlumnos([]);setInformes([]);setEdiciones({});setGenerar([]);setAprobar([]);setSituaciones({});setConfig(null);setError('')
  if(!userId||!seccionId||!seccion?.ano_escolar)return
  setCargando(true)
  void(async()=>{try{
   const [a,i,c,p]=await Promise.all([
    supabase.from('estudiantes').select('id,numero_orden,nombre_completo,nombres,apellidos,estado,resultado_final').eq('user_id',userId).eq('seccion_id',seccionId).order('numero_orden').range(0,999),
    supabase.from('boletin_informes').select(CAMPOS).eq('user_id',userId).eq('seccion_id',seccionId).eq('ano_escolar',seccion.ano_escolar).in('tipo',avance?['informe_avance']:['observacion_general','condicion_final']).range(0,999),
    supabase.rpc('eline_ano_escolar_cerrado',{ano:seccion.ano_escolar,fecha:fechaRD()}),
    supabase.from('ia_configuraciones').select('proveedor,modelo').eq('user_id',userId).eq('activo',true).order('predeterminado',{ascending:false}).limit(1)
   ])
   if(!vigente)return
   if(a.error||i.error||c.error||p.error||typeof c.data!=='boolean')throw Error('No se pudieron verificar los registros o la configuración.')
   if((a.data||[]).length===1000||(i.data||[]).length===1000)throw Error('Consulta demasiado extensa. No se muestran datos incompletos.')
   setAlumnos((a.data||[]).filter(x=>String(x.estado||'').trim().toLowerCase()!=='retirado') as Alumno[])
   setInformes((i.data||[]) as Informe[]);setCerrado(c.data);setListo(true)
   const prov=p.data?.[0];if(prov&&MODELOS[prov.proveedor])setConfig({proveedor:prov.proveedor,modelo:prov.modelo?.trim()||MODELOS[prov.proveedor]})
  }catch(e){if(vigente)setError(e instanceof Error?e.message:'Error de consulta.')}finally{if(vigente)setCargando(false)}})()
  return()=>{vigente=false}
 },[userId,seccionId,seccion?.ano_escolar,revision,avance])
 const actual=periodoParaGuardarInforme(tipo,periodo)
 const filas=useMemo(()=>alumnos.map(alumno=>({alumno,informe:informes.find(i=>i.estudiante_id===alumno.id&&i.tipo===tipo&&i.periodo===actual)})),[alumnos,informes,tipo,actual])
 const visibles=filas.filter(f=>(!buscar||nombre(f.alumno).toLowerCase().includes(buscar.toLowerCase())||String(f.alumno.numero_orden)===buscar.trim())&&(filtro==='todos'||(filtro==='sin'?!f.informe:filtro==='pendientes'?Boolean(f.informe&&pendiente(f.informe)):f.informe?.estado===filtro)))
 const cambios=Object.keys(ediciones).some(id=>informes.some(i=>i.id===id&&ediciones[id]!==texto(i)))
 useEffect(()=>{
  if(!ocupado&&!cambios)return
  const proteger=(evento:Event)=>{
   if(evento.defaultPrevented)return
   if(ocupado||!window.confirm('Hay cambios sin guardar. ¿Salir y descartarlos?'))evento.preventDefault()
  }
  const protegerCierre=(evento:BeforeUnloadEvent)=>{evento.preventDefault();evento.returnValue=''}
  window.addEventListener('eline:antes-navegar',proteger)
  window.addEventListener('beforeunload',protegerCierre)
  return()=>{
   window.removeEventListener('eline:antes-navegar',proteger)
   window.removeEventListener('beforeunload',protegerCierre)
  }
 },[cambios,ocupado])
 const bloqueado=ocupado||cargando||!listo||cerrado
 const generacionBloqueada=bloqueado||(avance&&avanceDisponible!==true)
 const seleccionables=visibles.filter(f=>!f.informe&&(tipo!=='condicion_final'||Boolean(situaciones[f.alumno.id])))
 const tareas=seleccionables.filter(f=>generar.includes(f.alumno.id))
 const revisadas=visibles.flatMap(f=>f.informe&&pendiente(f.informe)&&aprobar.includes(f.informe.id)?[f.informe]:[])
 const cambiar=(fn:()=>void)=>{if(lock.current||(cambios&&!window.confirm('Hay cambios sin guardar. ¿Continuar y descartarlos?')))return;setEdiciones({});setGenerar([]);setAprobar([]);setSituaciones({});setResultados([]);setMensaje('');fn()}
 const cambiarContexto=(id:string,p:Periodo)=>cambiar(()=>{
  setSeccionId(id);setPeriodo(p)
  window.history.replaceState(null,'',window.location.pathname+'?'+(avance?paramsDeAvance(id,p):paramsDeInformes(id,p)).toString()+window.location.hash)
  if(!id)setCargando(false)
 })
 const volver='/dashboard/boletines?'+paramsDeInformes(seccionId,periodo).toString()
 const registrar=(i:Informe)=>setInformes(prev=>[...prev.filter(x=>x.id!==i.id),i])
 const ejecutar=async()=>{
  if(lock.current||generacionBloqueada||!config||!seccion||!tareas.length||tareas.length>120)return
  if(!window.confirm('Generar hasta '+tareas.length+' informes con '+config.proveedor+' / '+config.modelo+'. Se utilizarán créditos API. '+(tipo==='condicion_final'?'Confirmas que las situaciones seleccionadas son decisiones académicas revisadas por el docente. ':'')+'¿Continuar?'))return
  lock.current=true;stop.current=false;setOcupado(true);setAccion('generacion');setError('');setMensaje('');setResultados([])
  const res:Resultado[]=[]
  try{
   for(const f of tareas){
    if(!vivo.current||stop.current)break
    const n=nombre(f.alumno)
    try{
     const {data:{session}}=await supabase.auth.getSession()
     if(!session||session.user.id!==userId)throw Error('Sesión vencida.')
     const r=await fetch('/api/ia/boletin-informe',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({estudiante_id:f.alumno.id,seccion_id:seccion.id,ano_escolar:seccion.ano_escolar,tipo,periodo:actual,solo_pendiente:true,proveedor:config.proveedor,modelo:config.modelo,...(tipo==='condicion_final'?{situacion:situaciones[f.alumno.id],confirmacion_docente:true}:{})})})
     const d=await r.json().catch(()=>null)
     if(r.ok&&d?.ok&&d.registro?.id){
      registrar({...d.registro,estudiante_id:f.alumno.id} as Informe)
      res.push({alumno:n,estado:'guardada',mensaje:'Sugerencia guardada.'})
      setResultados([...res]);setGenerar(prev=>prev.filter(id=>id!==f.alumno.id))
      if(d.consumo_registrado!==true){setError('El consumo requiere revisión; se detuvo el lote.');break}
     }else if(['OBSERVACION_EXISTENTE','EVIDENCIA_INSUFICIENTE','EN_CURSO','CONDICION_PENDIENTE'].includes(d?.codigo)){
      res.push({alumno:n,estado:'omitida',mensaje:d.error||'Sin evidencia suficiente.'});setResultados([...res]);setGenerar(prev=>prev.filter(id=>id!==f.alumno.id))
     }else{res.push({alumno:n,estado:'error',mensaje:d?.error||'Error de generación.'});setResultados([...res]);setError('Lote detenido ante un error.');break}
    }catch(e){res.push({alumno:n,estado:'error',mensaje:e instanceof Error?e.message:'Error de comunicación.'});setResultados([...res]);setError('Lote detenido. Verifica el historial antes de reintentar.');break}
   }
   if(vivo.current)setMensaje(res.filter(r=>r.estado==='guardada').length+' guardados · '+res.filter(r=>r.estado==='omitida').length+' omitidos · '+res.filter(r=>r.estado==='error').length+' errores. Revisa los textos y consulta Configuración IA para el consumo.')
  }finally{lock.current=false;if(vivo.current){setOcupado(false);setAccion('')}}
 }
 const guardar=async(items:Informe[],estado:'revisada'|'aprobada',reabrir=false)=>{
  if(lock.current||bloqueado||!seccion||!items.length)return
  if(items.some(i=>!(ediciones[i.id]??texto(i)).trim()||(ediciones[i.id]??texto(i)).trim().length>limite(i.tipo))){setError('Revisa los límites de longitud; no se admiten textos vacíos.');return}
  if(estado==='aprobada'&&(items.some(i=>!pendiente(i))||!window.confirm('Confirmas que revisaste '+items.length+' informe(s) y autorizas imprimirlos. ¿Aprobar?')))return
  if(reabrir&&!window.confirm('¿Reabrir este informe? Dejará de imprimirse hasta una nueva aprobación.'))return
  lock.current=true;setOcupado(true);setAccion('revision');setError('');setMensaje('')
  let ok=0;const fallos:string[]=[]
  try{
   const {data:{session}}=await supabase.auth.getSession()
   if(!session||session.user.id!==userId)throw Error('Sesión vencida.')
   for(const i of items){
    if(!vivo.current)break
    const ahora=new Date().toISOString(),contenido=(ediciones[i.id]??texto(i)).trim()
    const r=await supabase.from('boletin_informes').update({observacion_final:contenido,estado,aprobado_en:estado==='aprobada'?ahora:null,aprobado_por:estado==='aprobada'?userId:null,actualizado_en:ahora}).eq('id',i.id).eq('user_id',userId).eq('seccion_id',seccion.id).eq('ano_escolar',seccion.ano_escolar).eq('tipo',i.tipo).eq('periodo',i.periodo).eq('estado',i.estado).eq('actualizado_en',i.actualizado_en).select(CAMPOS).maybeSingle()
    if(r.error||!r.data){fallos.push(nombre(alumnos.find(a=>a.id===i.estudiante_id)||{id:'',numero_orden:null,nombre_completo:'Estudiante',nombres:null,apellidos:null,estado:null,resultado_final:null}));continue}
    registrar(r.data as Informe);ok++;setEdiciones(prev=>{const next={...prev};delete next[i.id];return next});setAprobar(prev=>prev.filter(id=>id!==i.id))
   }
   setMensaje(ok+' informe(s) guardado(s) como '+estado+'. Sin consumo de créditos.')
   if(fallos.length)setError('No se guardaron: '+fallos.join(', ')+'. Actualiza para verificar cambios simultáneos.')
  }catch(e){setError(e instanceof Error?e.message:'Error al guardar.')}finally{lock.current=false;if(vivo.current){setOcupado(false);setAccion('')}}
 }
 return <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 md:px-8">
  <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
   <div className="min-w-0">
    <p className="text-sm font-semibold text-violet-800">Boletines · ELINE IA</p>
    <h1 className="text-2xl font-bold tracking-tight text-slate-950">{avance?'Información sobre el nivel de avance':'Informes de portada · 3.º a 6.º'}</h1>
    <p className="mt-1 text-sm text-slate-600">{avance?'Genera, revisa y aprueba el texto de la primera hoja del boletín de 1.º y 2.º: avances en los aprendizajes y apoyos necesarios.':'Genera, revisa y aprueba las observaciones generales y la condición final.'}</p>
   </div>
   <Link href={volver} aria-disabled={ocupado}
    onClick={e=>{if(lock.current||(cambios&&!window.confirm('Hay cambios sin guardar. ¿Salir y descartarlos?')))e.preventDefault()}}
    className={btn}>Volver a Boletines</Link>
  </header>
  <section aria-labelledby="contexto-informe" className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
   <h2 id="contexto-informe" className="mb-3 text-lg font-semibold text-slate-950">Sección y período</h2>
   <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
    <div className="min-w-0">
     <label htmlFor="seccion-informe" className="text-sm font-semibold text-slate-800">Sección</label>
     <select id="seccion-informe" value={seccionId} disabled={ocupado} onChange={e=>cambiarContexto(e.target.value,periodo)} className={campo}>
      <option value="">Selecciona una sección</option>
      {secciones.map(s=><option key={s.id} value={s.id}>{[s.grado+' '+s.identificador,s.ano_escolar,s.tanda].filter(Boolean).join(' · ')}</option>)}
     </select>
    </div>
    <button type="button" className={btn} disabled={ocupado||cargando||!seccionId} onClick={()=>cambiar(()=>setRevision(v=>v+1))}>Actualizar</button>
   </div>
   {!cargando&&!error&&!secciones.length&&<p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{avance?'No hay secciones de 1.º o 2.º disponibles.':'No hay secciones de 3.º a 6.º disponibles para informes de portada.'}</p>}
   {!avance&&<div className="mt-4 grid gap-2 sm:w-fit sm:grid-cols-2" role="group" aria-label="Tipo de informe">
    {(['observacion_general','condicion_final'] as Tipo[]).map(t=>
     <button type="button" key={t} disabled={ocupado} aria-pressed={tipo===t}
      onClick={()=>{if(tipo!==t)cambiar(()=>{setTipo(t);setFiltro('todos')})}}
      className={tipo===t?prim:btn}>{t==='observacion_general'?'Observaciones generales':'Condición final'}</button>)}
   </div>}
   {tipo!=='condicion_final'?
    <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Período de trabajo">
     {PERIODOS_INFORMES.map(p=><button type="button" key={p} disabled={ocupado} aria-pressed={periodo===p}
      onClick={()=>{if(periodo!==p)cambiarContexto(seccionId,p)}} className={periodo===p?prim:btn}>{p}</button>)}
     <span className="basis-full text-xs text-slate-600 sm:ml-1 sm:basis-auto">Acumulativo desde P1 hasta {periodo}</span>
    </div>:
    <div className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
     <p><strong>Condición final: P4.</strong> El docente debe confirmar la situación académica. La IA no determina promoción, aplazamiento ni repitencia. Se requieren los cuatro períodos completos.</p>
     <p className="mt-1">Al volver a Boletines se conserva tu período de trabajo: {periodo}.</p>
    </div>}
   {listo&&<><div className="mt-4 grid grid-cols-3 gap-2">{[['Pendientes',filas.filter(f=>f.informe&&pendiente(f.informe)).length],['Aprobados',filas.filter(f=>f.informe?.estado==='aprobada').length],['Sin generar',filas.filter(f=>!f.informe).length]].map(([t,n])=><div key={t} className="rounded-lg border border-slate-200 p-3"><p className="text-xs text-slate-500">{t}</p><p className="text-xl font-bold">{n}</p></div>)}</div>{cerrado&&<p className="mt-2 text-sm text-amber-700">Año cerrado: solo lectura.</p>}<p className="mt-2 text-xs text-slate-500">{config?config.proveedor+' · '+config.modelo:'No hay proveedor activo.'} · La edición y aprobación no utilizan créditos.</p></>}
  </section>
  {cargando&&<p role="status" className="mt-3 text-sm">Consultando datos…</p>}
  {error&&<p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
  {avance&&avanceDisponible!==true&&<p role="status" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{avanceDisponible===null?'Verificando disponibilidad de ELINE-IA…':'La generación de informes de avance aún no está habilitada en el servidor. Puedes consultar y revisar los informes que ya existan.'}</p>}
  {mensaje&&<p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{mensaje}</p>}
  {listo&&<><div className="mt-4 grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"><label className="min-w-0 text-sm font-semibold">Estado<select value={filtro} disabled={ocupado} onChange={e=>{setFiltro(e.target.value);setGenerar([]);setAprobar([])}} className={campo}><option value="todos">Todos</option><option value="sin">Sin generar</option><option value="pendientes">Pendientes de aprobación</option><option value="aprobada">Aprobados</option><option value="rechazada">Rechazados</option></select></label><label className="min-w-0 text-sm font-semibold">Buscar<input type="search" value={buscar} disabled={ocupado} onChange={e=>{setBuscar(e.target.value);setGenerar([]);setAprobar([])}} className={campo} placeholder="Nombre o número"/></label><button className={btn} disabled={generacionBloqueada||!seleccionables.length} onClick={()=>setGenerar(seleccionables.map(f=>f.alumno.id))}>Seleccionar pendientes de generar</button></div>
  <div className="mt-4 space-y-3">{visibles.map(({alumno:a,informe:i})=><article key={a.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between gap-3"><h2 className="min-w-0 break-words font-bold">{a.numero_orden}. {nombre(a)}</h2><span className="shrink-0 text-xs font-semibold text-slate-600">{i?.estado||'Sin generar'}</span></div>
   {!i?<div className="mt-3 flex flex-wrap items-center gap-3">{tipo==='condicion_final'&&<label className="text-sm">Situación confirmada<select disabled={bloqueado} value={situaciones[a.id]||''} onChange={e=>{setSituaciones(prev=>({...prev,[a.id]:e.target.value as Situacion|''}));setGenerar(prev=>prev.filter(id=>id!==a.id))}} className="ml-2 rounded border p-2"><option value="">Seleccionar</option>{SITUACIONES.map(s=><option key={s}>{s}</option>)}</select><span className="ml-2 text-xs text-slate-500">Ficha: {a.resultado_final||'Pendiente'}</span></label>}<label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={generacionBloqueada||(tipo==='condicion_final'&&!situaciones[a.id])} checked={generar.includes(a.id)} onChange={e=>setGenerar(prev=>e.target.checked?[...prev,a.id]:prev.filter(id=>id!==a.id))}/>Generar</label></div>:<>
   {i.situacion&&<p className="mt-2 text-sm font-semibold">Situación confirmada: {i.situacion}</p>}
   <textarea aria-label={'Informe de '+nombre(a)} rows={tipo==='condicion_final'?3:6} value={ediciones[i.id]??texto(i)} disabled={bloqueado||i.estado==='aprobada'} maxLength={limite(i.tipo)} onChange={e=>{setEdiciones(prev=>({...prev,[i.id]:e.target.value}));setAprobar(prev=>prev.filter(id=>id!==i.id))}} className="mt-3 w-full rounded-lg border border-slate-300 p-3 text-sm leading-6"/>
   <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500"><span>{i.proveedor_ia} · {i.modelo_ia}</span><span>{(ediciones[i.id]??texto(i)).length}/{limite(i.tipo)} caracteres</span></div>
   <div className="mt-3 flex flex-wrap items-center gap-2">{i.estado==='aprobada'?<button disabled={bloqueado} className={btn} onClick={()=>void guardar([i],'revisada',true)}>Reabrir revisión</button>:<><button className={btn} disabled={bloqueado} onClick={()=>void guardar([i],'revisada')}>Guardar revisión</button><button className={prim} disabled={bloqueado||!pendiente(i)} onClick={()=>void guardar([i],'aprobada')}>Aprobar</button>{pendiente(i)&&<label className="ml-auto flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={aprobar.includes(i.id)} disabled={bloqueado} onChange={e=>setAprobar(prev=>e.target.checked?[...prev,i.id]:prev.filter(id=>id!==i.id))}/>Revisado: incluir en aprobación</label>}</>}</div>
   </>}</article>)}</div>
  <div className="mt-4 grid gap-2 rounded-xl border border-violet-200 bg-white p-3 shadow-lg sm:sticky sm:bottom-2 sm:z-10 sm:flex sm:flex-wrap sm:items-center"><button className={prim} disabled={generacionBloqueada||!config||!tareas.length||tareas.length>120} onClick={()=>void ejecutar()}>Generar {tareas.length}</button><button className={prim} disabled={bloqueado||!revisadas.length} onClick={()=>void guardar(revisadas,'aprobada')}>Aprobar {revisadas.length} seleccionados</button>{ocupado&&accion==='generacion'&&<button className={btn} onClick={()=>{stop.current=true;setMensaje('Se detendrá al finalizar la solicitud actual.')}}>Detener lote</button>}{ocupado&&<span role="status" className="text-sm">Procesando… {resultados.length}</span>}</div>
  {resultados.length>0&&<div className="mt-4 rounded-xl border bg-white p-4"><h2 className="font-bold">Resultado del lote</h2>{resultados.map((r,i)=><p key={i} className="mt-2 text-xs">{r.alumno} · {r.estado} · {r.mensaje}</p>)}</div>}
  <p className="mt-4 text-xs text-slate-500">{avance?'Solo se imprime el informe de avance aprobado más reciente.':'Solo se imprime el informe aprobado más reciente de observaciones generales y la condición final aprobada.'} Los resultados de P1–P4 no se modifican. El docente conserva la responsabilidad de validar toda la información.</p></>}
 </div>
}
