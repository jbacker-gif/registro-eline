import assert from 'node:assert/strict'
import test from 'node:test'
import { guardarLoteObservaciones, requierePersonalizar } from '../src/lib/observaciones-lote.ts'
import { CUOTA_SIMULADA, consultarIA, descontarGuardadasSimuladasIA, prepararSugerenciaSimuladaIA } from '../src/lib/eline-ia-simulacion.ts'

test('guardar primero, deducir solo confirmadas, retomar sin duplicar', async () => {
  const disco = new Map()
  globalThis.window = new EventTarget()
  Object.defineProperty(globalThis, 'localStorage', { configurable:true, value:{
    getItem:k => disco.get(k) ?? null, setItem:(k,v) => disco.set(k,v)
  } })
  const tablas = new Map([['0', { estado:'aprobada', texto:'Se conserva.' }]])
  const id = 'docente-ficticio'
  const lote = async seleccion => {
    const insert = seleccion.filter(x => !tablas.has(x))
    const texto = prepararSugerenciaSimuladaIA(id, insert.length)
    return guardarLoteObservaciones(insert, async x => {
      if (x==='2' && seleccion.length > 1) throw Error('Guardado no confirmado')
      if (tablas.has(x)) throw Error('El registro existe')
      tablas.set(x,{ estado:'sugerida', texto })
      return x
    }, () => descontarGuardadasSimuladasIA(id,1))
  }
  const resultado = await lote(['0','1','1','2','3'])
  assert.deepEqual(resultado, { guardadas:['1','3'], sinConfirmar:['2'] })
  assert.equal(consultarIA(id).saldo, CUOTA_SIMULADA-2)
  assert.equal(tablas.get('0').texto,'Se conserva.')
  assert.equal(tablas.get('1').estado,'sugerida')
  const reintento = await lote(['2'])
  assert.deepEqual(reintento, { guardadas:['2'], sinConfirmar:[] })
  assert.equal(consultarIA(id).saldo, CUOTA_SIMULADA-3)
  assert.equal(requierePersonalizar(' Texto  sugerido ', 'Texto sugerido'),true)
  assert.equal(requierePersonalizar('Texto personalizado', 'Texto sugerido'),false)
})
