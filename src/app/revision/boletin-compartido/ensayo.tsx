'use client'

import { useReducer, useState } from 'react'
import { avanzar, estados, inicio, hoy, fin, type Rol, type Paso } from './invitacion'
import { areasPrimaria } from '@/lib/asignaturas-notas'
import { periodos, type Periodo } from '../../dashboard/boletines/modelo'
import Registro from './registro'

export type Grupo = {seccion:string;area:string;periodo:Periodo;correo:string;hasta:string}
const base:Grupo={seccion:'A',area:'Educación Física',periodo:'P2',correo:'rotativo@example.invalid',hasta:'2027-01-31'}
const fecha=(t:number)=>new Intl.DateTimeFormat('es-DO',{timeZone:'America/Santo_Domingo',dateStyle:'medium'}).format(t)

export default function Ensayo(){
  const [turno,reiniciar]=useState(0)
  return <Invitacion key={turno} reiniciar={()=>reiniciar(t=>t+1)}/>
}
function Invitacion({reiniciar}:{reiniciar:()=>void}){
  const [rol,cambiar]=useState<Rol>('Titular')
  const [g,editar]=useState(base)
  const [s,accion]=useReducer(avanzar,inicio)
  const [aval,confirmar]=useState(false)
  const [pin,escribir]=useState('')
  const [acepta,aceptar]=useState(false)
  const titular=rol==='Titular',adsp=rol==='ADSP'
  const inicial=s.estado==='inicial',enRevision=s.estado==='revision',invitado=s.estado==='invitado',activo=s.estado==='activo'
  const cerrado=!inicial&&!enRevision&&!invitado&&!activo
  const vencioLink=invitado&&s.enlaceHasta<=s.ahora
  const verLista=(titular&&(activo||cerrado))||(rol==='Rotativo'&&activo&&s.dentro)
  const grupo='5.º '+g.seccion+' · '+(g.seccion==='A'?'Matutina':'Vespertina')
  const subir=()=>{escribir('');aceptar(false);confirmar(false);window.scrollTo(0,0)}
  function ir(r:Rol){cambiar(r);subir()}
  function paso(p:Paso,dato?:string){
    accion({paso:p,rol,dato})
    if(p!=='abrir'||!activo)subir()
  }
  function retirar(){
    if(confirm(activo?'¿Retirar el acceso? Se conservarán las notas entregadas.':'¿Cancelar la solicitud e invalidar la invitación?'))paso('retirar')
  }
  const etapa=inicial?0:enRevision?1:invitado?2:3
  const ficha=inicial?null:<div className="ec-ficha"><b>{grupo} · {g.periodo}</b>{g.area}<br/>{g.correo}<br/>Hasta el {fecha(s.vence)} inclusive</div>
  return <main className="ec">
    <div className="ec-top"><strong>ELINE <span>· Primaria</span></strong><button onClick={reiniciar}>Reiniciar</button></div>
    <header className="ec-hero">
      <small>PRÁCTICA · LISTA COMPARTIDA</small>
      <h1>Invitar a un docente rotativo</h1>
      <p>Datos ficticios. No se envían correos. La práctica se reinicia al recargar.</p>
      <nav aria-label="Simular rol">{(['Titular','ADSP','Rotativo'] as const).map(r=><button key={r} aria-pressed={r===rol} onClick={()=>ir(r)}>{r}</button>)}</nav>
    </header>
    {!cerrado&&<ol className="ec-pasos">{['Solicitud','Aval','Invitación','Notas'].map((t,i)=><li key={t} aria-current={i===etapa?'step':undefined} className={i<etapa?'hecho':''}><b>{i<etapa?'✓':i+1}</b>{t}</li>)}</ol>}
    {titular&&inicial?<div className="ec-grid ec-pedido">
      <form className="ec-box" onSubmit={e=>{e.preventDefault();paso('solicitar',g.hasta)}}>
        <small>01 · TITULAR</small><h2>Solicitar la inclusión</h2>
        <p>El rotativo no necesita una cuenta de ELINE ni una suscripción.</p>
        <label>Correo del rotativo<select aria-label="Correo del rotativo" value={g.correo} onChange={e=>editar({...g,correo:e.target.value})}>
          <option>rotativo@example.invalid</option><option>docente@example.invalid</option></select></label>
        <label>Sección<select aria-label="Sección" value={g.seccion} onChange={e=>editar({...g,seccion:e.target.value})}>
          <option value="A">5.º A · Matutina</option><option value="B">5.º B · Vespertina</option></select></label>
        <label>Asignatura<select aria-label="Asignatura" value={g.area} onChange={e=>editar({...g,area:e.target.value})}>
          {areasPrimaria('5to').map(a=><option key={a}>{a}</option>)}</select></label>
        <div className="ec-plazo">
          <label>Período<select aria-label="Período" value={g.periodo} onChange={e=>editar({...g,periodo:e.target.value as Periodo})}>
            {periodos.map(p=><option key={p}>{p}</option>)}</select></label>
          <label>Acceso hasta<input required type="date" min={hoy} max={fin} value={g.hasta} onChange={e=>editar({...g,hasta:e.target.value})}/></label>
        </div>
        <button className="prim">Solicitar validación a ADSP</button>
      </form>
      <aside className="ec-box"><small>CENTRO DE PRÁCTICA · 2026–2027</small><h2>¿Qué podrá hacer?</h2>
        <p>Tras la validación y la aceptación, verá únicamente la lista de {grupo} y podrá registrar {g.area} de {g.periodo}.</p>
        <div className="ec-ficha"><b>El titular conserva el control</b>Revisa las entregas antes de incorporarlas al boletín. Puedes retirar el acceso en cualquier momento.</div>
        <p>Fecha del ensayo: 1 de enero de 2027. Elige un correo de ejemplo, no uno real.</p>
      </aside>
    </div>:<>
      <div className={'ec-grid ec-tramite'+(verLista?' ec-compacto':'')}>
        <section className="ec-box">
          <small>{rol} · Centro de práctica · 2026–2027</small>
          <h2 role="status">{cerrado?estados[s.estado]:rol==='Rotativo'&&(inicial||enRevision)?'Sin invitaciones':vencioLink?'Enlace vencido':estados[s.estado]}</h2>
          {!inicial&&(rol!=='Rotativo'||activo||invitado)&&ficha}
          {titular&&enRevision&&<button className="prim" onClick={()=>ir('ADSP')}>Simular revisión de ADSP</button>}
          {titular&&invitado&&(vencioLink?<button className="prim" onClick={()=>paso('reenviar')}>Renovar enlace</button>:<button className="prim" onClick={()=>ir('Rotativo')}>Ver correo de práctica</button>)}
          {(titular||adsp)&&(activo||invitado||titular&&enRevision)&&<button className="ec-retirar" onClick={retirar}>{activo?'Retirar acceso':'Cancelar solicitud'}</button>}
          {rol==='Rotativo'&&s.dentro&&activo&&<button onClick={()=>paso('salir')}>Salir y volver más tarde</button>}
          {s.historial.length>0&&rol!=='Rotativo'&&<details className="ec-historial"><summary>Historial de la solicitud</summary>
            <ol>{s.historial.map((h,i)=><li key={i}>{h}</li>)}</ol></details>}
        </section>
        {!verLista&&<section className="ec-box">
          {cerrado?<><h2>Lista cerrada para el invitado</h2><p>El enlace y los códigos ya no dan acceso. Las entregas anteriores quedan con el titular.</p>
            <button onClick={()=>ir('Titular')}>Ver como titular</button></>
          :inicial?<><h2>Primero debe solicitarlo el titular</h2><button className="prim" onClick={()=>ir('Titular')}>Ir al titular</button></>
          :adsp&&enRevision?<><small>02 · ADSP</small><h2>Comprobar el aval del centro</h2>
            <p>Confirma por un canal oficial el correo del invitado, el titular, la sección, la tanda, la asignatura, el período y la vigencia. No necesitas la lista ni las notas.</p>
            <label className="ec-confirmar"><input type="checkbox" checked={aval} onChange={e=>confirmar(e.target.checked)}/>El centro confirmó la asignación de práctica.</label>
            <button className="prim" disabled={!aval} onClick={()=>paso('validar',aval?'aval':'')}>Validar aval</button>
            <button onClick={()=>paso('rechazar')}>Rechazar solicitud</button></>
          :enRevision?<><h2>Lista protegida</h2><p>Hasta que ADSP compruebe el aval no se genera el enlace.</p></>
          :vencioLink?<><h2>Ya no se puede abrir el enlace</h2><p>El titular puede renovarlo sin solicitar otro aval si el permiso sigue vigente.</p>
            {!titular&&<button onClick={()=>ir('Titular')}>Ir al titular</button>}</>
          :adsp||titular?<><h2>{activo?'Asignación aceptada':'Aval confirmado'}</h2>
            <p>{activo?'El titular revisará las entregas.':'El rotativo debe verificar su correo y aceptar. No se incluye ningún nombre de estudiante en el mensaje.'}</p>
            {adsp&&<button className="prim" onClick={()=>ir('Rotativo')}>{activo?'Ir al rotativo':'Ver correo de práctica'}</button>}</>
          :<><small>03 · BUZÓN DE PRÁCTICA</small>
            <h2>{invitado?'ELINE te invita a colaborar':'Retomar mis calificaciones'}</h2>
            {invitado&&!s.codigo?<><p>El enlace es de un solo uso y dura hasta 24 horas, sin pasar la fecha de vencimiento del permiso.</p>
              <button className="prim" onClick={()=>paso('abrir')}>Abrir enlace de un solo uso</button></>:<>
              {activo&&<><p>Tu permiso sigue vigente. No necesitas otra invitación.</p>
                <button onClick={()=>paso('abrir')}>Probar el enlace usado</button></>}
              {s.codigo&&s.ahora<s.codigoHasta?<form onSubmit={e=>{e.preventDefault();if(!invitado||acepta)paso(invitado?'aceptar':'regresar',pin)}}>
                <div className="ec-ficha"><b>Código simulado · 10 minutos</b><output>{s.codigo}</output>
                  <button type="button" onClick={()=>escribir(s.codigo)}>Usar código de práctica</button></div>
                <label>Confirmar correo<input value={pin} onChange={e=>escribir(e.target.value.replace(/\D/g,'').slice(0,6))} placeholder="6 dígitos" inputMode="numeric" autoComplete="off" required/></label>
                {invitado&&<label className="ec-confirmar"><input type="checkbox" checked={acepta} onChange={e=>aceptar(e.target.checked)}/>Acepto colaborar solo en esta asignatura y período.</label>}
                <button className="prim" disabled={pin.length!==6||invitado&&!acepta}>{invitado?'Aceptar invitación':'Volver a mis notas'}</button></form>
                :<>{s.codigo&&<p>El código venció.</p>}<button className="prim" onClick={()=>paso('codigo')}>Solicitar nuevo código</button></>}
            </>}
            {s.error&&<p role="alert">{s.error}</p>}
            {invitado&&<button onClick={()=>paso('declinar')}>Rechazar invitación</button>}
          </>}
        </section>}
      </div>
    </>}
    {titular&&cerrado&&!s.aceptada&&<section className="ec-box"><p>No se compartió la lista. Pulsa Reiniciar para probar otra invitación.</p></section>}
    <Registro grupo={g} rol={rol} visible={verLista&&s.aceptada} activo={activo} volver={()=>ir('Titular')}/>
    {(enRevision||invitado||activo)&&<details className="ec-tiempo"><summary>Probar vencimientos · {fecha(s.ahora)}</summary>
      {s.codigo&&rol==='Rotativo'&&<button onClick={()=>paso('minutos')}>Avanzar 11 minutos</button>}
      <button onClick={()=>paso('dia')}>Avanzar 24 horas</button><button onClick={()=>paso('vencer')}>Simular fin del permiso</button>
    </details>}
  </main>
}
