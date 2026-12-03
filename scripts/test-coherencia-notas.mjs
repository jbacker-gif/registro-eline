import { test } from 'node:test'
import assert from 'node:assert/strict'
import { asignaturasDeSeccion, canonizarNotasParaInforme, ConflictoNotaInforme } from '../src/lib/asignaturas-notas.ts'
import { claveNota, leerNotasSeguras } from '../src/lib/notas-seguras.ts'

const catalogo = [
  { id: 'mat-original', nombre: 'Matematica' },
  { id: 'mat-alterno', nombre: 'Matemática' },
  { id: 'ingles-anterior', nombre: 'Lenguas Extranjeras - Ingles' },
  { id: 'ingles', nombre: 'Lenguas Extranjeras (inglés)' },
]
const quinto = asignaturasDeSeccion(catalogo, { grado: '5to', nivel: 'Primaria' })
const celda = (asignatura_id, competencia = 'C1', estudiante_id = 'estudiante1', periodo = 'P1') =>
  ({ estudiante_id, asignatura_id, periodo, competencia })

test('la nota bajo el alias alterno llega a la materia del informe; conserva distintos períodos, RP y cero', () => {
  const notas = new Map([
    [claveNota(celda('mat-alterno')), 84],
    [claveNota(celda('mat-original', 'C1_RP')), 88],
    [claveNota(celda('mat-original', 'C1', 'estudiante1', 'P2')), 0],
    [claveNota(celda('mat-original', 'C1', 'estudiante2')), 92],
    [claveNota(celda('ingles-anterior')), 90],
  ])
  assert.equal(quinto.length, 2)
  const salida = canonizarNotasParaInforme(quinto, notas)
  assert.equal(salida.get(claveNota(celda('mat-original'))), 84)
  assert.equal(salida.get(claveNota(celda('mat-original', 'C1_RP'))), 88)
  assert.equal(salida.get(claveNota(celda('mat-original', 'C1', 'estudiante1', 'P2'))), 0)
  assert.equal(salida.get(claveNota(celda('mat-original', 'C1', 'estudiante2'))), 92)
  assert.equal(salida.get(claveNota(celda('ingles'))), 90)
  assert.equal(notas.get(claveNota(celda('mat-alterno'))), 84, 'La lectura no altera la entrada')
})

test('la misma celda guardada con dos aliases bloquea el informe en cualquier orden', () => {
  for (const filas of [
    [[claveNota(celda('mat-alterno')), 84], [claveNota(celda('mat-original')), 90]],
    [[claveNota(celda('mat-original')), 84], [claveNota(celda('mat-alterno')), 84]],
  ]) {
    assert.throws(() => canonizarNotasParaInforme(quinto, new Map(filas)), ConflictoNotaInforme)
  }
})

test('las materias de otro grado quedan fuera sin modificar la entrada', () => {
  const segundo = asignaturasDeSeccion(catalogo, { grado: '2do', nivel: 'Primaria' })
  const notas = new Map([[claveNota(celda('ingles-anterior')), 90]])
  assert.equal(canonizarNotasParaInforme(segundo, notas).size, 0)
  assert.equal(notas.size, 1)
})

test('la consulta compartida restringe boletines a usuario, sección, año, estudiante y grupos permitidos', async () => {
  const filtros = []
  const query = {
    select() { return this },
    eq(campo, valor) { filtros.push(['eq', campo, valor]); return this },
    in(campo, valores) { filtros.push(['in', campo, valores]); return this },
    order() { return this },
    range() { return { data: [{ ...celda('mat-alterno'), nota: 84 }], error: null } },
  }
  const client = { from(tabla) { assert.equal(tabla, 'calificaciones'); return query } }
  const notas = await leerNotasSeguras(client, 'quintoA', 'docente', '2026-2027', {
    asignaturas: ['mat-original', 'mat-alterno'], estudianteId: 'estudiante1',
  })
  assert.deepEqual(filtros, [
    ['eq', 'seccion_id', 'quintoA'], ['eq', 'user_id', 'docente'], ['eq', 'ano_escolar', '2026-2027'],
    ['in', 'asignatura_id', ['mat-original', 'mat-alterno']], ['eq', 'estudiante_id', 'estudiante1'],
  ])
  assert.equal(canonizarNotasParaInforme(quinto, notas).get(claveNota(celda('mat-original'))), 84)
})
