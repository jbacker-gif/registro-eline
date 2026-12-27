import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { asignaturasDeSeccion } from '../src/lib/asignaturas-notas'
import { matrizNotas, resolverFilasMatriz } from '../src/lib/matriz-excel'
import { claveNota, valorNota } from '../src/lib/notas-seguras'
import { gradosBoletin, periodosBoletin } from '../src/lib/modos-boletin'
import { separarLoteObservaciones } from '../src/lib/revision-boletines'
import { construir, tipoDePortada, type Datos, type Opciones } from '../src/app/dashboard/boletines/modelo'
import { preparar, revisar } from '../src/app/dashboard/boletines/revision'
import { modelosAnualesMinerd } from '../src/app/dashboard/boletines/modelos-minerd'

const seccion = 'seccion-ficticia'
const alumno = { id: 'alumno-ficticio', seccion_id: seccion, numero_orden: 1, nombre_completo: 'Alumno de prueba', estado: 'Activo', sigerd_id: '0001' }
const catalogo = [
  'Lengua Española', 'Lengua Espanola', 'Matemática', 'Ciencias Sociales', 'Ciencias de la Naturaleza',
  'Educación Física', 'Formación Integral, Humana y Religiosa', 'Educación Artística', 'Inglés', 'Salida Optativa',
].map((nombre, i) => ({ id: String(i), nombre }))
const competencias = ['C1', 'C2', 'C3'] as const

function datosDe(grado: Datos['seccion']['grado']): Datos {
  const datos: Datos = {
    usuario: 'docente-ficticio', seccion: { id: seccion, grado, nivel: 'Primaria', ano_escolar: '2026-2027' },
    estudiantes: [alumno], colegio: null, perfil: null, asignaturas: catalogo, notas: new Map(),
    observaciones: periodosBoletin.map(periodo => ({ estudiante_id: alumno.id, periodo, actualizado_en: null,
      estado: 'aprobada', observacion_final: 'Observación revisada ' + periodo })),
    informes: [{ id: 'portada-ficticia', estudiante_id: alumno.id, tipo: tipoDePortada(grado), periodo: 'P4',
      actualizado_en: null, situacion: null, estado: 'aprobada', observacion_final: 'Avance revisado.' }],
    asistencias: new Map([[alumno.id, [
      { fecha: '2027-01-14', estado: 'P' }, { fecha: '2027-01-15', estado: 'A' },
      { fecha: '2027-01-16', estado: 'A' },
    ]]]), bloqueados: [],
  }
  for (const materia of asignaturasDeSeccion(catalogo, datos.seccion)) {
    for (const periodo of periodosBoletin) for (const competencia of competencias) {
      datos.notas.set(claveNota({ estudiante_id: alumno.id, asignatura_id: materia.id, periodo, competencia }),
        materia.nombre === 'Matemática' && periodo === 'P2' && competencia === 'C1' ? 0 : 84)
    }
  }
  return datos
}

const anual: Opciones = { modo: 'anual', periodo: 'P4', fecha: '', incluir: [] }
const individual = { alcance: 'individual', ids: [alumno.id] } as const
for (const grado of gradosBoletin) {
  const datos = datosDe(grado)
  const materias = asignaturasDeSeccion(catalogo, datos.seccion)
  assert.equal(materias.length, ['1ro', '2do', '3ro'].includes(grado) ? 7 : 8)
  assert.equal(materias.filter(m => m.nombre === 'Lengua Española').length, 1)
  assert.ok(!materias.some(m => m.nombre === 'Salida Optativa'))
  const matriz = matrizNotas(materias, seccion, 'P2', grado, [alumno])
  assert.equal(matriz.columnas.some(c => c.clave.endsWith('_rp')), !['1ro', '2do'].includes(grado))
  assert.equal(modelosAnualesMinerd[grado].imagenes.length, 2)
  for (const [i, ruta] of modelosAnualesMinerd[grado].imagenes.entries()) {
    assert.equal(ruta, '/boletines/minerd-2026/' + grado + '-' + (i + 1) + '.webp')
    const bytes = readFileSync(new URL('../public' + ruta, import.meta.url))
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP')
  }
  assert.equal(preparar(revisar(datos, anual, alumno.id), { alcance: individual.alcance, ids: [...individual.ids] }, anual).paginas, 2)
  for (const periodo of ['P1', 'P2', 'P3'] as const) {
    const opciones: Opciones = { ...anual, modo: 'periodo', periodo }
    const lote = preparar(revisar(datos, opciones, alumno.id), { alcance: 'todos', ids: [] }, opciones)
    assert.equal(lote.paginas, 1)
    assert.deepEqual(Object.keys(lote.incluidos[0].boletin.observacionesAprobadas), [periodo])
    assert.deepEqual(lote.incluidos[0].boletin.informesPortada, [])
  }
  console.log('OK ' + grado + ': currículo, recuperación, P1–P3 y modelo anual de dos caras')
}

