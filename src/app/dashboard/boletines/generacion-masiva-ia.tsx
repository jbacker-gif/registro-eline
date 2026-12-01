'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../../../lib/supabase'

type Periodo = 'P1' | 'P2' | 'P3' | 'P4'
type Alumno = { id: string; seccion_id?: string | null; numero_orden?: number | null; nombre_completo?: string | null; nombres?: string | null; apellidos?: string | null }
type Seccion = { id: string; grado: string; identificador: string; ano_escolar: string; tanda: string | null }
type Config = { proveedor: string; modelo: string }
type Tarea = { alumno: Alumno; periodo: Periodo }
type Resultado = { tarea: Tarea; estado: 'guardada' | 'omitida' | 'error'; mensaje: string; referencia?: string }
type Medicion = { referencia: string; total_tokens: number | null; costo_estimado_usd: number | null; estado: string; guardado: string }
const PERIODOS: Periodo[] = ['P1','P2','P3','P4']
const MODELOS: Record<string,string> = {openai:'gpt-6-luna',gemini:'gemini-3.8-flash',anthropic:'claude-haiku-5-5'}
const NOMBRES: Record<string,string> = {openai:'OpenAI',gemini:'Google Gemini',anthropic:'Claude'}
const nombre = (a: Alumno) => a.nombre_completo || [a.nombres,a.apellidos].filter(Boolean).join(' ') || 'Estudiante'
const clave = (id:string,p:Periodo) => id + ':' + p
const usd = (n:number) => 'USD ' + n.toFixed(8)
const num = (n:number) => Math.round(n).toLocaleString('es-DO')
const tope = 120

