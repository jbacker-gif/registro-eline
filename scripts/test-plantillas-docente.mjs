import test from 'node:test'
import assert from 'node:assert/strict'
import { plantillaAsistencia, plantillaNotas } from '../src/lib/plantillas-docente.ts'
import { asignaturasDeSeccion } from '../src/lib/asignaturas-notas.ts'

const contenido = enlace => decodeURIComponent(enlace.split(',')[1])
test('las plantillas de notas usan la misma malla y los mismos alias del selector', () => {
  const catalogo = [
    { id: '1', nombre: 'Matemática' }, { id: '2', nombre: 'Matematica' },
    { id: '3', nombre: 'Inglés' }, { id: '4', nombre: 'Lenguas Extranjeras (inglés)' },
    { id: '5', nombre: 'Salida Optativa' },
  ]
  const grado = g => asignaturasDeSeccion(catalogo, { grado: g, nivel: 'Primaria' })
  const segundo = contenido(plantillaNotas(grado('2do')))
  assert.equal(segundo, 'numero_orden;sigerd_id;nombres;apellidos;matematica_c1;matematica_c2;matematica_c3\r\n')
  const quinto = contenido(plantillaNotas(grado('5to')))
  assert.equal(quinto.match(/ingles_c1/g)?.length, 1)
  assert.ok(!quinto.includes('optativa'))
  assert.equal(plantillaNotas([]), null)
})
test('la plantilla de asistencia solo contiene días laborables del mes elegido', () => {
  const fechas = contenido(plantillaAsistencia('2028-02')).trim().split(';')
  assert.equal(fechas[0], 'numero_orden')
  assert.equal(fechas[1], '2028-02-01')
  assert.equal(fechas.at(-1), '2028-02-29')
  assert.ok(!fechas.includes('2028-02-05'))
  assert.ok(!fechas.includes('2028-02-06'))
  assert.equal(plantillaAsistencia('2026-17'), null)
  assert.equal(plantillaAsistencia(''), null)
})
