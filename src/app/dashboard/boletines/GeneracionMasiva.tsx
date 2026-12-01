'use client'

import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../../lib/supabase'

type Periodo = 'P1' | 'P2' | 'P3' | 'P4'
type Alumno = { id: string; seccion_id?: string | null; numero_orden?: number | null; nombre_completo?: string | null; nombres?: string | null; apellidos?: string | null }
type Seccion = { id: string; grado: string; identificador: string; ano_escolar: string; tanda?: string | null }
type Trabajo = { estudiante_id: string; periodo: Periodo; nombre: string }
type Proveedor = 'openai' | 'gemini' | 'anthropic'
type Config = { proveedor: Proveedor; modelo: string }
type Plan = { seccion: Seccion; trabajos: Trabajo[]; existentes: number; config: Config; mediaTokens: number | null; mediaCosto: number | null; muestra: number }
type Resultado = Trabajo & { estado: 'guardada' | 'omitida' | 'error'; mensaje: string; referencia?: string }
type Medicion = { referencia: string; estado: string; guardado: string; entrada_tokens: number | null; salida_tokens: number | null; total_tokens: number | null; costo_estimado_usd: number | null }
const PERIODOS: Periodo[] = ['P1','P2','P3','P4']
const MODELOS: Record<Proveedor,string> = {openai:'gpt-6-luna',gemini:'gemini-3.8-flash',anthropic:'claude-haiku-5-5'}
const MAXIMO = 160
const clave = (id: string,p: string) => id + '|' + p
const nombre = (e: Alumno) => e.nombre_completo || [e.nombres,e.apellidos].filter(Boolean).join(' ') || 'Estudiante'
const dinero = (v: number | null) => v === null ? 'Sin estimar' : 'USD ' + v.toFixed(8)
const rd = (v: number) => v.toLocaleString('es-DO',{maximumFractionDigits:2})

