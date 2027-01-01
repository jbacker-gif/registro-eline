// node --experimental-strip-types scripts/probar-tandas.mjs
import assert from 'node:assert/strict'
import { horarioDocente, normalizarAnoEscolar, turnos } from '../src/lib/tandas-seccion.ts'

const ano = '2026-2027'
const seccion = (id, tanda) => ({ id, tanda, ano_escolar: ano })
const ext = seccion('a', 'Jornada Extendida')
const noche = seccion('b', 'Nocturna')
const permitidas = (lista, id) => turnos.filter(horarioDocente(lista, ano, id).permite)
assert.deepEqual(permitidas([]), turnos)
for (const valor of ['2627','26/27', '20262027', ' 2026 - 2027 ', '2026_2027']) {
  assert.equal(normalizarAnoEscolar(valor).valor, ano)
  assert.deepEqual(permitidas([{...ext, ano_escolar:valor}]), ['Nocturna'])
}
assert.equal(normalizarAnoEscolar('2026-2029').valor, '')
assert.deepEqual(permitidas([{ ...ext, ano_escolar:'25-26' }]), turnos)
assert.deepEqual(permitidas([ext,noche]), [])
assert.deepEqual(permitidas([noche,ext],'b'), ['Nocturna'])
assert.deepEqual(permitidas([ext,noche],'a'), turnos)
assert.deepEqual(permitidas([noche]), turnos)
assert.deepEqual(permitidas([{...ext, areas_docente:['Matemática']}]), turnos)
assert.deepEqual(permitidas([ext,{...noche, areas_docente:['Matemática']}]), ['Nocturna'])
assert.deepEqual(permitidas([{...ext,tanda:' extendida '}]), ['Nocturna'])
for (const t of ['Vespertina','Matutina',null]) {
  assert.equal(permitidas([seccion('c',t)]).includes('Jornada Extendida'),false)
}
assert.equal(permitidas([noche,{...noche,id:'c'}]).includes('Jornada Extendida'),false)
console.log('OK: horario completo, rotación, otros años y edición.')
