import { analizarCasos, type Analisis } from '../../../dashboard/boletines/evaluacion-academica'
import { leerBiblioteca, buscar, proponer, resolverConBiblioteca, coincide, type Biblioteca, type Foco, type Ficha } from '../../../dashboard/boletines/biblioteca-estrategias'
import { type Datos, type Periodo, type Origen } from '../../../dashboard/boletines/modelo'
import { origenEjemplo } from '../ejemplo'

export const claveBanco='eline-biblioteca-ficticia-v1'
export type Semilla = Foco & {clave:string;actividad:string}
export function bancoLocal(semillas:Semilla[]){
  const raw=localStorage.getItem(claveBanco)
  return leerBiblioteca(raw===null?{version:1,fichas:semillas.map(({clave,grado,area,competencia,objetivo,actividad})=>({
    id:'inicial-'+clave,grado,area,competencia,objetivo,actividad:actividad.trim(),origen:'propuesta-inicial',estado:'pendiente'
  }))}:JSON.parse(raw))
}

// Dos estrategias exclusivas de la simulación; no se insertan en el banco ni
// se vuelven a ofrecer si se retiró o rechazó una ficha de ese contexto.
const muestra: Ficha[]=[
  {id:'inicial-F90',grado:'5to',area:'Lengua Española',competencia:'C1',objetivo:'practicar',estado:'validada',
    origen:'propuesta-inicial',actividad:'Leer un cuento dominicano y explicar con palabras propias qué decisión tomó el personaje principal y por qué.'},
  {id:'inicial-F91',grado:'5to',area:'Matemática',competencia:'C2',objetivo:'practicar',estado:'validada',
    origen:'propuesta-inicial',actividad:'Preparar una lista de compras del colmado, estimar el total y explicar cómo comprobar el cambio.'},
]
export function conMuestra(b:Biblioteca){
  const extras=muestra.filter(m=>!b.fichas.some(f=>coincide(f,m)&&f.estado!=='pendiente'))
  return leerBiblioteca({version:1,fichas:[...b.fichas,...extras.slice(0,Math.max(0,250-b.fichas.length))]})
}
function actividadSimulada(area:string,competencia:string){
  if(area==='Matemática'&&competencia==='C2')return 'Comparar dos formas de repartir frutas en partes iguales y explicar cuál conviene usar.'
  if(area==='Lengua Española'&&competencia==='C1')return 'Contar una noticia del barrio con sus propias palabras y explicar la idea principal.'
  if(area==='Ciencias Sociales'&&competencia==='C3')return 'Proponer acuerdos para cuidar el parque del barrio y explicar cómo benefician a la comunidad.'
  if(area==='Ciencias de la Naturaleza'&&competencia==='C2')return 'Comparar el crecimiento de plantas con distinta luz y explicar los resultados mediante un dibujo.'
  if(competencia==='C1')return 'Explicar una idea de la clase con un ejemplo cercano y escuchar las preguntas del grupo.'
  if(competencia==='C2')return 'Comparar dos propuestas para una tarea del aula y justificar la elección con ejemplos.'
  return 'Acordar responsabilidades en una tarea del grupo y explicar por qué ayudan a la convivencia.'
}
export async function generarEnsayo(d:Datos,ids:string[],p:Periodo,b:Biblioteca){
  if(d.usuario!=='ensayo-biblioteca-5a'||d.seccion.grado!=='5to')throw new Error('Solo se admite el ejercicio de quinto.')
  const casos=analizarCasos(d,ids,p)
  const textos=new Map<string,string>(),reutilizados=new Set<string>()
  let llamadas=0
  // Agrupar los que aún necesitan estrategia, para no fragmentar las solicitudes.
  const entradas=[...casos].map(([id,a])=>({id,a,conFicha:buscar(b,{grado:a.grado,area:a.prioridad.area,
    competencia:a.prioridad.competencia,objetivo:a.objetivo}).length>0}))
    .sort((a,b)=>Number(a.conFicha)-Number(b.conFicha)).map(({id,a})=>[id,a] as const)
  for(let i=0;i<entradas.length;i+=6){
    const lote=new Map(entradas.slice(i,i+6))
    const r=await resolverConBiblioteca(lote,b,async solicitudes=>({
      estrategias:solicitudes.map(s=>({id:s.id,actividad:actividadSimulada(s.area,s.competencia)}))
    }))
    llamadas+=r.solicitudesProveedor
    for(const [id,x] of r.resultado){
      textos.set(id,x.texto)
      if(x.origen==='biblioteca')reutilizados.add(id)
    }
  }
  return {textos,reutilizados,llamadas}
}

// Solo en este ensayo ficticio. Nunca derivar la actividad a partir de una
// observación manual completa, de hechos modificados o de una aprobación previa.
export function extraerCambio(a:Analisis,original:string,final:string){
  const inicio=a.resumen+' Se recomienda '
  if(!original.startsWith(inicio)||!final.startsWith(inicio)||original===final)return null
  const actividad=final.slice(inicio.length).trim()
  if(!actividad||actividad.includes(' Se recomienda ')||/[.!?].+\S/u.test(actividad))return null
  return actividad[0].toLocaleUpperCase('es')+actividad.slice(1)
}

export function origenIntegrado(semillas:Semilla[],opciones:()=>{muestra:boolean;consiente:boolean},notificar:(mensaje:string)=>void):Origen{
  const origen=origenEjemplo('5to',true)
  return {...origen,
    async ensayoBiblioteca(datos,ids,p){
      const b=bancoLocal(semillas)
      return generarEnsayo(datos,ids,p,opciones().muestra?conMuestra(b):b)
    },
    async guardarTexto(datos,texto){
      const guardado=await origen.guardarTexto(datos,texto)
      if(!opciones().consiente||guardado.estado!=='aprobada'||!guardado.observacion_final||!guardado.observacion_ia)return guardado
      if(guardado.observacion_ia===guardado.observacion_final)return guardado
      try{
        const id=guardado.estudiante_id
        const contexto={...datos,observaciones:datos.observaciones.filter(o=>o.estudiante_id!==id||o.periodo!==guardado.periodo)}
        const a=analizarCasos(contexto,[id],guardado.periodo).get(id)
        if(!a)throw new Error()
        const actividad=extraerCambio(a,guardado.observacion_ia,guardado.observacion_final)
        if(!actividad)throw new Error()
        const b=bancoLocal(semillas)
        const siguiente=proponer(b,{grado:a.grado,area:a.prioridad.area,competencia:a.prioridad.competencia,objetivo:a.objetivo},actividad,true)
        localStorage.setItem(claveBanco,JSON.stringify(siguiente))
        notificar('Actividad propuesta para revisión. No está habilitada para otros casos.')
      }catch{
        notificar('La observación quedó aprobada sin añadir una nueva actividad al banco.')
      }
      return guardado
    }
  }
}
