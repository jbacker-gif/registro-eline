import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

registerHooks({ resolve(s, ctx, next) {
  if (ctx.parentURL?.endsWith('.ts') && /^(?:\.{1,2}\/)+[a-z/-]+$/i.test(s)) return next(s + '.ts', ctx)
  return next(s, ctx)
}})
const { crearEjemplo } = await import('../src/app/revision/boletines/ejemplo.ts')
const { construir, competencias, periodos } = await import('../src/app/dashboard/boletines/modelo.ts')
const { claveNota } = await import('../src/lib/notas-seguras.ts')
const { formatoPeriodoValido } = await import('../src/lib/revision-boletines.ts')
const { dimensiones, competenciasParaFamilias, nivel, evaluar, redactar, prepararBorradores } =
  await import('../src/app/dashboard/boletines/evaluacion-academica.ts')

function entrada(grado='5to', periodo='P2') {
  const d = crearEjemplo(grado)
  const filas = construir(d,{modo:'anual',periodo:'P4',fecha:'',incluir:[]},d.estudiantes[7]).filasBoletin
  for (const f of filas) for (const c of competencias) for (const p of periodos) f.notas[c][p] = 80
  return { grado, periodo, retirado:false, existente:false, filas }
}

test('las tres competencias no son los cuatro períodos. Intervalos oficiales sin redondeo inventado', () => {
  assert.deepEqual(Object.keys(dimensiones),competencias)
  assert.match(dimensiones.C2,/Resolución de Problemas/)
  assert.match(dimensiones.C3,/Ambiental y de la Salud/)
  assert.deepEqual([0,64,65,76,76.5,77,88,88.2,89,100,101].map(nivel),[
    'insuficiente','insuficiente','en proceso','en proceso',null,'logrado','logrado',null,'destacado','destacado',null,
  ])
})

for (const [i, grado] of ['1ro','2do','3ro','4to','5to','6to'].entries()) {
  test(grado+' · áreas, cero, recuperaciones y faltas en cada período', () => {
    for (const p of periodos) {
      const caso = entrada(grado,p)
      const f = caso.filas[0]
      assert.equal(caso.filas.length, i<3 ? 7 : 8)
      assert.equal(caso.filas.some(m => /inglés/i.test(m.nombre)), i>=3)
      f.notas.C1[p] = 0
      f.recuperaciones.C1[p] = 91
      const r = evaluar(caso)
      assert.equal(r.estado,'elegible')
      assert.equal(r.lecturas[0].ordinaria,0)
      assert.equal(r.lecturas[0].valor,i<2 ? 0 : 91)
      f.notas.C1[p] = 65
      assert.equal(evaluar(caso).lecturas[0].recuperacion,null)
      f.notas.C1[p] = null
      assert.equal(evaluar(caso).estado,'incompleto')
      f.notas.C1[p] = ' '
      assert.equal(evaluar(caso).estado,'incompleto')
      for (const dato of [-1,101,Infinity,NaN,'0',false]) {
        f.notas.C1[p] = dato
        assert.equal(evaluar(caso).estado,'invalido')
      }
    }
  })
}

test('prioridad y tendencia se limitan a la misma área y C, con ordinarias consecutivas', () => {
  const a = entrada('4to','P3')
  const f = a.filas[1]
  f.notas.C2 = {P1:15,P2:0,P3:25,P4:4}
  f.recuperaciones.C2.P2 = 98
  f.recuperaciones.C2.P3 = 50
  const r = evaluar(a)
  assert.equal(r.prioridad.area,'Matemática')
  assert.equal(r.prioridad.competencia,'C2')
  assert.equal(r.prioridad.tendencia,'subió')
  assert.match(r.resumen,/recuperación/)
  for (const valor of [null,undefined,101,'',NaN]) {
    f.notas.C2.P2 = valor
    assert.equal(evaluar(a).prioridad.tendencia,null)
  }
  f.notas.C2.P2 = 25
  assert.equal(evaluar(a).prioridad.tendencia,'se mantuvo')
  f.notas.C2.P2 = 35
  assert.equal(evaluar(a).prioridad.tendencia,'bajó')
  assert.equal(evaluar(entrada('2do','P1')).prioridad.tendencia,null)
  f.recuperaciones.C2.P3 = 1000
  assert.equal(evaluar(a).estado,'invalido')
})

test('empates estables, todos favorables, catálogo inválido y estados excluidos', () => {
  const a = entrada()
  const r = evaluar(a)
  assert.equal(r.objetivo,'consolidar')
  assert.doesNotMatch(r.resumen,/reforzar|dificultad|esfuerzo|conducta|\bC[123]\b/)
  a.filas.reverse()
  assert.deepEqual(evaluar(a),r)
  assert.equal(evaluar({...a,retirado:true}).estado,'retirado')
  assert.equal(evaluar({...a,existente:true}).estado,'existente')
  for (const caso of [{grado:'7mo'},{periodo:'C2'},{filas:a.filas.slice(1)},{filas:[a.filas[0],...a.filas.slice(0,-1)]}]) {
    assert.equal(evaluar({...a,...caso}).estado,'invalido')
  }
  a.filas[0].nombre = 'Optativa'
  assert.equal(evaluar(a).estado,'invalido')
})

