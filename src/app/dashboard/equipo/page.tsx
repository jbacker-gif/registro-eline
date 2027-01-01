'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { areasPrimaria } from '@/lib/asignaturas-notas'
import { anoEscolarCerrado } from '@/lib/ano-escolar'
import { Lista, type Solicitud, fallos, estados, aviso } from './lista'
type Seccion={id:string;grado:string;identificador:string;tanda:string;ano_escolar:string}
import './equipo.css'

type Panel = {disponible:boolean; admin:boolean; solicitudes:Solicitud[];titulares:string[];canal:boolean}
async function consultar<T>(accion:string, datos:object={}):Promise<T>{
  const {data,error}=await supabase.rpc('eline_equipo_v2',{accion,datos})
  if(error||data==null) throw new Error(fallos[error?.code??'']||'Sin confirmación. Actualiza antes de volver a intentar.')
  return data as T
}
export default function Equipo(){
  const [panel,setPanel]=useState<Panel>()
  const [grupos,setGrupos]=useState<Seccion[]>([])
  const [grupo,elegir]=useState('')
  const [intento,limpiar]=useState(0)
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
      .eq('user_id',session.user.id).eq('nivel','Primaria').is('areas_docente',null)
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
      if(accion!=='actualizar')await consultar(accion,datos)
      if(accion==='solicitar'||accion==='habilitar')limpiar(n=>n+1)
      abrir('');await cargar()
      decir(accion==='solicitar'?'Solicitud enviada a ADSP. El rotativo aún no tiene acceso.':accion==='actualizar'?'Solicitudes actualizadas.':'Cambio confirmado.')
    }catch(e){decir(aviso(e))}
    finally{enCurso.current=false;esperar(false)}
  }

  const g=grupos.find(x=>x.id===grupo)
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
    {panel?.disponible&&(actual?<Lista key={actual.id} q={actual} consultar={consultar} volver={()=>abrir('')}/>:<>
      {!panel.canal&&<p className="le-aviso">Correo de invitaciones sin conectar. Se pueden registrar solicitudes, pero no enviarlas ni abrir la lista a nuevos invitados.</p>}
      {panel.admin?<section>
        <h2>Titulares habilitados</h2>
        <p>Verifica el centro y la identidad del titular. Habilitar su cuenta solo le permite solicitar una invitación.</p>
        <form key={intento} onSubmit={e=>{
          e.preventDefault()
          const correo=String(new FormData(e.currentTarget).get('correo')).trim()
          if(confirm('¿Confirmas que verificaste el centro y la identidad de '+correo+' para habilitar esta cuenta como titular?')) void hacer('habilitar',{correo,confirmado:true})
        }}>
          <label>Correo verificado en ELINE<input type="email" name="correo" required maxLength={254}/></label>
          <button className="principal" disabled={ocupado}>Habilitar titular</button>
        </form>
        {panel.titulares.map(c=><div className="le-linea" key={c}>{c}<button disabled={ocupado} onClick={()=>{
          if(confirm('¿Suspender a '+c+' y revocar sus invitaciones y accesos compartidos?'))void hacer('suspender',{correo:c})
        }}>Suspender</button></div>)}
      </section>:<section>
        <h2>Invitar a un docente rotativo</h2>
        <p>No necesita cuenta en ELINE. ADSP confirmará el aval del centro antes de enviar la invitación. Puedes cancelar el acceso en cualquier momento.</p>
        {!g?<p>Necesitas una sección completa de Primaria del año actual.</p>:<form key={grupo+':'+intento} onSubmit={e=>{
          e.preventDefault()
          const d=Object.fromEntries(new FormData(e.currentTarget))
          if(confirm('¿Solicitar el aval de '+String(d.correo)+' para '+g.grado+' '+g.identificador+' · '+g.tanda+' · '+d.area+' · '+d.periodo+' hasta el '+d.vence+'?'))void hacer('solicitar',d)
        }}>
          <fieldset className="le-grid" disabled={ocupado}>
            <label>Sección<select name="seccion" value={grupo} onChange={e=>elegir(e.target.value)}>{grupos.map(x=><option key={x.id} value={x.id}>{x.grado} {x.identificador} · {x.tanda} · {x.ano_escolar}</option>)}</select></label>
            <label>Asignatura<select name="area" required defaultValue=""><option value="">Elegir asignatura</option>{areasPrimaria(g.grado).map(a=><option key={a}>{a}</option>)}</select></label>
            <label>Período<select name="periodo" required defaultValue=""><option value="">Elegir período</option>{['P1','P2','P3','P4'].map(a=><option key={a}>{a}</option>)}</select></label>
            <label>Vigente hasta el final del día (RD)<input name="vence" type="date" required min={new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Santo_Domingo'}).format(new Date())}/></label>
            <label>Correo del rotativo<input name="correo" type="email" maxLength={254} required/></label>
            <button className="principal" disabled={ocupado}>Solicitar validación a ADSP</button>
          </fieldset>
        </form>}
      </section>}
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
          <p>Hasta el {new Date(Date.parse(q.vence)-1).toLocaleDateString('es-DO',{timeZone:'America/Santo_Domingo'})}</p>
          <p>Titular: {q.titular} {q.correoTitular}<br/>Rotativo: {q.rotativo} {q.correoRotativo}</p>
          {vigente&&q.estado==='revision'&&!panel.admin&&<p>Falta que ADSP confirme el aval del centro. El docente invitado aún no ve la lista.</p>}
          {vigente&&q.estado==='invitado'&&<p>{q.enCola?'Invitación pendiente de envío.':'Aval confirmado. Falta que el rotativo acepte.'}</p>}
          {panel.admin&&panel.canal&&vigente&&q.estado==='invitado'&&q.emitido&&Date.now()-Date.parse(q.emitido)>300000&&<button disabled={ocupado} onClick={()=>{if(confirm('¿Invalidar el enlace anterior y solicitar otro?'))void hacer('reenviar',{id:q.id})}}>Renovar enlace</button>}
          {panel.admin&&q.estado==='revision'&&vigente&&<form onSubmit={e=>{e.preventDefault();if(panel.canal&&confirm('¿Solicitar el envío de la invitación a '+q.rotativo+'?'))void hacer('validar',{id:q.id,aval:true})}}>
            <label><input type="checkbox" required/> Verifiqué con el centro ambos correos, la sección, el año, la tanda, la materia y el período.</label>
            <button className="principal" disabled={ocupado||!panel.canal}>Validar aval y solicitar envío</button>
          </form>}
          <div className="le-linea">
            {panel.admin&&q.estado==='revision'&&boton('rechazar','Rechazar solicitud')}

            {!panel.admin&&(activa||archivo)&&<button className="principal" disabled={ocupado} onClick={()=>{decir('');abrir(q.id)}}>{'Revisar entregas'}</button>}
            {['revision','invitado','activo'].includes(q.estado)&&boton('retirar',activa?'Retirar acceso':'Cancelar solicitud')}
          </div>
        </section>
      })}
    </>)}
  </div>
}
