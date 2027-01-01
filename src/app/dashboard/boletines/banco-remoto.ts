import { aprender } from './aprendizaje'
import type { Texto } from './modelo'
import { supabase } from '../../../lib/supabase'
import { esAporte } from './aportes-estilos'

export async function publicados(){
  try{
    const {data,error}=await supabase.rpc('eline_estilos_publicados_v1').abortSignal(AbortSignal.timeout(3000))
    if(error||!Array.isArray(data))return []
    return Array.from(new Set(data.filter(esAporte))).sort((a,b)=>a-b)
  }catch{return []}
}

async function proponer(codigo:number,usuario:string) {
  if(!esAporte(codigo))throw Error()
  const {data:{session}}=await supabase.auth.getSession()
  if(!session||session.user.id!==usuario)throw Error()
  const {data,error}=await supabase.rpc('eline_proponer_estilo_v1',{codigo}).abortSignal(AbortSignal.timeout(6500))
  if(error||data!==true)throw Error()
}

// Nunca retrasar ni reintentar un guardado de boletín por el banco.
// Solo se remiten códigos que acaban de alcanzar el umbral de tres alumnos.
export function incorporarCambios(antes:Texto[],confirmadas:Texto[],usuario:string) {
  if(!confirmadas.length)return
  const p=confirmadas[0].periodo
  const previas=new Set(aprender(antes,p).propuestas)
  for(const codigo of aprender([...antes,...confirmadas],p).propuestas){
    if(!previas.has(codigo))void proponer(codigo,usuario).catch(()=>{})
  }
}
