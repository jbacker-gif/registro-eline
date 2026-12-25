import test from 'node:test'
import assert from 'node:assert/strict'
import { consumirIA, CUOTA_SIMULADA, fechaVencimientoIA, mesIA, renovarIA } from '../src/lib/eline-ia-simulacion.ts'

test('la cuota cambia de mes a medianoche en Santo Domingo', () => {
  assert.equal(mesIA(new Date('2027-01-01T03:59:59Z')), 2026 * 12 + 11)
  assert.equal(mesIA(new Date('2027-01-01T04:00:00Z')), 2027 * 12)
})

test('un lote se acumula por dos meses más y luego vence; primero se usa el que vence antes', () => {
  const diciembre = 2026 * 12 + 11
  const cuenta = renovarIA(null, diciembre)
  const febrero = renovarIA(cuenta, diciembre + 2)
  assert.equal(febrero.lotes.length, 3)
  assert.match(fechaVencimientoIA(febrero.lotes[0].vence), /febrero.*2027/)
  const despues = consumirIA(febrero)
  assert.equal(despues.lotes[0].restante, CUOTA_SIMULADA - 1)
  assert.equal(despues.lotes[1].restante, CUOTA_SIMULADA)
  const marzo = renovarIA(despues, diciembre + 3)
  assert.ok(marzo.lotes.every(l => l.id !== cuenta.lotes[0].id))
  assert.equal(marzo.lotes.length, 3)
})

test('sugerencias desactivadas o sin saldo no consumen créditos', () => {
  const cuenta = renovarIA(null, 2027 * 12)
  assert.equal(consumirIA({ ...cuenta, preferencias: { ...cuenta.preferencias, activa: false } }), null)
  assert.equal(consumirIA({ ...cuenta, lotes: [] }), null)
})

test('un lote consume créditos de prueba en una sola operación, sin cobro parcial', () => {
  const cuenta = renovarIA(null, 2027 * 12)
  const siguiente = renovarIA(cuenta, 2027 * 12 + 1)
  assert.equal(consumirIA(siguiente, 81), null)
  assert.equal(consumirIA(siguiente, 0), null)
  assert.deepEqual(siguiente.lotes.map(l => l.restante), [40, 40])
  assert.deepEqual(consumirIA(siguiente, 45).lotes.map(l => l.restante), [0, 35])
})
