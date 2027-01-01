// node --test scripts/ensayo-invitacion.test.mjs (Node 24). Solo estado ficticio, sin red.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { avanzar, inicio } from '../src/app/revision/boletin-compartido/invitacion.ts'
const actor=rol=>(s,paso,dato)=>avanzar(s,{rol,paso,dato})
const t=actor('Titular'),a=actor('ADSP'),r=actor('Rotativo')
const pedir=t(inicio,'solicitar','2027-01-31')
const aval=a(pedir,'validar','aval')
const verificar=r(aval,'abrir')
const aceptada=r(verificar,'aceptar',verificar.codigo)
test('Solo solicita el titular; no basta el código sin aval',()=>{
  assert.equal(r(inicio,'solicitar','2027-01-31'),inicio)
  assert.equal(t(inicio,'solicitar','2027-07-01'),inicio)
  assert.equal(a(pedir,'validar'),pedir)
  assert.equal(t(pedir,'validar','aval'),pedir)
  assert.equal(r(pedir,'abrir'),pedir)
  assert.equal(r(aval,'aceptar',''),aval)
  assert.equal(a(verificar,'aceptar',verificar.codigo),verificar)
  assert.equal(r(verificar,'aceptar','000000').dentro,false)
  assert.equal(aceptada.dentro,true)
})
test('Un solo uso; volver requiere otra comprobación',()=>{
  const fuera=r(aceptada,'salir')
  assert.equal(r(fuera,'abrir').dentro,false)
  const otro=r(fuera,'codigo')
  assert.notEqual(otro.codigo,verificar.codigo)
  assert.equal(r(otro,'regresar',verificar.codigo).dentro,false)
  assert.equal(r(otro,'regresar',otro.codigo).dentro,true)
})
test('Expiran el PIN y el enlace por separado',()=>{
  const tarde=r(verificar,'minutos')
  assert.equal(r(tarde,'aceptar',verificar.codigo).dentro,false)
  const vencida=r(tarde,'dia')
  assert.equal(r(vencida,'abrir').dentro,false)
  const nueva=r(t(vencida,'reenviar'),'abrir')
  assert.notEqual(nueva.codigo,verificar.codigo)
  assert.equal(r(nueva,'aceptar',nueva.codigo).dentro,true)
})
test('Revocar o vencer invalida el acceso incluso con sesión abierta',()=>{
  for (const s of [a(pedir,'rechazar'),r(aval,'declinar'),t(verificar,'retirar'),t(aceptada,'retirar'),a(aceptada,'retirar'),r(aceptada,'vencer')]){
    assert.equal(s.dentro,false)
    assert.equal(s.codigo,'')
    assert.equal(r(s,'abrir'),s)
    assert.equal(r(s,'codigo'),s)
    assert.equal(r(s,'regresar',verificar.codigo),s)
  }
})
