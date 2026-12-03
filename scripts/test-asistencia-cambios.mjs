// node --test scripts/test-asistencia-cambios.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { marcarPresentes, prepararCambios, rangoEscolar } from '../src/app/dashboard/asistencia/attendance-delta.ts'

test('marca solo estudiantes sin estado y no toca otros días', () => {
  const borrador = { '01_2026-12-01': 'A', '02_2026-12-02': 'E', '03_2026-12-01': 'T' }
  assert.deepEqual(marcarPresentes(borrador, ['01', '02', '03'], '2026-12-01'), {
    ...borrador, '02_2026-12-01': 'P',
  })
  assert.equal(borrador['02_2026-12-01'], undefined)
})

test('envía solo marcas cambiadas, valores anteriores y borrados explícitos', () => {
  const original = { '01_2026-12-01': 'P', '02_2026-12-01': 'A', '03_2026-12-01': 'E' }
  const borrador = { '02_2026-12-01': 'T', '03_2026-12-01': 'E', '01_2026-12-02': 'P' }
  assert.deepEqual(prepararCambios(original, borrador, ['2026-12-03'], ['2026-12-04']), {
    marcas: [
      { estudiante_id: '01', fecha: '2026-12-01', anterior: 'P', estado: null },
      { estudiante_id: '01', fecha: '2026-12-02', anterior: null, estado: 'P' },
      { estudiante_id: '02', fecha: '2026-12-01', anterior: 'A', estado: 'T' },
    ],
    bloqueos: [
      { fecha: '2026-12-03', anterior: true, bloqueado: false },
      { fecha: '2026-12-04', anterior: false, bloqueado: true },
    ],
  })
  assert.deepEqual(prepararCambios(original, original, [], []), { marcas: [], bloqueos: [] })
})

test('solo admite años escolares consecutivos y reconoce formatos existentes', () => {
  const esperado = { inicio: '2026-08-01', fin: '2027-06-30' }
  for (const valor of ['2026-2027', '2026 / 2027', '26-27']) assert.deepEqual(rangoEscolar(valor), esperado)
  for (const valor of ['2026-2028', null, 'sin año', '2026']) assert.equal(rangoEscolar(valor), null)
})
