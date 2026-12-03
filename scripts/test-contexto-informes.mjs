import test from 'node:test'
import assert from 'node:assert/strict'
import { admiteInformesPortada, paramsDeInformes, periodoDeInformes, periodoParaGuardarInforme } from '../src/lib/contexto-informes.ts'

test('el contexto de Boletines se conserva en Informes y al volver', () => {
  const params=paramsDeInformes('sec-5A','P2')
  const url=new URL('/dashboard/boletines/informes-ia?'+params,'http://localhost')
  assert.equal(url.searchParams.get('seccion_id'),'sec-5A')
  const volver=paramsDeInformes(url.searchParams.get('seccion_id'),periodoDeInformes(url.searchParams.get('periodo')))
  assert.equal(volver.toString(),params.toString())
})

test('la condición final usa P4 sin alterar el período de trabajo', () => {
  const trabajo=periodoDeInformes('P3')
  assert.equal(periodoParaGuardarInforme('condicion_final',trabajo),'P4')
  assert.equal(paramsDeInformes('sec-5A',trabajo).get('periodo'),'P3')
  assert.equal(periodoParaGuardarInforme('observacion_general',trabajo),'P3')
  assert.equal(periodoDeInformes('invalido'),'P1')
  assert.equal(paramsDeInformes('', 'P3').has('seccion_id'),false)
})

test('solo 3.º a 6.º tienen informes de portada', () => {
  assert.deepEqual(['1ro','2do','3ro','4to','5to','6to',undefined].map(admiteInformesPortada),[false,false,true,true,true,true,false])
})
