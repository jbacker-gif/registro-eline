import { test } from 'node:test'
import assert from 'node:assert/strict'
import { asignaturasDeSeccion, resolverAsignaturaDeCelda } from '../src/lib/asignaturas-notas.ts'

const catalogo = [
  'Ciencias de la Naturaleza', 'Ciencias Sociales',
  'Educacion Artistica', 'Educación Artística',
  'Educacion Fisica', 'Educación Física',
  'Formacion Integral Humana y Religiosa', 'Formación Integral Humana y Religiosa',
  'Lengua Espanola', 'Lengua Española',
  'Lenguas Extranjeras - Frances', 'Lenguas Extranjeras - Ingles', 'Lenguas Extranjeras (inglés)',
  'Matematica', 'Matemática', 'Salida Optativa',
].map((nombre, indice) => ({ id: String(indice), nombre }))

test('1.º a 3.º muestran siete áreas únicas, sin Inglés, Francés ni Optativa', () => {
  for (const grado of ['1ro', '2do', '3ro']) {
    const disponibles = asignaturasDeSeccion(catalogo, { grado, nivel: 'Primaria' })
    assert.deepEqual(disponibles.map(a => a.nombre), [
      'Ciencias de la Naturaleza', 'Ciencias Sociales', 'Educación Artística',
      'Educación Física', 'Formación Integral, Humana y Religiosa',
      'Lengua Española', 'Matemática',
    ])
    assert.deepEqual(disponibles.find(a => a.nombre === 'Matemática').ids, ['13', '14'])
  }
})

test('4.º a 6.º incluyen Inglés una sola vez y conservan sus aliases de CSV', () => {
  for (const grado of ['4to', '5to', '6to']) {
    const disponibles = asignaturasDeSeccion(catalogo, { grado })
    assert.equal(disponibles.length, 8)
    const ingles = disponibles.find(a => a.nombre === 'Inglés')
    assert.deepEqual(ingles.ids, ['12', '11'])
    assert.ok(ingles.aliases.includes('ingles'))
    assert.ok(ingles.aliases.includes('lenguas_extranjeras_ingles'))
  }
})

test('un grado no reconocido no muestra por error el catálogo general de Primaria', () => {
  assert.deepEqual(asignaturasDeSeccion(catalogo, { grado: '?', nivel: 'Primaria' }), [])
})

test('solo elige un ID nuevo si la celda no existe; no mueve ni combina notas', () => {
  const matematica = asignaturasDeSeccion(catalogo, { grado: '2do' }).find(a => a.nombre === 'Matemática')
  assert.equal(resolverAsignaturaDeCelda(matematica, () => false), '13')
  assert.equal(resolverAsignaturaDeCelda(matematica, id => id === '14'), '14')
  assert.throws(() => resolverAsignaturaDeCelda(matematica, () => true), /duplicadas/)
})