export default function GeneracionMasivaIA({ alumnos,userId,deshabilitado,onBusy,onReview,onDone }: {
  alumnos: Alumno[]; userId: string | null; deshabilitado: boolean;
  onBusy:(b:boolean)=>void; onReview:(id:string,p:Periodo)=>void; onDone:()=>void
}) {
  const [secciones,setSecciones] = useState<Seccion[]>([])
  const [seccionId,setSeccionId] = useState('')
  const [periodos,setPeriodos] = useState<Periodo[]>(['P1'])
  const [seleccion,setSeleccion] = useState<string[]>([])
  const [existentes,setExistentes] = useState<Record<string,string>>({})
  const [config,setConfig] = useState<Config|null>(null)
  const [muestra,setMuestra] = useState<{n:number;tokens:number;costo:number|null}|null>(null)
  const [cargando,setCargando] = useState(true)
  const [listo,setListo] = useState(false)
  const [mensaje,setMensaje] = useState('')
  const [error,setError] = useState('')
  const [ejecutando,setEjecutando] = useState(false)
  const [total,setTotal] = useState(0)
  const [actual,setActual] = useState('')
  const [resultados,setResultados] = useState<Resultado[]>([])
  const [mediciones,setMediciones] = useState<Medicion[]>([])
  const [revision,setRevision] = useState(0)
  const stop = useRef(false)
  const ocupado = useRef(false)
  const montado = useRef(true)
  useEffect(()=>{montado.current=true;return()=>{montado.current=false;stop.current=true}},[])
  const ids = [...new Set(alumnos.map(a=>a.seccion_id).filter((id):id is string=>Boolean(id)))].sort().join(',')
  const alumnosSeccion = useMemo(()=>alumnos.filter(a=>a.seccion_id===seccionId),[alumnos,seccionId])
  const seccion = secciones.find(s=>s.id===seccionId)
  useEffect(()=>{
    let activo=true
    setSecciones([]);setSeccionId('');setCargando(true);setError('')
    if(!userId||!ids){setCargando(false);return}
    void (async()=>{
      const {data,error}=await supabase.from('secciones').select('id,grado,identificador,ano_escolar,tanda').eq('user_id',userId).eq('nivel','Primaria').in('id',ids.split(',')).order('grado')
      if(!activo)return
      if(error){setError('No fue posible consultar las secciones.');setCargando(false);return}
      const lista=(data||[]) as Seccion[]
      setSecciones(lista);setSeccionId(lista.length===1?lista[0].id:'');setCargando(false)
    })()
    return()=>{activo=false}
  },[userId,ids])
  const claveAlumnos = alumnosSeccion.map(a=>a.id).sort().join(',')
  useEffect(()=>{
    setSeleccion(claveAlumnos?claveAlumnos.split(','):[])
  },[claveAlumnos])
  useEffect(()=>{
    let activo=true
    setListo(false);setError('');setExistentes({});setConfig(null);setMuestra(null)
    if(!userId||!seccionId||!seccion?.ano_escolar)return
    void (async()=>{
      try {
        const [observaciones,configs]=await Promise.all([
          supabase.from('boletin_observaciones').select('estudiante_id,periodo,estado').eq('user_id',userId).eq('seccion_id',seccionId).eq('ano_escolar',seccion.ano_escolar).range(0,999),
          supabase.from('ia_configuraciones').select('proveedor,modelo,predeterminado').eq('user_id',userId).eq('activo',true).order('predeterminado',{ascending:false}).limit(1)
        ])
        if(!activo)return
        if(observaciones.error||configs.error)throw Error('No se pudieron consultar las observaciones o el proveedor.')
        if((observaciones.data||[]).length===1000)throw Error('La sección excede el límite de consulta. No se iniciará un lote incompleto.')
        const mapa:Record<string,string>={}
        for(const o of observaciones.data||[])mapa[clave(o.estudiante_id,o.periodo as Periodo)]=o.estado
        setExistentes(mapa)
        const p=configs.data?.[0]
        if(!p||!MODELOS[p.proveedor])throw Error('Conecta un proveedor en Configuración IA.')
        const elegido={proveedor:p.proveedor,modelo:p.modelo?.trim()||MODELOS[p.proveedor]}
        setConfig(elegido)
        const h=await supabase.from('ia_consumo').select('total_tokens,costo_estimado_usd').eq('user_id',userId).eq('proveedor',elegido.proveedor).eq('modelo',elegido.modelo).eq('estado','respondido').eq('guardado','guardado').not('total_tokens','is',null).order('creado_en',{ascending:false}).limit(100)
        if(!activo)return
        const filas=h.data||[]
        if(!h.error&&filas.length)setMuestra({n:filas.length,tokens:filas.reduce((n,r)=>n+Number(r.total_tokens),0)/filas.length,costo:filas.every(r=>r.costo_estimado_usd!=null)?filas.reduce((n,r)=>n+Number(r.costo_estimado_usd),0)/filas.length:null})
        setListo(true)
      }catch(e){if(activo)setError(e instanceof Error?e.message:'No se pudo preparar el lote.')}
    })()
    return()=>{activo=false}
  },[userId,seccionId,seccion?.ano_escolar,revision])
  const tareas = alumnosSeccion.filter(a=>seleccion.includes(a.id)).flatMap(alumno=>PERIODOS.filter(p=>periodos.includes(p)&&!existentes[clave(alumno.id,p)]).map(periodo=>({alumno,periodo})))
  const conservadas = seleccion.length*periodos.length-tareas.length
  const bloqueado=deshabilitado||ejecutando
  const guardadas=resultados.filter(r=>r.estado==='guardada').length
  const omitidas=resultados.filter(r=>r.estado==='omitida').length
  const fallidas=resultados.filter(r=>r.estado==='error').length
  const referenciasOk=new Set(resultados.filter(r=>r.estado==='guardada'&&r.referencia).map(r=>r.referencia))
  const medidasOk=mediciones.filter(m=>referenciasOk.has(m.referencia)&&m.estado==='respondido'&&m.guardado==='guardado'&&m.total_tokens!=null)
  const costoMedido=mediciones.filter(m=>m.costo_estimado_usd!=null)
  const iniciar = async()=>{
    if(ocupado.current||!listo||!seccion||!config||!userId||!tareas.length||tareas.length>tope||deshabilitado)return
    const plan=[...tareas]
    const contexto={...seccion}
    const proveedor={...config}
    if(!window.confirm('Generar hasta '+plan.length+' observaciones nuevas con '+NOMBRES[proveedor.proveedor]+' ('+proveedor.modelo+') usando tus créditos API. Se conservarán las observaciones existentes. '+(muestra?.costo!=null?'Costo orientativo: '+usd(plan.length*muestra.costo)+'. ':'No hay un costo estimado fiable. ')+'¿Continuar?'))return
    ocupado.current=true;stop.current=false;setEjecutando(true);onBusy(true)
    setTotal(plan.length);setResultados([]);setMediciones([]);setError('');setMensaje('');setActual('')
    const res:Resultado[]=[]
    const refs:string[]=[]
    let motivo=''
    const registrar=(r:Resultado)=>{res.push(r);if(r.referencia)refs.push(r.referencia);if(montado.current)setResultados([...res])}
    try {
      for(const tarea of plan){
        if(stop.current||!montado.current){motivo='Lote detenido por el usuario.';break}
        setActual(nombre(tarea.alumno)+' · '+tarea.periodo)
        try {
          const {data:{session}}=await supabase.auth.getSession()
          if(!session||session.user.id!==userId){motivo='La sesión cambió o venció.';break}
          const respuesta=await fetch('/api/ia/boletin-observacion',{
            method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
            body:JSON.stringify({estudiante_id:tarea.alumno.id,periodo:tarea.periodo,seccion_id:contexto.id,ano_escolar:contexto.ano_escolar,solo_pendiente:true,proveedor:proveedor.proveedor,modelo:proveedor.modelo})
          })
          const dato=await respuesta.json().catch(()=>null)
          if(respuesta.ok&&dato?.ok){
            registrar({tarea,estado:'guardada',mensaje:'Sugerencia guardada; falta revisión.',referencia:typeof dato.referencia==='string'?dato.referencia:undefined})
            if(dato.consumo_registrado!==true){motivo='El registro de consumo requiere revisión; se detuvo el lote.';break}
          }else if(['OBSERVACION_EXISTENTE','EVIDENCIA_INSUFICIENTE','EN_CURSO'].includes(dato?.codigo)){
            registrar({tarea,estado:'omitida',mensaje:dato.error||'No se generó una nueva observación.'})
          }else{
            registrar({tarea,estado:'error',mensaje:dato?.error||'No se pudo generar.',referencia:typeof dato?.diagnostico?.referencia==='string'?dato.diagnostico.referencia:undefined})
            motivo='Lote detenido ante un error. Revisa el detalle antes de reanudar.';break
          }
        }catch{
          registrar({tarea,estado:'error',mensaje:'Comunicación interrumpida; verifica si la solicitud fue guardada antes de reintentar.'})
          motivo='Lote detenido por un error de comunicación.';break
        }
      }
      if(refs.length&&montado.current){
        const {data,error}=await supabase.from('ia_consumo').select('referencia,total_tokens,costo_estimado_usd,estado,guardado').eq('user_id',userId).in('referencia',[...new Set(refs)])
        if(error)setMensaje('No se pudo consultar el consumo de este lote; verifica Configuración IA.')
        else setMediciones((data||[]) as Medicion[])
      }
      if(montado.current){setMensaje(prev=>[motivo||'Lote finalizado. Revisa las sugerencias antes de aprobarlas.',prev].filter(Boolean).join(' '))}
    }finally{
      ocupado.current=false
      if(montado.current){setEjecutando(false);setActual('');onBusy(false);setRevision(v=>v+1);onDone()}
    }
  }
  if(!userId||(!cargando&&secciones.length===0&&!error))return null
  return <section className="mt-4 rounded-xl border border-violet-200 bg-white p-4 shadow-sm print:hidden">
    <h2 className="text-lg font-black text-slate-800">Generación masiva de observaciones P1–P4</h2>
    <p className="mt-1 text-sm text-slate-600">Crea sugerencias solo para períodos sin observaciones. Se procesan de una en una; ninguna se aprueba automáticamente.</p>
    {cargando?<p className="mt-3 text-sm">Consultando secciones…</p>:<>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="flex-1 text-sm font-semibold">Sección<select disabled={bloqueado} value={seccionId} onChange={e=>{setSeccionId(e.target.value);setResultados([]);setMediciones([]);setTotal(0);setMensaje('')}} className="mt-1 block w-full rounded-lg border border-slate-300 p-2"><option value="">Selecciona una sección</option>{secciones.map(s=><option key={s.id} value={s.id}>{s.grado} · {s.identificador} · {s.ano_escolar} · {s.tanda}</option>)}</select></label>
        <button type="button" disabled={bloqueado||!seccionId} onClick={()=>setRevision(v=>v+1)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-50">Actualizar datos</button>
      </div>
      {seccion&&<>
        <div className="mt-4 flex flex-wrap gap-3">{PERIODOS.map(p=><label key={p} className="flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-sm font-semibold"><input type="checkbox" checked={periodos.includes(p)} disabled={bloqueado} onChange={e=>setPeriodos(prev=>e.target.checked?[...prev,p]:prev.filter(x=>x!==p))}/>{p}</label>)}</div>
        <div className="mt-3 flex items-center justify-between"><p className="text-sm font-semibold">{seleccion.length} de {alumnosSeccion.length} estudiantes</p><button type="button" disabled={bloqueado} onClick={()=>setSeleccion(seleccion.length===alumnosSeccion.length?[]:alumnosSeccion.map(a=>a.id))} className="text-sm font-semibold text-violet-700 disabled:opacity-50">{seleccion.length===alumnosSeccion.length?'Quitar selección':'Seleccionar todos'}</button></div>
        <div className="mt-2 max-h-56 overflow-auto rounded-lg border border-slate-200">{alumnosSeccion.map(a=><label key={a.id} className="flex items-center gap-2 border-b border-slate-100 px-3 py-2 text-sm"><input type="checkbox" checked={seleccion.includes(a.id)} disabled={bloqueado} onChange={e=>setSeleccion(prev=>e.target.checked?[...prev,a.id]:prev.filter(id=>id!==a.id))}/><span className="flex-1">{a.numero_orden}. {nombre(a)}</span><span className="text-xs text-slate-500">{PERIODOS.filter(p=>periodos.includes(p)&&existentes[clave(a.id,p)]).length} existentes</span></label>)}</div>
        <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div><p className="text-slate-500">Nuevas posibles</p><strong>{listo?tareas.length:'—'}</strong></div>
          <div><p className="text-slate-500">Conservadas</p><strong>{listo?conservadas:'—'}</strong></div>
          <div><p className="text-slate-500">Tokens estimados</p><strong>{listo&&muestra?num(tareas.length*muestra.tokens):'Sin muestra'}</strong></div>
          <div><p className="text-slate-500">Costo orientativo</p><strong>{listo&&muestra?.costo!=null?usd(tareas.length*muestra.costo):'Sin estimar'}</strong></div>
        </div>
        {config&&<p className="mt-3 text-xs text-slate-600">{NOMBRES[config.proveedor]} · {config.modelo}. {muestra?'Estimación basada en '+muestra.n+' generaciones medidas; no incluye posibles reintentos.':'Aún no hay muestra de consumo para este modelo.'} Los períodos sin evidencia suficiente se omitirán. Máximo {tope} solicitudes iniciales por lote.</p>}
        <div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={()=>void iniciar()} disabled={bloqueado||!listo||!tareas.length||tareas.length>tope} className="rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">Generar {listo?tareas.length:0} observaciones</button>{ejecutando&&<button type="button" onClick={()=>{stop.current=true;setMensaje('Se detendrá después de la solicitud actual.')}} className="rounded-lg border border-rose-300 px-4 py-2 text-sm font-semibold text-rose-700">Detener lote</button>}</div>
        {tareas.length>tope&&<p className="mt-2 text-sm text-amber-700">Selecciona menos estudiantes o períodos para no superar {tope} solicitudes.</p>}
        {total>0&&<div className="mt-4 border-t pt-3"><p className="text-sm font-semibold" role="status">{resultados.length} / {total} procesadas · {guardadas} guardadas · {omitidas} omitidas · {fallidas} errores</p><progress className="mt-2 h-3 w-full" value={resultados.length} max={total}/>{actual&&<p className="text-sm text-slate-600">{actual}</p>}{mensaje&&<p className="mt-2 text-sm text-slate-700">{mensaje}</p>}
          {medidasOk.length>0&&<div className="mt-3 grid gap-2 text-sm sm:grid-cols-3"><div>Mediciones exitosas: <strong>{medidasOk.length}</strong></div><div>Promedio tokens: <strong>{num(medidasOk.reduce((n,r)=>n+Number(r.total_tokens),0)/medidasOk.length)}</strong></div><div>Costo medido del lote: <strong>{costoMedido.length?usd(costoMedido.reduce((n,r)=>n+Number(r.costo_estimado_usd),0)):'Sin estimar'}</strong><p className="text-xs text-slate-500">{costoMedido.length} de {mediciones.length} intentos identificados con costo estimado.</p></div></div>}
          <div className="mt-3 max-h-64 overflow-auto rounded border border-slate-200">{resultados.map(r=><div key={clave(r.tarea.alumno.id,r.tarea.periodo)} className="flex flex-wrap items-center gap-2 border-b p-2 text-xs"><strong>{nombre(r.tarea.alumno)} · {r.tarea.periodo}</strong><span className="flex-1">{r.estado}: {r.mensaje}</span>{r.estado==='guardada'&&<button type="button" disabled={bloqueado} onClick={()=>onReview(r.tarea.alumno.id,r.tarea.periodo)} className="font-semibold text-violet-700 disabled:opacity-50">Revisar</button>}</div>)}</div>
        </div>}
      </>}
    </>}
    {error&&<p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}
  </section>
}
