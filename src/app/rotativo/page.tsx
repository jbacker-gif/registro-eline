'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Lista, type Solicitud, fallos, aviso } from '../dashboard/equipo/lista'
import '../dashboard/equipo/equipo.css'

// El invitado no recibe una sesión de Supabase Auth ni usa la sesión del titular.
async function portal<T>(accion:string,datos:object):Promise<T>{
  const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  const r=await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL+'/rest/v1/rpc/eline_rotativo_v2',{
    method:'POST',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
    headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
    body:JSON.stringify({accion,datos}),signal:AbortSignal.timeout(15000),
  })
  const data=await r.json()
  if(!r.ok||data==null)throw Error(fallos[data?.code]||'No fue posible validar el acceso.')
  return data as T
}
type Respuesta={usado?:boolean;esperar?:boolean;pedido?:boolean;invalido?:boolean;sesion?:string;encargo?:Solicitud;ok?:boolean}
export default function Rotativo(){
  const [id,referencia]=useState('')
  const [codigo,escribir]=useState('')
  const [sesion,autenticar]=useState('')
  const [q,mostrar]=useState<Solicitud>()
  const [mensaje,avisar]=useState('')
  const [ocupado,esperar]=useState(false)
  const enlace=useRef('')
  const leyendo=useRef(false)
  const procesado=useRef(false)
  useEffect(()=>{
    if(procesado.current)return
    procesado.current=true
    const partes=location.hash.slice(1).match(/^([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})(?:\.([a-f0-9]{64}))?$/)
    if(!partes){avisar('Abre el enlace de invitación o de regreso que recibiste por correo.');return}
    enlace.current=partes[2]??''
    history.replaceState(history.state,'',location.pathname+'#'+partes[1])
    void Promise.resolve().then(()=>referencia(partes[1]))
  },[])
  const consultar=useCallback(<T,>(a:string,d:object)=>portal<T>(a,{...d,id,sesion}),[id,sesion])
  async function hacer(a:string){
    if(leyendo.current||!id)return
    leyendo.current=true;esperar(true);avisar('')
    try{
      const r=await portal<Respuesta>(a,{id,enlace:enlace.current,sesion,codigo:a==='verificar'?codigo.trim():undefined})
      if(r.usado){enlace.current='';avisar('La invitación ya se utilizó. Para volver, solicita un código nuevo.')}
      else if(r.esperar)avisar('No se pudo solicitar otro código. Espera 90 segundos entre solicitudes. Máximo cuatro por hora.')
      else if(r.pedido)avisar('Revisa tu correo en uno o dos minutos. El código dura 10 minutos.')
      else if(r.invalido)avisar('Código incorrecto o vencido. Verifica el último que recibiste.')
      else if(r.encargo&&r.sesion){autenticar(r.sesion);mostrar(r.encargo);escribir('')}
      else if(a==='aceptar'&&q&&r.ok){enlace.current='';mostrar({...q,estado:'activo'})}
      else if(a==='declinar'&&r.ok){mostrar(undefined);autenticar('');referencia('');avisar('Invitación rechazada.')}
      else if(a==='salir')avisar('Sesión cerrada. Para volver puedes solicitar otro código.')
    }catch(e){avisar(a==='salir'?'Sesión local cerrada. El servidor no confirmó el cierre.':aviso(e))}
    finally{if(a==='salir'){mostrar(undefined);autenticar('');escribir('')};leyendo.current=false;esperar(false)}
  }
  return <main className="lista-equipo">
    <header><small>ELINE · ACCESO DE ROTATIVO</small><h1>Lista compartida</h1>
      <p>Solo puedes registrar las notas de la asignatura y el período autorizados. La sesión dura hasta 45 minutos. Guarda tus borradores antes de salir.</p>
    </header>
    <p role="status">{mensaje}</p>
    {!q&&id&&<section>
      <h2>Verifica tu correo</h2><p>No necesitas una cuenta ni la contraseña del titular.</p>
      <button disabled={ocupado} onClick={()=>hacer('pedir')}>Solicitar código por correo</button>
      <form onSubmit={e=>{e.preventDefault();void hacer('verificar')}}>
        <label>Código de 10 caracteres<input autoComplete="one-time-code" autoCapitalize="characters" maxLength={10} spellCheck={false} value={codigo} onChange={e=>escribir(e.target.value.toUpperCase())}/></label>
        <button className="principal" disabled={ocupado||!/^[A-F0-9]{10}$/.test(codigo)}>Verificar código</button>
      </form>
    </section>}
    {q?.estado==='invitado'&&<section>
      <small>{q.centro}</small><h2>{q.seccion} · {q.area} · {q.periodo}</h2>
      <p>{q.curso} · Hasta el {new Date(Date.parse(q.vence)-1).toLocaleDateString('es-DO',{timeZone:'America/Santo_Domingo'})}</p>
      <p>Acepta únicamente si es tu asignación. Usa la lista solo para registrar calificaciones y no la compartas.</p>
      <div className="le-linea"><button className="principal" disabled={ocupado} onClick={()=>hacer('aceptar')}>Aceptar invitación</button>
      <button disabled={ocupado} onClick={()=>{if(confirm('¿Rechazar la invitación?'))void hacer('declinar')}}>Rechazar</button></div>
    </section>}
    {q?.estado==='activo'&&<Lista key={q.id} q={q} consultar={consultar} volver={()=>void hacer('salir')}/>}
  </main>
}
