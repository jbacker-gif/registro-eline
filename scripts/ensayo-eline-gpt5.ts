import { prepararSeccion } from '../src/server/eline-seccion'
import { solicitarEstrategias, type Uso } from '../src/server/eline-gpt5'
import { competencias, obtenerAsignaturasBoletin, type Datos } from '../src/app/dashboard/boletines/modelo'
import { type Biblioteca, type Foco } from '../src/app/dashboard/boletines/biblioteca-estrategias'
import { claveNota } from '../src/lib/notas-seguras'

export const focosPrueba: Foco[] = ([
  ['Matemática','C1'],['Matemática','C2'],['Ciencias Sociales','C3'],
  ['Lengua Española','C1'],['Ciencias de la Naturaleza','C2'],['Ciencias de la Naturaleza','C3'],
] as const).map(([area,competencia])=>({grado:'5to',area,competencia,objetivo:'practicar'}))
const ficha:Foco = {grado:'5to',area:'Educación Física',competencia:'C3',objetivo:'practicar'}
export const biblioteca:Biblioteca={version:1,fichas:[{...ficha,id:'inicial-F01',origen:'propuesta-inicial',estado:'validada',
  actividad:'Acordar en familia reglas para un juego cooperativo y turnarse para dirigirlo.'}]}

export function datosPrueba():Datos {
  const estudiantes = Array.from({length:45},(_,i)=>({id:'ficticio-'+(i+1),numero_orden:i+1,seccion_id:'ensayo'}))
  const asignaturas = obtenerAsignaturasBoletin('5to').map(a=>({id:a.key,nombre:a.nombre}))
  const notas = new Map<string,number>()
  estudiantes.forEach(({id:estudiante_id},i)=>{
    const foco = [...focosPrueba,ficha][i%7]
    for(const [j,area] of asignaturas.entries()) for(const [k,competencia] of competencias.entries()){
      const celda = {estudiante_id,asignatura_id:area.id,competencia}
      const prioridad = area.nombre === foco.area && competencia === foco.competencia
      notas.set(claveNota({...celda,periodo:'P1'}),prioridad ? 65 : 80)
      notas.set(claveNota({...celda,periodo:'P2'}),prioridad ? 58 + i%17 : 77 + (j*3+k+i)%21)
    }
  })
  return {usuario:'docente-ficticio',seccion:{id:'ensayo',grado:'5to',nivel:'Primaria',ano_escolar:'2026-2027'},
    estudiantes,colegio:null,perfil:null,asignaturas,notas,observaciones:[],informes:[],asistencias:new Map(),bloqueados:[]}
}

// Esta función no se ejecuta al importar ni durante el build de Next.js.
export async function ensayar(solicitar: typeof solicitarEstrategias = solicitarEstrategias) {
  const datos = datosPrueba()
  const ids = datos.estudiantes.map(e=>e.id)
  const consumos: (Uso|null)[]=[]
  const guardados=new Map<string,string>()
  const r=await prepararSeccion(datos,ids,'P2',biblioteca,async u=>{consumos.push(u)},
    async lote=>{lote.forEach((texto,id)=>guardados.set(id,texto))},solicitar)
  if(r.llamadas!==1 || r.focos!==6 || guardados.size!==45 || r.reutilizados.size!==6) throw new Error('Ensayo incompleto.')
  return {borradores:ids.map((id,i)=>({numero:i+1,texto:guardados.get(id)!,origen:r.reutilizados.has(id)?'biblioteca':'proveedor'})),
    uso:consumos[0],focos:r.focos,llamadas:r.llamadas}
}
