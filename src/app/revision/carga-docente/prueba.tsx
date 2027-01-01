'use client'
import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { catalogo, claveGrupo, conflictoExtendida, coste, evaluar, grados, materias, nombres, tandas, type Grupo, type Plan } from '@/lib/carga-docente'
import { IconoAsignatura } from '../../dashboard/icono-asignatura'
import Compartida from './compartida'

const ano='2026-2027'
const opciones=['Dos tandas','Rotativo','Mixto','Tres tandas','Extendida']
const nuevo=(grado=5,letra='A',tanda=0,cantidad=36,areas:string[]|null=null):Grupo=>({
  centro:'Centro 01',ano,grado:grados[grado-1],letra,tanda:tandas[tanda],cantidad,areas,
})
const secciones = (area:string,n:number)=>Array.from({length:n},(_,i)=>nuevo(4+Math.floor(i/4),'ABCD'[i%4],i%2,32+i,[area]))
function casos(){
  return [
    [nuevo(),nuevo(5,'B',1,41)],
    secciones('4',12),
    [nuevo(3,'A',0,38),...secciones('1',4).map(g=>({...g,tanda:tandas[1]}))],
    [nuevo(),nuevo(5,'B',1,41),nuevo(6,'A',2,29)],
    [nuevo(2,'A',3,32)]
  ]
}
type Escenario={grupos:Grupo[];plan:Plan}
function inicio():Escenario[]{return casos().map((grupos,i)=>({grupos,plan:i===3?'ampliado':'base'}))}
const titulo=(g:Grupo)=>(grados.indexOf(g.grado)+1)+'.º '+g.letra
const etiqueta=(g:Grupo)=>g.areas===null?'Todas las asignaturas':g.areas.map(id=>nombres[Number(id)]).join(' · ')
const key='eline:revision:carga:v1'
function validos(v:Escenario[]){
  return Array.isArray(v)&&v.length===opciones.length&&v.every(x=>
    (x.plan==='base'||x.plan==='ampliado')&&Array.isArray(x.grupos)&&x.grupos.every((g:Grupo)=>['Centro 01','Centro 02'].includes(g.centro))&&!evaluar(x.grupos,x.plan,ano).error)
}
const caminos={
  editar:'M15 5l4 4M4 20l4-1L21 6l-3-3L5 16z',
  sumar:'M5 12h14M12 5v14',
  volver:'M3 11a9 9 0 1 1 3 8M3 4v7h7',
  grupo:'M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 20c0-8 14-8 14 0M16 5a3 3 0 0 1 0 6m2 4q4 1 4 5',
  mirar:'m9 6 6 6-6 6',
  salir:'M6 6l12 12M18 6 6 18'
}
function Simbolo({tipo}:{tipo:keyof typeof caminos}){
  return <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={caminos[tipo]}/></svg>
}
function Editor({actual,guardar,cerrar,eliminar,lista,plan}:{actual:Grupo;guardar:(g:Grupo,p:Plan)=>void;cerrar:()=>void;eliminar?:()=>void;lista:Grupo[];plan:Plan}){
  const dialog=useRef<HTMLDialogElement>(null)
  const [g,set]=useState(actual)
  const [modo,cambiar]=useState(plan)
  const [confirmar,quitar]=useState(false)
  useEffect(()=>{const d=dialog.current!;d.showModal();return ()=>d.close()},[])
  const campos=(p:Partial<Grupo>)=>{set({...g,...p});quitar(false)}
  const resultado=evaluar([...lista,g],modo,ano)
  const m=materias(g.grado)
  const completa=coste(g)===8
  const bloqueadas=tandas.filter(t=>conflictoExtendida([...lista,{...g,tanda:t,areas:null}]))
  const sinHorario=bloqueadas.length===tandas.length
  const conExtendida=lista.some(x=>x.tanda==='Jornada Extendida'&&coste(x)===8)
  return <dialog className="editor" ref={dialog} onCancel={cerrar} aria-labelledby="titulo-grupo">
    <form onSubmit={e=>{e.preventDefault();if(!resultado.error&&!confirmar)guardar(g,modo)}}>
    <header><h2 id="titulo-grupo">{eliminar?'Editar sección':'Agregar sección'}</h2><button type="button" aria-label="Cerrar" onClick={cerrar}><Simbolo tipo="salir"/></button></header>
    <div className="cuerpo">
    <div className="pares">
    <label>Centro<select value={g.centro} onChange={e=>campos({centro:e.target.value})}><option>Centro 01</option><option>Centro 02</option></select></label>
    <label>Tanda<select value={g.tanda} onChange={e=>campos({tanda:e.target.value})}>{tandas.map(t=><option key={t} disabled={completa&&bloqueadas.includes(t)}>{t}</option>)}</select></label>
    </div>
    {conExtendida&&<p className="aviso">{sinHorario?'Ya cubres la jornada extendida y la noche. Solo puedes añadir asignaturas sueltas.':'La jornada extendida ocupa mañana y tarde. La única sección completa adicional es nocturna.'}</p>}
    <div className="tercia">
    <label>Grado<select value={g.grado} onChange={e=>{const grado=e.target.value;campos({grado,areas:g.areas?.filter(a=>materias(grado).includes(a))??null})}}>{grados.map((grado,i)=><option key={grado} value={grado}>{i+1}.º</option>)}</select></label>
    <label>Sección<select value={g.letra} onChange={e=>campos({letra:e.target.value})}>{'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(l=><option key={l}>{l}</option>)}</select></label>
    <label>Estudiantes<input type="number" min="1" max="45" required value={g.cantidad||''} onChange={e=>campos({cantidad:Number(e.target.value)})}/></label>
    </div>
    <h3>¿Qué asignaturas impartes?</h3>
    <div className="doble"><button type="button" disabled={sinHorario} aria-pressed={!g.areas} onClick={()=>campos({areas:null})}>Todas</button><button type="button" aria-pressed={!!g.areas} onClick={()=>campos({areas:g.areas??[]})}>Solo algunas</button></div>
    {g.areas?<div className="asigs">{catalogo.filter(c=>m.includes(c.id)).map(c=>
      <label key={c.id}><input type="checkbox" checked={g.areas!.includes(c.id)} onChange={e=>campos({areas:e.target.checked?[...g.areas!,c.id]:g.areas!.filter(a=>a!==c.id)})}/><IconoAsignatura nombre={c.nombre}/>{c.nombre}</label>)}</div>:<p className="suave">{m.length} asignaturas del grado · Equivale a 8 cupos.</p>}
    {eliminar&&<button type="button" className="peligro" onClick={()=>quitar(!confirmar)}>{confirmar?'Cancelar retiro':'Quitar de mi ejemplo'}</button>}
    </div>
    <footer>
    {confirmar?<button type="button" className="boton rojo" onClick={eliminar}>Confirmar retiro de {titulo(actual)}</button>:<>
    <p role="status" className={resultado.error?'alerta':'bien'}>{resultado.error||('Usarías '+resultado.usados+' de '+resultado.cupo+' cupos.')}</p>
    {!conflictoExtendida([...lista,g])&&resultado.usados>16&&resultado.usados<=24&&modo==='base'&&<button type="button" className="ligero" onClick={()=>cambiar('ampliado')}>Probar ampliado · RD$350 / mes</button>}
    <button type="submit" className="boton" disabled={!!resultado.error}>Guardar en el ejemplo</button>
    </>}
    </footer>
    </form>
  </dialog>
}
export default function Prueba(){
  const [ejemplos,cambiar]=useState(inicio)
  const [indice,elegir]=useState(0)
  const [editor,editar]=useState<number|null>(null)
  const [mensaje,avisar]=useState('')
  const [vista,abrir]=useState(false)
  const [listo,cargado]=useState(false)
  useEffect(()=>{
    const frame=requestAnimationFrame(()=>{
    try{
      const s=JSON.parse(sessionStorage.getItem(key)||'null')
      if(s&&validos(s.ejemplos)&&Number.isInteger(s.indice)&&s.ejemplos[s.indice]){
        cambiar(s.ejemplos);elegir(s.indice)
      }
    }catch{}
    if(new URLSearchParams(window.location.search).get('ejemplo')==='extendida') elegir(opciones.indexOf('Extendida'))
    cargado(true)
    })
    return ()=>cancelAnimationFrame(frame)
  },[])
  useEffect(()=>{if(listo)try{sessionStorage.setItem(key,JSON.stringify({ejemplos,indice}))}catch{}},[ejemplos,indice,listo])
  const {grupos,plan}=ejemplos[indice]
  const {cupo,precio,usados,restan}=evaluar(grupos,plan,ano)
  function aplicar(nuevos:Grupo[],p:Plan,m:string){
    const control=evaluar(nuevos,p,ano)
    if(control.error){avisar(control.error);return}
    cambiar(ejemplos.map((x,i)=>i===indice?{grupos:nuevos,plan:p}:x));avisar(m);editar(null)
  }
  const completos=grupos.filter(g=>coste(g)===8).length
  const extendida=grupos.some(g=>g.tanda==='Jornada Extendida'&&coste(g)===8)
  const noche=grupos.some(g=>g.tanda==='Nocturna'&&coste(g)===8)
  const propuesta='EFGHIJKLMNOPQRSTUVWXYZABCD'.split('').map(l=>nuevo(4,l,extendida&&!noche?2:1,36,extendida&&noche?[]:null)).find(g=>!grupos.some(e=>claveGrupo(e)===claveGrupo(g)))!
  const tipo=!grupos.length?'Sin secciones':completos===grupos.length?'Titular':completos?'Mixto':'Rotativo'
  return <div className="cd">
   <div className="mast"><div><Image src="/eline-panel/eline.webp" width={40} height={40} alt="ELINE" unoptimized/><strong>ELINE</strong><span>Primaria</span><small>Vista previa · Sin cobros</small></div></div>
   <main>
   <nav aria-label="Vista de trabajo"><button aria-pressed={!vista} onClick={()=>abrir(false)}>Mi carga docente</button><button aria-pressed={vista} onClick={()=>abrir(true)}>Sección compartida</button></nav>
   <div hidden={!vista}><Compartida/></div>
   {!vista&&<>
     <div className="encabezado"><div><p className="sobre">AÑO ESCOLAR 2026–2027</p><h1>Mis secciones</h1></div>
     <button className="ligero" onClick={()=>{const x=inicio()[indice];aplicar(x.grupos,x.plan,'Ejemplo restablecido.')}}><Simbolo tipo="volver"/>Restablecer</button></div>
     <p className="suave">Prueba un ejemplo y ajústalo a tu horario. Solo se usan datos ficticios.</p>
     <div className="ejemplos">{opciones.map((o,i)=><button key={o} aria-pressed={indice===i} onClick={()=>{elegir(i);avisar('')}}>{o}</button>)}</div>
     <div className="columnas">
      <aside>
        <section className="saldo">
         <div><span>ELINE Docente · {tipo}</span><b>RD${precio} <small>/ mes</small></b></div>
         <p><strong>{usados}</strong> de {cupo} cupos utilizados</p>
         <div className="tiras" aria-hidden="true">{Array.from({length:cupo},(_,i)=><i key={i} className={i<usados?'lleno':''}/>)}</div>
         <p>{restan===0?'Cupo completo':restan===1?'Puedes agregar una asignatura.':'Puedes agregar '+restan+' asignaturas.'}</p>
         <div className="doble">{(['base','ampliado'] as Plan[]).map(p=><button key={p} aria-pressed={plan===p} onClick={()=>{if(p==='base'&&usados>16){avisar('Quita '+(usados-16)+' cupos antes de volver al plan base. Conservamos tus secciones.');return}aplicar(grupos,p,'Simulación actualizada. Sin cobros.')}}>{p==='base'?'Base · 16':'Ampliado · 24'}</button>)}</div>
        </section>
        <p role="status" className="aviso">{mensaje}</p>
        <details><summary>¿Cómo se calcula mi cupo?</summary>
         <p>Una sección completa ocupa 8 cupos, incluso si el grado tiene 7 asignaturas. Al seleccionar todas por separado también cuenta como completa.</p><p>Una materia en cuatro secciones ocupa 4 cupos. Cada sección admite hasta 45 estudiantes.</p><p>El saldo de ELINE‑IA es del docente y no se multiplica por sección. Los precios son de prueba. Los cambios se mantienen solo en esta pestaña.</p></details>
        <button className="vinculo" onClick={()=>{abrir(true);window.scrollTo(0,0)}}>Probar una sección compartida <Simbolo tipo="mirar"/></button>
      </aside>
      <section className="lista">
       <div className="fila"><h2>{grupos.length===1?'1 sección':grupos.length+' secciones'}</h2><button className="boton" onClick={()=>editar(-1)}><Simbolo tipo="sumar"/>Agregar sección</button></div>
       {extendida&&<p className="suave" style={{marginBottom:'1rem'}}>{noche?'Jornada extendida y nocturna cubiertas. No cabe otra sección completa.':'La jornada extendida cubre mañana y tarde. Solo puedes agregar otra sección completa de noche.'}</p>}
       {!grupos.length&&<p className="suave">Usa «Agregar sección» para empezar.</p>}
       {grupos.map((g,i)=><button key={claveGrupo(g)} className="tarjeta" onClick={()=>editar(i)} aria-label={'Editar '+titulo(g)+' '+g.tanda+' '+g.centro}>
       {g.areas?.length===1?<IconoAsignatura nombre={etiqueta(g)}/>:<span className="curso"><Simbolo tipo="grupo"/></span>}
       <span className="cosa"><b>{titulo(g)} <em>{g.tanda}</em></b><span>{etiqueta(g)}</span><small>{g.centro} · {g.cantidad} estudiantes</small></span>
       <span className="cuenta">{coste(g)} {coste(g)===1?'cupo':'cupos'}</span><Simbolo tipo="editar"/>
       </button>)}
      </section>
     </div>
   </>}
   {editor!==null&&<Editor actual={grupos[editor]??propuesta} plan={plan} lista={grupos.filter((_,i)=>i!==editor)} cerrar={()=>editar(null)}
      eliminar={editor<0?undefined:()=>aplicar(grupos.filter((_,i)=>i!==editor),plan,'Sección retirada del ejemplo.')}
      guardar={(g,p)=>aplicar(editor<0?[...grupos,g]:grupos.map((x,i)=>i===editor?g:x),p,'Sección guardada en esta pestaña.')}/>}
   </main>
  </div>
}
