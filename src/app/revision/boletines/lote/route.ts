import { revisionElineIA } from '../../../../lib/revision-eline-ia'
import { prepararSeccion } from '../../../../server/eline-seccion'
import { periodos } from '../../../dashboard/boletines/modelo'
import { datosEjemplo } from '../ejemplo'
import { actividades } from './actividades'

// Solo el catálogo ficticio. No se acepta texto, notas ni claves de clientes.
// En la vista de revisión se reutilizan las estrategias del ensayo. La llamada
// de red se comprueba aparte en una ejecución privada, sin abrir gasto público.
export async function POST(req:Request){
  if(!revisionElineIA || process.env.VERCEL_ENV==='production')return new Response(null,{status:404})
  const origin=req.headers.get('origin')
  if(!origin || (origin!==new URL(req.url).origin && origin!=='https://'+req.headers.get('host')) || req.headers.get('content-type')!=='application/json')
    return new Response(null,{status:403})
  if(Number(req.headers.get('content-length'))>256)return new Response(null,{status:413})
  const raw=await req.text()
  let obj
  try{obj=raw.length<=256 ? JSON.parse(raw) : null}catch{return new Response(null,{status:400})}
  if(!obj||Object.keys(obj).sort().join(',')!=='indices,periodo'||!periodos.includes(obj.periodo)
    ||!Array.isArray(obj.indices)||!obj.indices.length||obj.indices.length>6||new Set(obj.indices).size!==obj.indices.length
    ||obj.indices.some((n:unknown)=>typeof n!=='number'||!Number.isInteger(n)||n<0||n>=45))
    return new Response(null,{status:400})
  const d=datosEjemplo()
  const ids:string[]=obj.indices.map((n:number)=>d.estudiantes[n].id)
  const pruebaPrivada=process.env.VERCEL_ENV==='preview' && process.env.ELINE_GPT5_PRUEBA==='1' && process.env.ELINE_ENSAYO_AISLADO==='compilacion'
  const guardados=new Map<string,string>()
  try{
    const r=await prepararSeccion(d,ids,obj.periodo,{version:1,fichas:(pruebaPrivada ? actividades.slice(0,-3) : actividades).map((a,i)=>({
      ...a,id:'inicial-F'+String(i+1).padStart(2,'0'),estado:'validada',origen:'propuesta-inicial',
    }))},async()=>{},async lote=>{lote.forEach((t,k)=>guardados.set(k,t))},pruebaPrivada ? undefined : async()=>{throw Error('Sin ficha')})
    if(r.textos.size!==ids.length||guardados.size!==ids.length)throw Error('Lote incompleto')
    return Response.json({...(pruebaPrivada ? {usos:r.usos} : {}),textos:ids.map(id=>guardados.get(id))},{headers:{'Cache-Control':'private, no-store'}})
  }catch{
    return new Response(null,{status:422})
  }
}
