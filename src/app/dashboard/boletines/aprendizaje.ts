import type { Texto, Periodo } from './modelo'
import { detectar } from './aportes-estilos'

// Esta función no almacena datos. Solo considera la última versión confirmada,
// dentro de la sección ya cargada, y no copia texto a la biblioteca.
export function aprender(filas:Texto[],periodo:Periodo) {
  const unicos = new Map<string,Texto>()
  for(const fila of filas)if(fila.periodo===periodo)unicos.set(fila.estudiante_id,fila)
  const frecuencias=[0,0,0,0,0]
  const usos=new Map<number,number>()
  for(const fila of unicos.values()){
    if(fila.estado!=='aprobada'||!fila.observacion_ia||!fila.observacion_final)continue
    const forma=detectar(fila.observacion_ia,fila.observacion_final)
    if(!forma||forma.tipo===null)continue
    if(forma.cambioInicio)frecuencias[forma.tipo]++
    if(forma.enlace!==null) {
      const id=101+forma.tipo+5*forma.enlace
      usos.set(id,(usos.get(id)??0)+1)
    }
  }
  const mayor=Math.max(...frecuencias)
  const preferido=mayor>=3&&frecuencias.filter(n=>n===mayor).length===1 ? frecuencias.indexOf(mayor) : null
  return {preferido,propuestas:[...usos].filter(([,n])=>n>=3).map(([id])=>id)}
}
