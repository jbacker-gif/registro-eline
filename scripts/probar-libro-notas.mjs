// Node 24: node scripts/probar-libro-notas.mjs · solo datos sintéticos, sin red
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import Excel from 'exceljs'
import { areasPrimaria, asignaturasDocente } from '../src/lib/asignaturas-notas.ts'
const hook = registerHooks({resolve(specifier, context, next) {
  return next(['./csv','./plantillas-docente'].includes(specifier) ? specifier+'.ts' : specifier, context)
}})
const {crearMatrizExcel, leerMatriz, matrizNotas, matrizAsistencia, matrizEstudiantes, resolverFilasMatriz} = await import('../src/lib/matriz-excel.ts')
hook.deregister()
const alumnos=Array.from({length:45},(_,i)=>({id:'sim-'+i,numero_orden:i+1,nombre_completo:'Ensayo '+i,estado:'activo'}))
const catalogo=areasPrimaria('6to').map((nombre,i)=>({nombre,id:String(i)}))
const archivo=async wb=>new File([await wb.xlsx.writeBuffer()],'ensayo.xlsx')
for(const grado of ['1ro','2do','3ro','4to','5to','6to']) {
  const detalle={grado,identificador:'A',ano_escolar:'2026-2027',tanda:'Matutina'}
  const asignaturas=asignaturasDocente(catalogo,detalle)
  const cfg={asignaturas,grado,detalle}
  const modelo=matrizNotas(asignaturas,'A','P2',grado,alumnos,detalle)
  const bytes=await crearMatrizExcel(modelo)
  const wb=await new Excel.Workbook().xlsx.load(bytes)
  assert.deepEqual(wb.worksheets.slice(0,2).map(h=>h.name),['Lengua Española','Matemática'])
  assert.equal(wb.worksheets.length,asignaturas.length+2)
  assert.equal(!!wb.getWorksheet('Inglés'),['4to','5to','6to'].includes(grado))
  const rp=!['1ro','2do'].includes(grado)
  assert.equal(wb.getWorksheet(1).columnCount,rp?10:7)
  for (const [i,hoja] of wb.worksheets.slice(0,-2).entries()){
    for(let j=0;j<45;j++) for(let c=0;c<3;c++) hoja.getCell(j+5,4+c*(rp?2:1)).value=i+c+j
  }
  const mat=wb.getWorksheet('Matemática')
  const a=mat.getRow(5).values,b=mat.getRow(6).values
  mat.getRow(5).values=b;mat.getRow(6).values=a
  const f=await archivo(wb)
  const filas=await leerMatriz(f,modelo.contexto,cfg)
  assert.equal(filas.length,45)
  for (const {fila,alumno} of resolverFilasMatriz(filas,alumnos,'notas')) {
    for (const [i,hoja] of wb.worksheets.slice(0,-2).entries()){
      const area=asignaturas.find(x=>hoja.getCell('A1').value.endsWith(' · '+x.nombre))
      for (let c=0;c<3;c++) assert.equal(fila[area.aliases[0]+'_c'+(c+1)],String(i+c+alumno.numero_orden-1))
    }
  }
  await assert.rejects(leerMatriz(f,{...modelo.contexto,seccion:'B'},cfg),/otra sección/)
  await assert.rejects(leerMatriz(f,{...modelo.contexto,alcance:'P4'},cfg),/otro período/)
  assert.throws(()=>resolverFilasMatriz(filas,alumnos.slice(1),'notas'),/lista actual/)
  mat.getCell('B5').value='Otro'
  await assert.rejects(leerMatriz(await archivo(wb),modelo.contexto,cfg),/lista actual/)
  mat.getCell('B5').value=b[2];mat.getCell('D5').value={formula:'1+1'}
  await assert.rejects(leerMatriz(await archivo(wb),modelo.contexto,cfg),/fórmulas/)
  mat.getCell('D5').value=0;mat.getCell('D4').value='lengua_c1'
  await assert.rejects(leerMatriz(await archivo(wb),modelo.contexto,cfg),/pestaña/)
  wb.removeWorksheet(mat.id)
  await assert.rejects(leerMatriz(await archivo(wb),modelo.contexto,cfg),/pestaña/)
  if(grado==='5to'){
    const subset=asignaturas.filter(a=>a.nombre==='Inglés')
    const solo=matrizNotas(subset,'A','P2',grado,alumnos,detalle)
    const one=new File([await crearMatrizExcel(solo)],'rotativo.xlsx')
    assert.equal((await leerMatriz(one,modelo.contexto,{...cfg,asignaturas:subset})).length,45)
    await assert.rejects(leerMatriz(one,modelo.contexto,cfg),/pestaña/)
    const anterior={...modelo,libroNotas:undefined}
    const viejo=await new Excel.Workbook().xlsx.load(await crearMatrizExcel(anterior))
    viejo.getWorksheet('Matriz').getCell('D5').value=85
    assert.equal((await leerMatriz(await archivo(viejo),modelo.contexto,cfg))[0][asignaturas[0].aliases[0]+'_c1'],'85')
  }
  console.log('OK',grado,asignaturas.length,'asignaturas',asignaturas.length*135,'notas')
}
for(const modelo of [matrizAsistencia('2027-01','A',alumnos),matrizEstudiantes('A')]){
 const wb=await new Excel.Workbook().xlsx.load(await crearMatrizExcel(modelo))
 wb.getWorksheet('Matriz').getCell('A5').value=1
 assert.equal((await leerMatriz(await archivo(wb),modelo.contexto))[0].numero_orden,'1')
}
console.log('OK una sola asignatura, matriz anterior, asistencia y estudiantes')
