'use client'

import { avanzar, estados, inicio, type Paso, type Rol } from './invitacion'
import { Invitar } from '../../dashboard/equipo/invitar'
import { useState } from 'react'
import { areasPrimaria } from '@/lib/asignaturas-notas'
import { claveNota } from '@/lib/notas-seguras'
import { listarFaltas } from '@/lib/revision-boletines'
import { construir, competencias, type Datos } from '../../dashboard/boletines/modelo'
import { BoletinDePeriodo } from '../../dashboard/boletines/documentos'

// Demostración cerrada: no se conecta a cuentas ni a datos de la escuela.
const asignaturas = areasPrimaria('5to').map((nombre,i)=>({nombre,id:'a'+i}))
const materia=asignaturas.find(a=>a.nombre==='Educación Física')!
const estudiantes = Array.from({length:40},(_,i)=>({
  id:'e'+i, numero_orden:i+1, nombre_completo:'Estudiante '+String(i+1).padStart(2,'0'), seccion_id:'5A'
}))
const llave=(alumno:string,area:string,c:typeof competencias[number])=>claveNota({
  estudiante_id:alumno,asignatura_id:area,competencia:c,periodo:'P2'
})
const inicial=()=>Object.fromEntries(estudiantes.map((e,i)=>[e.id,[String(81+i%10),String(83+i%11),i?String(85+i%12):'']]))
export default function Ensayo(){
  const [rol,como]=useState<Rol>('Rotativo')
  const [codigo,crear]=useState('')
  const [incorporadas,incorporar]=useState<Record<string,boolean>>({})
  const [solicitud,actualizar]=useState(inicio)
  const [aval,confirmar]=useState(false)
  const acceso=solicitud.estado
  const nuevo=['inicial','rechazado','declinado','retirado'].includes(acceso)
  const [notas,guardar]=useState<Record<string,string[]>>(inicial)
  const [entregadas,entregar]=useState<Record<string,string[]>>({})
  const [observaciones,aprobar]=useState<Record<string,string>>({})
  const [indice,elegir]=useState(0)
  const [ver,abrir]=useState(false)
  const [mensaje,decir]=useState('')
  const [borrador,escribir]=useState('Se recomienda continuar practicando actividades de coordinación y equilibrio en casa.')
  const titular=rol==='Titular'
  const activo=acceso==='activo'
  const rotativoActivo=rol==='Rotativo'&&activo
  function paso(accion:Paso){
    if(accion==='solicitar'&&!codigo)return
    if(accion==='solicitar')crear('')
    actualizar(anterior=>avanzar(anterior,rol,accion,aval))
    confirmar(false);decir('');abrir(false);window.scrollTo(0,0)
  }
  const alumno=estudiantes[indice]
  const id=alumno.id
  const envio=entregadas[id]
  const fila=notas[id]
  const total=Object.keys(entregadas).length
  function cambiar(n:number){
    elegir(n);abrir(false);decir('')
    escribir(observaciones[estudiantes[n].id]??'Se recomienda continuar practicando actividades de coordinación y equilibrio en casa.')
  }
  function cambioRol(r:Rol){como(r);confirmar(false);cambiar(indice);window.scrollTo(0,0)}
  function reiniciar(){
    como('Rotativo');crear('');incorporar({});actualizar(inicio);confirmar(false);guardar(inicial());entregar({});aprobar({})
    elegir(0);abrir(false);decir('Ejemplo restablecido.')
    escribir('Se recomienda continuar practicando actividades de coordinación y equilibrio en casa.')
  }
  const valores=new Map<string,number>()
  asignaturas.forEach((area,i)=>competencias.forEach((c,j)=>{
    if(area.id!==materia.id) valores.set(llave(id,area.id,c),76+(i*4+j+indice)%23)
    else if(envio&&incorporadas[id]) valores.set(llave(id,area.id,c),Number(envio[j]))
  }))
  const datos:Datos={
    usuario:'titular',seccion:{id:'5A',identificador:'A',nivel:'Primaria',grado:'5to',ano_escolar:'2026-2027'},
    estudiantes,colegio:{id:'demo',nombre:'Centro de práctica · Datos ficticios'},
    perfil:{id:'titular',nombre_completo:'Titular de 5.º A'},asignaturas,notas:valores,
    observaciones:observaciones[id]?[{estudiante_id:id,periodo:'P2',estado:'aprobada',observacion_final:observaciones[id],actualizado_en:null}]:[],
    informes:[],asistencias:new Map([[id,[{fecha:'2026-11-09',estado:'P'},{fecha:'2026-11-10',estado:'P'}]]]),bloqueados:[]
  }
  const boletin=titular?construir(datos,{modo:'periodo',periodo:'P2',fecha:'',incluir:['P2']},alumno):null
  const completo=!!boletin&&!listarFaltas(boletin.filasBoletin,['P2']).length
  const listo=completo&&!!observaciones[id]&&observaciones[id]===borrador.trim()
  const valida=(f:string[])=>f.length===3&&f.every(v=>/^([0-9]{1,2}|100)$/.test(v))
  function enviar(lote:boolean){
    if(!rotativoActivo)return
    const candidatos=(lote?estudiantes:[alumno]).filter(e=>!entregadas[e.id]&&valida(notas[e.id]))
    entregar({...entregadas,...Object.fromEntries(candidatos.map(e=>[e.id,notas[e.id]]))})
    decir(lote?'Entregadas: '+candidatos.length+'. Pendientes: '+(40-total-candidatos.length)+'.':'Notas entregadas al titular.')
  }
  function devolver(){
    if(!titular||!activo||!envio||incorporadas[id])return
    const nuevas={...entregadas};delete nuevas[id];entregar(nuevas)
    const textos={...observaciones};delete textos[id];aprobar(textos)
    abrir(false);decir('Se devolvió solo esta fila. Revisa de nuevo la observación cuando recibas las notas.')
  }
  return <main className="ec">
    <div className="ec-top"><strong>ELINE <span>· Primaria</span></strong><button onClick={reiniciar}>Reiniciar</button></div>
    <header className="ec-hero">
      <small>5.º A　/　MATUTINA　/　P2</small>
      <h1>Una lista, un boletín</h1>
      <p>Ensayo con datos ficticios. Empieza como rotativo. El código de práctica solo sirve aquí y todo se reinicia al recargar.</p>
      <nav aria-label="Simular rol">{(['Rotativo','Titular','ADSP'] as const).map(r=><button key={r} aria-pressed={r===rol} onClick={()=>cambioRol(r)}>{r}</button>)}</nav>
    </header>
    <div className="ec-grid">
      <div>
        <section className="ec-box">
          <small>EDUCACIÓN FÍSICA · P2</small>
          <h2 aria-live="polite">{nuevo&&rol==='Rotativo'?'Preparar la invitación':estados[acceso]}</h2>
          <p>Centro de práctica · 5.º A · Matutina<br/>Año escolar 2026–2027</p>
          <div className="ec-ficha"><b>Docente invitado</b>Rotativo de práctica · Cuenta 02</div>
          {titular && <>
            {nuevo && <>
              {!codigo?<><p>Pide al rotativo su código antes de invitarlo.</p>
                <button className="prim" onClick={()=>cambioRol('Rotativo')}>Ir al rotativo</button></>:<>
                <h2>Soy titular · Invitar</h2>
                <p>Para este ensayo selecciona Educación Física y P2.</p>
                <Invitar grupos={[{id:'5A',grado:'5to',identificador:'A',tanda:'Matutina',ano_escolar:'2026-2027'}]}
                  grupo="5A" elegir={()=>{}} ocupado={false} ejemplo={codigo} solicitar={()=>paso('solicitar')}/>
              </>}
            </>}
            {acceso==='revision' && <button className="prim" onClick={()=>cambioRol('ADSP')}>Simular revisión de ADSP</button>}
            {acceso==='invitado' && <button className="prim" onClick={()=>cambioRol('Rotativo')}>Ver invitación del rotativo</button>}
            {activo && <p>El rotativo solo ve la lista y sus notas. Si retiras el acceso, conservarás las entregas.</p>}
            {!nuevo && <button className="borde" onClick={()=>paso('retirar')}>{activo?'Retirar acceso':'Cancelar solicitud'}</button>}
          </>}
          {rol==='Rotativo' && (nuevo?<><h2>Soy rotativo · Obtener código</h2>
            <p>En ELINE, el código sirve una sola vez durante 24 horas. Compártelo únicamente con el titular.</p>
            {!codigo?<button className="prim" onClick={()=>crear('PRACTICA-5A')}>Crear código</button>:<>
              <output className="ec-ficha">{codigo}</output>
              <button className="prim" onClick={()=>cambioRol('Titular')}>Pasar al titular</button>
            </>}
          </>:acceso==='invitado'?<>
            <p>ADSP confirmó el aval. Al aceptar, podrás registrar solo Educación Física de P2 en esta sección.</p>
            <button className="prim" onClick={()=>paso('aceptar')}>Aceptar invitación</button>
            <button onClick={()=>paso('declinar')}>Rechazar invitación</button>
          </>:<p>{activo?'Entrega al titular las filas completas de tu materia.':'No tienes acceso a la lista ni a las calificaciones.'}</p>)}
          {rol==='ADSP' && <p>Solo se revisa la asignación. ADSP no necesita ver estudiantes ni calificaciones.</p>}
          {solicitud.historial.length>0 && <details className="ec-historial"><summary>Historial de la solicitud</summary>
            <ol>{solicitud.historial.map((linea,i)=><li key={i}>{linea}</li>)}</ol></details>}
        </section>
        {(titular||rotativoActivo)&&<section className="ec-box">
          <small>ENTREGAS DE EDUCACIÓN FÍSICA</small>
          <h2>{total} de 40 estudiantes</h2><progress max={40} value={total}/>
          <label>Lista de la sección<select value={indice} onChange={e=>cambiar(Number(e.target.value))}>
            {estudiantes.map((e,i)=><option value={i} key={e.id}>{e.nombre_completo} · {incorporadas[e.id]?'Incorporado':entregadas[e.id]?'Entregado':'Pendiente'}</option>)}
          </select></label>
          {total<40&&<button className="borde" onClick={()=>cambiar(estudiantes.findIndex(e=>!entregadas[e.id]))}>Ir al primer pendiente</button>}
        </section>}
      </div>
      <section className="ec-box">
        {rol==='ADSP'?<>
          <small>ADSP · VALIDACIÓN DE PRÁCTICA</small>
          {acceso==='revision'?<>
            <h2>Comprobar el aval del centro</h2>
            <p>Verifica con un contacto oficial del centro la cuenta del docente, la sección, la tanda, el año, la materia y el período. Si algún dato no coincide, rechaza la solicitud.</p>
            <label className="ec-confirmar"><input type="checkbox" checked={aval} onChange={e=>confirmar(e.target.checked)}/>El centro confirmó esta asignación ficticia.</label>
            <button className="prim" disabled={!aval} onClick={()=>paso('validar')}>Validar aval</button>
            <button onClick={()=>paso('rechazar')}>Rechazar solicitud</button>
          </>:acceso==='invitado'?<>
            <h2>Aval verificado</h2>
            <p>La lista seguirá protegida hasta que acepte el docente invitado.</p>
            <button className="prim" onClick={()=>cambioRol('Rotativo')}>Ver invitación del rotativo</button>
          </>:<>
            <h2>Sin solicitudes pendientes</h2>
            <button onClick={()=>cambioRol('Titular')}>Volver al titular</button>
          </>}
        </>:titular?<><small>CONSOLIDACIÓN DEL TITULAR</small><h2>{alumno.nombre_completo} · {completo?'8 de 8':'7 de 8'} áreas</h2>
        <p>{completo?'Calificaciones completas. Revisa la observación antes de aprobarla.':envio?'Revisa la entrega antes de incorporarla.':'Falta la entrega de Educación Física. Los demás estudiantes pueden avanzar.'}</p>
        <div className="ec-row"><b>Asignatura</b><b>C1</b><b>C2</b><b>C3</b></div>
        {boletin?.filasBoletin.map(f=><div key={f.id} className={'ec-row '+(f.id===materia.id?'fisica':'')}><span>{f.nombre}</span>{competencias.map(c=><b key={c}>{f.notas[c].P2??'—'}</b>)}</div>)}
        {envio&&!incorporadas[id]&&<div className="ec-ficha"><b>Entrega pendiente de incorporar</b>
          C1: {envio[0]} · C2: {envio[1]} · C3: {envio[2]}
          <button className="prim" onClick={()=>{incorporar({...incorporadas,[id]:true});decir('Notas incorporadas al boletín de P2.')}}>Incorporar</button>
        </div>}
        {envio&&!incorporadas[id]&&activo&&<button className="borde" onClick={devolver}>Devolver Educación Física para corregir</button>}
        {completo&&<><label>Observación de P2<textarea maxLength={160} rows={3} value={borrador} onChange={e=>{escribir(e.target.value);abrir(false)}}/></label>
          <button className="borde" disabled={listo||!borrador.trim()} onClick={()=>{aprobar({...observaciones,[id]:borrador.trim()});decir('Observación aprobada para este boletín.')}}>{listo?'Observación aprobada':'Aprobar observación'}</button></>}
        <button className="prim" disabled={!listo} onClick={()=>{abrir(!ver);if(!ver)requestAnimationFrame(()=>document.getElementById('muestra')?.scrollIntoView())}}>{ver?'Ocultar boletín':'Ver boletín de P2'}</button>
        </>:rotativoActivo?<><small>ROTATIVO · EDUCACIÓN FÍSICA</small><h2>{alumno.nombre_completo}</h2>
          <p>{incorporadas[id]?'El titular ya incorporó esta entrega.':envio?'Entregado. El titular puede devolver esta fila para corregirla.':'El cero es una nota válida. Una casilla vacía deja al estudiante pendiente.'}</p>
          <div className="ec-inputs">{competencias.map((c,j)=><label key={c}>{c}<input inputMode="numeric" maxLength={3} readOnly={!!envio} value={fila[j]} onChange={e=>{
            if(!rotativoActivo||envio)return
            const v=e.target.value
            if(v!==''&&(!/^\d{1,3}$/.test(v)||Number(v)>100)){decir('Usa un número de 0 a 100.');return}
            guardar({...notas,[id]:fila.map((n,k)=>k===j&&v!==''?String(Number(v)):k===j?'':n)});decir('')
          }}/></label>)}</div>
          <button className="prim" disabled={!!envio||!valida(fila)} onClick={()=>enviar(false)}>Entregar este estudiante</button>
          <button className="borde" disabled={!estudiantes.some(e=>!entregadas[e.id]&&valida(notas[e.id]))} onClick={()=>enviar(true)}>Entregar todos los completos</button>
          <button className="borde" onClick={()=>cambioRol('Titular')}>Volver al titular</button>
        </>:<><h2>Lista protegida</h2><p>Hasta tener autorización y aceptar, no se muestran estudiantes ni calificaciones.</p></>}
        <p role="status">{mensaje}</p>
      </section>
    </div>
    {titular&&boletin&&listo&&ver&&<div id="muestra"><BoletinDePeriodo boletin={boletin} periodo="P2"/></div>}
  </main>
}
