'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { supabase } from '../../../../lib/supabase'
import { requierePersonalizar } from '../../../../lib/observaciones-lote'
import { notasCompletasParaObservacion } from '../../../../lib/revision-boletines'
import { construir, esEstudianteRetirado, type Opciones } from '../modelo'
import { origenDocente } from '../origen-docente'
import { anoEscolarCerrado } from '../../../../lib/ano-escolar'

type Periodo = 'P1' | 'P2' | 'P3' | 'P4'
type Estado = 'sugerida' | 'revisada' | 'aprobada' | 'rechazada'
type Alumno = { id: string; nombre_completo: string | null; nombres: string | null; apellidos: string | null; numero_orden: number | null; estado: string | null }
type Seccion = { id: string; grado: string; nivel: string | null; identificador: string; ano_escolar: string; tanda: string | null }
type Observacion = { id: string; estudiante_id: string; periodo: Periodo; estado: Estado; observacion_ia: string | null; observacion_final: string | null; actualizado_en: string; proveedor_ia: string | null; modelo_ia: string | null; aprobado_en: string | null }
type Filtro = 'todas' | 'pendientes' | 'aprobada' | 'rechazada' | 'sin_observacion'
type Accion = 'revisada' | 'aprobada'
type Fila = { alumno: Alumno; periodo: Periodo; obs?: Observacion }
const PERIODOS: Periodo[] = ['P1','P2','P3','P4']
const etiquetas: Record<Estado,string> = {sugerida:'Por revisar',revisada:'Revisada',aprobada:'Aprobada',rechazada:'Rechazada'}
const texto = (o: Observacion) => o.observacion_final ?? o.observacion_ia ?? ''
const nombre = (a: Alumno) => a.nombre_completo || [a.nombres,a.apellidos].filter(Boolean).join(' ') || 'Estudiante'
const clave = (id:string,p:Periodo) => id+':'+p
const campos='id,estudiante_id,periodo,estado,observacion_ia,observacion_final,actualizado_en,proveedor_ia,modelo_ia,aprobado_en'
const normalizar = (s:string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const pendiente = (o?:Observacion) => o?.estado==='sugerida'||o?.estado==='revisada'
const textoBtn = 'rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50'
const opcionesPeriodo = (periodo: Periodo): Opciones => ({ modo:'periodo', periodo, fecha:'', incluir:[] })
const hoyRD=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Santo_Domingo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())

