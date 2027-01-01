import { descifrar, esAporte, invitaciones } from './aportes-estilos'
import type { Analisis } from './evaluacion-academica'
import type { PreferenciasIA } from '../../../lib/eline-ia-simulacion'
import { formatoPeriodoValido } from '../../../lib/revision-boletines'

const grupo = {
  C1: 'comunicación',
  C2: 'razonamiento, resolución de problemas, ciencia y tecnología',
  C3: 'ciudadanía, desarrollo personal, salud y ambiente',
}
const preguntas = {
  C1: ['¿Cómo lo explicarías con tus palabras?', '¿Qué ejemplo ayudaría a entender tu idea?', '¿Qué le contarías a alguien que no estuvo en la actividad?'],
  C2: ['¿Qué otro camino podrías probar?', '¿Cómo comprobarías tu respuesta?', '¿Qué paso te ayudó a encontrar la solución?'],
  C3: ['¿Qué acuerdo ayudaría a todos?', '¿Cómo podría participar cada persona?', '¿Qué harías para cuidar a los demás?'],
}
function preguntaPara(accion:string, alternativa:string, avance:boolean) {
  if(accion.startsWith('representar fracciones con tiras')) return avance ? '¿Cómo le explicarías a alguien el orden de las fracciones?' : '¿Cómo sabes cuál fracción es mayor?'
  if(accion.startsWith('resolver un reto de presupuesto')) return avance ? '¿Qué podrías comprar con el dinero restante?' : '¿Cómo comprobarías que el cambio es correcto?'
  if(accion.startsWith('debatir en círculo sobre cuidado del parque')) return avance ? '¿Cómo sabrían si el acuerdo está funcionando?' : '¿Qué acuerdo ayudaría a conservar el parque limpio?'
  if(accion.startsWith('escribir y leer en parejas una noticia')) return avance ? '¿Qué dato añadirías para que se entienda mejor la noticia?' : '¿Qué titular resume mejor lo que pasó?'
  if(accion.startsWith('comparar con supervisión el agua')) return avance ? '¿Por qué no debemos beber el agua aunque se vea clara?' : '¿Qué cambió al pasar el agua por la arena?'
  if(accion.startsWith('organizar una jornada de clasificación')) return avance ? '¿Cómo ayudaría tu cartel a separar los residuos?' : '¿Qué residuos del aula se pueden reciclar?'
  if(accion.startsWith('organizar un juego cooperativo de relevos')) return avance ? '¿Qué cambiarías para que el juego sea más justo?' : '¿Qué regla permitiría que todos participen?'
  return alternativa
}
import { comparaciones, familia, fortalezas, necesidades, propuestas } from './banco-estilos'

const enlaces = [
  'Para practicar, puede', 'Una opción es', 'Como siguiente paso, puede', 'Le ayudaría',
  'La propuesta es', 'Una actividad posible es', 'Puede empezar por', 'Un ejercicio útil sería',
  'Para trabajar esta competencia, puede', 'Como actividad, proponemos',
  'Puede ponerlo en práctica al', 'Sugerimos', 'Para seguir avanzando, puede',
  'Como ejercicio, se propone', 'En clase, puede', 'Puede intentarlo de esta forma:',
  'Una manera de practicar es', 'Para aplicar lo aprendido, puede', 'Le proponemos',
  'La actividad consiste en',
]
const tipos = ['Resultado','Prioridad','Actividad','Evolución','Acompañamiento'] as const
export const banco=Array.from({length:100},(_,id)=>{
  const tipo=id%5, k=Math.floor(id/5)
  return {id:id+1,tipo,nombre:tipos[tipo],f:(k+7*tipo)%20,p:(k*7+tipo*3)%20,
    x:(k*9+tipo*7)%20,t:(k*3+tipo*9)%20,q:(k*11+tipo*3)%20}
})
export const firma=(s:string)=>s.normalize('NFD').toLowerCase().replace(/^p[1-4]\b/,'')
  .replace(/[\u0300-\u036f]/gu,'').replace(/[^a-z0-9]+/g,' ').trim()
