'use client'

import type { Rol } from './invitacion'
import type { Grupo } from './ensayo'
import { useState } from 'react'
import { areasPrimaria } from '@/lib/asignaturas-notas'
import { esParcialImprimible } from '@/lib/modos-boletin'
import { claveNota } from '@/lib/notas-seguras'
import { listarFaltas } from '@/lib/revision-boletines'
import { construir, competencias, type Datos } from '../../dashboard/boletines/modelo'
import { BoletinDePeriodo } from '../../dashboard/boletines/documentos'

// Demostración cerrada: no se conecta a cuentas ni a datos de la escuela.
const asignaturas = areasPrimaria('5to').map((nombre,i)=>({nombre,id:'a'+i}))
const estudiantes = Array.from({length:40},(_,i)=>({
  id:'e'+i, numero_orden:i+1, nombre_completo:'Estudiante '+String(i+1).padStart(2,'0'), seccion_id:'5A'
}))
const inicial=()=>Object.fromEntries(estudiantes.map((e,i)=>[e.id,[String(81+i%10),String(83+i%11),i?String(85+i%12):'']]))
const texto='Se recomienda practicar con ejemplos cotidianos y explicar los pasos seguidos en cada actividad.'
export default function Registro({grupo,rol,visible,activo,volver}:{
  grupo:Grupo;rol:Rol;visible:boolean;activo:boolean;volver:()=>void
}){
  const materia=asignaturas.find(a=>a.nombre===grupo.area)!
  const periodo=grupo.periodo
  const llave=(alumno:string,area:string,c:typeof competencias[number])=>claveNota({
    estudiante_id:alumno,asignatura_id:area,competencia:c,periodo
  })
  const [incorporadas,incorporar]=useState<Record<string,boolean>>({})
  const [notas,guardar]=useState<Record<string,string[]>>(inicial)
  const [entregadas,entregar]=useState<Record<string,string[]>>({})
  const [observaciones,aprobar]=useState<Record<string,string>>({})
  const [indice,elegir]=useState(0)
  const [ver,abrir]=useState(false)
  const [aviso,anotar]=useState({rol,texto:''})
  const decir=(texto:string)=>anotar({rol,texto})
  const [borrador,escribir]=useState(texto)
  const titular=rol==='Titular'
  if(!visible)return null
  const rotativoActivo=rol==='Rotativo'&&activo
  const lista=estudiantes.map(e=>({...e,seccion_id:'5'+grupo.seccion}))
  const alumno=lista[indice]
  const id=alumno.id
  const envio=entregadas[id]
  const fila=notas[id]
  const total=Object.keys(entregadas).length
  function cambiar(n:number){
    elegir(n);abrir(false);decir('')
    escribir(observaciones[estudiantes[n].id]??texto)
  }
  const valores=new Map<string,number>()
  asignaturas.forEach((area,i)=>competencias.forEach((c,j)=>{
    if(area.id!==materia.id) valores.set(llave(id,area.id,c),76+(i*4+j+indice)%23)
    else if(envio&&incorporadas[id]) valores.set(llave(id,area.id,c),Number(envio[j]))
  }))
  const datos:Datos={
    usuario:'titular',seccion:{id:'5'+grupo.seccion,identificador:grupo.seccion,tanda:grupo.seccion==='A'?'Matutina':'Vespertina',nivel:'Primaria',grado:'5to',ano_escolar:'2026-2027'},
    estudiantes:lista,colegio:{id:'demo',nombre:'Centro de práctica · Datos ficticios'},
    perfil:{id:'titular',nombre_completo:'Titular de 5.º '+grupo.seccion},asignaturas,notas:valores,
    observaciones:observaciones[id]?[{estudiante_id:id,periodo,estado:'aprobada',observacion_final:observaciones[id],actualizado_en:null}]:[],
    informes:[],asistencias:new Map(),bloqueados:[]
  }
  const boletin=titular?construir(datos,{modo:'periodo',periodo,fecha:'',incluir:[periodo]},alumno):null
  const completo=!!boletin&&!listarFaltas(boletin.filasBoletin,[periodo]).length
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
  return <>
    <div className="ec-grid">
      <div>
        {(titular||rotativoActivo)&&<section className="ec-box">
          <small>ENTREGAS · {grupo.area} · {periodo}</small>
          <h2>{total} de 40 estudiantes</h2><progress max={40} value={total}/>
          <label>Lista de la sección<select value={indice} onChange={e=>cambiar(Number(e.target.value))}>
            {estudiantes.map((e,i)=><option value={i} key={e.id}>{e.nombre_completo} · {incorporadas[e.id]?'Incorporado':entregadas[e.id]?'Entregado':'Pendiente'}</option>)}
          </select></label>
          {total<40&&<button className="borde" onClick={()=>cambiar(estudiantes.findIndex(e=>!entregadas[e.id]))}>Ir al primer pendiente</button>}
        </section>}
      </div>
      <section className="ec-box">
        {titular?<><small>CONSOLIDACIÓN DEL TITULAR</small><h2>{alumno.nombre_completo} · {completo?'8 de 8':'7 de 8'} áreas</h2>
        <p>{completo?'Calificaciones completas. Revisa la observación antes de aprobarla.':envio?'Revisa la entrega antes de incorporarla.':'Falta la entrega de '+grupo.area+'. Los demás estudiantes pueden avanzar.'}</p>
        <div className="ec-row"><b>Asignatura</b><b>C1</b><b>C2</b><b>C3</b></div>
        {boletin?.filasBoletin.map(f=><div key={f.id} className={'ec-row '+(f.id===materia.id?'fisica':'')}><span>{f.nombre}</span>{competencias.map(c=><b key={c}>{f.notas[c][periodo]??'—'}</b>)}</div>)}
        {envio&&!incorporadas[id]&&<div className="ec-ficha"><b>Entrega pendiente de incorporar</b>
          C1: {envio[0]} · C2: {envio[1]} · C3: {envio[2]}
          <button className="prim" onClick={()=>{incorporar({...incorporadas,[id]:true});decir('Notas incorporadas al boletín de '+periodo+'.')}}>Incorporar</button>
        </div>}
        {envio&&!incorporadas[id]&&activo&&<button className="borde" onClick={devolver}>Devolver para corregir</button>}
        {completo&&<><label>Observación de {periodo}<textarea maxLength={160} rows={3} value={borrador} onChange={e=>{escribir(e.target.value);abrir(false)}}/></label>
          <button className="borde" disabled={listo||!borrador.trim()} onClick={()=>{aprobar({...observaciones,[id]:borrador.trim()});decir('Observación aprobada para este boletín.')}}>{listo?'Observación aprobada':'Aprobar observación'}</button></>}
        {esParcialImprimible(periodo)?<button className="prim" disabled={!listo} onClick={()=>{abrir(!ver);if(!ver)requestAnimationFrame(()=>document.getElementById('muestra')?.scrollIntoView())}}>{ver?'Ocultar boletín':'Ver boletín de '+periodo}</button>:
          <p className="ec-ficha">P4 forma parte del cierre anual. No se imprime como parcial. Para emitir el boletín final se deben completar los cuatro períodos y la portada.</p>}
        </>:rotativoActivo?<><small>ROTATIVO · {grupo.area} · {periodo}</small><h2>{alumno.nombre_completo}</h2>
          <p>{incorporadas[id]?'El titular ya incorporó esta entrega.':envio?'Entregado. El titular puede devolver esta fila para corregirla.':'El cero es una nota válida. Una casilla vacía deja al estudiante pendiente.'}</p>
          <div className="ec-inputs">{competencias.map((c,j)=><label key={c}>{c}<input inputMode="numeric" maxLength={3} readOnly={!!envio} value={fila[j]} onChange={e=>{
            if(!rotativoActivo||envio)return
            const v=e.target.value
            if(v!==''&&(!/^\d{1,3}$/.test(v)||Number(v)>100)){decir('Usa un número de 0 a 100.');return}
            guardar({...notas,[id]:fila.map((n,k)=>k===j&&v!==''?String(Number(v)):k===j?'':n)});decir('')
          }}/></label>)}</div>
          {!envio&&<p>El borrador se conserva al salir y volver con otro código en esta misma práctica.</p>}
          <button className="prim" disabled={!!envio||!valida(fila)} onClick={()=>enviar(false)}>Entregar este estudiante</button>
          <button className="borde" disabled={!estudiantes.some(e=>!entregadas[e.id]&&valida(notas[e.id]))} onClick={()=>enviar(true)}>Entregar todos los completos</button>
          <button className="borde" onClick={volver}>Volver al titular</button>
        </>:<><h2>Lista protegida</h2><p>Hasta tener autorización y aceptar, no se muestran estudiantes ni calificaciones.</p></>}
        <p role="status">{aviso.rol===rol?aviso.texto:''}</p>
      </section>
    </div>
    {titular&&boletin&&listo&&ver&&esParcialImprimible(periodo)&&<div id="muestra"><BoletinDePeriodo boletin={boletin} periodo={periodo}/></div>}
  </>
}