export default function GeneracionMasiva({ estudiantes, userId, ocupado, onOcupado, onFin }: { estudiantes: Alumno[]; userId: string | null; ocupado: boolean; onOcupado: (v: boolean) => void; onFin: () => void }) {
  const [secciones,setSecciones] = useState<Seccion[]>([])
  const [seccionId,setSeccionId] = useState('')
  const [seleccion,setSeleccion] = useState<string[]>([])
  const [periodos,setPeriodos] = useState<Periodo[]>(['P1'])
  const [plan,setPlan] = useState<Plan | null>(null)
  const [preparando,setPreparando] = useState(false)
  const [ejecutando,setEjecutando] = useState(false)
  const [cancelando,setCancelando] = useState(false)
  const [mensaje,setMensaje] = useState('')
  const [resultados,setResultados] = useState<Resultado[]>([])
  const [mediciones,setMediciones] = useState<Medicion[]>([])
  const [medicionIncompleta,setMedicionIncompleta] = useState(false)
  const [totalLote,setTotalLote] = useState(0)
  const [actual,setActual] = useState('')
  const detener = useRef(false)
  const ocupadoRef = useRef(false)
  const vivo = useRef(true)
  useEffect(() => { vivo.current=true; return () => { vivo.current=false; detener.current=true } },[])
  const idsSecciones = [...new Set(estudiantes.map(e=>e.seccion_id).filter((v):v is string=>Boolean(v)))].sort().join(',')
  useEffect(() => {
    let vigente=true
    async function cargar() {
      if(!userId || !idsSecciones) {setSecciones([]);setSeccionId('');return}
      const r=await supabase.from('secciones').select('id,grado,identificador,ano_escolar,tanda').eq('user_id',userId).eq('nivel','Primaria').in('id',idsSecciones.split(',')).order('grado')
      if(!vigente)return
      if(r.error){setMensaje('No se pudieron cargar las secciones.');return}
      const lista=(r.data||[]) as Seccion[]
      setSecciones(lista)
      setSeccionId(prev=>lista.some(s=>s.id===prev)?prev:lista.length===1?lista[0].id:'')
    }
    void cargar()
    return ()=>{vigente=false}
  },[userId,idsSecciones])
  const candidatos=estudiantes.filter(e=>e.seccion_id===seccionId)
  const claveCandidatos=candidatos.map(e=>e.id).join(',')
  useEffect(()=>{
    setSeleccion(claveCandidatos?claveCandidatos.split(','):[])
    setPlan(null)
    setMensaje('')
    setResultados([])
    setMediciones([])
    setMedicionIncompleta(false)
    setTotalLote(0)
  },[seccionId,claveCandidatos])
  const bloqueado=ocupado||preparando||ejecutando
  const cambiarSeleccion=(ids:string[])=>{setSeleccion(ids);setPlan(null)}
  const cambiarPeriodos=(p:Periodo)=>{setPeriodos(prev=>prev.includes(p)?prev.filter(x=>x!==p):PERIODOS.filter(x=>x===p||prev.includes(x)));setPlan(null)}

  async function preparar() {
    if(bloqueado||ocupadoRef.current||!userId||!seccionId||!seleccion.length||!periodos.length)return
    ocupadoRef.current=true;setPreparando(true);onOcupado(true);setPlan(null);setMensaje('');setResultados([]);setMediciones([]);setMedicionIncompleta(false);setTotalLote(0)
    try {
      const s=secciones.find(s=>s.id===seccionId)
      if(!s?.ano_escolar)throw new Error('Selecciona una sección válida.')
      const alumnos=candidatos.filter(e=>seleccion.includes(e.id))
      if(alumnos.length*periodos.length>MAXIMO)throw new Error('Selecciona como máximo '+MAXIMO+' combinaciones por lote.')
      const {data:{session}}=await supabase.auth.getSession()
      if(!session||session.user.id!==userId)throw new Error('La sesión venció.')
      const [previas,configs]=await Promise.all([
        supabase.from('boletin_observaciones').select('estudiante_id,periodo,estado').eq('user_id',userId).eq('seccion_id',s.id).eq('ano_escolar',s.ano_escolar).in('estudiante_id',alumnos.map(e=>e.id)).in('periodo',periodos),
        supabase.from('ia_configuraciones').select('proveedor,modelo,predeterminado').eq('user_id',userId).eq('activo',true).order('predeterminado',{ascending:false}).limit(1),
      ])
      if(previas.error||configs.error)throw new Error('No se pudo verificar el lote.')
      const configRaw=configs.data?.[0]
      if(!configRaw||!Object.hasOwn(MODELOS,configRaw.proveedor))throw new Error('Conecta un proveedor de IA primero.')
      const proveedor=configRaw.proveedor as Proveedor
      const config:Config={proveedor,modelo:configRaw.modelo?.trim()||MODELOS[proveedor]}
      const anteriores=new Set((previas.data||[]).map(x=>clave(x.estudiante_id,x.periodo)))
      const trabajos=PERIODOS.filter(p=>periodos.includes(p)).flatMap(p=>alumnos.filter(e=>!anteriores.has(clave(e.id,p))).map(e=>({estudiante_id:e.id,periodo:p,nombre:nombre(e)})))
      const historial=await supabase.from('ia_consumo').select('total_tokens,costo_estimado_usd').eq('user_id',userId).eq('proveedor',proveedor).eq('modelo',config.modelo).eq('guardado','guardado').not('total_tokens','is',null).order('creado_en',{ascending:false}).limit(100)
      const muestra=historial.error?[]:historial.data||[]
      const costos=muestra.filter(x=>x.costo_estimado_usd!==null)
      if(vivo.current)setPlan({seccion:s,trabajos,existentes:alumnos.length*periodos.length-trabajos.length,config,muestra:muestra.length,mediaTokens:muestra.length?muestra.reduce((n,x)=>n+Number(x.total_tokens),0)/muestra.length:null,mediaCosto:costos.length?costos.reduce((n,x)=>n+Number(x.costo_estimado_usd),0)/costos.length:null})
    } catch(e){if(vivo.current)setMensaje(e instanceof Error?e.message:'No fue posible preparar el lote.')}
    finally{ocupadoRef.current=false;if(vivo.current){setPreparando(false);onOcupado(false)}}
  }

  async function ejecutar() {
    if(!plan||!plan.trabajos.length||bloqueado||ocupadoRef.current||!userId)return
    const lote=plan
    ocupadoRef.current=true;detener.current=false;setCancelando(false);setEjecutando(true);onOcupado(true);setResultados([]);setMediciones([]);setMedicionIncompleta(false);setTotalLote(lote.trabajos.length);setMensaje('')
    const lista:Resultado[]=[]
    let motivo=''
    let auditoriaIncompleta=false
    try{
      for(const tarea of lote.trabajos){
        if(detener.current||!vivo.current){motivo='Lote detenido. Las solicitudes ya guardadas se conservan.';break}
        setActual(tarea.nombre+' · '+tarea.periodo)
        const {data:{session}}=await supabase.auth.getSession()
        if(!session||session.user.id!==userId){motivo='Sesión vencida. Inicia sesión y prepara de nuevo el lote.';break}
        let r:Resultado
        try{
          const respuesta=await fetch('/api/ia/boletin-observacion',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({estudiante_id:tarea.estudiante_id,periodo:tarea.periodo,seccion_id:lote.seccion.id,ano_escolar:lote.seccion.ano_escolar,solo_pendiente:true,proveedor:lote.config.proveedor,modelo:lote.config.modelo}),cache:'no-store'})
          const data=await respuesta.json().catch(()=>null)
          const referencia=typeof data?.referencia==='string'?data.referencia:typeof data?.diagnostico?.referencia==='string'?data.diagnostico.referencia:undefined
          if(respuesta.ok&&data?.ok===true){
            r={...tarea,estado:'guardada',mensaje:'Sugerencia guardada. Pendiente de aprobación.',referencia}
            if(data.consumo_registrado!==true||!referencia){auditoriaIncompleta=true;motivo='El contador requiere revisión. Se detuvo el lote para evitar consumo sin medir.'}
          }else if(['OBSERVACION_EXISTENTE','EVIDENCIA_INSUFICIENTE','EN_CURSO'].includes(data?.codigo)){
            r={...tarea,estado:'omitida',mensaje:data?.error||'No elegible para generación.',referencia}
          }else{
            r={...tarea,estado:'error',mensaje:data?.error||'No fue posible generar.',referencia}
            if(!referencia)auditoriaIncompleta=true
            motivo='Lote detenido ante un error. Revisa el proveedor y el detalle antes de continuar.'
          }
        }catch{
          r={...tarea,estado:'error',mensaje:'No se pudo confirmar el resultado. Consulta el historial antes de volver a generar.'}
          auditoriaIncompleta=true;motivo='Lote detenido por un error de conexión.'
        }
        lista.push(r)
        if(vivo.current)setResultados([...lista])
        if(motivo)break
      }
      const referencias=[...new Set(lista.map(r=>r.referencia).filter((v):v is string=>Boolean(v)))]
      if(referencias.length){
        const {data,error}=await supabase.from('ia_consumo').select('referencia,estado,guardado,entrada_tokens,salida_tokens,total_tokens,costo_estimado_usd').eq('user_id',userId).in('referencia',referencias)
        if(error)auditoriaIncompleta=true
        else{
          const m=(data||[]) as Medicion[]
          if(vivo.current)setMediciones(m)
          if(referencias.some(ref=>!m.some(row=>row.referencia===ref)))auditoriaIncompleta=true
        }
      }
    }catch(e){motivo=e instanceof Error?e.message:'No fue posible completar el lote.';auditoriaIncompleta=true}
    finally{
      ocupadoRef.current=false
      if(vivo.current){
        setMedicionIncompleta(auditoriaIncompleta)
        setActual('');setEjecutando(false);setCancelando(false);setPlan(null);onOcupado(false);onFin()
        setMensaje(motivo||'Lote finalizado. Revisa y aprueba cada sugerencia en el boletín individual.')
      }
    }
  }
  const guardadas=resultados.filter(r=>r.estado==='guardada').length
  const omitidas=resultados.filter(r=>r.estado==='omitida').length
  const errores=resultados.filter(r=>r.estado==='error').length
  const medidas=mediciones.filter(m=>m.total_tokens!==null)
  const exitosas=medidas.filter(m=>m.estado==='respondido'&&m.guardado==='guardado')
  const costos=mediciones.filter(m=>m.costo_estimado_usd!==null)
  const costoTotal=costos.reduce((n,m)=>n+Number(m.costo_estimado_usd),0)
  const totalTokens=medidas.reduce((n,m)=>n+Number(m.total_tokens),0)
  if(!estudiantes.length)return null
  return <section className="mt-4 rounded-xl border border-violet-200 bg-white p-4 shadow-sm print:hidden">
    <h2 className="text-lg font-black text-slate-800">Generación masiva de observaciones P1–P4</h2>
    <p className="mt-1 text-sm text-slate-600">Genera únicamente observaciones pendientes de una sección. Las existentes se conservan, incluso si no están aprobadas. Cada sugerencia requiere revisión individual.</p>
    <label className="mt-4 block text-sm font-semibold">Sección
      <select value={seccionId} disabled={bloqueado} onChange={e=>setSeccionId(e.target.value)} className="mt-1 block w-full rounded-md border border-slate-300 bg-white p-2">
        <option value="">Selecciona una sección de primaria</option>{secciones.map(s=><option key={s.id} value={s.id}>{s.grado} · {s.identificador} · {s.ano_escolar}{s.tanda?' · '+s.tanda:''}</option>)}
      </select>
    </label>
    <div className="mt-4 flex flex-wrap items-center gap-4"><span className="text-sm font-bold">Períodos</span>{PERIODOS.map(p=><label key={p} className="flex items-center gap-1.5 text-sm"><input type="checkbox" checked={periodos.includes(p)} disabled={bloqueado} onChange={()=>cambiarPeriodos(p)}/>{p}</label>)}</div>
    {candidatos.length>0&&<div className="mt-4"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-bold">Estudiantes ({seleccion.length}/{candidatos.length})</p><div className="flex gap-3 text-sm"><button type="button" disabled={bloqueado} onClick={()=>cambiarSeleccion(candidatos.map(e=>e.id))} className="text-violet-700 underline">Todos</button><button type="button" disabled={bloqueado} onClick={()=>cambiarSeleccion([])} className="text-slate-600 underline">Ninguno</button></div></div>
      <div className="mt-2 grid max-h-48 gap-2 overflow-y-auto rounded-md border border-slate-200 p-3 sm:grid-cols-2">{candidatos.map(e=><label key={e.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={seleccion.includes(e.id)} disabled={bloqueado} onChange={ev=>cambiarSeleccion(ev.target.checked?[...seleccion,e.id]:seleccion.filter(id=>id!==e.id))}/>{e.numero_orden??''} {nombre(e)}</label>)}</div></div>}
    <div className="mt-4 flex flex-wrap gap-2">
      <button type="button" onClick={preparar} disabled={bloqueado||!seleccion.length||!periodos.length} className="rounded-md border border-violet-600 px-4 py-2 text-sm font-bold text-violet-700 disabled:opacity-50">{preparando?'Verificando…':'Preparar lote'}</button>
      {ejecutando&&<button type="button" disabled={cancelando} onClick={()=>{detener.current=true;setCancelando(true)}} className="rounded-md border border-rose-300 px-4 py-2 text-sm font-bold text-rose-700 disabled:opacity-50">{cancelando?'Deteniendo…':'Detener después de la solicitud actual'}</button>}
    </div>
    {plan&&!ejecutando&&<div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
      <p><strong>{plan.config.proveedor} · {plan.config.modelo}</strong></p>
      <p className="mt-1">{plan.trabajos.length} pendientes de verificar evidencia · {plan.existentes} existentes excluidas.</p>
      <p>Estimación: {plan.mediaTokens===null?'Sin muestra':rd(plan.mediaTokens*plan.trabajos.length)+' tokens'} · {dinero(plan.mediaCosto===null?null:plan.mediaCosto*plan.trabajos.length)} ({plan.muestra} mediciones históricas del modelo).</p>
      <p className="mt-2 text-xs text-slate-600">La cifra no garantiza el costo final. Se verifican las notas y el año escolar antes de solicitar IA; los reintentos pueden consumir créditos adicionales. Mantén abierta esta página.</p>
      <button type="button" disabled={bloqueado||!plan.trabajos.length} onClick={ejecutar} className="mt-3 rounded-md bg-violet-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Confirmar y generar {plan.trabajos.length} observaciones</button>
    </div>}
    {(ejecutando||totalLote>0)&&<div className="mt-4" aria-live="polite">
      <p className="text-sm font-semibold">{resultados.length}/{totalLote} procesadas · {guardadas} guardadas · {omitidas} omitidas · {errores} errores</p>
      <progress className="mt-2 h-3 w-full accent-violet-600" max={totalLote||1} value={resultados.length}/>
      {actual&&<p className="text-xs text-slate-600">Procesando: {actual}</p>}
      {!ejecutando&&<div className="mt-3 grid gap-2 rounded-md border border-slate-200 p-3 text-sm sm:grid-cols-2">
        <div>Tokens medidos: <strong>{medidas.length?rd(totalTokens):'—'}</strong></div><div>Costo estimado registrado: <strong>{dinero(costos.length?costoTotal:null)}</strong></div>
        <div>Promedio por observación guardada: <strong>{exitosas.length?rd(exitosas.reduce((n,m)=>n+Number(m.total_tokens),0)/exitosas.length)+' tokens':'—'}</strong></div>
        <div>Muestra válida: {exitosas.length}/{guardadas} · intentos con costo: {costos.length}/{mediciones.length}</div>
        <div className="sm:col-span-2 text-xs text-slate-600">El promedio usa solo respuestas guardadas con medición. El total incluye intentos medidos y reintentos. Los costos desconocidos no se suman.</div>
      </div>}
      {medicionIncompleta&&<p className="mt-2 text-xs text-amber-800">Hay resultados cuyo consumo no pudo confirmarse. Revisa Configuración IA antes de repetir.</p>}
      {!!resultados.length&&<div className="mt-3 max-h-60 overflow-auto"><table className="w-full text-left text-xs"><thead><tr className="border-b"><th className="p-2">Estudiante</th><th className="p-2">Período</th><th className="p-2">Estado</th><th className="p-2">Detalle</th></tr></thead><tbody>{resultados.map(r=><tr key={clave(r.estudiante_id,r.periodo)} className="border-b"><td className="p-2">{r.nombre}</td><td className="p-2">{r.periodo}</td><td className="p-2">{r.estado}</td><td className="p-2">{r.mensaje}</td></tr>)}</tbody></table></div>}
    </div>}
    {mensaje&&<p role="status" className="mt-3 rounded-md bg-slate-100 p-3 text-sm text-slate-700">{mensaje}</p>}
  </section>
}
