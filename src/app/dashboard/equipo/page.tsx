'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { areasPrimaria } from '@/lib/asignaturas-notas'
import { anoEscolarCerrado } from '@/lib/ano-escolar'
import { Invitar, type Seccion } from './invitar'
import './equipo.css'

type Solicitud = {
  id:string; grupo?:string; rol:'ADSP'|'Titular'|'Rotativo'; estado:string; centro:string
  seccion:string; curso:string; periodo:string; area:string; vence:string
  titular:string; rotativo:string; correoTitular?:string; correoRotativo?:string
}
type Panel = {disponible:boolean; admin:boolean; solicitudes:Solicitud[]}
type Fila = {id:string; nombre:string; numero:number; version:number; estado:string; notas:(number|null)[]|null}
const estados:Record<string,string> = {
  cancelado:'Cancelada', revision:'Pendiente de aval', invitado:'Pendiente de aceptación', activo:'Activa', retirado:'Acceso retirado',
  rechazado:'Aval rechazado', declinado:'Invitación rechazada', pendiente:'Pendiente', borrador:'Borrador',
  entregada:'Entregada', devuelta:'Para corregir', incorporada:'Incorporada',
}
const fallos:Record<string,string> = {
  '42501':'Acceso no autorizado o vencido. Actualiza las solicitudes.',
  '22023':'Verifica el código, el centro, el grado o los datos de la fila.',
  '23505':'Ya existe una solicitud para esa materia y período.',
  'PT409':'La fila cambió o ya existen notas. No se sustituyó ninguna. Actualiza para revisar.',
  '55000':'El guardado está en pausa o el año ya cerró.',
  'PGRST202':'La conexión de listas compartidas aún no está habilitada.',
}
const aviso=(e:unknown)=>e instanceof Error?e.message:'No se confirmó la operación. Verifica antes de repetir.'
async function consultar<T>(accion:string, datos:object={}):Promise<T>{
  const {data,error}=await supabase.rpc('eline_equipo_v1',{accion,datos})
  if(error||data==null) throw new Error(fallos[error?.code??'']||'Sin confirmación. Actualiza antes de volver a intentar.')
  return data as T
}
export default function Equipo(){
  const [panel,setPanel]=useState<Panel>()
  const [grupos,setGrupos]=useState<Seccion[]>([])
  const [grupo,elegir]=useState('')
  const [intento,limpiar]=useState(0)
  const [codigo,mostrar]=useState('')
  const [mensaje,decir]=useState('')
  const [abierta,abrir]=useState('')
  const [ocupado,esperar]=useState(false)
  const enCurso=useRef(false)
  const cargar=useCallback(async()=>{
    const p=await consultar<Panel>('panel')
    setPanel(p)
    if(!p.disponible||p.admin)return
    const {data:{session}}=await supabase.auth.getSession()
    if(!session)throw Error('Vuelve a iniciar sesión.')
    const {data,error}=await supabase.from('secciones').select('id,grado,identificador,tanda,ano_escolar')
      .eq('user_id',session.user.id).eq('nivel','Primaria')
    if(error)throw Error('No se pudieron leer tus secciones.')
    const actuales=(data??[]).filter(g=>g.ano_escolar&&!anoEscolarCerrado(g.ano_escolar)&&areasPrimaria(g.grado).length)
    setGrupos(actuales)
    const id=new URLSearchParams(location.search).get('seccion_id')||localStorage.getItem('ultimaSeccionActiva')
    elegir(actual=>actuales.find(g=>g.id===(actual||id))?.id??actuales[0]?.id??'')
  },[])
  useEffect(()=>{void cargar().catch(e=>decir(aviso(e)))},[cargar])
  async function hacer(accion:string,datos:object={}){
    if(enCurso.current)return
    enCurso.current=true;esperar(true);decir('')
    try{
      if(accion==='codigo'){
        mostrar((await consultar<{codigo:string}>(accion)).codigo)
      }else{
        if(accion!=='actualizar')await consultar(accion,datos)
        if(accion==='solicitar')limpiar(n=>n+1)
        if(accion==='actualizar'||accion==='aceptar')mostrar('')
        abrir('');await cargar()
        decir(accion==='solicitar'?'Solicitud enviada. La lista seguirá protegida hasta que ADSP valide el aval y el rotativo acepte.':accion==='actualizar'?'Solicitudes actualizadas.':'Cambio confirmado. Consulta el estado de la solicitud.')
      }
    }catch(e){decir(aviso(e))}
    finally{enCurso.current=false;esperar(false)}
  }

  const actual=panel?.solicitudes?.find(q=>q.id===abierta)
  return <div className="lista-equipo">
    {!actual&&<Link href="/dashboard/secciones">‹ Mis secciones</Link>}
    <header><small>BOLETINES · PRIMARIA</small><h1>Lista compartida</h1>
      <p>{panel?.admin?'Confirma el aval del centro. No necesitas ver la lista ni las notas.':'Una sola lista por sección. El titular revisa las entregas antes de incorporarlas al boletín.'}</p>
    </header>
    {mensaje&&<p className="le-aviso" role="status">{mensaje}</p>}
    {!panel&&!mensaje&&<p>Cargando solicitudes…</p>}
    {!panel&&mensaje&&<button onClick={()=>hacer('actualizar')}>Reintentar</button>}
    {panel&&!panel.disponible&&<section>Esta cuenta aún no participa en la prueba de listas compartidas.</section>}
    {panel?.disponible&&(actual?<Lista key={actual.id} q={actual} volver={()=>abrir('')}/>:<>
      {panel.admin?<section className="le-pasos">
        <small>PRÁCTICA · SIN ENVÍOS REALES</small>
        <h2>Invitar a un rotativo sin cuenta previa</h2>
        <p>El titular solicita la inclusión. ADSP comprueba el aval y el invitado acepta por correo. Prueba los tres papeles sin compartir una lista real.</p>
        <Link href="/revision/boletin-compartido" prefetch={false}>Practicar con un enlace de un solo uso →</Link>
      </section>:<details className="le-pasos">
        <summary>¿Cómo se invita a otro docente?</summary>
        <ol>
          <li><b>Rotativo.</b> Crea un código y pásaselo en privado al titular de tu centro.</li>
          <li><b>Titular.</b> Elige la sección, la materia y el período. Pega el código y solicita el aval.</li>
          <li><b>ADSP.</b> Verifica la asignación con el centro. La lista sigue protegida.</li>
          <li><b>Rotativo.</b> Entra de nuevo a Lista compartida, pulsa Actualizar y acepta la invitación para registrar notas.</li>
        </ol>
      </details>}
      {!panel.admin&&<div className="le-grid">
        <details><summary>Soy rotativo · Obtener código</summary>
          <p>Comparte el código solo con el titular del mismo centro. Sirve para una solicitud durante 24 horas. No da acceso a la lista.</p>
          <button disabled={ocupado} onClick={()=>{if(!codigo||confirm('El código anterior dejará de funcionar. ¿Crear otro?'))void hacer('codigo')}}>{codigo?'Sustituir código':'Crear código'}</button>
          {codigo&&<><output>{codigo}</output><button onClick={()=>Promise.resolve().then(()=>navigator.clipboard.writeText(codigo)).then(()=>decir('Código copiado.')).catch(()=>decir('Selecciona el código para copiarlo.'))}>Copiar código</button></>}
        </details>
        <details key={intento}><summary>Soy titular · Invitar</summary>
          <Invitar grupos={grupos} grupo={grupo} elegir={elegir} ocupado={ocupado} solicitar={datos=>hacer('solicitar',datos)}/>
        </details>
      </div>}
      <div className="le-linea"><h2>Solicitudes</h2><button disabled={ocupado} onClick={()=>hacer('actualizar')}>Actualizar</button></div>
      {!panel.solicitudes.length&&<section>No hay solicitudes para tu cuenta.</section>}
      {panel.solicitudes.map(q=>{
        const activa=q.estado==='activo'
        const archivo=q.rol==='Titular'&&q.estado==='retirado'
        const vigente=Date.parse(q.vence)>Date.now()
        const boton=(accion:string,texto:string,principal=false)=><button className={principal?'principal':''} disabled={ocupado} onClick={()=>{
          if((accion==='rechazar'||accion==='declinar')&&!confirm('¿Rechazar la solicitud de '+q.area+' · '+q.periodo+'?'))return
          if(accion==='retirar'&&!confirm('El rotativo perderá el acceso. Conservarás las entregas y las notas incorporadas. ¿Continuar?'))return
          void hacer(accion,{id:q.id})
        }}>{texto}</button>
        return <section key={q.id}>
          <small>{vigente?estados[q.estado]:'Vencida'} · {q.rol}</small>
          <h2>{q.area} · {q.periodo}</h2><p>{q.centro} · {q.seccion} · {q.curso}</p>
          <p>Titular: {q.titular} {q.correoTitular}<br/>Rotativo: {q.rotativo} {q.correoRotativo}</p>
          {vigente&&q.estado==='revision'&&!panel.admin&&<p>Falta que ADSP confirme el aval del centro. El docente invitado aún no ve la lista.</p>}
          {vigente&&q.estado==='invitado'&&<p>{q.rol==='Rotativo'?'Comprueba la sección, la materia y el período antes de aceptar.':'ADSP validó el aval. Falta que el rotativo acepte en su cuenta.'}</p>}
          {panel.admin&&q.estado==='revision'&&vigente&&<form onSubmit={e=>{e.preventDefault();void hacer('validar',{id:q.id,aval:true})}}>
            <label><input type="checkbox" required/> Verifiqué con el centro ambas cuentas, la sección, el año, la tanda, la materia y el período.</label>
            <button className="principal" disabled={ocupado}>Validar aval</button>
          </form>}
          <div className="le-linea">
            {panel.admin&&q.estado==='revision'&&boton('rechazar','Rechazar solicitud')}
            {q.rol==='Rotativo'&&q.estado==='invitado'&&vigente&&<>{boton('aceptar','Aceptar invitación',true)}{boton('declinar','Rechazar invitación')}</>}
            {!panel.admin&&(activa||archivo)&&vigente&&<button className="principal" disabled={ocupado} onClick={()=>{decir('');abrir(q.id)}}>{q.rol==='Titular'?'Revisar entregas':'Registrar notas'}</button>}
            {q.rol!=='Rotativo'&&['revision','invitado','activo'].includes(q.estado)&&boton('retirar',activa?'Retirar acceso':'Cancelar solicitud')}
          </div>
        </section>
      })}
    </>)}
  </div>
}

