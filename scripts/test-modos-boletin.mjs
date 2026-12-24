import assert from 'node:assert/strict'
import test from 'node:test'
import { access } from 'node:fs/promises'
import { claveVistaBoletin, faltaNotaBoletin, fechasPeriodoBoletin, leerAnoBoletin,
  obtenerGradoBoletin, gradosBoletin, periodosParaObservaciones, esParcialImprimible, periodosTrasladoConDatos } from '../src/lib/modos-boletin.ts'
import { modelosAnualesMinerd } from '../src/app/dashboard/boletines/modelos-minerd.ts'

test('no usar primer grado para nivel sin plantilla', () => {
  assert.equal(obtenerGradoBoletin('7mo'), null)
  assert.equal(obtenerGradoBoletin(undefined), null)
  assert.equal(obtenerGradoBoletin(' 5TO '), '5to')
})

test('períodos de asistencia distintos y dentro del año, incluido P2 que cruza diciembre', () => {
  assert.deepEqual(fechasPeriodoBoletin('P1', 2026, 2027), ['2026-08-01', '2026-10-31'])
  assert.deepEqual(fechasPeriodoBoletin('P2', 2026, 2027), ['2026-11-01', '2027-01-31'])
  assert.deepEqual(fechasPeriodoBoletin('P3', 2026, 2027), ['2027-02-01', '2027-03-31'])
  assert.deepEqual(fechasPeriodoBoletin('P4', 2026, 2027), ['2027-04-01', '2027-06-30'])
  assert.equal(leerAnoBoletin('2026–2027').texto, '2026-2027')
  assert.equal(leerAnoBoletin('26-27').texto, '2026-2027')
  assert.equal(leerAnoBoletin('2026-2029'), null)
  assert.equal(leerAnoBoletin(null), null)
})

test('P4 no activa anual; cambios de sección, año, período, alumno y corte invalidan', () => {
  const p4 = claveVistaBoletin('periodo','s1','2026-2027','P4','a')
  for (const otra of [
    claveVistaBoletin('anual','s1','2026-2027','P4','a'),
    claveVistaBoletin('periodo','s2','2026-2027','P4','a'),
    claveVistaBoletin('periodo','s1','2025-2026','P4','a'),
    claveVistaBoletin('periodo','s1','2026-2027','P3','a'),
    claveVistaBoletin('periodo','s1','2026-2027','P4','b'),
    claveVistaBoletin('periodo','s1','2026-2027','P4','seccion'),
  ]) assert.notEqual(p4, otra)
  assert.notEqual(claveVistaBoletin('traslado','s1','2026-2027','P4','a','2027-01-20',['P1']),
    claveVistaBoletin('traslado','s1','2026-2027','P4','a','2027-01-21',['P1']))
})

test('cero válido; nota pendiente del próximo período no impide parcial', () => {
  const filas = [{nombre:'Matemática', notas:{
    C1:{P1:0,P2:77,P3:75,P4:null}, C2:{P1:73,P2:80,P3:91,P4:79}, C3:{P1:91,P2:95,P3:95,P4:96}
  }}]
  assert.equal(faltaNotaBoletin(filas, ['P1']), null)
  assert.deepEqual(faltaNotaBoletin(filas, ['P1','P2','P3','P4']),
    {area:'Matemática',periodo:'P4',competencia:'C1'})
  filas[0].notas.C1.P4 = 0
  assert.equal(faltaNotaBoletin(filas, ['P1','P2','P3','P4']), null)
})

test('seis modelos anuales con dos caras distintas y grillas oficiales por grado', async () => {
  assert.deepEqual(Object.keys(modelosAnualesMinerd), [...gradosBoletin])
  assert.equal(new Set(Object.values(modelosAnualesMinerd).flatMap(m => m.imagenes)).size, 12)
  for (const [i, grado] of gradosBoletin.entries()) {
    const m = modelosAnualesMinerd[grado]
    assert.equal(m.calificaciones.rowTops.length, i < 3 ? 7 : 8)
    assert.equal(m.calificaciones.columnLefts.length, i < 2 ? 16 : 28)
    assert.equal(m.observaciones.length, 5)
    assert.equal(Boolean(m.cajaAvance), i < 2)
    assert.equal(Boolean(m.cajasPortada), i >= 2)
    for (const imagen of m.imagenes) await access(new URL('../public' + imagen, import.meta.url))
  }
})

test('el parcial solo genera para el período del boletín, aunque el lote conserve otra selección', () => {
  const seleccion = ['P1', 'P2', 'P4']
  for (const periodo of ['P1', 'P2', 'P3', 'P4']) {
    assert.deepEqual(periodosParaObservaciones(seleccion, periodo), [periodo])
  }
  assert.deepEqual(periodosParaObservaciones(seleccion), ['P1', 'P2', 'P4'])
})

test('P1–P3 son imprimibles como parciales; P4 se trabaja sin un segundo boletín', () => {
  assert.deepEqual(['P1', 'P2', 'P3', 'P4'].filter(esParcialImprimible), ['P1', 'P2', 'P3'])
})

test('traslado solo imprime períodos con datos hasta el corte o el período del corte si está vacío', () => {
  assert.deepEqual(periodosTrasladoConDatos('P2', p => ['P1', 'P3', 'P4'].includes(p)), ['P1'])
  assert.deepEqual(periodosTrasladoConDatos('P2', () => false), ['P2'])
  assert.deepEqual(periodosTrasladoConDatos('P4', () => true), ['P1', 'P2', 'P3', 'P4'])
  assert.deepEqual(periodosTrasladoConDatos(null, () => true), [])
})
