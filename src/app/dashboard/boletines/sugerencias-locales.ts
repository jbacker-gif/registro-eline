import { aprender } from './aprendizaje'
import { seleccionador } from './redaccion-familiar'
import type { PreferenciasIA } from '../../../lib/eline-ia-simulacion'
import { actividades } from './actividades-locales'
import { codigoFoco } from '../../../lib/focos-piloto'
import { analizarCasos, redactar, type Analisis } from './evaluacion-academica'
import type { Datos, Periodo } from './modelo'

const codigo = (a:Analisis) => codigoFoco({grado:a.grado,area:a.prioridad.area,
  competencia:a.prioridad.competencia,objetivo:a.objetivo})
const incluida = (a:Analisis) => actividades.find(f => f.grado === a.grado && f.area === a.prioridad.area &&
  f.competencia === a.prioridad.competencia && f.objetivo === a.objetivo)
export function focosPendientes(casos:Map<string,Analisis>) {
  return [...new Set([...casos.values()].filter(a=>!incluida(a)).map(codigo))]
}

// La redacción y el análisis de las notas permanecen en el dispositivo.
// Solo se reutiliza la actividad, nunca el texto de otro alumno.
export async function sugerenciasLocales(datos: Datos, ids: string[], periodo: Periodo, estilo: PreferenciasIA, extras:number[]=[], cabe?:(s:string)=>boolean, banco?:ReadonlyMap<string,string>) {
  if (!estilo.activa) throw Error('El asistente está desactivado.')
  const casos = analizarCasos(datos, ids, periodo)
  const base = await redactar(casos)
  const textos = new Map<string, string>()
  const seleccionar = seleccionador(datos.observaciones.filter(o=>o.periodo===periodo)
    .flatMap(o=>[o.observacion_ia||'',o.observacion_final||'']),periodo,datos.seccion.id,extras,cabe,aprender(datos.observaciones,periodo).preferido)
  const modelos=new Map<string,number>()
  const fichasUsadas=new Set<string>()
  const porOrden=new Map(datos.estudiantes.map(e=>[e.id,Number(e.numero_orden)||0]))
  for (const [id, a] of [...casos].sort(([x],[y])=>(porOrden.get(x)??0)-(porOrden.get(y)??0)||x.localeCompare(y))) {
    const ficha = incluida(a)?.actividad ?? banco?.get(codigo(a))
    const actividad = ficha
      ? ficha[0].toLocaleLowerCase('es') + ficha.slice(1).replace(/[.!?]+$/u, '') + '.'
      : base.get(id)?.slice(a.resumen.length + 1).replace(/^(?:Para consolidar lo aprendido|Como siguiente actividad), puede /u, '')
    if (!actividad) throw Error('No se pudo preparar una actividad para el período.')
    const elegida=seleccionar(a,actividad,estilo,porOrden.get(id)??0)
    textos.set(id,elegida.texto)
    modelos.set(id,elegida.modelo)
    if(ficha)fichasUsadas.add(id)
  }
  return { textos, modelos, fichasUsadas, reutilizados:fichasUsadas, llamadas: 0 }
}
