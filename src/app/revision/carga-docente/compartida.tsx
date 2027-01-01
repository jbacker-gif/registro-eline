import { useState } from 'react'
import { llave, materias, nombres, registrar, vista, type Registro } from '@/lib/carga-docente'
import { IconoAsignatura } from '../../dashboard/icono-asignatura'

const grupo='centro01:26-27:5A:matutina'
const lista=['Estudiante 01','Estudiante 02','Estudiante 03']
const curso=materias('5to')
function inicio():Registro {
  const notas:Record<string,number>={}
  for (const a of curso) lista.forEach((id,i)=>{
    if(a!=='4'||i!==0) notas[llave(id,a)]=80+i+Number(a)
  })
  return {grupo,alumnos:lista,curso,notas,presentes:{},encargos:[
    {grupo,docente:'titular',rol:'titular',areas:curso.filter(a=>a!=='4'),activo:true},
    {grupo,docente:'especialista',rol:'especialista',areas:['4'],activo:true}
  ]}
}
export default function Compartida(){
  const [registro,cambiar]=useState(inicio)
  const [actor,elegir]=useState('especialista')
  const [materia,seleccionar]=useState('4')
  const [aviso,decir]=useState('')
  const a=vista(registro,actor)
  const permisos=registro.encargos[1].activo
  const editable=a.editables.includes(materia)
  return <>
    <div className="encabezado"><div><p className="sobre">CENTRO 01 · MATUTINA</p><h1>5.º A compartido</h1></div></div>
    <p className="suave">Ejemplo independiente · 3 estudiantes ficticios · P2, competencia comunicativa (C1).</p>
    <div className="ejemplos">{['especialista','titular'].map(r=><button key={r} aria-pressed={r===actor} onClick={()=>{elegir(r);seleccionar('4');decir('')}}>{r==='titular'?'Titular':'Especialista'}</button>)}</div>
    <div className="columnas">
    <aside><section className="saldo">
     <h2>{actor==='especialista'?'Educación Física':'Vista del titular'}</h2>
     <p>{!a.lista?'Sin acceso a la lista. El centro no ha autorizado tu participación.':actor==='especialista'?'Digita la nota pendiente y pasa a Titular para ver el resultado.':'Revisa las notas del especialista y registra la asistencia del grupo.'}</p>
     {a.lista&&<p><strong>{a.pendientes}</strong> {a.pendientes===1?'nota pendiente':'notas pendientes'} en tu vista</p>}
    </section>
    <details open><summary>Autorización del centro</summary><p>Este control simula una autorización del centro. No estará en el perfil docente.</p>
    <label className="acceso"><input type="checkbox" checked={permisos} onChange={e=>{const activo=e.target.checked;cambiar({...registro,encargos:registro.encargos.map(v=>v.rol==='especialista'?{...v,activo}:v)});decir('')}}/>Autorizar al especialista</label></details>
    <button className="vinculo" onClick={()=>{cambiar(inicio());elegir('especialista');seleccionar('4');decir('')}}>Restablecer ejemplo</button></aside>
    <section className="lista compartida">
    {a.lista?<>
    <h2>Lista de la sección</h2>
    <div className="busca"><IconoAsignatura nombre={nombres[+materia]}/>
     {a.consolidar?<select aria-label="Asignatura" value={materia} onChange={e=>{seleccionar(e.target.value);decir('')}}>{a.visibles.map(i=><option key={i} value={i}>{nombres[+i]}</option>)}</select>:<b>{nombres[+materia]}</b>}
    </div>
    <p className="suave">{editable?'Escribe una nota de 0 a 100. Los cambios solo afectan este ejemplo.':'Solo consulta. La nota la registra el especialista autorizado.'}</p>
    {a.filas.map(f=>{
      const m=f.materias.find(i=>i.area===materia)!
      return <div className="nota" key={actor+materia+f.alumno}><b>{f.alumno}</b>
       {m.editable?<form onSubmit={e=>{e.preventDefault();const valor=Number(new FormData(e.currentTarget).get('calificacion'))
        cambiar(registrar(registro,actor,{grupo,tipo:'nota',alumno:f.alumno,area:materia,valor}))
        decir(f.alumno+' · '+nombres[+materia]+': '+valor+' guardado en el ejemplo.')}}>
        <input name="calificacion" type="number" inputMode="numeric" aria-label={'Nota de '+f.alumno} min="0" max="100" required defaultValue={m.valor??''}/><button className="ligero">Guardar</button></form>:<span className="cuenta">{m.valor??'Pendiente'}</span>}
       {a.asistencia&&<label>Asistencia de hoy<select aria-label={'Asistencia de '+f.alumno} value={f.presente===undefined?'':f.presente?'P':'A'} onChange={e=>{
         cambiar(registrar(registro,actor,{grupo,tipo:'asistencia',alumno:f.alumno,valor:e.target.value==='P'}));decir('Asistencia actualizada en este ejemplo.')
       }}><option disabled value="">Sin registrar</option><option value="P">Presente</option><option value="A">Ausente</option></select></label>}
      </div>
    })}
    <p role="status" className="aviso">{aviso}</p>
    {a.consolidar&&<div className="resumen"><b>Consolidado de C1 · P2</b><p>{curso.length*lista.length-a.pendientes} de {curso.length*lista.length} notas · {a.filas.filter(f=>f.presente!==undefined).length} de 3 asistencias registradas.</p><p>Este ejemplo no genera un boletín final.</p></div>}
    </>:<><h2>Acceso pendiente</h2><p className="suave">Activa el permiso en el ejemplo del centro. Elegir un plan no da acceso a otros grupos.</p></>}
    </section></div>
  </>
}