const datos = datosDe('2do')
const traslado: Opciones = { modo: 'traslado', periodo: 'P2', fecha: '2027-01-14', incluir: ['P1', 'P2', 'P3'] }
const mat = asignaturasDeSeccion(catalogo, datos.seccion).find(x => x.nombre === 'Matemática')!
const nota = (competencia: 'C1' | 'C2') => claveNota({ estudiante_id: alumno.id, asignatura_id: mat.id, periodo: 'P2', competencia })
datos.notas.delete(nota('C2'))
const corte = preparar(revisar(datos, traslado, alumno.id), { alcance: 'traslado', ids: [alumno.id] }, traslado)
assert.equal(corte.imprimible, true)
assert.equal(corte.incluidos[0].faltas.length, 1)
const boletin = corte.incluidos[0].boletin
assert.equal(boletin.asistenciaResumen.P2.asistencia, 1)
assert.equal(boletin.asistenciaResumen.P2.ausencia, 0)
const filaMatematica = boletin.filasBoletin.find(f => f.id === mat.id)!
assert.equal(filaMatematica.notas.C1.P2, 0)
assert.equal(filaMatematica.notas.C1.P3, null)
assert.equal(filaMatematica.finalArea, null)
assert.deepEqual(boletin.informesPortada, [])
assert.deepEqual(Object.keys(boletin.observacionesAprobadas), ['P1', 'P2'])
assert.throws(() => preparar(revisar(datos, { ...traslado, modo: 'periodo' }, alumno.id), { alcance: 'todos', ids: [] }, { ...traslado, modo: 'periodo' }))
assert.equal(construir(datos, { ...traslado, fecha: '2027-01-15' }, alumno).asistenciaResumen.P2.ausencia, 1)
console.log('OK traslado: corte inclusivo, permite faltantes, conserva cero y no imprime finales ni portada')

const cierre = datosDe('5to')
const solicitud = { alcance: 'todos' as const, ids: [] }
cierre.observaciones[2].estado = 'revisada'
assert.throws(() => preparar(revisar(cierre, anual, alumno.id), solicitud, anual))
cierre.observaciones[2].estado = 'aprobada'
cierre.informes[0].periodo = 'P3'
assert.throws(() => preparar(revisar(cierre, anual, alumno.id), solicitud, anual))
cierre.informes[0].periodo = 'P4'
const p4: Opciones = { ...anual, modo: 'periodo' }
assert.throws(() => preparar(revisar(cierre, p4, alumno.id), solicitud, p4))
assert.equal(preparar(revisar(cierre, anual, alumno.id), solicitud, anual).imprimible, true)
console.log('OK cierre: P4 no se imprime por separado; exige las cuatro observaciones y portada P4')

const fila = { numero_orden: '1', nombre_completo: alumno.nombre_completo, sigerd_id: '0001', eline_estudiante_id: alumno.id }
assert.equal(resolverFilasMatriz([fila], [alumno], 'notas')[0].alumno.id, alumno.id)
assert.throws(() => resolverFilasMatriz([fila], [{ ...alumno, numero_orden: 2 }], 'notas'))
assert.throws(() => resolverFilasMatriz([fila], [{ ...alumno, id: 'alumno-otra-seccion' }], 'asistencia'))
assert.equal(valorNota('0'), 0)
assert.equal(valorNota(''), null)
assert.deepEqual(separarLoteObservaciones(['nuevo', 'guardado', 'incompleto'], ['guardado'], ['incompleto']),
  { nuevos: ['nuevo'], guardados: ['guardado'], incompletos: ['incompleto'] })
console.log('OK Excel y lote: identidad, cero/vacío y exclusiones antes de generar')
