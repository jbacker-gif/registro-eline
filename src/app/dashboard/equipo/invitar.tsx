import { useState } from 'react'
import { areasPrimaria } from '@/lib/asignaturas-notas'

export type Seccion = {id:string; grado:string; identificador:string; tanda:string; ano_escolar:string}
type Datos = {seccion:string; area:string; periodo:string; codigo:string}
type Props = {
  grupos:Seccion[]; grupo:string; elegir:(id:string)=>void
  ocupado:boolean; solicitar:(datos:Datos)=>void; ejemplo?:string
}

export function Invitar({grupos,grupo,elegir,ocupado,solicitar,ejemplo}:Props){
  const [codigo,cambiar]=useState('')
  const seleccion=grupos.find(g=>g.id===grupo)
  if(!seleccion)return <p>Necesitas una sección activa de Primaria.</p>
  const valido=ejemplo ? codigo===ejemplo : /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(codigo)
  return <form key={grupo} onSubmit={e=>{
    e.preventDefault()
    if(!valido||ocupado)return
    const form=new FormData(e.currentTarget)
    const area=String(form.get('area')), periodo=String(form.get('periodo'))
    if(!confirm('¿Solicitar a ADSP la validación para '+seleccion.grado+' '+seleccion.identificador+' · '+seleccion.tanda+' · '+seleccion.ano_escolar+' · '+area+' · '+periodo+'? El docente aún no verá la lista.'))return
    solicitar({seccion:grupo,area,periodo,codigo})
  }}>
    <p>Pide al rotativo su código de ELINE. No necesitas su contraseña ni enviarle los nombres de los estudiantes.</p>
    <fieldset disabled={ocupado}>
      <label>Sección<select name="seccion" value={grupo} onChange={e=>{cambiar('');elegir(e.target.value)}}>{grupos.map(g=><option key={g.id} value={g.id}>{g.grado} {g.identificador} · {g.tanda} · {g.ano_escolar}</option>)}</select></label>
      <label>Materia<select name="area" required defaultValue=""><option value="">Selecciona</option>{(ejemplo?['Educación Física']:areasPrimaria(seleccion.grado)).map(a=><option key={a}>{a}</option>)}</select></label>
      <label>Período<select name="periodo" required defaultValue=""><option value="">Selecciona</option>{(ejemplo?['P2']:['P1','P2','P3','P4']).map(p=><option key={p}>{p}</option>)}</select></label>
      {ejemplo&&<button type="button" onClick={()=>cambiar(ejemplo)}>Usar código de práctica</button>}
      <label>Código del rotativo<input name="codigo" required autoComplete="off" spellCheck={false} maxLength={80} placeholder="Pega el código aquí" value={codigo} onChange={e=>cambiar(e.target.value.trim())}/></label>
      {codigo&&!valido&&<p role="alert">{ejemplo?'Usa solo el código de práctica.':'El código está incompleto o el formato no es válido. Pide al rotativo que lo copie de nuevo.'}</p>}
      <button className="principal prim" disabled={!valido||ocupado}>Solicitar validación a ADSP</button>
    </fieldset>
  </form>
}
