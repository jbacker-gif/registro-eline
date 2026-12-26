import { claveNota } from '../../../lib/notas-seguras'
import { obtenerAsignaturasBoletin, periodos, competencias, tipoDePortada, type Datos, type Origen } from '../../dashboard/boletines/modelo'
import type { GradoBoletin } from '../../../lib/modos-boletin'

const nombres = ['Abril','Bruno','Camila','Damián','Elena','Fabio','Gabriela','Hugo','Isabel','Joel','Kiara','Luis','María','Nicolás','Olivia','Pablo','Raquel','Samuel','Teresa','Uriel','Valeria','Walter','Ximena','Yanel','Zoe','Ángel','Belén','Carlos','Diana','Emilio','Flor']
const apellidos = ['Arias','Brito','Castro','Díaz','Estévez','Félix','Guzmán','Hernández','Jiménez','Lara','Martínez','Núñez','Ortiz','Pérez','Ramos','Santos','Tejada','Vargas','Acosta','Batista','Cruz','Domínguez','Espinal','Fernández','García','Herrera','López','Méndez','Navarro','Peña','Rosario']
const frases = [
  'Explica sus ideas con ejemplos. Puede seguir practicando la lectura en voz alta.',
  'Participa en el trabajo en equipo y revisa sus respuestas antes de entregarlas.',
  'Resuelve problemas cotidianos y explica los pasos que siguió. Conviene practicar la estimación.',
  'Organiza su trabajo con autonomía. Puede reforzar la escritura de conclusiones breves.',
]

export function crearEjemplo(grado: GradoBoletin): Datos {
  const seccion = { id: 'grupo-ejemplo-' + grado, grado, nivel: 'Primaria', identificador: 'A', ano_escolar: '2026-2027', tanda: 'Matutina' }
  const datos: Datos = {
    usuario: 'boletines-ejemplo', seccion,
    colegio: { id: 'centro-ejemplo', nombre: 'Escuela de ejemplo · Datos ficticios' },
    perfil: { id: 'boletines-ejemplo', nombre_completo: 'Docente de prueba' },
    estudiantes: nombres.map((nombre,i) => ({
      id: 'ejemplo-' + (i+1), nombres: nombre, apellidos: apellidos[i], nombre_completo: nombre + ' ' + apellidos[i],
      seccion_id: seccion.id, estado: i === 30 ? 'Retirado' : 'Activo', numero_orden: i+1,
    })),
    asignaturas: obtenerAsignaturasBoletin(grado).map(a => ({ id: a.key, nombre: a.nombre })),
    notas: new Map(), observaciones: [], informes: [], asistencias: new Map(), bloqueados: ['2026-12-14'],
  }
  for (const e of datos.estudiantes) {
    const n = e.numero_orden!
    for (const [i,periodo] of periodos.entries()) {
      if (n === 31 && i > 1) continue
      for (const [m,area] of datos.asignaturas.entries()) {
        for (const [c,competencia] of competencias.entries()) {
          const falta = periodo === 'P2' && ((n === 7 && ((m === 0 && c === 0) || (m === 1 && c === 2))) ||
            (n === 31 && m === 1 && c === 2))
          const valor = n === 1 && m === 0 && c === 0 && i === 1 ? 0 : 70 + ((n * 7 + m * 3 + c * 5 + i) % 31)
          datos.notas.set(claveNota({ estudiante_id: e.id, asignatura_id: area.id, periodo, competencia }), falta ? null : valor)
        }
      }
      // La recuperación no completa la celda ordinaria que falta.
      if (periodo === 'P2' && n === 7) datos.notas.set(claveNota({
        estudiante_id: e.id, asignatura_id: datos.asignaturas[0].id, periodo, competencia: 'C1_RP',
      }), 95)
      if ((periodo === 'P3' && n <= 5) || (periodo === 'P4' && n === 19) || (periodo === 'P2' && n === 2)) continue
      datos.observaciones.push({ estudiante_id: e.id, periodo, estado: periodo === 'P2' && n === 19 ? 'revisada' : 'aprobada',
        observacion_final: frases[(i+n)%frases.length], actualizado_en: 'ejemplo' })
    }
    const tipo = tipoDePortada(grado)
    if (n !== 19 && n !== 31) {
      datos.informes.push({ id: 'portada-' + n, estudiante_id: e.id, periodo: 'P4', tipo,
        estado: n === 3 ? 'revisada' : 'aprobada', actualizado_en: 'ejemplo',
        observacion_final: 'Reconoce los aprendizajes logrados y propone metas para seguir avanzando.', situacion: null })
    }
    if (n === 19 || n === 3) {
      datos.informes.push({ id: 'anterior-' + n, estudiante_id: e.id, periodo: 'P3', tipo,
        estado: 'aprobada', actualizado_en: 'ejemplo', observacion_final: 'Texto anterior de prueba para P3.', situacion: null })
    }
    datos.asistencias.set(e.id, [
      { fecha: '2026-09-15', estado: 'P' }, { fecha: '2026-10-16', estado: 'T' },
      { fecha: '2026-11-12', estado: 'P' }, { fecha: '2026-12-14', estado: 'A' },
      { fecha: '2026-12-15', estado: 'P' }, { fecha: '2026-12-18', estado: 'A' },
      ...(n === 31 ? [] : [{ fecha: '2027-02-19', estado: 'P' }, { fecha: '2027-04-21', estado: 'P' }]),
    ])
  }
  return datos
}

// Sin cliente de Supabase, identificadores reales ni persistencia de notas.
export function origenEjemplo(grado: GradoBoletin): Origen {
  let datos = crearEjemplo(grado)
  return {
    demo: true,
    async cargar() { return datos },
    async guardarPortada(_, { estudiante_id, contenido, estado }) {
      const tipo = tipoDePortada(grado)
      const previo = datos.informes.find(i => i.estudiante_id === estudiante_id && i.periodo === 'P4' && i.tipo === tipo)
      const informe = { id: previo?.id || 'cierre-' + estudiante_id, estudiante_id, tipo, periodo: 'P4',
        estado, actualizado_en: new Date().toISOString(), observacion_final: contenido, situacion: null } as const
      datos = { ...datos, informes: [...datos.informes.filter(i => i !== previo), informe] }
      return informe
    },
    async guardarTexto(_, texto) {
      const siguiente = { ...texto, actualizado_en: new Date().toISOString() }
      datos = { ...datos, observaciones: [...datos.observaciones.filter(o =>
        o.estudiante_id !== texto.estudiante_id || o.periodo !== texto.periodo), siguiente] }
      return siguiente
    },
    async eliminarTexto(_, texto) {
      const registro = datos.observaciones.find(o => o.estudiante_id === texto.estudiante_id && o.periodo === texto.periodo)
      if (!registro || registro.estado !== texto.estado || registro.actualizado_en !== texto.actualizado_en) {
        throw new Error('La observación cambió. Actualiza la sección.')
      }
      datos = { ...datos, observaciones: datos.observaciones.filter(o => o !== registro) }
    },
    corregirEjemplo(cambios) {
      const notas = new Map(datos.notas)
      for (const [clave,nota] of cambios) {
        if (!notas.has(clave) || notas.get(clave) !== null || !Number.isFinite(nota) || nota < 0 || nota > 100) {
          throw new Error('Comprueba las notas del ejemplo.')
        }
        notas.set(clave,nota)
      }
      datos = { ...datos, notas }
    },
    reiniciar() { datos = crearEjemplo(grado) },
  }
}
