import { admiteInformeAvance } from '../../../lib/contexto-informes'
import { leerAnoBoletin } from '../../../lib/modos-boletin'
import { listarFaltas, listo, seleccionarLote, type Alcance } from '../../../lib/revision-boletines'
import { construir, esEstudianteRetirado, periodos, rango, type Datos, type Opciones } from './modelo'
import { periodosImpresosTraslado, prepararObservacionesImpresas, textosQueNoCaben } from './documentos'

export function revisar(datos: Datos, opciones: Opciones, alumno: string) {
  const anual = opciones.modo === 'anual'
  const traslado = opciones.modo === 'traslado'
  const curso = rango(datos.seccion.ano_escolar)
  if (traslado && (!alumno || opciones.fecha < curso.min || opciones.fecha > curso.max)) return []
  return datos.estudiantes.filter(e => traslado ? alumno === e.id : !esEstudianteRetirado(e)).map(e => {
    const boletin = construir(datos, opciones, e)
    const incluidos = traslado ? periodosImpresosTraslado(boletin) : anual ? periodos : [opciones.periodo]
    const faltas = listarFaltas(boletin.filasBoletin, incluidos)
    const sinTexto = incluidos.filter(p => !boletin.observacionesAprobadas[p])
    const faltaAprobar = !traslado && !anual && sinTexto.length > 0
    const largos = opciones.modo === 'periodo' && opciones.periodo === 'P4'
      ? prepararObservacionesImpresas(datos.seccion.grado,boletin.observacionesAprobadas,true).sinEspacio.map(p => 'Reverso · ' + p)
      : textosQueNoCaben(boletin, anual)
    const tipoPortada = admiteInformeAvance(datos.seccion.grado) ? 'informe_avance' : 'observacion_general'
    const portada = boletin.informesPortada.filter(i => i.tipo === tipoPortada && i.observacion_final?.trim())
      .sort((a,b) => b.periodo.localeCompare(a.periodo))[0]
    const avisos: string[] = []
    if (anual && sinTexto.length) avisos.push('Sin texto aprobado en ' + sinTexto.join(', '))
    const faltaPortada = anual && !portada
    return { id: e.id, estudiante: e, boletin, incluidos, faltas, faltaAprobar, faltaPortada, largos, avisos, portada }
  })
}
export type Fila = ReturnType<typeof revisar>[number]
export type Solicitud = { alcance: Alcance; ids: string[] }
export function preparar(filas: Fila[], solicitud: Solicitud, opciones: Opciones) {
  if (opciones.modo === 'periodo' && opciones.periodo === 'P4') throw new Error('P4 se imprime en el cierre anual.')
  const { incluidos, excluidos } = seleccionarLote(filas, solicitud.alcance, solicitud.ids)
  const traslado = opciones.modo === 'traslado'
  const anual = opciones.modo === 'anual'
  if (anual && leerAnoBoletin(incluidos[0].boletin.infoSeccion?.ano_escolar)?.texto !== '2026-2027') {
    throw new Error('Este año no tiene un modelo MINERD verificado.')
  }
  const imprimible = incluidos.every(f => traslado ? !f.largos.length : listo(f))
  const paginas = anual ? 2 * incluidos.length : traslado ? incluidos[0].incluidos.length : incluidos.length
  // La firma efímera se compara solo en memoria. Evita imprimir una vista anterior
  // si cambian los datos, los motivos de exclusión o los destinatarios.
  const firma = JSON.stringify([opciones, incluidos.map(f => f.boletin), excluidos.map(f =>
    [f.id, f.estudiante.numero_orden, f.estudiante.nombre_completo, f.faltas, f.faltaAprobar, f.faltaPortada, f.largos])])
  return { solicitud, incluidos, excluidos, paginas, imprimible, firma }
}
export type Lote = ReturnType<typeof preparar>