export default function RevisionIA() {
  const [volverAnual,setVolverAnual]=useState(false)
  const [userId,setUserId]=useState<string|null>(null)
  const [secciones,setSecciones]=useState<Seccion[]>([])
  const [seccionId,setSeccionId]=useState('')
  const [periodo,setPeriodo]=useState<Periodo>('P1')
  const [filtro,setFiltro]=useState<Filtro>('pendientes')
  const [buscar,setBuscar]=useState('')
  const [alumnos,setAlumnos]=useState<Alumno[]>([])
  const [observaciones,setObservaciones]=useState<Observacion[]>([])
  const [borradores,setBorradores]=useState<Record<string,string>>({})
  const [seleccion,setSeleccion]=useState<string[]>([])
  const [editando,setEditando]=useState<string[]>([])
  const [cargando,setCargando]=useState(true)
  const [consultando,setConsultando]=useState(false)
  const [listo,setListo]=useState(false)
  const [cerrado,setCerrado]=useState(true)
  const [ocupado,setOcupado]=useState(false)
  const [error,setError]=useState('')
  const [mensaje,setMensaje]=useState('')
  const [revision,setRevision]=useState(0)
  const [progreso,setProgreso]=useState('')
  const [notasConfirmadas,setNotasConfirmadas]=useState<{ contexto:string; completos:Set<string> } | null>(null)
  const [errorNotas,setErrorNotas]=useState('')
  const bloqueo=useRef(false)
  const montado=useRef(true)
  useEffect(()=>{montado.current=true;return()=>{montado.current=false}},[])
  useEffect(()=>{
    let vigente=true
    void (async()=>{
      try{
        const {data:{session}}=await supabase.auth.getSession()
        if(!session)throw Error('Inicia sesión para revisar las observaciones.')
        const r=await supabase.from('secciones').select('id,grado,nivel,identificador,ano_escolar,tanda').eq('user_id',session.user.id).order('grado').order('identificador').order('ano_escolar',{ascending:false})
        if(r.error)throw Error('No se pudieron consultar las secciones.')
        if(!vigente)return
        const lista=(r.data||[]) as Seccion[]
        const parametros=new URLSearchParams(window.location.search)
        setVolverAnual(parametros.get('modo_boletin')==='anual')
        const solicitada=parametros.get('seccion_id')
        const recordada=localStorage.getItem('ultimaSeccionActiva')
        const elegida=lista.find(s=>s.id===solicitada) ?? lista.find(s=>s.id===recordada) ?? lista.find(s=>!anoEscolarCerrado(s.ano_escolar)) ?? lista[0]
        const p=parametros.get('periodo') as Periodo
        if(PERIODOS.includes(p))setPeriodo(p)
        setUserId(session.user.id);setSecciones(lista)
        setSeccionId(elegida?.id ?? '')
      }catch(e){if(vigente)setError(e instanceof Error?e.message:'No se pudo iniciar la revisión.')}
      finally{if(vigente)setCargando(false)}
    })()
    return()=>{vigente=false}
  },[])
  const seccion=secciones.find(s=>s.id===seccionId)
  const primaria=seccion?.nivel?.trim().toLowerCase()==='primaria'
  useEffect(()=>{
    let vigente=true
    setListo(false);setCerrado(true);setAlumnos([]);setObservaciones([]);setBorradores({});setSeleccion([]);setEditando([]);setError('')
    if(!userId||!seccionId||!seccion?.ano_escolar||!primaria){setConsultando(false);return}
    setConsultando(true)
    void (async()=>{
      try{
        const [a,o,c]=await Promise.all([
          supabase.from('estudiantes').select('id,nombre_completo,nombres,apellidos,numero_orden,estado').eq('user_id',userId).eq('seccion_id',seccionId).order('numero_orden').range(0,999),
          supabase.from('boletin_observaciones').select(campos).eq('user_id',userId).eq('seccion_id',seccionId).eq('ano_escolar',seccion.ano_escolar).range(0,999),
          supabase.rpc('eline_ano_escolar_cerrado',{ano:seccion.ano_escolar,fecha:hoyRD()})
        ])
        if(!vigente)return
        if(a.error||o.error||c.error||typeof c.data!=='boolean')throw Error('No fue posible verificar los registros o el cierre escolar.')
        if((a.data||[]).length===1000||(o.data||[]).length===1000)throw Error('La sección supera el límite de consulta segura. No se mostrarán resultados incompletos.')
        setAlumnos((a.data||[]).filter(x=>String(x.estado||'').trim().toLowerCase()!=='retirado') as Alumno[])
        setObservaciones((o.data||[]) as Observacion[])
        setCerrado(c.data);setListo(true)
      }catch(e){if(vigente)setError(e instanceof Error?e.message:'No se pudo cargar la sección.')}
      finally{if(vigente)setConsultando(false)}
    })()
    return()=>{vigente=false}
  },[userId,seccionId,seccion?.ano_escolar,primaria,revision])
  const origen = useMemo(() => origenDocente(seccionId), [seccionId])
  const contextoNotas = [userId,seccionId,seccion?.ano_escolar,periodo,revision].join(':')
  useEffect(() => {
    let vigente = true
    setErrorNotas('')
    setNotasConfirmadas(null)
    if (!listo || cerrado || !userId || !seccionId) return
    const opciones = opcionesPeriodo(periodo)
    void origen.cargar(opciones).then(d => {
      if (!vigente) return
      if (d.usuario !== userId || d.seccion.id !== seccionId || d.seccion.ano_escolar !== seccion?.ano_escolar) throw Error('Cambió la sesión o la sección.')
      const completos = d.estudiantes.filter(e => !esEstudianteRetirado(e) &&
        notasCompletasParaObservacion(construir(d,opciones,e).filasBoletin,periodo)).map(e => e.id)
      setNotasConfirmadas({ contexto:contextoNotas, completos:new Set(completos) })
    }).catch(() => { if (vigente) setErrorNotas('No se pudieron verificar las calificaciones. Actualiza antes de editar o aprobar.') })
    return () => { vigente = false }
  }, [origen,contextoNotas,listo,cerrado,userId,seccionId,seccion?.ano_escolar,periodo])
  const notasVigentes = notasConfirmadas?.contexto === contextoNotas
  const notasCompletas = (id: string) => notasVigentes && notasConfirmadas.completos.has(id)
  const filas=useMemo(()=>{
    const mapa=new Map(observaciones.map(o=>[clave(o.estudiante_id,o.periodo),o]))
    return alumnos.flatMap(alumno=>PERIODOS.map(p=>({alumno,periodo:p,obs:mapa.get(clave(alumno.id,p))})))
  },[alumnos,observaciones])
  const delPeriodo=filas.filter(f=>f.periodo===periodo)
  const visibles=delPeriodo.filter(f=>{
    if(buscar&&!normalizar(nombre(f.alumno)+' '+(f.alumno.numero_orden??'')).includes(normalizar(buscar.trim())))return false
    if(filtro==='pendientes')return pendiente(f.obs)
    if(filtro==='sin_observacion')return !f.obs
    if(filtro==='todas')return true
    return f.obs?.estado===filtro
  })
  const modificadas=observaciones.filter(o=>borradores[o.id]!==undefined&&borradores[o.id]!==texto(o))
  useEffect(() => {
    if (!ocupado && modificadas.length === 0) return
    const antesDeNavegar = (e: Event) => {
      if (ocupado || !window.confirm('Hay ediciones sin guardar. ¿Salir?')) e.preventDefault()
    }
    const antesDeCerrar = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true }
    window.addEventListener('eline:antes-navegar', antesDeNavegar)
    window.addEventListener('beforeunload', antesDeCerrar)
    return () => {
      window.removeEventListener('eline:antes-navegar', antesDeNavegar)
      window.removeEventListener('beforeunload', antesDeCerrar)
    }
  }, [ocupado, modificadas.length])
  const bloqueado=ocupado||consultando||!listo||cerrado
  const guardar=async(items:{obs:Observacion;contenido:string}[],accion:Accion,reabrir=false)=>{
    if(bloqueo.current||bloqueado||!seccion||!userId||!items.length)return
    if(items.some(i=>i.obs.periodo!==periodo||!notasCompletas(i.obs.estudiante_id))){
      setError('Completa las calificaciones de '+periodo+' antes de editar o aprobar.');return
    }
    if(items.some(i=>i.obs.estado==='sugerida'&&requierePersonalizar(i.contenido,i.obs.observacion_ia))){setError('Personaliza el borrador antes de guardar o aprobar.');return}
    if(items.some(i=>!i.contenido.trim())){setError('No se pueden guardar observaciones vacías.');return}
    if(accion==='aprobada'&&items.some(i=>!pendiente(i.obs))){setError('Solo se pueden aprobar sugerencias pendientes o revisadas.');return}
    if(reabrir&&(!window.confirm('¿Reabrir esta observación aprobada? Dejará de imprimirse hasta que vuelva a aprobarla.')))return
    if(accion==='aprobada'&&!window.confirm('Confirmas que revisaste el texto de '+items.length+' observación(es) y autorizas su inclusión en los boletines. ¿Aprobar?'))return
    bloqueo.current=true;setOcupado(true);setError('');setMensaje('')
    let exitos=0
    const fallos:string[]=[]
    try{
      const {data:{session}}=await supabase.auth.getSession()
      if(!session||session.user.id!==userId)throw Error('Tu sesión cambió o venció. Actualiza la página.')
      const opciones = opcionesPeriodo(periodo)
      const datos = await origen.cargar(opciones)
      if (datos.usuario !== userId || datos.seccion.id !== seccion.id || datos.seccion.ano_escolar !== seccion.ano_escolar) throw Error('Cambió la sesión o la sección. Actualiza.')
      for (const {obs} of items) {
        const e = datos.estudiantes.find(x=>x.id===obs.estudiante_id&&!esEstudianteRetirado(x))
        if (!e || !notasCompletasParaObservacion(construir(datos,opciones,e).filasBoletin,periodo)) {
          throw Error('Hay estudiantes con calificaciones pendientes en '+periodo+'. No se guardó ninguna observación. Actualiza la lista.')
        }
      }
      for(const [index,item] of items.entries()){
        if(!montado.current)break
        const o=item.obs
        setProgreso('Guardando '+(index+1)+' de '+items.length)
        const ahora=new Date().toISOString()
        const cambios={observacion_final:item.contenido.trim(),estado:accion,aprobado_en:accion==='aprobada'?ahora:null,aprobado_por:accion==='aprobada'?userId:null,actualizado_en:ahora}
        try{
          // Compare-and-set: never overwrite a concurrent revision, approval or regeneration.
          const r=await supabase.from('boletin_observaciones').update(cambios)
            .eq('id',o.id).eq('user_id',userId).eq('seccion_id',seccion.id).eq('ano_escolar',seccion.ano_escolar)
            .eq('estudiante_id',o.estudiante_id).eq('periodo',o.periodo).eq('estado',o.estado).eq('actualizado_en',o.actualizado_en)
            .select(campos).maybeSingle()
          if(r.error||!r.data){fallos.push((alumnos.find(a=>a.id===o.estudiante_id)?.numero_orden??'—')+' · '+o.periodo);continue}
          const nueva=r.data as Observacion
          exitos++
          if(montado.current){
            setObservaciones(prev=>prev.map(x=>x.id===o.id?nueva:x))
            setBorradores(prev=>{const copia={...prev};delete copia[o.id];return copia})
            setSeleccion(prev=>prev.filter(id=>id!==o.id))
            setEditando(prev=>prev.filter(id=>id!==o.id))
          }
        }catch{fallos.push((alumnos.find(a=>a.id===o.estudiante_id)?.numero_orden??'—')+' · '+o.periodo)}
      }
      if(montado.current){
        setMensaje(exitos+' observación(es) '+(accion==='aprobada'?'aprobada(s).':'guardada(s) como revisada(s).')+' No se utilizaron créditos IA.')
        if(fallos.length)setError('No se guardaron '+fallos.length+' registros: '+fallos.join(', ')+'. Pueden haber cambiado en otra sesión o estar cerrados. Actualiza antes de reintentar.')
      }
    }catch(e){if(montado.current)setError(e instanceof Error?e.message:'No se pudo guardar.')}
    finally{bloqueo.current=false;if(montado.current){setOcupado(false);setProgreso('')}}
  }
  const eliminar = async (o: Observacion, alumno: Alumno) => {
    if (bloqueo.current || bloqueado || !seccion || !userId) return
    if (!window.confirm(`¿Eliminar definitivamente la observación de ${o.periodo} de ${nombre(alumno)}? Se quitará del boletín y no afecta otros períodos ni las calificaciones.`)) return
    bloqueo.current=true;setOcupado(true);setError('');setMensaje('')
    try {
      const datos=await origen.cargar(opcionesPeriodo(o.periodo))
      if (datos.usuario!==userId || datos.seccion.id!==seccion.id || datos.seccion.ano_escolar!==seccion.ano_escolar) throw Error('Cambió la sesión o la sección. Actualiza.')
      await origen.eliminarTexto(datos,o)
      if(!montado.current)return
      setObservaciones(prev=>prev.filter(x=>x.id!==o.id))
      setBorradores(prev=>{const copia={...prev};delete copia[o.id];return copia})
      setSeleccion(prev=>prev.filter(id=>id!==o.id))
      setEditando(prev=>prev.filter(id=>id!==o.id))
      setMensaje('Observación eliminada · '+o.periodo+'.')
    } catch(e) {if(montado.current)setError(e instanceof Error?e.message:'No se pudo confirmar la eliminación.')}
    finally {bloqueo.current=false;if(montado.current)setOcupado(false)}
  }
  const aprobarMarcadas=()=>{
    const items=visibles.filter(f=>f.obs&&seleccion.includes(f.obs.id)&&pendiente(f.obs)).flatMap(f=>f.obs?[{obs:f.obs,contenido:borradores[f.obs.id]??texto(f.obs)}]:[])
    void guardar(items,'aprobada')
  }
  const cambiarPeriodo=(p:Periodo)=>{
    const url=new URL(window.location.href)
    url.searchParams.set('periodo',p)
    window.history.replaceState(null,'',url)
    setPeriodo(p)
    setSeleccion([])
  }
  const actualizar=()=>{
    if(modificadas.length&&!window.confirm('Hay ediciones sin guardar. ¿Actualizar y descartarlas?'))return
    setMensaje('');setRevision(v=>v+1)
  }
  const parametrosVolver=new URLSearchParams({periodo})
  if(seccionId)parametrosVolver.set('seccion_id',seccionId)
  if(volverAnual)parametrosVolver.set('modo','anual')
  const volver='/dashboard/boletines?'+parametrosVolver.toString()
  const cuentas={pendientes:filas.filter(f=>pendiente(f.obs)).length,aprobadas:filas.filter(f=>f.obs?.estado==='aprobada').length,sin:filas.filter(f=>!f.obs).length,rechazadas:filas.filter(f=>f.obs?.estado==='rechazada').length}
  const marcadas=visibles.filter(f=>f.obs&&seleccion.includes(f.obs.id)&&pendiente(f.obs)).length
  return <main className="mx-auto max-w-6xl px-4 py-7 md:px-8">
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div><p className="text-xs font-bold uppercase tracking-widest text-violet-700">ELINE IA · Boletines</p><h1 className="mt-1 text-2xl font-black text-slate-900">Revisión de observaciones IA</h1><p className="mt-1 text-sm text-slate-600">Revisa y edita las sugerencias de toda la sección antes de autorizar su impresión.</p></div>
      <Link href={volver} onClick={e=>{if(ocupado||(modificadas.length&&!window.confirm('Hay ediciones sin guardar. ¿Salir?')))e.preventDefault()}} className={textoBtn}>Volver a Boletines</Link>
    </div>
    {cargando?<p role="status" className="text-sm text-slate-600">Consultando secciones…</p>:<>
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button type="button" onClick={actualizar} disabled={!primaria||!seccion?.ano_escolar||ocupado||consultando} className={textoBtn}>Actualizar</button>
        </div>
        {!seccionId && !error && <p className="text-sm text-slate-600">Elige una sección de Primaria en la barra superior.</p>}
        {seccionId && !primaria && <p className="text-sm text-slate-600">La revisión de observaciones está disponible para Primaria. Cambia la sección en la barra superior.</p>}
        {primaria && !seccion?.ano_escolar && <p className="text-sm text-slate-600">Esta sección no tiene un año escolar registrado.</p>}
        {listo&&<><div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[['Pendientes de aprobación',cuentas.pendientes],['Aprobadas',cuentas.aprobadas],['Sin observación',cuentas.sin],['Rechazadas',cuentas.rechazadas]].map(([t,n])=><div key={t} className="rounded-lg border border-slate-200 p-3"><p className="text-xs text-slate-500">{t}</p><p className="text-xl font-bold text-slate-900">{n}</p></div>)}
        </div><p className="mt-2 text-xs text-slate-500">Resumen de los cuatro períodos de la sección. Sin observación significa que todavía no hay texto guardado; no necesariamente que falten calificaciones.</p></>}
        {consultando&&<p role="status" className="mt-3 text-sm">Cargando observaciones…</p>}
        {listo&&cerrado&&<p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Año escolar cerrado. Solo se permite consultar los textos.</p>}
      </section>
      {listo&&<>
        <section className="mt-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Período académico">{PERIODOS.map(p=><button key={p} type="button" aria-pressed={periodo===p} onClick={()=>cambiarPeriodo(p)} disabled={ocupado} className={'rounded-lg px-5 py-2 text-sm font-bold '+(periodo===p?'bg-violet-700 text-white':'border border-slate-300 text-slate-700')}>{p}</button>)}</div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold">Estado<select value={filtro} onChange={e=>{setFiltro(e.target.value as Filtro);setSeleccion([])}} disabled={ocupado} className="mt-1 block w-full rounded-lg border border-slate-300 p-2"><option value="pendientes">Pendientes y revisadas</option><option value="todas">Todas</option><option value="aprobada">Aprobadas</option><option value="sin_observacion">Sin observación</option><option value="rechazada">Rechazadas</option></select></label>
            <label className="text-sm font-semibold">Buscar estudiante<input value={buscar} onChange={e=>{setBuscar(e.target.value);setSeleccion([])}} disabled={ocupado} placeholder="Nombre o número de orden" className="mt-1 block w-full rounded-lg border border-slate-300 p-2"/></label>
          </div>
          <p className="mt-3 text-sm text-slate-600">{visibles.length} de {delPeriodo.length} estudiantes · {periodo}. Lee cada texto y marca únicamente los que hayas revisado.</p>
        </section>
        {error&&<p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        {mensaje&&<p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{mensaje}</p>}
        {!cerrado && !notasVigentes && <p className="mt-3 text-sm" role="status">{errorNotas || 'Verificando las calificaciones de '+periodo+'…'}</p>}
        <div className="mt-4 space-y-3">
          {visibles.length===0&&<p className="rounded-lg border bg-white p-5 text-sm text-slate-600">No hay registros que coincidan con los filtros.</p>}
          {visibles.map((fila:Fila)=>{
            const o=fila.obs
            const borrador=o?(borradores[o.id]??texto(o)):''
            const edicion=Boolean(o&&editando.includes(o.id))
            const permiteEditar=notasCompletas(fila.alumno.id)
            const editable=Boolean(o&&o.estado!=='aprobada'&&!bloqueado&&permiteEditar)
            return <article key={clave(fila.alumno.id,fila.periodo)} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="flex-1 text-base font-bold text-slate-900">{fila.alumno.numero_orden}. {nombre(fila.alumno)}</h2>
                <span className={'rounded-full px-3 py-1 text-xs font-semibold '+(o?.estado==='aprobada'?'bg-emerald-50 text-emerald-700':o?.estado==='revisada'?'bg-blue-50 text-blue-700':'bg-slate-100 text-slate-700')}>{o?etiquetas[o.estado]:'Sin observación'}</span>
              </div>
              {!cerrado && notasVigentes && !permiteEditar && <p className="mt-2 text-sm text-amber-800">Completa las calificaciones de {fila.periodo} antes de editar o aprobar.</p>}
              {!o?<p className="mt-3 text-sm text-slate-500">No existe una observación guardada para este período. Revisa las calificaciones y utiliza la generación masiva si corresponde.</p>:<>
                {edicion?<textarea aria-label={'Observación de '+nombre(fila.alumno)} rows={5} value={borrador} disabled={!editable} onChange={e=>{setBorradores(prev=>({...prev,[o.id]:e.target.value}));setSeleccion(prev=>prev.filter(id=>id!==o.id))}} className="mt-3 w-full rounded-lg border border-violet-300 p-3 text-sm leading-6"/>:<p className="mt-3 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm leading-6 text-slate-800">{borrador||'Texto vacío'}</p>}
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500"><span>{o.proveedor_ia||'Proveedor no registrado'} · {o.modelo_ia||'Modelo no registrado'}</span>{borradores[o.id]!==undefined&&borradores[o.id]!==texto(o)&&<span className="font-semibold text-amber-700">Cambios sin guardar</span>}</div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button type="button" className={textoBtn+' text-red-700'} disabled={bloqueado} onClick={()=>void eliminar(o,fila.alumno)}>Eliminar observación</button>
                  {o.estado==='aprobada'?<button type="button" className={textoBtn} disabled={bloqueado||!permiteEditar} onClick={()=>void guardar([{obs:o,contenido:texto(o)}],'revisada',true)}>Reabrir revisión</button>:<>
                    <button type="button" className={textoBtn} disabled={!editable} onClick={()=>setEditando(prev=>edicion?prev.filter(id=>id!==o.id):[...prev,o.id])}>{edicion?'Cerrar edición':'Editar'}</button>
                    <button type="button" className={textoBtn} disabled={!editable||!borrador.trim()} onClick={()=>void guardar([{obs:o,contenido:borrador}],'revisada')}>Guardar revisión</button>
                    <button type="button" disabled={bloqueado||!permiteEditar||!pendiente(o)||!borrador.trim()} onClick={()=>void guardar([{obs:o,contenido:borrador}],'aprobada')} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Aprobar</button>
                    {o.estado==='revisada'&&<label className="ml-auto flex items-center gap-2 text-sm font-semibold text-slate-700"><input type="checkbox" checked={seleccion.includes(o.id)} disabled={bloqueado||!permiteEditar||!borrador.trim()} onChange={e=>setSeleccion(prev=>e.target.checked?[...prev,o.id]:prev.filter(id=>id!==o.id))}/>Revisada: incluir en aprobación</label>}
                  </>}
                </div>
              </>}
            </article>
          })}
        </div>
        <div className="sticky bottom-2 z-10 mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-violet-200 bg-white p-4 shadow-lg">
          <div className="flex-1"><p className="text-sm font-bold">{marcadas} seleccionadas · {periodo}</p><p className="text-xs text-slate-500">{progreso||'La aprobación y edición no consumen tokens.'}</p></div>
          <button type="button" disabled={bloqueado||marcadas===0} onClick={()=>setSeleccion([])} className={textoBtn}>Limpiar selección</button>
          <button type="button" disabled={bloqueado||marcadas===0} onClick={aprobarMarcadas} className="rounded-lg bg-violet-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">Aprobar {marcadas} seleccionadas</button>
        </div>
        <p className="mt-4 text-xs leading-5 text-slate-500">ELINE IA prepara sugerencias a partir de los registros académicos. El docente conserva la responsabilidad de revisar y aprobar toda la información antes de emitir el boletín. Solo se imprimen las observaciones aprobadas.</p>
      </>}
      {!listo&&error&&<p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    </>}
  </main>
}
