import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import Excel from 'exceljs'

registerHooks({ resolve(specifier, context, next) {
  if (context.parentURL?.endsWith('/src/lib/matriz-excel.ts') && /^\.\/[a-z-]+$/.test(specifier)) return next(specifier+'.ts',context)
  return next(specifier,context)
}})
const {crearMatrizExcel,leerMatriz,matrizNotas,matrizAsistencia,matrizEstudiantes,gradoConRecuperacion,notaAdmiteRecuperacion}=await import('../src/lib/matriz-excel.ts')
const {asignaturasDeSeccion}=await import('../src/lib/asignaturas-notas.ts')
const catalogo=[{id:'1',nombre:'Matemática'},{id:'2',nombre:'Inglés'},{id:'3',nombre:'Optativa'}]
const alumno={numero_orden:4,nombre_completo:'Estudiante ficticio',sigerd_id:'000004'}
const abrir=async modelo=>{const l=new Excel.Workbook();await l.xlsx.load(await crearMatrizExcel(modelo));return l}
const archivo=async l=>new File([await l.xlsx.writeBuffer()],'prueba.xlsx')

test('nota: C1–C3, segundo sin Inglés, cero y SIGERD con ceros, vinculado a período y sección',async()=>{
 const l=await abrir(matrizNotas(asignaturasDeSeccion(catalogo,{nivel:'Primaria',grado:'2do'}),'a','P2','2do',[alumno,{...alumno,numero_orden:6,estado:'retirado'}]))
 const m=l.getWorksheet('Matriz')
 assert.equal(m.getCell('D3').value,'Matemática · C1')
 assert.equal(m.columnCount,6)
 assert.equal(m.getCell('A6').value,null)
 assert.equal(m.getCell('D5').dataValidation.type,'decimal')
 m.getCell('D5').value=0
 const f=await archivo(l)
 const rows=await leerMatriz(f,{tipo:'notas',seccion:'a',alcance:'P2'})
 assert.equal(rows.length,1);assert.equal(rows[0].matematica_c1,'0');assert.equal(rows[0].matematica_c2,'')
 assert.equal(rows[0].sigerd_id,'000004')
 await assert.rejects(leerMatriz(f,{tipo:'notas',seccion:'b',alcance:'P2'}),/otra sección/)
 await assert.rejects(leerMatriz(f,{tipo:'notas',seccion:'a',alcance:'P1'}),/otro período/)
})

test('recuperación en 3.º–6.º: cabeceras junto a cada competencia, validación y lectura conservando vacíos',async()=>{
 const materias=asignaturasDeSeccion(catalogo,{nivel:'Primaria',grado:'5to'})
 for(const grado of ['3ro','4to','5to','6to']) {
   assert.ok(gradoConRecuperacion(grado))
   const libro=await abrir(matrizNotas(materias,'a','P2',grado,[alumno]))
   const hoja=libro.getWorksheet('Matriz')
   const claves=hoja.getRow(4).values
   const normal=claves.indexOf('matematica_c1')
   assert.equal(claves[normal+1],'matematica_c1_rp')
   assert.equal(claves[normal+3],'matematica_c2_rp')
   assert.equal(claves[normal+5],'matematica_c3_rp')
   assert.match(hoja.getRow(3).getCell(normal+1).value,/Recuperación/)
   assert.equal(hoja.getRow(5).getCell(normal+1).dataValidation.type,'decimal')
   hoja.getRow(5).getCell(normal).value=60
   hoja.getRow(5).getCell(normal+1).value=0
   hoja.getRow(5).getCell(normal+3).value=77
   const [fila]=await leerMatriz(await archivo(libro),{tipo:'notas',seccion:'a',alcance:'P2'})
   assert.equal(fila.matematica_c1,'60')
   assert.equal(fila.matematica_c1_rp,'0')
   assert.equal(fila.matematica_c2_rp,'77')
   assert.equal(fila.matematica_c3_rp,'')
 }
 for(const grado of ['1ro','2do'])assert.ok(!gradoConRecuperacion(grado))
 for(const nota of [0, 64.99])assert.ok(notaAdmiteRecuperacion(nota))
 for(const nota of [null,65,100])assert.ok(!notaAdmiteRecuperacion(nota))
})

test('asistencia: fechas laborables, 29 de febrero, día bloqueado y lista P/A/E/T',async()=>{
 const l=await abrir(matrizAsistencia('2028-02','a',[alumno],['2028-02-01']))
 const m=l.getWorksheet('Matriz')
 assert.equal(m.getCell('C4').value,'2028-02-02')
 assert.ok(m.getRow(4).values.includes('2028-02-29'))
 assert.ok(!m.getRow(4).values.includes('2028-02-05'))
 assert.equal(m.getCell('C5').dataValidation.type,'list')
 m.getCell('C5').value='P'
 const f=await archivo(l)
 const rows=await leerMatriz(f,{tipo:'asistencia',seccion:'a',alcance:'2028-02'})
 assert.equal(rows[0]['2028-02-02'],'P')
 await assert.rejects(leerMatriz(f,{tipo:'asistencia',seccion:'a',alcance:'2028-01'}),/otro mes/)
 await assert.rejects(leerMatriz(f,{tipo:'estudiantes',seccion:'a'}),/otro módulo/)
})

test('estudiantes: fechas reales de Excel en ISO, acentos y texto literal; fórmulas rechazadas',async()=>{
 const l=await abrir(matrizEstudiantes())
 const m=l.getWorksheet('Matriz')
 const fechaCol=m.getRow(4).values.indexOf('fecha_nacimiento')
 m.getRow(5).values=[1,'Ángela','Núñez','000001']
 const celda=m.getRow(5).getCell(fechaCol)
 celda.numFmt='yyyy-mm-dd';celda.value=new Date('2018-09-15T00:00:00Z')
 const [v]=await leerMatriz(await archivo(l),{tipo:'estudiantes'})
 assert.equal(v.fecha_nacimiento,'2018-09-15');assert.equal(v.nombres,'Ángela');assert.equal(v.sigerd_id,'000001')
 m.getCell('B5').value={formula:'1+2',result:3}
 await assert.rejects(leerMatriz(await archivo(l),{tipo:'estudiantes'}),/B5.*sin fórmulas/)
})

test('rechaza claves repetidas y archivos que no son Excel; preserva CSV anterior',async()=>{
 const l=await abrir(matrizEstudiantes())
 l.getWorksheet('Matriz').getCell('B4').value='numero_orden'
 await assert.rejects(leerMatriz(await archivo(l),{tipo:'estudiantes'}),/repitas columnas/)
 await assert.rejects(leerMatriz(new File(['no es Excel'],'archivo.xlsx'),{tipo:'notas'}),/no es válido/)
 const [v]=await leerMatriz(new File(['numero_orden;2026-12-01\n1;E'],'anterior.csv'),{tipo:'asistencia'})
 assert.equal(v['2026-12-01'],'E')
})
