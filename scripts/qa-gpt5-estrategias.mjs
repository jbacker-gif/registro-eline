import { registerHooks } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
registerHooks({resolve(s,ctx,next){if(ctx.parentURL?.endsWith('.ts') && /^(?:\.{1,2}\/)+[a-z/-]+$/i.test(s))return next(s+'.ts',ctx);return next(s,ctx)}})
const { crearEjemplo } = await import('../src/app/revision/boletines/ejemplo.ts')
const { construir,competencias,periodos } = await import('../src/app/dashboard/boletines/modelo.ts')
const { evaluar } = await import('../src/app/dashboard/boletines/evaluacion-academica.ts')
const { prepararSolicitudGPT5,validarEstrategiasGPT5,INSTRUCCIONES_GPT5 } = await import('../src/app/dashboard/boletines/estrategias-gpt5.ts')
const { join } = await import('node:path')
const [modo,carpeta] = process.argv.slice(2)
const grados=['1ro','2do','3ro','4to','5to','6to']
if(modo==='preparar'){
  const grupos=[]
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
    grupos.push({solicitudes,locales:[...locales], contexto:[...casos].map(([clave,a])=>({clave,grado:a.grado,periodo:a.periodo,area:a.prioridad.area,competencia:a.prioridad.competencia,objetivo:a.objetivo,resumen:a.resumen}))})
  }
  writeFileSync(join(carpeta,'lotes.json'),JSON.stringify({instrucciones:INSTRUCCIONES_GPT5,grupos},null,2))
  console.log(JSON.stringify({instrucciones:INSTRUCCIONES_GPT5,grupos:grupos.map(g=>g.solicitudes)}))
}else if(modo==='validar'){
  const {grupos}=JSON.parse(readFileSync(join(carpeta,'lotes.json')))
  const resultados=[]
  for(let i=0;i<grupos.length;i++){
    const g=grupos[i],r=JSON.parse(readFileSync(join(carpeta,'respuesta-'+i+'.json')))
    const textos=validarEstrategiasGPT5(r,new Map(g.locales))
    resultados.push(...g.contexto.map(c=>({...c,...textos.get(c.clave)})))
  }
  writeFileSync(join(carpeta,'resultados.json'),JSON.stringify(resultados,null,2))
  console.log(JSON.stringify(resultados,null,2))
}else throw new Error('Usar preparar o validar.')
