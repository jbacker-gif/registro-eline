import 'server-only'
import { analizarCasos } from '../app/dashboard/boletines/evaluacion-academica'
import { buscar, leerBiblioteca, validarActividad, type Foco, type Biblioteca } from '../app/dashboard/boletines/biblioteca-estrategias'
import { validarEstrategiasGPT5 } from '../app/dashboard/boletines/estrategias-gpt5'
import type { Datos, Periodo } from '../app/dashboard/boletines/modelo'
import { solicitarEstrategias, type Uso } from './eline-gpt5'

const combinar = (actividad:string, resumen:string) =>
  validarEstrategiasGPT5({estrategias:[{id:'local',actividad}]},
    new Map([['local',{clave:'local',resumen}]])).get('local')!.texto

// Uso interno, sin ruta pública. El registro del consumo precede a cualquier
// validación del texto combinado y es independiente de los cobros al docente.
export async function prepararSeccion(
  datos: Datos, ids: readonly string[], periodo: Periodo, biblioteca: Biblioteca,
  registrar: (uso: Uso | null) => Promise<void>,
  guardarBorradores: (lote: ReadonlyMap<string,string>) => Promise<void>,
  solicitar: typeof solicitarEstrategias = solicitarEstrategias,
) {
  if (ids.length > 45 || ids.length !== new Set(ids).size || datos.estudiantes.length > 45 ||
      new Set(datos.estudiantes.map(e=>e.id)).size !== datos.estudiantes.length ||
      ids.some(id=>!datos.estudiantes.some(e=>e.id===id && e.seccion_id===datos.seccion.id)))
    throw new Error('Revisa la selección de la sección.')
  const casos = analizarCasos(datos,ids,periodo)
  const b = leerBiblioteca(biblioteca)
  const textos = new Map<string,string>()
  const reutilizados = new Set<string>()
  const grupos = new Map<string,{foco:Foco; destinos:{id:string; resumen:string}[]}>()
  for(const [id,a] of casos){
    const foco:Foco = {grado:a.grado,area:a.prioridad.area,competencia:a.prioridad.competencia,objetivo:a.objetivo}
    for (const ficha of buscar(b,foco)) {
      try {
        textos.set(id,combinar(ficha.actividad,a.resumen))
        reutilizados.add(id)
        break
      } catch { /* Una ficha demasiado larga no se trunca. */ }
    }
    if(reutilizados.has(id)) continue
    const clave = JSON.stringify(foco)
    const grupo = grupos.get(clave) ?? {foco,destinos:[]}
    grupo.destinos.push({id,resumen:a.resumen})
    grupos.set(clave,grupo)
  }
  // Una sola actividad por foco y por lote. Nunca enviar identificadores,
  // textos libres, resúmenes, notas ni cantidades de estudiantes.
  // El coordinador debe confirmar cada guardado antes de gastar en otro lote.
  // Si falla, el llamador conserva los ya confirmados y al reanudar debe
  // refrescar datos.observaciones. Nunca se reintenta aquí.
  if (textos.size) await guardarBorradores(new Map(textos))
  const distintos = Array.from(grupos.values())
  const usos: Uso[] = []
  for(let i=0;i<distintos.length;i+=6) {
    const lote = distintos.slice(i,i+6)
    const {actividades,uso} = await solicitar(lote.map(g=>g.foco)).catch(async error=>{
      await registrar(error?.uso ?? null)
      throw error
    })
    await registrar(uso)
    usos.push(uso)
    if (actividades.length !== lote.length) throw new Error('Respuesta incompleta.')
    const parciales = new Map<string,string>()
    lote.forEach((grupo,j)=>{
      const actividad = validarActividad(actividades[j])
      for(const {id,resumen} of grupo.destinos) parciales.set(id,combinar(actividad,resumen))
    })
    await guardarBorradores(new Map(parciales))
    parciales.forEach((texto,id)=>textos.set(id,texto))
  }
  // Solo borradores: revisar y aprobar es una acción distinta del docente.
  return {textos,reutilizados,llamadas:usos.length,usos,focos:distintos.length}
}
