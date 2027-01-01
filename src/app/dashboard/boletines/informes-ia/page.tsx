'use client'

import { useSyncExternalStore } from 'react'
import { cuentaDocente, consultarIA, suscribirIA } from '../../../../lib/eline-ia-simulacion'
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { admiteInformeAvance, admiteInformesPortada, PERIODOS_INFORMES, paramsDeAvance, paramsDeInformes, periodoDeInformes, periodoParaGuardarInforme, type PeriodoInforme as Periodo } from '../../../../lib/contexto-informes'
import { supabase } from '../../../../lib/supabase'
import { construir, esEstudianteRetirado, type Opciones } from '../modelo'
import { origenDocente, validarPortadasP4 } from '../origen-docente'
import { borradoresAnualesPortada } from './lote-portada'
import { anoEscolarCerrado } from '../../../../lib/ano-escolar'

type Tipo = 'observacion_general'|'condicion_final'|'informe_avance'
type Situacion = 'Promovido'|'Aplazado'|'Repitente'
type Estado = 'sugerida'|'revisada'|'aprobada'|'rechazada'
type Alumno = { id:string; numero_orden:number|null; nombre_completo:string|null; nombres:string|null; apellidos:string|null; estado:string|null; resultado_final:string|null }
type Seccion = { id:string; grado:string; nivel:string|null; identificador:string; ano_escolar:string; tanda:string|null }
type Informe = { id:string; estudiante_id:string; tipo:Tipo; periodo:Periodo; situacion:Situacion|null; estado:Estado; observacion_ia:string; observacion_final:string|null; actualizado_en:string; proveedor_ia:string|null; modelo_ia:string|null }
const CAMPOS='id,estudiante_id,tipo,periodo,situacion,estado,observacion_ia,observacion_final,actualizado_en,proveedor_ia,modelo_ia'
const nombre=(a:Alumno)=>a.nombre_completo||[a.nombres,a.apellidos].filter(Boolean).join(' ')||'Estudiante'
const texto=(i:Informe)=>i.observacion_final??i.observacion_ia??''
const pendiente=(i:Informe)=>i.estado==='sugerida'||i.estado==='revisada'
const fechaRD=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Santo_Domingo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
const comun='inline-flex min-h-11 items-center justify-center rounded-lg px-3 py-2 text-center text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700 disabled:opacity-50'
const btn=comun+' border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
const prim=comun+' bg-violet-700 text-white hover:bg-violet-800'
const campo='mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-normal text-slate-950 outline-none focus:ring-2 focus:ring-violet-500'
const limite=(t:Tipo)=>t==='condicion_final'?240:t==='informe_avance'?1100:1600