function Lista({q,volver}:{q:Solicitud;volver:()=>void}){
  const [filas,setFilas]=useState<Fila[]>()
  const [edicion,editar]=useState<Record<string,{notas:(number|null)[];version:number}>>({})
  const [mensaje,decir]=useState('')
  const [ocupado,esperar]=useState(false)
  const [filtro,filtrar]=useState('')
  const enCurso=useRef(false)
  const rotativo=q.rol==='Rotativo'
  const cambios=Object.keys(edicion).length>0
  const lectura=useRef(0)
  const cargar=useCallback(async()=>{
    const turno=++lectura.current
    try{
      const nuevas=await consultar<Fila[]>('lista',{id:q.id})
      if(turno===lectura.current)setFilas(nuevas)
    }catch(e){
      if(turno===lectura.current){setFilas(undefined);decir(aviso(e))}
    }
  },[q.id])
  async function refrescar(){
    if(enCurso.current)return
    enCurso.current=true;esperar(true);decir('')
    try{await cargar()}finally{enCurso.current=false;esperar(false)}
  }
  useEffect(()=>{
    let vivo=true
    void cargar()
    // Verifica que el encargo sigue activo sin refrescar encima de borradores.
    const verificar=async()=>{
      try{
        const p=await consultar<{vigente:boolean}>('vigencia',{id:q.id})
        if(!p.vigente)throw Error()
      }catch{if(vivo){lectura.current++;setFilas(undefined);decir('No se pudo confirmar el acceso. Intenta verificarlo de nuevo.')}}
    }
    const t=setInterval(verificar,30000)
    window.addEventListener('focus',verificar)
    return ()=>{vivo=false;clearInterval(t);window.removeEventListener('focus',verificar)}
  },[cargar,q.id])
  useEffect(()=>{
    if(!cambios)return
    function avisar(e:Event){e.preventDefault()}
    function salir(e:Event){if(!confirm('Hay notas sin guardar. ¿Salir sin guardarlas?'))e.preventDefault()}
    window.addEventListener('beforeunload',avisar);window.addEventListener('eline:antes-navegar',salir)
    return ()=>{window.removeEventListener('beforeunload',avisar);window.removeEventListener('eline:antes-navegar',salir)}
  },[cambios])
  const notas=(f:Fila)=>edicion[f.id]?.notas??f.notas??[null,null,null]
  const editable=(f:Fila)=>rotativo&&!['entregada','incorporada'].includes(f.estado)
  const conflicto=(f:Fila)=>!!edicion[f.id]&&edicion[f.id].version!==f.version
  const fueraDeLista=filas&&Object.keys(edicion).some(id=>!filas.some(f=>f.id===id))
  const visibles=(filas??[]).filter(f=>(f.numero+' '+f.nombre).toLowerCase().includes(filtro.trim().toLowerCase()))
  const candidatos=visibles.filter(f=>rotativo?editable(f)&&!conflicto(f)&&notas(f).every(n=>n!==null):f.estado==='entregada')
  async function enviar(accion:string,lote:Fila[]){
    if(enCurso.current||!lote.length)return
    if(accion==='incorporar'&&!confirm('¿Incorporar las notas de '+lote.length+' estudiante(s) a '+q.area+' · '+q.periodo+'? Solo se llenarán filas sin notas.'))return
    enCurso.current=true;esperar(true);decir('')
    try{
      const {data,error}=await supabase.rpc('eline_equipo_v1',{accion,datos:{id:q.id,filas:lote.map(f=>({id:f.id,version:edicion[f.id]?.version??f.version,...(rotativo?{notas:notas(f)}:{})}))}})
      if(error?.code==='42501'){setFilas(undefined);editar({})}
      if(error||data?.cantidad!==lote.length)throw Error(fallos[error?.code??'']||'No se confirmó el guardado. Verifica la lista antes de repetir.')
      editar(prev=>{const otros={...prev};for(const f of lote)delete otros[f.id];return otros})
      decir('Operación confirmada: '+lote.length+' de '+lote.length+'.')
      await cargar()
    }catch(e){decir(aviso(e))}
    finally{enCurso.current=false;esperar(false)}
  }
  function salir(){if(!cambios||confirm('¿Salir sin guardar los cambios?'))volver()}
  return <section>
    <button disabled={ocupado} onClick={salir}>‹ Solicitudes</button>
    <h2>{q.area} · {q.periodo}</h2><p>{q.centro} · {q.seccion} · {q.curso}</p>
    {filas&&<>
      <button disabled={ocupado} onClick={()=>void refrescar()}>Actualizar lista</button>
      {fueraDeLista&&<p role="alert">Cambió la lista. Hay cambios que ya no corresponden a estudiantes activos. No se enviarán.</p>}
      {filas.length===0&&<p>No hay estudiantes activos disponibles para esta sección.</p>}
      <p>{rotativo?'Guarda los borradores parciales y entrega solo las filas completas.':q.estado==='retirado'?'Se retiró el acceso. Puedes incorporar entregas anteriores, pero no devolverlas.':'Revisa las entregas. Devuelve las que necesiten corrección antes de incorporarlas.'}</p>
      <div className="le-linea">
        {rotativo&&<button disabled={ocupado||!filas.some(f=>edicion[f.id])||filas.some(conflicto)} onClick={()=>enviar('borrador',filas.filter(f=>edicion[f.id]))}>Guardar borradores</button>}
        <button className="principal" disabled={ocupado||!candidatos.length} onClick={()=>enviar(rotativo?'entregar':'incorporar',candidatos)}>{rotativo?'Entregar completos':'Incorporar entregas'} ({candidatos.length})</button>
        {!rotativo&&<Link href={'/dashboard/boletines?seccion_id='+q.grupo+'&periodo='+q.periodo+(q.periodo==='P4'?'&modo=anual':'')}>Ir a Boletines</Link>}
      </div>
      <p><b>{filas.filter(f=>f.estado==='incorporada').length} de {filas.length} incorporadas</b> · {filas.filter(f=>f.estado==='entregada').length} por revisar</p>
      <label>Buscar entre {filas.length} estudiantes<input type="search" value={filtro} onChange={e=>filtrar(e.target.value)}/></label>
    </>}
    <p role="status">{mensaje}</p>
    {!filas&&mensaje&&<button disabled={ocupado} onClick={()=>void refrescar()}>Verificar acceso</button>}
    {visibles.map(f=>
      <div key={f.id} className="le-fila">
        <div><b>{f.numero} · {f.nombre}</b><p>{conflicto(f)?'Hay otra versión. Revisa antes de continuar.':edicion[f.id]?'Sin guardar':estados[f.estado]}</p>
          {conflicto(f)&&<button onClick={()=>editar(prev=>{const otros={...prev};delete otros[f.id];return otros})}>Descartar mi cambio y ver la versión guardada</button>}</div>
        <div className="le-notas">{notas(f).map((n,i)=><label key={i}>C{i+1}
          {editable(f)?<input inputMode="numeric" aria-label={f.nombre+' C'+(i+1)} value={n??''} disabled={ocupado} maxLength={3} onChange={e=>{
            const v=e.target.value
            if(v!==''&&(!/^\d{1,3}$/.test(v)||Number(v)>100))return
            editar({...edicion,[f.id]:{version:edicion[f.id]?.version??f.version,notas:notas(f).map((m,j)=>i===j?(v===''?null:Number(v)):m)}})
          }}/>:<strong>{n??'—'}</strong>}
        </label>)}</div>
        <div className="le-linea">
          {editable(f)&&<button disabled={ocupado||conflicto(f)||notas(f).includes(null)} onClick={()=>enviar('entregar',[f])}>Entregar</button>}
          {!rotativo&&f.estado==='entregada'&&<>{q.estado==='activo'&&<button disabled={ocupado} onClick={()=>enviar('devolver',[f])}>Devolver</button>}
            <button disabled={ocupado} onClick={()=>enviar('incorporar',[f])}>Incorporar</button></>}
        </div>
      </div>)}
  </section>
}
