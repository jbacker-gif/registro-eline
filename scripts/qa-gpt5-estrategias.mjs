import { registerHooks } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
registerHooks({resolve(s,ctx,next){if(ctx.parentURL?.endsWith('.ts') && /^(?:\.{1,2}\/)+[a-z/-]+$/i.test(s))return next(s+'.ts',ctx);return next(s,ctx)}})
const { crearEjemplo } = await import('../src/app/revision/boletines/ejemplo.ts')
const { construir,competencias,periodos } = await import('../src/app/dashboard/boletines/modelo.ts')
const { evaluar } = await import('../src/app/dashboard/boletines/evaluacion-academica.ts')
const { prepararSolicitudGPT5,validarEstrategiasGPT5,INSTRUCCIONES_GPT5 } = await import('../src/app/dashboard/boletines/estrategias-gpt5.ts')
const { join } = await import('node:path')
const [modo,carpeta] = process.argv.slice(2)
const grados=['1ro','2do','3ro','4to','5to','6to']
if(modo==='preparar'||modo==='reformular'){
  const grupos=[]
  const original=modo==='reformular'?JSON.parse(readFileSync(join(carpeta,'lotes.json'))):null
  if(original)assert.equal(original.instrucciones,INSTRUCCIONES_GPT5)
  for(let g=0;g<grados.length;g+=2){
    const casos=new Map()
    for(let i=g;i<g+2;i++){
      const grado=grados[i],d=crearEjemplo(grado)
      for(let c=0;c<3;c++){
        const periodo=periodos[(i+c)%4]
        const filas=construir(d,{modo:'anual',periodo:'P4',fecha:'',incluir:[]},d.estudiantes[7]).filasBoletin
        for(const f of filas) for(const k of competencias) for(const p of periodos) f.notas[k][p]=81
        const f=filas[(i*2+c)%filas.length]
        const comp=competencias[c]
        f.notas[comp][periodo]=i===5&&c===2 ? 90 : c===0?0:c===1?72:58
        if(i===4&&c===0)f.recuperaciones[comp][periodo]=73
        const r=evaluar({grado,periodo,filas,retirado:false,existente:false})
        if(r.estado!=='elegible')throw new Error('Caso no elegible')
        casos.set('F'+String(i*3+c+1).padStart(2,'0'), r)
      }
    }
    const {solicitudes,locales}=prepararSolicitudGPT5(casos)
    const contexto=[...casos].map(([clave,a])=>({clave,grado:a.grado,periodo:a.periodo,area:a.prioridad.area,competencia:a.prioridad.competencia,objetivo:a.objetivo,resumen:a.resumen}))
    if(original){
      const previo=original.grupos[grupos.length]
      const sinId=({id,...foco})=>foco
      const sinResumen=({resumen,...caso})=>caso
      // No reasignar una estrategia a otra persona o foco: verificar que todos los
      // datos ficticios y las solicitudes sean idénticos salvo el texto local.
      assert.deepEqual(solicitudes.map(sinId),previo.solicitudes.map(sinId))
      assert.deepEqual(contexto.map(sinResumen),previo.contexto.map(sinResumen))
      const anteriores=new Map(previo.locales)
      const porCaso=new Map(contexto.map(x=>[x.clave,x.resumen]))
      grupos.push({solicitudes:previo.solicitudes,locales:previo.solicitudes.map(s=>{
        const {clave}=anteriores.get(s.id)
        assert.ok(porCaso.has(clave))
        return [s.id,{clave,resumen:porCaso.get(clave)}]
      }),contexto})
    }else grupos.push({solicitudes,locales:[...locales],contexto})
  }
  writeFileSync(join(carpeta,original?'lotes-reformulados.json':'lotes.json'),JSON.stringify({instrucciones:INSTRUCCIONES_GPT5,grupos},null,2))
  console.log(JSON.stringify({instrucciones:INSTRUCCIONES_GPT5,grupos:grupos.map(g=>g.solicitudes)}))
}else if(modo==='validar'||modo==='validar-reformulados'){
  const {grupos}=JSON.parse(readFileSync(join(carpeta,modo==='validar'?'lotes.json':'lotes-reformulados.json')))
  const resultados=[]
  for(let i=0;i<grupos.length;i++){
    const g=grupos[i],r=JSON.parse(readFileSync(join(carpeta,'respuesta-'+i+'.json')))
    const textos=validarEstrategiasGPT5(r,new Map(g.locales))
    resultados.push(...g.contexto.map(c=>({...c,...textos.get(c.clave)})))
  }
  writeFileSync(join(carpeta,modo==='validar'?'resultados.json':'resultados-reformulados.json'),JSON.stringify(resultados,null,2))
  console.log(JSON.stringify(resultados,null,2))
}else throw new Error('Usar preparar, validar, reformular o validar-reformulados.')
