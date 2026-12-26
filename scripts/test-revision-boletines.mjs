import test from 'node:test'
import assert from 'node:assert/strict'
import { listarFaltas, notasCompletasParaObservacion, separarLoteObservaciones, seleccionarLote, formatoPeriodoValido, mismaSeleccion } from '../src/lib/revision-boletines.ts'

const notas = [0,80,null]
const filas = ['Lengua Española','Matemática'].map((nombre,i) => ({
  id:String(i), nombre,
  notas:Object.fromEntries(['C1','C2','C3'].map((c,k) => [c,{ P1:90, P2:notas[k], P3:85, P4:70 }])),
  recuperaciones:{ C3:{ P2:98 } },
}))
const faltas = listarFaltas(filas,['P1','P2','P3','P4'])
const grupo = Array.from({length:30}, (_,i) => ({id:String(i+1), faltas:i===6?faltas:[], faltaAprobar:i===18, largos:[]}))

test('enumera dos vacíos de un alumno y conserva 0 sin sustituir una nota ordinaria por RP', () => {
  assert.deepEqual(faltas.map(f => [f.area,f.periodo,f.competencia]), [['Lengua Española','P2','C3'],['Matemática','P2','C3']])
  assert.deepEqual(listarFaltas(filas,['P1']),[])
})

test('bloquea el conjunto completo y explica los dos excluidos, sin depender de los filtros', () => {
  assert.throws(() => seleccionarLote(grupo,'todos'))
  const { incluidos,excluidos } = seleccionarLote(grupo,'listos')
  assert.equal(incluidos.length,28)
  assert.deepEqual(excluidos.map(f => f.id),['7','19'])
  assert.equal(incluidos.some(f => ['7','19'].includes(f.id)),false)
  assert.throws(() => seleccionarLote(grupo,'restantes',['7','19']))
  const corregido = grupo.map(f => ({ ...f,faltas:[],faltaAprobar:false }))
  assert.deepEqual(seleccionarLote(corregido,'restantes',['7','19']).incluidos.map(f => f.id),['7','19'])
  assert.equal(seleccionarLote(corregido,'todos').incluidos.length,30)
})

test('detecta listas cambiadas, duplicados y selecciones vacías', () => {
  assert.equal(mismaSeleccion(['7'],['19']),false)
  assert.equal(mismaSeleccion(['7','19'],['7']),false)
  assert.equal(mismaSeleccion(['7','19'],['7','19']),true)
  assert.throws(() => seleccionarLote(grupo,'restantes',['90']))
  assert.throws(() => seleccionarLote([...grupo,grupo[0]],'todos'))
  assert.throws(() => seleccionarLote([],'listos'))
})

test('la nota requerida bloquea el individual pero permite el traslado, y la observación deja ver la vista previa', () => {
  assert.throws(() => seleccionarLote(grupo,'individual',['7']))
  assert.equal(seleccionarLote([grupo[6]],'traslado').incluidos.length,1)
  assert.equal(seleccionarLote(grupo,'individual',['19']).incluidos[0].faltaAprobar,true)
  assert.throws(() => seleccionarLote([{...grupo[0],largos:['P2']}],'listos'))
})

test('el editor y la impresión del período comparten la capacidad de texto', () => {
  assert.equal(formatoPeriodoValido('x'.repeat(620)),true)
  assert.equal(formatoPeriodoValido('x'.repeat(621)),false)
  assert.equal(formatoPeriodoValido(Array(9).fill('texto').join('\n')),false)
})

test('solo se genera con las tres competencias del período solicitado; cero cuenta y RP no suple vacíos', () => {
  assert.equal(notasCompletasParaObservacion(filas,'P1'),true)
  assert.equal(notasCompletasParaObservacion(filas,'P2'),false)
  assert.equal(notasCompletasParaObservacion(filas,'P4'),true)
  assert.equal(notasCompletasParaObservacion([],'P2'),false)
  const completas = filas.map(f => ({ ...f, notas:{ ...f.notas, C3:{ ...f.notas.C3, P2:0 } } }))
  assert.equal(notasCompletasParaObservacion(completas,'P2'),true)
})

test('el lote cobra solo los elegibles después de volver a comprobar notas y textos', () => {
  assert.deepEqual(separarLoteObservaciones(['7','19','22','30'],['22'],['7','22']),{
    nuevos:['19','30'],guardados:['22'],incompletos:['7'],
  })
  assert.deepEqual(separarLoteObservaciones(['7'],[],['7']).nuevos,[])
})
