'use client'

import { useState } from 'react'
import PanelBoletines from '../../../dashboard/boletines/panel-boletines'
import resultados from '../../estrategias-gpt5/resultados.json'
import { origenIntegrado, type Semilla } from './ensayo'

export default function Ensayo(){
  const [version,setVersion]=useState(0)
  const [aviso,setAviso]=useState('')
  const [{origen,configurar}]=useState(()=>{
    let opciones={muestra:true,consiente:false}
    return {
      origen:origenIntegrado(resultados as Semilla[],()=>opciones,setAviso),
      configurar:(cambio:Partial<typeof opciones>)=>{opciones={...opciones,...cambio}},
    }
  })
  return <PanelBoletines key={version} origen={origen} periodoInicial="P2" herramientas={
    <div className="bn-demo">
      <strong>Ensayo · 5.º A</strong>
      <span>40 estudiantes ficticios. Sin IA real. Los textos se conservan en este navegador. No ingreses datos personales.</span>
      <details className="w-full">
        <summary className="cursor-pointer py-2 font-semibold">Controles del ensayo</summary>
        <p>En P2, continúa con los elegibles y selecciona a todos. El docente solo revisa, corrige si hace falta y aprueba. El saldo es ficticio.</p>
        <label style={{fontSize:"0.9rem"}} className="my-3 flex gap-2"><input type="checkbox" defaultChecked onChange={e=>{configurar({muestra:e.target.checked})}}/>Incluir dos actividades de ejemplo con validación simulada, sin alterar el banco.</label>
        <label style={{fontSize:"0.9rem"}} className="my-3 flex gap-2"><input type="checkbox" onChange={e=>{configurar({consiente:e.target.checked});setAviso('')}}/>Autorizo aportar solo actividades ficticias corregidas al aprobar, para revisión local de ADSP. Opcional, solo mientras esta página esté abierta.</label>
        {aviso&&<p role="status">{aviso}</p>}
        <div className="flex flex-wrap items-center gap-4">
          <a className="font-semibold underline" href="/revision/biblioteca-estrategias">Revisar biblioteca como ADSP</a>
          <button type="button" onClick={()=>{
            if(!window.confirm('¿Borrar únicamente los textos y notas del ensayo de 5.º A en este navegador? Se conserva la biblioteca y el saldo simulado.'))return
            origen.reiniciar?.();configurar({muestra:true,consiente:false});setAviso('');setVersion(v=>v+1)
          }}>Reiniciar ensayo</button>
        </div>
      </details>
    </div>
  }/>
}