export default function InformesIA(){
 const [volverAnual,setVolverAnual]=useState(false)
 const [userId,setUserId]=useState('')
 const activa=useSyncExternalStore(suscribirIA,()=>{
   try{return !!userId && consultarIA(cuentaDocente(userId)).preferencias.activa}
   catch{return false}
 },()=>false)
 const [secciones,setSecciones]=useState<Seccion[]>([])
 const [seccionId,setSeccionId]=useState('')
 const [alumnos,setAlumnos]=useState<Alumno[]>([])
 const [informes,setInformes]=useState<Informe[]>([])
 const [avance,setAvance]=useState(false)
 const [tipo,setTipo]=useState<Tipo>('observacion_general')
 const [periodo,setPeriodo]=useState<Periodo>('P1')
 const [filtro,setFiltro]=useState('todos')
 const [buscar,setBuscar]=useState('')
 const [aprobar,setAprobar]=useState<string[]>([])
 const [borradoresLote,setBorradoresLote]=useState<Record<string,string>>({})
 const [ediciones,setEdiciones]=useState<Record<string,string>>({})
 const [cargando,setCargando]=useState(true)
 const [listo,setListo]=useState(false)
 const [cerrado,setCerrado]=useState(true)
 const [ocupado,setOcupado]=useState(false)
 const [error,setError]=useState('')
 const [mensaje,setMensaje]=useState('')
 const [revision,setRevision]=useState(0)
 const lock=useRef(false)
 const vivo=useRef(true)
 useEffect(()=>{vivo.current=true;return()=>{vivo.current=false}},[])
 useEffect(()=>{
  let vigente=true
  void(async()=>{try{
   const {data:{session}}=await supabase.auth.getSession()
   if(!session)throw Error('Inicia sesión.')
   const q=new URLSearchParams(window.location.search)
   setVolverAnual(q.get('modo_boletin')==='anual')
   if(!vigente)return
   const r=await supabase.from('secciones').select('id,grado,nivel,identificador,ano_escolar,tanda').eq('user_id',session.user.id).order('grado').order('identificador').order('ano_escolar',{ascending:false})
   if(r.error)throw Error('No se pudieron consultar las secciones.')
   if(!vigente)return
   const lista=(r.data||[]) as Seccion[]
   const solicitada=q.get('seccion_id'),recordada=localStorage.getItem('ultimaSeccionActiva')
   const elegida=lista.find(s=>s.id===solicitada) ?? lista.find(s=>s.id===recordada) ?? lista.find(s=>!anoEscolarCerrado(s.ano_escolar)) ?? lista[0]
   const modoAvance=admiteInformeAvance(elegida?.grado)
   setAvance(modoAvance);setTipo(modoAvance?'informe_avance':'observacion_general')
   setPeriodo(periodoDeInformes(q.get('periodo')))
   setUserId(session.user.id);setSecciones(lista);setSeccionId(elegida?.id??'')
   if(!elegida?.ano_escolar||elegida.nivel!=='Primaria'||!(modoAvance||admiteInformesPortada(elegida.grado)))setCargando(false)
  }catch(e){if(vigente){setError(e instanceof Error?e.message:'No se pudo iniciar.');setCargando(false)}}})()
  return()=>{vigente=false}
 },[])
 const seccion=secciones.find(s=>s.id===seccionId)
 const compatible=seccion?.nivel==='Primaria'&&(admiteInformeAvance(seccion.grado)||admiteInformesPortada(seccion.grado))
 useEffect(()=>{
  let vigente=true
  if(!userId||!seccionId||!compatible||!seccion?.ano_escolar)return
  void(async()=>{try{
   const [a,i,c]=await Promise.all([
    supabase.from('estudiantes').select('id,numero_orden,nombre_completo,nombres,apellidos,estado,resultado_final').eq('user_id',userId).eq('seccion_id',seccionId).order('numero_orden').range(0,999),
    supabase.from('boletin_informes').select(CAMPOS).eq('user_id',userId).eq('seccion_id',seccionId).eq('ano_escolar',seccion.ano_escolar).in('tipo',avance?['informe_avance']:['observacion_general','condicion_final']).range(0,999),
    supabase.rpc('eline_ano_escolar_cerrado',{ano:seccion.ano_escolar,fecha:fechaRD()}),
   ])
   if(!vigente)return
   if(a.error||i.error||c.error||typeof c.data!=='boolean')throw Error('No se pudieron verificar los registros o la configuración.')
   if((a.data||[]).length===1000||(i.data||[]).length===1000)throw Error('Consulta demasiado extensa. No se muestran datos incompletos.')
   setAlumnos((a.data||[]).filter(x=>String(x.estado||'').trim().toLowerCase()!=='retirado') as Alumno[])
   setInformes((i.data||[]) as Informe[]);setCerrado(c.data);setListo(true)
  }catch(e){if(vigente)setError(e instanceof Error?e.message:'Error de consulta.')}finally{if(vigente)setCargando(false)}})()
  return()=>{vigente=false}
 },[userId,seccionId,seccion?.ano_escolar,compatible,revision,avance])
 const actualizar=()=>{
  setListo(false);setCerrado(true);setAlumnos([]);setInformes([]);setError('')
  setCargando(true);setRevision(v=>v+1)
 }
 const actual=periodoParaGuardarInforme(tipo,periodo)
 const filas=useMemo(()=>alumnos.map(alumno=>({alumno,informe:informes.find(i=>i.estudiante_id===alumno.id&&i.tipo===tipo&&i.periodo===actual)})),[alumnos,informes,tipo,actual])
 const visibles=filas.filter(f=>(!buscar||nombre(f.alumno).toLowerCase().includes(buscar.toLowerCase())||String(f.alumno.numero_orden)===buscar.trim())&&(filtro==='todos'||(filtro==='sin'?!f.informe:filtro==='pendientes'?Boolean(f.informe&&pendiente(f.informe)):f.informe?.estado===filtro)))
 const cambios=Object.keys(ediciones).some(id=>id.startsWith('manual-') ? Boolean(ediciones[id].trim()) : informes.some(i=>i.id===id&&ediciones[id]!==texto(i)))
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
 const revisadas=visibles.flatMap(f=>f.informe&&pendiente(f.informe)&&aprobar.includes(f.informe.id)?[f.informe]:[])
 const cambiar=(fn:()=>void)=>{if(lock.current||(cambios&&!window.confirm('Hay cambios sin guardar. ¿Continuar y descartarlos?')))return;setEdiciones({});setBorradoresLote({});setAprobar([]);setMensaje('');fn()}
 const cambiarPeriodo=(p:Periodo)=>cambiar(()=>{
  setPeriodo(p)
  const parametros=avance?paramsDeAvance(seccionId,p):paramsDeInformes(seccionId,p)
  if(volverAnual)parametros.set('modo_boletin','anual')
  window.history.replaceState(null,'',window.location.pathname+'?'+parametros.toString()+window.location.hash)
 })
 const regreso=paramsDeInformes(seccionId,periodo)
 if(volverAnual)regreso.set('modo','anual')
 const volver='/dashboard/boletines?'+regreso.toString()
 const registrar=(i:Informe)=>setInformes(prev=>[...prev.filter(x=>x.id!==i.id),i])
 const verificarPortadas=(ids:string[])=>{
  if(actual==='P4'&&tipo!=='condicion_final'&&seccion)return validarPortadasP4(seccion,userId,informes,ids)
 }
 const prepararLote=async()=>{
  if (!activa) return
  if(lock.current||bloqueado||!seccion||actual!=='P4'||tipo==='condicion_final')return
  lock.current=true;setOcupado(true);setError('');setMensaje('')
  try{
   const opciones:Opciones={modo:'anual',periodo:'P4',fecha:'',incluir:[]}
   const [datos,guardados,cierre]=await Promise.all([
    origenDocente(seccion.id).cargar(opciones),
    supabase.from('boletin_informes').select(CAMPOS)
      .eq('user_id',userId).eq('seccion_id',seccion.id).eq('ano_escolar',seccion.ano_escolar).eq('tipo',tipo).range(0,999),
    supabase.rpc('eline_ano_escolar_cerrado',{ano:seccion.ano_escolar,fecha:fechaRD()}),
   ])
   if(!vivo.current)return
   if(datos.usuario!==userId||datos.seccion.id!==seccion.id||datos.seccion.grado!==seccion.grado||datos.seccion.ano_escolar!==seccion.ano_escolar)throw Error('Cambió la sesión o la sección. Actualiza.')
   if(guardados.error||(guardados.data||[]).length>=1000||cierre.error||typeof cierre.data!=='boolean')throw Error('No se pudieron verificar todos los informes ni el estado del año.')
   if(cierre.data){setCerrado(true);throw Error('El año está cerrado. No se generaron borradores.')}
   const activos=datos.estudiantes.filter(e=>!esEstudianteRetirado(e))
   const ids=new Set(alumnos.map(a=>a.id))
   if(activos.length!==ids.size||activos.some(e=>!ids.has(e.id)))throw Error('Cambió la lista de estudiantes. Pulsa Actualizar y vuelve a intentar.')
   const editando=new Set(alumnos.filter(a=>ediciones['manual-'+a.id]?.trim()||borradoresLote['manual-'+a.id]).map(a=>a.id))
   const fuente=activos.map(e=>({id:e.id,filas:construir(datos,opciones,e).filasBoletin}))
   const vigentes=(guardados.data||[]) as Informe[]
   const previos=informes.filter(i=>i.tipo===tipo&&i.periodo==='P4')
   if(previos.some(i=>!vigentes.some(v=>v.id===i.id&&v.actualizado_en===i.actualizado_en))||
      vigentes.some(i=>i.periodo==='P4'&&editando.has(i.estudiante_id)))throw Error('Cambió una portada. Conserva tus cambios y actualiza la lista.')
   setInformes(prev=>[...prev.filter(i=>i.tipo!==tipo),...vigentes])
   const lote=borradoresAnualesPortada(fuente,vigentes,tipo,editando)
   setEdiciones(prev=>({...prev,...lote.borradores}))
   setBorradoresLote(prev=>({...prev,...lote.borradores}))
   setFiltro('todos');setBuscar('');setAprobar([])
   setMensaje(Object.keys(lote.borradores).length+' borrador(es) preparado(s) sin guardar. '+lote.incompletos+' con notas incompletas; '+lote.omitidos+' con texto existente o en edición. Sin consumo de créditos.')
  }catch(e){if(vivo.current)setError(e instanceof Error?e.message:'No se pudo preparar el lote.')}
  finally{lock.current=false;if(vivo.current)setOcupado(false)}
 }
 const crearManual=async(alumno:Alumno,estado:'revisada'|'aprobada')=>{
  if(lock.current||bloqueado||!seccion||tipo==='condicion_final')return
  const id='manual-'+alumno.id
  const contenido=(ediciones[id]||'').trim()
  if(!contenido||contenido.length>limite(tipo))return
  if(borradoresLote[id]===contenido){setError('Personaliza este borrador antes de guardarlo o aprobarlo.');return}
  if(estado==='aprobada'&&!window.confirm('¿Confirmas que revisaste este informe y autorizas imprimirlo?'))return
  lock.current=true;setOcupado(true);setError('');setMensaje('')
  try{
   const {data:{session}}=await supabase.auth.getSession()
   if(!session||session.user.id!==userId)throw Error('Sesión vencida.')
   await verificarPortadas([alumno.id])
   if(!vivo.current)return
   const ahora=new Date().toISOString()
   const r=await supabase.from('boletin_informes').insert({
    estudiante_id:alumno.id,seccion_id:seccion.id,user_id:userId,ano_escolar:seccion.ano_escolar,tipo,periodo:actual,
    observacion_ia:contenido,observacion_final:contenido,estado,
    aprobado_en:estado==='aprobada'?ahora:null,aprobado_por:estado==='aprobada'?userId:null,actualizado_en:ahora,
   }).select(CAMPOS).maybeSingle()
   if(r.error||!r.data)throw Error('No se guardó el informe. Actualiza para verificar si se creó en otra sesión.')
   if(vivo.current){
    registrar(r.data as Informe)
    setBorradoresLote(prev=>{const nuevo={...prev};delete nuevo[id];return nuevo})
    setEdiciones(prev=>{const nuevo={...prev};delete nuevo[id];return nuevo})
    setMensaje(estado==='aprobada'?'Informe aprobado.':'Revisión guardada.')
   }
  }catch(e){if(vivo.current)setError(e instanceof Error?e.message:'No se pudo guardar.')}
  finally{lock.current=false;if(vivo.current)setOcupado(false)}
 }
 const guardar=async(items:Informe[],estado:'revisada'|'aprobada',reabrir=false)=>{
  if(lock.current||bloqueado||!seccion||!items.length)return
  if(items.some(i=>!(ediciones[i.id]??texto(i)).trim()||(ediciones[i.id]??texto(i)).trim().length>limite(i.tipo))){setError('Revisa los límites de longitud; no se admiten textos vacíos.');return}
  if(estado==='aprobada'&&(items.some(i=>!pendiente(i))||!window.confirm('Confirmas que revisaste '+items.length+' informe(s) y autorizas imprimirlos. ¿Aprobar?')))return
  if(reabrir&&!window.confirm('¿Reabrir este informe? Dejará de imprimirse hasta una nueva aprobación.'))return
  lock.current=true;setOcupado(true);setError('');setMensaje('')
  let ok=0;const fallos:string[]=[]
  try{
   const {data:{session}}=await supabase.auth.getSession()
   if(!session||session.user.id!==userId)throw Error('Sesión vencida.')
   await verificarPortadas(items.map(i=>i.estudiante_id))
   for(const i of items){
    if(!vivo.current)break
    const ahora=new Date().toISOString(),contenido=(ediciones[i.id]??texto(i)).trim()
    const r=await supabase.from('boletin_informes').update({observacion_final:contenido,estado,aprobado_en:estado==='aprobada'?ahora:null,aprobado_por:estado==='aprobada'?userId:null,actualizado_en:ahora}).eq('id',i.id).eq('user_id',userId).eq('seccion_id',seccion.id).eq('ano_escolar',seccion.ano_escolar).eq('tipo',i.tipo).eq('periodo',i.periodo).eq('estado',i.estado).eq('actualizado_en',i.actualizado_en).select(CAMPOS).maybeSingle()
    if(r.error||!r.data){fallos.push(nombre(alumnos.find(a=>a.id===i.estudiante_id)||{id:'',numero_orden:null,nombre_completo:'Estudiante',nombres:null,apellidos:null,estado:null,resultado_final:null}));continue}
    registrar(r.data as Informe);ok++;setEdiciones(prev=>{const next={...prev};delete next[i.id];return next});setAprobar(prev=>prev.filter(id=>id!==i.id))
   }
   setMensaje(ok+' informe(s) guardado(s) como '+estado+'. Sin consumo de créditos.')
   if(fallos.length)setError('No se guardaron: '+fallos.join(', ')+'. Actualiza para verificar cambios simultáneos.')
  }catch(e){setError(e instanceof Error?e.message:'Error al guardar.')}finally{lock.current=false;if(vivo.current){setOcupado(false)}}
 }
 const eliminar=async(i:Informe,a:Alumno)=>{
  if(lock.current||bloqueado||!seccion||i.tipo==='condicion_final'||i.tipo!==tipo||i.periodo!==actual||i.estudiante_id!==a.id)return
  const etiqueta=i.tipo==='informe_avance'?'informe de avance':'observación general'
  const anterior=informes.some(x=>x.estudiante_id===a.id&&x.tipo===i.tipo&&x.periodo<i.periodo&&x.estado==='aprobada')
  if(!window.confirm(`¿Eliminar definitivamente el texto de ${etiqueta} de ${nombre(a)} para ${i.periodo}? No afecta calificaciones, otros períodos ni la condición final.`+
    (anterior?' El texto anterior se conserva y no sustituye la portada de P4.':'')))return
  lock.current=true;setOcupado(true);setError('');setMensaje('')
  try{
   const {data:{session}}=await supabase.auth.getSession()
   if(!session||session.user.id!==userId)throw Error('Sesión vencida.')
   const consulta=supabase.from('boletin_informes').delete().match({
    id:i.id,estudiante_id:a.id,user_id:userId,seccion_id:seccion.id,ano_escolar:seccion.ano_escolar,
    tipo:i.tipo,periodo:i.periodo,estado:i.estado,
   })
   const version=i.actualizado_en===null?consulta.is('actualizado_en',null):consulta.eq('actualizado_en',i.actualizado_en)
   const r=await version.select('id').maybeSingle()
   if(r.error?.code==='42501')throw Error('La eliminación de textos de portada no está habilitada.')
   if(r.error||r.data?.id!==i.id)throw Error('No se pudo confirmar la eliminación. Actualiza antes de reintentar.')
   if(vivo.current){
    setInformes(prev=>prev.filter(x=>x.id!==i.id))
    setEdiciones(prev=>{const next={...prev};delete next[i.id];return next})
    setAprobar(prev=>prev.filter(id=>id!==i.id))
    setMensaje('Texto de portada eliminado · '+i.periodo+'.')
   }
  }catch(e){if(vivo.current)setError(e instanceof Error?e.message:'No se pudo eliminar.')}
  finally{lock.current=false;if(vivo.current)setOcupado(false)}
 }
 return <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 md:px-8">
  <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
   <div className="min-w-0">
    <p className="text-sm font-semibold text-violet-800">Boletines · ELINE IA</p>
    <h1 className="text-2xl font-bold tracking-tight text-slate-950">{avance?'Información sobre el nivel de avance':compatible?'Informes de portada · 3.º a 6.º':'Informe de portada'}</h1>
    <p className="mt-1 text-sm text-slate-600">{avance?'Escribe, revisa y aprueba el texto de la primera hoja del boletín de 1.º y 2.º: avances en los aprendizajes y apoyos necesarios.':'Escribe observaciones generales y revisa los informes de condición final existentes.'}</p>
   </div>
   <Link href={volver} aria-disabled={ocupado}
    onClick={e=>{if(lock.current||(cambios&&!window.confirm('Hay cambios sin guardar. ¿Salir y descartarlos?')))e.preventDefault()}}
    className={btn}>Volver a Boletines</Link>
  </header>
  <section aria-labelledby="contexto-informe" className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
   <div className="flex flex-wrap items-center justify-between gap-2">
    <h2 id="contexto-informe" className="text-lg font-semibold text-slate-950">Período del informe</h2>
    <button type="button" className={btn} disabled={ocupado||cargando||!compatible||!seccion?.ano_escolar} onClick={()=>cambiar(actualizar)}>Actualizar</button>
   </div>
   {!cargando&&!error&&!seccionId&&<p className="mt-3 text-sm text-slate-600">Elige una sección de Primaria en la barra superior.</p>}
   {!cargando&&seccionId&&!compatible&&<p className="mt-3 text-sm text-slate-600">Los informes de portada están disponibles para Primaria de 1.º a 6.º. Cambia la sección en la barra superior.</p>}
   {!cargando&&compatible&&!seccion?.ano_escolar&&<p className="mt-3 text-sm text-slate-600">Esta sección no tiene un año escolar registrado.</p>}
   {!avance&&<div className="mt-4 grid gap-2 sm:w-fit sm:grid-cols-2" role="group" aria-label="Tipo de informe">
    {(['observacion_general','condicion_final'] as Tipo[]).map(t=>
     <button type="button" key={t} disabled={ocupado} aria-pressed={tipo===t}
      onClick={()=>{if(tipo!==t)cambiar(()=>{setTipo(t);setFiltro('todos')})}}
      className={tipo===t?prim:btn}>{t==='observacion_general'?'Observaciones generales':'Condición final'}</button>)}
   </div>}
   {tipo!=='condicion_final'?
    <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Período de trabajo">
     {PERIODOS_INFORMES.map(p=><button type="button" key={p} disabled={ocupado} aria-pressed={periodo===p}
      onClick={()=>{if(periodo!==p)cambiarPeriodo(p)}} className={periodo===p?prim:btn}>{p}</button>)}
     <span className="basis-full text-xs text-slate-600 sm:ml-1 sm:basis-auto">Acumulativo desde P1 hasta {periodo}</span>
    </div>:
    <div className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
     <p><strong>Condición final: P4.</strong> El docente debe confirmar la situación académica. La IA no determina promoción, aplazamiento ni repitencia. Se requieren los cuatro períodos completos.</p>
     <p className="mt-1">Al volver a Boletines se conserva tu período de trabajo: {periodo}.</p>
    </div>}
   <div id="lote-portada" className="scroll-mt-28">
    {activa&&listo&&tipo!=='condicion_final'&&actual==='P4'&&<div className="mt-4 rounded-lg border border-violet-200 bg-violet-50 p-3">
     <h3 className="font-semibold text-violet-950">Borradores de portada por lote</h3>
     <p className="mt-1 text-sm text-slate-700">Usa las notas de P1 a P4 de toda la sección. Omite los estudiantes con notas incompletas o con un informe existente para el cierre. Las portadas anteriores se conservan y no sustituyen P4. Personaliza y revisa cada borrador antes de guardarlo.</p>
     <button type="button" className={prim+' mt-3'} disabled={bloqueado||!alumnos.length} onClick={()=>void prepararLote()}>Generar borradores de portada por lote</button>
    </div>}
   </div>
   {listo&&<><div className="mt-4 grid grid-cols-3 gap-2">{[['Pendientes',filas.filter(f=>f.informe&&pendiente(f.informe)).length],['Aprobados',filas.filter(f=>f.informe?.estado==='aprobada').length],['Sin generar',filas.filter(f=>!f.informe).length]].map(([t,n])=><div key={t} className="rounded-lg border border-slate-200 p-3"><p className="text-xs text-slate-500">{t}</p><p className="text-xl font-bold">{n}</p></div>)}</div>{cerrado&&<p className="mt-2 text-sm text-amber-700">Año cerrado: solo lectura.</p>}<p className="mt-2 text-xs text-slate-500">La IA real de portada está en pausa. Los borradores de P4, la edición y la aprobación no utilizan créditos.</p></>}
  </section>
  {cargando&&<p role="status" className="mt-3 text-sm">Consultando datos…</p>}
  {error&&<p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
  {mensaje&&<p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{mensaje}</p>}
  {listo&&<><div className="mt-4 grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"><label className="min-w-0 text-sm font-semibold">Estado<select value={filtro} disabled={ocupado} onChange={e=>{setFiltro(e.target.value);setAprobar([])}} className={campo}><option value="todos">Todos</option><option value="sin">Sin generar</option><option value="pendientes">Pendientes de aprobación</option><option value="aprobada">Aprobados</option><option value="rechazada">Rechazados</option></select></label><label className="min-w-0 text-sm font-semibold">Buscar<input type="search" value={buscar} disabled={ocupado} onChange={e=>{setBuscar(e.target.value);setAprobar([])}} className={campo} placeholder="Nombre o número"/></label></div>
  <div className="mt-4 space-y-3">{visibles.map(({alumno:a,informe:i})=><article key={a.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between gap-3"><h2 className="min-w-0 break-words font-bold">{a.numero_orden}. {nombre(a)}</h2><span className="shrink-0 text-xs font-semibold text-slate-600">{i?.estado||(borradoresLote['manual-'+a.id]?'Borrador sin guardar':'Sin generar')}</span></div>
   {actual==='P4'&&tipo!=='condicion_final'&&informes.filter(x=>x.estudiante_id===a.id&&x.tipo===tipo&&x.periodo!=='P4').map(x=>
    <details className="mt-2 text-sm text-slate-700" key={x.id}><summary>Portada anterior de {x.periodo} · {x.estado} · no sustituye P4</summary><p>{texto(x)}</p></details>)}
   {!i ? tipo==='condicion_final' ? <p className="mt-2 text-sm text-slate-600">Sin texto de condición final registrado. No se genera una decisión académica con la simulación.</p> : <>
    {borradoresLote['manual-'+a.id]&&<p className="mt-2 text-xs font-semibold text-violet-800">Borrador sin guardar. Añade o ajusta una recomendación según tus evidencias de aula.</p>}
    <textarea aria-label={'Informe de '+nombre(a)} rows={5} value={ediciones['manual-'+a.id]??''} disabled={bloqueado} maxLength={limite(tipo)}
      placeholder="Escribe aquí el informe del docente." className="mt-3 w-full rounded-lg border border-slate-300 p-3 text-sm leading-6"
      onChange={e=>setEdiciones(prev=>({...prev,['manual-'+a.id]:e.target.value}))}/>
    <div className="mt-3 flex flex-wrap gap-2">
     <button type="button" className={btn} disabled={bloqueado||!ediciones['manual-'+a.id]?.trim()||borradoresLote['manual-'+a.id]===ediciones['manual-'+a.id]?.trim()} onClick={()=>void crearManual(a,'revisada')}>Guardar revisión</button>
     <button type="button" className={prim} disabled={bloqueado||!ediciones['manual-'+a.id]?.trim()||borradoresLote['manual-'+a.id]===ediciones['manual-'+a.id]?.trim()} onClick={()=>void crearManual(a,'aprobada')}>Aprobar</button>
    </div>
   </> : <>
   {i.situacion&&<p className="mt-2 text-sm font-semibold">Situación confirmada: {i.situacion}</p>}
   <textarea aria-label={'Informe de '+nombre(a)} rows={tipo==='condicion_final'?3:6} value={ediciones[i.id]??texto(i)} disabled={bloqueado||i.estado==='aprobada'} maxLength={limite(i.tipo)} onChange={e=>{setEdiciones(prev=>({...prev,[i.id]:e.target.value}));setAprobar(prev=>prev.filter(id=>id!==i.id))}} className="mt-3 w-full rounded-lg border border-slate-300 p-3 text-sm leading-6"/>
   <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500"><span>{(ediciones[i.id]??texto(i)).length}/{limite(i.tipo)} caracteres</span></div>
   <div className="mt-3 flex flex-wrap items-center gap-2">{i.tipo!=='condicion_final'&&<button type="button" disabled={bloqueado} className={btn+' text-rose-700'} onClick={()=>void eliminar(i,a)}>{i.tipo==='informe_avance'?'Eliminar informe de avance':'Eliminar observación de portada'}</button>}{i.estado==='aprobada'?<button disabled={bloqueado} className={btn} onClick={()=>void guardar([i],'revisada',true)}>Reabrir revisión</button>:<><button className={btn} disabled={bloqueado} onClick={()=>void guardar([i],'revisada')}>Guardar revisión</button><button className={prim} disabled={bloqueado||!pendiente(i)} onClick={()=>void guardar([i],'aprobada')}>Aprobar</button>{pendiente(i)&&<label className="ml-auto flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={aprobar.includes(i.id)} disabled={bloqueado} onChange={e=>setAprobar(prev=>e.target.checked?[...prev,i.id]:prev.filter(id=>id!==i.id))}/>Revisado: incluir en aprobación</label>}</>}</div>
   </>}</article>)}</div>
  <div className="mt-4 grid gap-2 rounded-xl border border-violet-200 bg-white p-3 shadow-lg sm:sticky sm:bottom-2 sm:z-10 sm:flex sm:flex-wrap sm:items-center"><button className={prim} disabled={bloqueado||!revisadas.length} onClick={()=>void guardar(revisadas,'aprobada')}>Aprobar {revisadas.length} seleccionados</button>{ocupado&&<span role="status" className="text-sm">Guardando…</span>}</div>
  <p className="mt-4 text-xs text-slate-500">{avance?'El cierre exige el informe de avance aprobado de P4.':'El cierre exige la observación general aprobada de P4. La condición final no la sustituye.'} Los resultados de P1–P4 no se modifican. El docente conserva la responsabilidad de validar toda la información.</p></>}
 </div>
}