type Estilo=typeof banco[number]
export function componer(a:Analisis,actividad:string,e:PreferenciasIA,b:Estilo){
  const f=a.fortaleza,p=a.prioridad, t=p.tendencia
  const accion=actividad.trim().replace(/[.!?]+$/u,'')
  const pregunta=preguntaPara(accion,preguntas[p.competencia][b.id%3],t==='subió')
  const valores:Record<string,string>={M:f?.area??'',F:f?grupo[f.competencia]:'',C:grupo[p.competencia],A:p.area,
    X:accion,Q:pregunta,T:t==='se mantuvo'?'se mantuvo igual':t??'',N:p.recuperacion===null?'nota':'nota ordinaria'}
  const usar=(s:string)=>s.replace(/\{([A-Z])\}/g,(_,clave:string)=>valores[clave])
  const bien=f?usar(fortalezas[b.f])+(f.recuperacion===null?'':' tras la recuperación')+'.':''
  const practicar=a.objetivo==='practicar'
  const meta=practicar?usar(necesidades[b.p]):a.objetivo==='revisar'
    ? usar('Corresponde revisar la valoración de {C} en {A}.')
    : usar('La actividad busca afianzar lo aprendido en {C} en {A}.')
  const avance=t?usar(comparaciones[b.t]):''
  const relativa=t?usar('Su {N} en esta competencia {T} frente al período anterior.'):''
  const rp=p.recuperacion!==null&&p!==f?'Se tomó en cuenta la recuperación en '+p.area+'.':''
  const aporte=esAporte(b.id)?invitaciones[descifrar(b.id).enlace]:null
  const actividadLarga=aporte?'En '+p.area+', '+aporte.charAt(0).toLowerCase()+aporte.slice(1)+' '+accion+'.':usar(propuestas[b.x])
  const ejercicio=(aporte??enlaces[b.x])+' '+accion+'.'
  const cierre=e.extension==='breve'?'':e.tono==='cercano'?usar(familia[b.q]):'Pregunta de seguimiento: «'+pregunta+'»'
  const resumen=practicar && avance ? avance : meta
  const complemento=practicar && avance ? '' : relativa
  const refuerzo=practicar && t==='subió'?'Aún necesita práctica en esta competencia.':''
  const estructura=[
    [bien,meta,relativa,rp,ejercicio,cierre],
    [meta,relativa,rp,bien,actividadLarga,cierre],
    [actividadLarga,cierre,resumen,complemento,refuerzo,rp,bien],
    [avance||meta,avance&&!practicar?meta:'',refuerzo,rp,ejercicio,cierre,bien],
    [bien,resumen,complemento,refuerzo,rp,actividadLarga,cierre],
  ][b.tipo]
  // Si dos materias comparten competencia, no repetir todo el nombre del grupo.
  if (f && f.competencia===p.competencia && practicar && (b.tipo===0||b.tipo===4)) {
    const materia=valores.A
    estructura[1]=b.tipo===4 && t
      ? 'En '+materia+', la '+valores.N+' de esa misma competencia '+valores.T+' frente al período anterior.'
      : 'En '+materia+', necesita practicar esa misma competencia.'
  }
  const texto=[a.periodo+'.',...estructura.filter(Boolean)].join(' ')
  return formatoPeriodoValido(texto)?texto:null
}

// Solo se compara el contenido de la sección cargada. No se guardan nombres,
// valores ni identificadores en el banco. El conjunto se reconstruye al reabrir.
export function seleccionador(previos:string[], periodo:string, seccion:string, extras:number[]=[], cabe:(s:string)=>boolean=()=>true, preferido:number|null=null){
  const activos=[...banco]
  for(const id of new Set(extras.filter(esAporte))){
    const {tipo,enlace}=descifrar(id)
    activos.push({...banco[tipo+5*enlace],id})
  }
  const usados=new Set(previos.map(firma).filter(Boolean))
  const asignados=new Set<number>()
  const inicio=(s:string)=>firma(s).split(' ').slice(0,5).join(' ')
  const aperturas=new Set(previos.map(inicio))
  const offset=Array.from(seccion).reduce((v,c)=>(31*v+c.charCodeAt(0))%100,0)+23*Number(periodo.slice(1))
  return (a:Analisis,actividad:string,estilo:PreferenciasIA,orden:number)=>{
    const base=offset+(Math.max(1,Math.trunc(orden)||1)-1)*37
    // Alternar con el resto del banco para mantener variedad. Se descartan
    // antes las repeticiones; no se cambia ninguna decisión académica.
    const favorecer=preferido!==null && orden%2===1
    for(const exigirInicio of [true,false])for(const filtrar of favorecer?[true,false]:[false]){

      for(let i=0;i<activos.length;i++){
        // Pasos coprimos con el tamaño del banco para no saltar alternativas.
        const modelo=activos[(base+(activos.length===100?17:1)*i)%activos.length]
        if((filtrar && modelo.tipo!==preferido)||asignados.has(modelo.id))continue
        const texto=componer(a,actividad,estilo,modelo)
        if(!texto||usados.has(firma(texto))||(exigirInicio&&aperturas.has(inicio(texto))))continue
        if(!cabe(texto))continue
        usados.add(firma(texto));aperturas.add(inicio(texto));asignados.add(modelo.id)
        return {texto,modelo:modelo.id}
      }
    }
    throw Error('No quedan redacciones distintas que quepan en el boletín. Revisa el caso antes de guardar.')
  }
}
