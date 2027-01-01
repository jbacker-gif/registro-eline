'use client'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
export type Solicitud = {
  id:string; grupo?:string; rol:'ADSP'|'Titular'|'Rotativo'; estado:string; centro:string
  seccion:string; curso:string; periodo:string; area:string; vence:string
  emitido?:string; enCola?:boolean; titular:string; rotativo:string; correoTitular?:string; correoRotativo?:string
}

type Fila = {id:string; nombre:string; numero:number; version:number; estado:string; notas:(number|null)[]|null}
export const estados:Record<string,string> = {
  cancelado:'Cancelada', revision:'Pendiente de aval', invitado:'Pendiente de aceptación', activo:'Activa', retirado:'Acceso retirado',
  rechazado:'Aval rechazado', declinado:'Invitación rechazada', pendiente:'Pendiente', borrador:'Borrador',
  entregada:'Entregada', devuelta:'Para corregir', incorporada:'Incorporada',
}
export const fallos:Record<string,string> = {
  '42501':'Acceso no autorizado o vencido. Actualiza las solicitudes.',
  '22023':'Comprueba el correo verificado, el centro, la materia y la fecha de vigencia.',
  '23505':'Ya existe una solicitud para esa materia y período.',
  'PT409':'La fila cambió o ya existen notas. No se sustituyó ninguna. Actualiza para revisar.',
  '55000':'El guardado está en pausa o el año ya cerró.',
  'PGRST202':'La conexión de listas compartidas aún no está habilitada.',
}
export const aviso=(e:unknown)=>e instanceof Error?e.message:'No se confirmó la operación. Verifica antes de repetir.'
export function Lista({q,volver,consultar}:{q:Solicitud;volver:()=>void;consultar:<T>(a:string,d:object)=>Promise<T>}){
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
  },[q.id,consultar])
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
  },[cargar,q.id,consultar])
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
    if(accion==='devolver'&&!confirm('¿Devolver esta fila para corregirla?'))return
    if(accion==='entregar'&&!confirm('¿Entregar '+lote.length+' filas completas al titular? Solo podrás corregir las que te devuelva.'))return
    if(accion==='incorporar'&&!confirm('¿Incorporar las notas de '+lote.length+' estudiante(s) a '+q.area+' · '+q.periodo+'? Solo se llenarán filas sin notas.'))return
    enCurso.current=true;esperar(true);decir('')
    try{
      const data=await consultar<{cantidad:number}>(accion,{id:q.id,filas:lote.map(f=>({id:f.id,version:edicion[f.id]?.version??f.version,...(rotativo?{notas:notas(f)}:{})}))})
      if(data?.cantidad!==lote.length)throw Error('No se confirmó el guardado. Verifica la lista antes de repetir.')
      editar(prev=>{const otros={...prev};for(const f of lote)delete otros[f.id];return otros})
      decir('Operación confirmada: '+lote.length+' de '+lote.length+'.')
      await cargar()
    }catch(e){if(aviso(e)===fallos['42501']){setFilas(undefined);editar({})}decir(aviso(e))}
    finally{enCurso.current=false;esperar(false)}
  }
  function salir(){if(!cambios||confirm('¿Salir sin guardar los cambios?'))volver()}
  return <section>
    <button disabled={ocupado} onClick={salir}>{rotativo?'Cerrar sesión':'‹ Solicitudes'}</button>
    <h2>{q.area} · {q.periodo}</h2><p>{q.centro} · {q.seccion} · {q.curso}</p>
    {filas&&<>
      <button disabled={ocupado} onClick={()=>void refrescar()}>Actualizar lista</button>
      {fueraDeLista&&<p role="alert">Cambió la lista. Hay cambios que ya no corresponden a estudiantes activos. No se enviarán.</p>}
      {filas.length===0&&<p>No hay estudiantes activos disponibles para esta sección.</p>}
      <p>{rotativo?'Guarda los borradores parciales y entrega solo las filas completas.':q.estado==='retirado'?'Se retiró el acceso. Puedes incorporar entregas anteriores, pero no devolverlas.':'Revisa las entregas. Devuelve las que necesiten corrección antes de incorporarlas.'}</p>
      <div className="le-linea">
        {rotativo&&<button disabled={ocupado||!filas.some(f=>edicion[f.id])||filas.some(conflicto)} onClick={()=>enviar('borrador',filas.filter(f=>edicion[f.id]))}>Guardar borradores</button>}
        <button className="principal" disabled={ocupado||!candidatos.length||!!fueraDeLista} onClick={()=>enviar(rotativo?'entregar':'incorporar',candidatos)}>{rotativo?'Entregar completos':filtro?'Incorporar visibles':'Incorporar todas'} ({candidatos.length})</button>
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
          {!rotativo&&f.estado==='entregada'&&<>{q.estado==='activo'&&Date.parse(q.vence)>Date.now()&&<button disabled={ocupado} onClick={()=>enviar('devolver',[f])}>Devolver</button>}
            <button disabled={ocupado} onClick={()=>enviar('incorporar',[f])}>Incorporar</button></>}
        </div>
      </div>)}
  </section>
}