test('40 estudiantes · 32 elegibles, 4 incompletos, 3 textos y 1 retiro. Sin identidad ni notas en el contrato',async()=>{
  const d = crearEjemplo('5to')
  const modelo = d.estudiantes[0]
  d.estudiantes = Array.from({length:40},(_,i)=>({...modelo,id:'local-'+i,numero_orden:i+1,estado:i===39?'Retirado':'Activo'}))
  d.observaciones = ['sugerida','revisada','aprobada'].map((estado,i)=>({estudiante_id:'local-'+(36+i),periodo:'P2',estado,observacion_final:'Previo'}))
  d.notas.clear()
  for(const [i,e] of d.estudiantes.entries()) for(const a of d.asignaturas) for(const competencia of competencias){
    const celda = {estudiante_id:e.id,asignatura_id:a.id,periodo:'P2',competencia}
    const primera = a===d.asignaturas[0] && competencia==='C1'
    if (primera && i>=32 && i<36) d.notas.set(claveNota({...celda,competencia:'C1_RP'}),95)
    else d.notas.set(claveNota(celda),primera ? i===0 ? 0 : 88 : 79)
  }
  const ids=d.estudiantes.map(e=>e.id)
  const originales=structuredClone(d)
  const textos=await prepararBorradores(d,ids,'P2',async lote=>{
    assert.equal(lote.length,32)
    assert.equal(new Set(lote.map(c=>c.id)).size,32)
    for(const caso of lote) {
      assert.deepEqual(Object.keys(caso).sort(),['area','competencia','dimension','grado','id','objetivo','opciones'])
      assert.doesNotMatch(JSON.stringify(caso),/local-|Abril|2026-2027|nota|estudiante_id|observacion_final/)
    }
    return lote.map(({id},i)=>({id,opcion:i===0?'B':'A'})).reverse()
  })
  assert.deepEqual(d,originales)
  assert.deepEqual([...textos.keys()].sort(),ids.slice(0,32).sort())
  assert.match(textos.get('local-0'),/En Lengua Española, conviene reforzar la comunicación/)
  assert.match(textos.get('local-0'),/exposición breve/)
  assert.match(textos.get('local-1'),/consolidar/)
  assert.ok([...textos.values()].every(formatoPeriodoValido))
  d.observaciones.push(...ids.slice(0,32).map(estudiante_id=>({estudiante_id,periodo:'P2',estado:'sugerida'})))
  assert.equal((await prepararBorradores(d,ids,'P2',async()=>assert.fail('No regenerar'))).size,0)
})

test('validación atómica del lote frente a respuestas incorrectas o con texto libre', async()=>{
  const casos = new Map([['a',evaluar(entrada())],['b',evaluar(entrada('2do'))]])
  for (const alterar of [
    () => null, () => ({}), () => [], ([a]) => [a], ([a]) => [a,a],
    ([a,b]) => [a,{...b,id:'ajeno'}], ([a]) => [a,{opcion:'A'}],
    ([a,b]) => [a,{...b,hecho:'Se esfuerza y logró 82'}], ([a,b]) => [a,{...b,opcion:'82'}],
    ([a,b]) => [a,{...b,opcion:'A',texto:'Muy buen comportamiento'}],
  ]) await assert.rejects(redactar(casos,async lote=>alterar(lote.map(({id})=>({id,opcion:'A'})))))
  await assert.rejects(redactar(casos,async()=>{throw new Error('sin conexión')}))
  assert.equal(formatoPeriodoValido('x'.repeat(620)),true)
  assert.equal(formatoPeriodoValido(Array(8).fill('x').join('\n')),true)
  for (const resumen of ['x'.repeat(620),Array(9).fill('x').join('\n')]) {
    await assert.rejects(redactar(new Map([['a',{...evaluar(entrada()),resumen}]])))
  }
})

test('la lectura comparativa limita sección, año, materia, período y estudiantes sin traer RP',async()=>{
  const { leerNotasSeguras } = await import('../src/lib/notas-seguras.ts')
  const filtros = {}
  const cliente = { from:tabla=>{
    assert.equal(tabla,'calificaciones')
    return {
      select(){return this}, order(){return this},
      eq(k,v){filtros[k]=v;return this}, in(k,v){filtros[k]=v;return this},
      range(){return {data:[]}},
    }
  }}
  for (const sinAlcance of [{compararOrdinariasDe:[]},{compararOrdinariasDe:['a']}]) {
    await leerNotasSeguras(cliente,'A','doc','2026-2027',sinAlcance)
    assert.deepEqual(filtros,{})
  }
  await leerNotasSeguras(cliente,'A','doc','2026-2027',{
    compararOrdinariasDe:['a','b'], periodo:'P1', asignaturas:['mat'],
  })
  assert.deepEqual(filtros,{seccion_id:'A',user_id:'doc',ano_escolar:'2026-2027',
    estudiante_id:['a','b'], periodo:'P1', asignatura_id:['mat'], competencia:['C1','C2','C3']})
})

test('lenguaje para familias: sin códigos C1/C2/C3, fortalezas y necesidades de todos los grupos', async () => {
  for(const grado of ['1ro','2do','3ro','4to','5to','6to'])for(const periodo of periodos)
    for(const fuerte of competencias)for(const debil of competencias){
      const caso=entrada(grado,periodo)
      const [lengua,mat]=caso.filas
      lengua.notas[fuerte][periodo]=95
      mat.notas[debil][periodo]=45
      const r=evaluar(caso)
      assert.equal(r.estado,'elegible')
      assert.equal(r.fortaleza.competencia,fuerte)
      assert.equal(r.prioridad.competencia,debil)
      assert.ok(r.resumen.includes(competenciasParaFamilias[fuerte]))
      assert.ok(r.resumen.includes(competenciasParaFamilias[debil]))
      assert.doesNotMatch(r.resumen,/\bC[123]\b/)
      const texto=(await redactar(new Map([['alumno',r]]))).get('alumno')
      assert.ok(formatoPeriodoValido(texto))
      assert.doesNotMatch(texto,/\bC[123]\b/)
      if(periodo==='P1')assert.doesNotMatch(texto,/período anterior/)
      else assert.match(texto,/nota sin recuperación bajó frente al período anterior/)
    }
})
