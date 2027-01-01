import type { SupabaseClient } from '@supabase/supabase-js'
import type { Cell, Worksheet, Workbook } from 'exceljs'
import type { AsignaturaNotas } from './asignaturas-notas'
import { readCsvFile, type CsvRow } from './csv'
import { diasDePlantilla } from './plantillas-docente'

export const EXTENSIONES_MATRIZ = '.xlsx,.csv'
export const EXTENSION_MATRIZ_IDENTIFICADA = '.xlsx'
const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const TAMANO_MAX = 4 * 1024 * 1024
const MAX_FILAS = 1000
const MAX_COLUMNAS = 96
const FILA_CLAVES = 4
export type ContextoMatriz = { tipo: 'notas' | 'asistencia' | 'estudiantes'; seccion?: string | null; alcance?: string }
type AlumnoMatriz = { id?: string; numero_orden: number | null; nombre_completo: string | null; estado?: string | null; sigerd_id?: string | null }
type Columna = { clave: string; nombre: string; ancho?: number; formato?: 'nota' | 'asistencia' | 'texto'; grupo?: number; oculta?: boolean }
type DetalleSeccion = { grado: string; identificador: string; tanda: string | null; ano_escolar: string | null }
type LibroNotas = { asignaturas: readonly AsignaturaNotas[]; grado: string; detalle?: DetalleSeccion }
type ModeloMatriz = { libroNotas?: LibroNotas; contexto: ContextoMatriz; titulo: string; instrucciones: string[]; columnas: Columna[]; filas: (string | number)[][] }

const orden: Columna = { clave: 'numero_orden', nombre: 'N.º de orden', ancho: 13 }
const nombreAlumno: Columna = { clave: 'nombre_completo', nombre: 'Estudiante', ancho: 36 }
const activos = (alumnos: readonly AlumnoMatriz[]) => alumnos.filter(a => a.estado?.trim().toLowerCase() !== 'retirado' && Number.isSafeInteger(a.numero_orden) && Number(a.numero_orden)>0)
const sigerd: Columna = { clave: 'sigerd_id', nombre: 'ID SIGERD', ancho: 20, formato: 'texto' }

const identidad: Columna = { clave: 'eline_estudiante_id', nombre: 'ID interno ELINE', formato: 'texto', oculta: true }
export const ERROR_IDENTIDAD_MATRIZ =
  'La plantilla no coincide con la lista actual de estudiantes. No se aplicó ningún cambio. Descarga una plantilla nueva de esta sección y copia solo los valores, cotejando cada estudiante.'
type AlumnoIdentificado = AlumnoMatriz & { id: string; estado: string | null; nombres?: string | null; apellidos?: string | null }

export async function leerListaParaMatriz(client: SupabaseClient, seccion: string, docente: string, opciones?: { incluirNombres?: boolean }): Promise<AlumnoIdentificado[]> {
  const columnas = opciones?.incluirNombres ? 'id,numero_orden,nombre_completo,estado,sigerd_id,nombres,apellidos' : 'id,numero_orden,nombre_completo,estado,sigerd_id'
  const { data, error } = await client.from('estudiantes').select(columnas)
    .eq('seccion_id', seccion).eq('user_id', docente).order('numero_orden').order('id').range(0, 999)
    .overrideTypes<AlumnoIdentificado[], { merge: false }>()
  if (error || !data || data.length >= 1000) throw new Error('No se pudo verificar toda la lista de estudiantes. No se aplicó ningún cambio. Intenta de nuevo.')
  return data
}

const normalizarNombre = (v: string | null | undefined) => (v ?? '').normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('es')

export function resolverFilasMatriz<T extends AlumnoIdentificado>(filas: readonly CsvRow[], alumnos: readonly T[], tipo: 'notas' | 'asistencia') {
  const porId = new Map<string,T>(), porSigerd = new Map<string,T|null>(), porOrden = new Map<number,T|null>()
  for (const alumno of alumnos) {
    if (!alumno.id || porId.has(alumno.id)) throw new Error(ERROR_IDENTIDAD_MATRIZ)
    porId.set(alumno.id, alumno)
    const sigerd = alumno.sigerd_id?.trim(), n = Number(alumno.numero_orden)
    if (sigerd) porSigerd.set(sigerd, porSigerd.has(sigerd) ? null : alumno)
    if (Number.isSafeInteger(n) && n > 0) porOrden.set(n, porOrden.has(n) ? null : alumno)
  }
  const vistos = new Set<string>()
  return filas.map(fila => {
    const id = fila[identidad.clave], sigerd = fila.sigerd_id, orden = Number(fila.numero_orden)
    // Plantillas anteriores de notas solo cuando el SIGERD único y la lista vigente confirman la identidad.
    const alumno = id ? porId.get(id) : tipo === 'notas' && sigerd ? porSigerd.get(sigerd) : null
    if (!alumno || vistos.has(alumno.id) || porOrden.get(orden)?.id !== alumno.id ||
        alumno.estado?.trim().toLowerCase() === 'retirado' ||
        normalizarNombre(fila.nombre_completo) !== normalizarNombre(alumno.nombre_completo) ||
        (sigerd && porSigerd.get(sigerd)?.id !== alumno.id)) throw new Error(ERROR_IDENTIDAD_MATRIZ)
    vistos.add(alumno.id)
    return { fila, alumno }
  })
}

export const gradoConRecuperacion = (grado: string) => Boolean(grado.trim()) && !['1ro', '2do'].includes(grado.trim().toLowerCase())
export const notaAdmiteRecuperacion = (nota: number | null) => nota !== null && Number.isFinite(nota) && nota >= 0 && nota < 65

export function matrizNotas(asignaturas: readonly AsignaturaNotas[], seccion: string, periodo: string, grado: string, alumnos: readonly AlumnoMatriz[] = [], detalle?: DetalleSeccion): ModeloMatriz {
  const incluyeRecuperacion = gradoConRecuperacion(grado)
  return {
    libroNotas: { asignaturas, grado, detalle },
    contexto: { tipo: 'notas', seccion, alcance: periodo }, titulo: 'ELINE | Calificaciones · ' + periodo,
    instrucciones: [
      'Cada pestaña corresponde a una asignatura del período. Completa las que necesites y conserva todas las hojas.',
      'Una fila por estudiante. Escribe notas entre 0 y 100 en las columnas de competencia.',
      'C1, C2 y C3 son las tres competencias. Escribe las notas en verde y, cuando corresponda, la recuperación (RP) en naranja.',
      'Las celdas vacías no reemplazan las notas. Usa 0 si la calificación es cero.',
      ...(incluyeRecuperacion ? ['Llena Recuperación solo si la nota ordinaria de esa competencia es menor de 65, en el archivo o ya registrada en ELINE.'] : []),
      'Conserva el número, el nombre y las columnas ocultas; pega solo los valores de calificaciones.',
      'Importa en Importar notas (Excel), en la misma sección y período. Revisa y confirma antes de guardar.',
    ],
    columnas: [orden, nombreAlumno, sigerd, ...asignaturas.flatMap((a, grupo) => ['c1','c2','c3'].flatMap(c => {
      const nota: Columna = { clave: a.aliases[0] + '_' + c, nombre: a.nombre + ' · ' + c.toUpperCase(), ancho: 21, formato: 'nota', grupo }
      return incluyeRecuperacion
        ? [nota, { ...nota, clave: nota.clave + '_rp', nombre: nota.nombre + ' · Recuperación', ancho: 26 }]
        : [nota]
    })), identidad],
    filas: activos(alumnos).map(a => [Number(a.numero_orden), a.nombre_completo ?? '', a.sigerd_id ?? '', ...Array(asignaturas.length * (incluyeRecuperacion ? 6 : 3)).fill(''), a.id ?? '']),
  }
}

export function matrizAsistencia(mes: string, seccion?: string | null, alumnos: readonly AlumnoMatriz[] = [], excluir: readonly string[] = []): ModeloMatriz {
  const dias = diasDePlantilla(mes).filter(d => !excluir.includes(d))
  return {
    contexto: { tipo: 'asistencia', seccion, alcance: mes }, titulo: 'ELINE | Asistencia · ' + mes,
    instrucciones: ['Una fila por estudiante y una columna por día. P: Presente · A: Ausente · E: Excusa · T: Tardanza.', 'Las celdas vacías no cambian las marcas existentes; conserva los nombres, números y columnas ocultas.', 'Importa en la vista mensual del mismo mes. Revisa los cambios antes de guardarlos.'],
    columnas: [orden, nombreAlumno, ...dias.map(fecha => ({
      clave: fecha, nombre: fecha.slice(8) + '/' + fecha.slice(5,7), ancho: 11, formato: 'asistencia' as const,
    })), identidad],
    filas: activos(alumnos).map(a => [Number(a.numero_orden), a.nombre_completo ?? '', ...Array(dias.length).fill(''), a.id ?? '']),
  }
}

export function matrizEstudiantes(seccion?: string | null): ModeloMatriz {
  const otros = [
    ['sexo','Sexo'],['nacionalidad','Nacionalidad'],['fecha_nacimiento','Nacimiento (AAAA-MM-DD)'],
    ['nombre_tutor','Nombre del tutor'],['telefono_contacto','Teléfono de contacto'],
    ['estado','Estado'],['libro','Libro'],['folio','Folio'],['parentesco_con_quien_vive','Parentesco con quien vive'],
    ['direccion_residencia','Dirección'],['fecha_nuevo_inscrito','Fecha de inscripción'],['fecha_retiro','Fecha de retiro'],
    ['condicion_inicial','Condición inicial'],['neae','Apoyo educativo'],['enfermedades_alergias','Enfermedades o alergias'],
    ['medicamentos_usa','Medicamentos'],['emergencia_nombre','Contacto de emergencia'],['emergencia_telefono','Teléfono de emergencia'],
    ['responsable_nombre','Nombre del responsable'],['responsable_parentesco','Parentesco del responsable'],
    ['responsable_cedula','Cédula del responsable'],['responsable_telefono','Teléfono del responsable'],
    ['responsable_profesion','Profesión del responsable'],['responsable_nivel_educativo','Nivel educativo del responsable'],
  ]
  return {
    contexto: { tipo:'estudiantes', seccion }, titulo:'ELINE | Nuevos estudiantes',
    instrucciones: ['Una fila por estudiante. Completa N.º de orden, Nombres y Apellidos. Los demás campos son opcionales.', 'Escribe fechas como AAAA-MM-DD. Conserva cédulas, teléfonos e ID SIGERD como texto.', 'La importación de Excel solo agrega estudiantes nuevos; no modifica expedientes existentes.'],
    columnas: [orden,{clave:'nombres',nombre:'Nombres',ancho:24,formato:'texto'},{clave:'apellidos',nombre:'Apellidos',ancho:24,formato:'texto'},sigerd,
      ...otros.map(([clave,nombre])=>({clave,nombre,ancho:23,formato:'texto' as const}))],
    filas: [],
  }
}

const obtenerExcel = async () => {
  const modulo = await import('exceljs')
  return modulo.default ?? modulo
}

export async function crearMatrizExcel(modelo: ModeloMatriz): Promise<Uint8Array<ArrayBuffer>> {
  const Excel = await obtenerExcel()
  const libro = new Excel.Workbook()
  libro.creator = 'ELINE'
  const materias = modelo.libroNotas ? pestanas(modelo.libroNotas) : []
  if (modelo.libroNotas && !materias.length) throw new Error('Faltan asignaturas.')
  if (materias.length) {
    const datos = modelo.libroNotas!
    for (const m of materias) {
      const indices = modelo.columnas.flatMap((c,i) => c.grupo === undefined || c.grupo === m.grupo ? [i] : [])
      const columnas = indices.map(i => {
        const c = modelo.columnas[i]
        if (c.clave === 'numero_orden') return { ...c, nombre:'N.º', ancho:7 }
        if (c.clave === 'sigerd_id') return { ...c, oculta:true }
        if (c.formato !== 'nota') return c
        return { ...c, nombre: etiquetaNota(c.clave), ancho: c.clave.endsWith('_rp') ? 12 : 10 }
      })
      const hoja = libro.addWorksheet(m.tab, {
        properties:{tabColor:{argb:m.color}},
        views:[{state:'frozen',xSplit:1,ySplit:4,showGridLines:false}],
        pageSetup:{orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:1,printTitlesRow:'1:4'}
      })
      escribirHoja(hoja, { ...modelo, columnas, filas: modelo.filas.map(f => indices.map(i => f[i])) })
      const ultima = columnas.length-1
      hoja.getCell('A1').value = tituloMateria(m.area,modelo.contexto)
      hoja.getCell('A1').font = {name:'Calibri',size:14,bold:true,color:{argb:'FF123A32'}}
      hoja.getCell('A1').alignment = {shrinkToFit:true,vertical:'middle'}
      hoja.getCell('A2').value = [rotulo(datos.detalle) || datos.grado, '0 a 100 · En blanco conserva la nota'].join('   |   ')
      hoja.getCell('A2').alignment = {shrinkToFit:true,vertical:'middle'}
      hoja.getCell(1,ultima+1).value = selloMateria(m.area, modelo.contexto, datos)
      hoja.getRow(3).height = 31
      for (let n=4; n<=ultima; n++) {
        hoja.getCell(3,n).alignment={horizontal:'center',vertical:'middle',wrapText:true}
        for (let f=5; f<=hoja.rowCount; f++) {
          const celda=hoja.getCell(f,n)
          celda.alignment={horizontal:'center',vertical:'middle'}
          celda.font={name:'Calibri',size:11,color:{argb:'FF174F96'}}
          celda.fill={type:'pattern',pattern:'solid',fgColor:{argb:columnas[n-1].clave.endsWith('_rp') ? (f%2?'FFFFF8EC':'FFFFF1DB') : (f%2?'FFF2FCF8':'FFE3F6EE')}}
        }
      }
    }
  } else {
    escribirHoja(libro.addWorksheet('Matriz', { views:[{state:'frozen',xSplit:2,ySplit:4}] }), modelo)
  }
  const guia = libro.addWorksheet('Guía')
  const meta = libro.addWorksheet('ELINE')
  meta.state = 'veryHidden'
  meta.addRows([[materias.length ? VERSION_NOTAS : 'ELINE-MATRIZ-1'],[modelo.contexto.tipo],[modelo.contexto.seccion ?? ''],[modelo.contexto.alcance ?? '']])
  guia.getColumn(1).width=112
  guia.getRow(1).values=[modelo.titulo]
  guia.getCell('A1').font={name:'Calibri',size:16,bold:true,color:{argb:'FF123A32'}}
  modelo.instrucciones.forEach((x,i)=>{const row=guia.getRow(i+3);row.values=[x];row.getCell(1).alignment={wrapText:true};row.height=29})
  return new Uint8Array(await libro.xlsx.writeBuffer())
}

const VERSION_NOTAS = 'ELINE-NOTAS-2'
const rotulo = (d?: DetalleSeccion) => d ? [d.grado, d.identificador, d.tanda, d.ano_escolar].filter(Boolean).join(' ') : ''
export const nombreLibroNotas = (d: DetalleSeccion, periodo: string) =>
  ['ELINE', rotulo(d).replace(/[^a-zA-Z0-9áéíóúüñÁÉÍÓÚÜÑ-]+/g, '_'), periodo].join('_')
const tituloMateria = (a: AsignaturaNotas, c: ContextoMatriz) => 'ELINE · ' + c.alcance + ' · ' + a.nombre
const selloMateria = (a: AsignaturaNotas, c: ContextoMatriz, d: LibroNotas) =>
  JSON.stringify([VERSION_NOTAS,c.seccion,c.alcance,d.grado,d.detalle?.ano_escolar,a.aliases[0]])
const etiquetaNota = (clave: string) => clave.slice(clave.lastIndexOf('_c')+1).toUpperCase().replace('_RP',' · RP')
function pestanas(datos: LibroNotas) {
  const prioridad=(a: AsignaturaNotas) => a.nombre==='Lengua Española' ? 0 : a.nombre==='Matemática' ? 1 : 2
  const colores=['FF2563EB','FF7C3AED','FF0D9488','FFD97706','FFEA580C','FF0891B2','FF4F46E5','FFBE185D']
  const usadas=new Set(['eline','guía','matriz'])
  return datos.asignaturas.map((area,grupo)=>({area,grupo})).sort((a,b)=>prioridad(a.area)-prioridad(b.area))
    .map(({area,grupo},i)=>{
      const base=area.nombre==='Formación Integral, Humana y Religiosa' ? 'Formación Humana y Religiosa'
        : area.nombre.replace(/[\\/:?*\[\]']/g,' ').trim() || 'Asignatura'
      let tab=base.slice(0,31).trim()
      for(let n=2;usadas.has(tab.toLowerCase());n++) tab=base.slice(0,31-String(n).length-1).trim()+' '+n
      usadas.add(tab.toLowerCase())
      return {area,grupo,tab,color:colores[i%colores.length]}
    })
}

function escribirHoja(hoja: Worksheet, modelo: ModeloMatriz) {
  hoja.columns = modelo.columnas.map(c => ({ width:c.ancho ?? 16, hidden:c.oculta ?? false }))
  hoja.getCell('A1').value = modelo.titulo
  hoja.mergeCells(1,1,1,modelo.libroNotas ? modelo.columnas.length-1 : Math.min(4,modelo.columnas.length))
  hoja.getCell('A1').font = {name:'Calibri',size:18,bold:true,color:{argb:'FF123A32'}}
  hoja.getRow(1).height = 29
  hoja.getCell('A2').value = 'Llena las celdas claras. No cambies los encabezados. Consulta la pestaña Guía.'
  hoja.mergeCells(2,1,2,modelo.libroNotas ? modelo.columnas.length-1 : Math.min(5,modelo.columnas.length))
  hoja.getCell('A2').font = {name:'Calibri',size:11,color:{argb:'FF334155'}}
  hoja.getRow(2).height = 22
  hoja.getRow(3).values = modelo.columnas.map(c => c.nombre)
  hoja.getRow(3).height = modelo.columnas.some(c => /_c[123]_rp$/.test(c.clave)) ? 48 : 33
  hoja.getRow(FILA_CLAVES).values = modelo.columnas.map(c => c.clave)
  hoja.getRow(FILA_CLAVES).hidden = true
  modelo.columnas.forEach((c,i) => {
    const celda = hoja.getRow(3).getCell(i+1)
    celda.font = { name:'Calibri', size:11, color:{argb:'FFFFFFFF'}, bold:true }
    celda.alignment = {wrapText:true, vertical:'middle'}
    celda.fill = {type:'pattern',pattern:'solid',fgColor:{argb:/_c[123]_rp$/.test(c.clave) ? 'FF8B4513' : c.grupo !== undefined && c.grupo % 2 ? 'FF176756' : 'FF123A32'}}
    if(c.formato==='texto') hoja.getColumn(i+1).numFmt='@'
  })
  const hasta = Math.min(MAX_FILAS,modelo.libroNotas ? modelo.filas.length : Math.max(modelo.filas.length,40))
  for(let f=0; f<hasta; f++){
    const fila=hoja.getRow(f+FILA_CLAVES+1)
    fila.height=modelo.libroNotas ? 22 : 18
    for(let i=0;i<modelo.columnas.length;i++){
      const c=modelo.columnas[i],celda=fila.getCell(i+1)
      const value=modelo.filas[f]?.[i]
      if(value!==undefined) celda.value=value
      celda.font={name:'Calibri',size:11,color:{argb:value===undefined?'FF164D9B':'FF1E293B'}}
      celda.fill={type:'pattern',pattern:'solid',fgColor:{argb:f%2?'FFF0F6FA':'FFFFFFFF'}}
      if(c.formato==='nota') celda.dataValidation={type:'decimal',operator:'between',formulae:[0,100],allowBlank:true,showErrorMessage:true,errorStyle:'stop',errorTitle:'Nota inválida',error:'Escribe una nota de 0 a 100.'}
      if(c.formato==='asistencia') celda.dataValidation={type:'list',formulae:['"P,A,E,T"'],allowBlank:true,showErrorMessage:true,errorStyle:'stop',errorTitle:'Marca inválida',error:'Selecciona P, A, E o T.'}
    }
  }
}

function valorCelda(celda: Cell): string {
  const valor = celda.value
  if (valor===null || valor===undefined) return ''
  if (typeof valor==='string') return valor.trim()
  if (typeof valor==='number' && Number.isFinite(valor)) {
    const formato=celda.numFmt
    return /^0{2,}$/.test(formato) && Number.isSafeInteger(valor) && valor>=0
      ? String(valor).padStart(formato.length,'0') : String(valor)
  }
  if (valor instanceof Date && !Number.isNaN(valor.getTime())) return valor.toISOString().slice(0,10)
  if (typeof valor==='object' && 'richText' in valor) return valor.richText.map(t=>t.text).join('').trim()
  throw new Error('La celda '+celda.address+' no contiene un valor simple. Pega solo valores, sin fórmulas ni vínculos.')
}

function verificarContexto(meta: Worksheet | undefined, esperado: ContextoMatriz) {
  if(!meta || (meta.getCell('A1').value!=='ELINE-MATRIZ-1' && !(esperado.tipo==='notas' && meta.getCell('A1').value===VERSION_NOTAS))) throw new Error('Usa una plantilla Excel descargada desde ELINE.')
  if(meta.getCell('A2').value!==esperado.tipo) throw new Error('Esta plantilla corresponde a otro módulo.')
  const sec=meta.getCell('A3').value, alcance=meta.getCell('A4').value
  if (esperado.tipo !== 'estudiantes' && (!sec || !esperado.seccion)) throw new Error('Descarga una plantilla nueva de esta sección desde ELINE.')
  if(sec && sec!==esperado.seccion) throw new Error('La plantilla corresponde a otra sección.')
  if(esperado.alcance && alcance!==esperado.alcance) throw new Error('La plantilla corresponde a otro '+(esperado.tipo==='notas'?'período.':'mes.'))
}

// Límite local antes de abrir el ZIP de Excel; no procesa ni envía el archivo al servidor.
function verificarContenedor(buffer: ArrayBuffer) {
  const v=new DataView(buffer)
  const fallo=()=>new Error('El archivo Excel no es válido o supera el tamaño permitido. Usa la plantilla de ELINE.')
  if(v.byteLength<22 || v.getUint32(0,true)!==0x04034b50) throw fallo()
  let fin=v.byteLength-22
  const minimo=Math.max(0,v.byteLength-65557)
  while(fin>=minimo && (v.getUint32(fin,true)!==0x06054b50 || fin+22+v.getUint16(fin+20,true)!==v.byteLength)) fin--
  if(fin<minimo || v.getUint16(fin+4,true)!==0 || v.getUint16(fin+6,true)!==0) throw fallo()
  const cantidad=v.getUint16(fin+10,true), tamano=v.getUint32(fin+12,true)
  let cursor=v.getUint32(fin+16,true), acumulado=0
  if(!cantidad || cantidad>120 || cursor+tamano!==fin) throw fallo()
  for(let i=0;i<cantidad;i++){
    if(cursor+46>fin || v.getUint32(cursor,true)!==0x02014b50) throw fallo()
    acumulado+=v.getUint32(cursor+24,true)
    if(acumulado>24*1024*1024 || (v.getUint16(cursor+8,true)&1)!==0) throw fallo()
    cursor+=46+v.getUint16(cursor+28,true)+v.getUint16(cursor+30,true)+v.getUint16(cursor+32,true)
  }
  if(cursor!==fin) throw fallo()
}

export async function leerMatriz(file: File, contexto: ContextoMatriz, datos?: LibroNotas): Promise<CsvRow[]> {
  if(file.size>TAMANO_MAX) throw new Error('El archivo supera el límite de 4 MB.')
  if (/\.csv$/i.test(file.name) && contexto.tipo === 'estudiantes') return readCsvFile(file)
  if (!/\.xlsx$/i.test(file.name)) throw new Error(contexto.tipo === 'estudiantes' ? 'Selecciona un Excel .xlsx o un CSV.' : 'Usa el Excel .xlsx descargado de esta sección para confirmar la identidad de los estudiantes.')
  const buffer=await file.arrayBuffer()
  verificarContenedor(buffer)
  const Excel=await obtenerExcel()
  const libro=new Excel.Workbook()
  // ELINE no usa elementos gráficos, macros, vínculos externos ni fusiones para leer datos.
  await libro.xlsx.load(buffer, {ignoreNodes:['mergeCells','drawing','picture','extLst','dataValidations','conditionalFormatting','hyperlinks']})
  verificarContexto(libro.getWorksheet('ELINE'),contexto)
  if (libro.getWorksheet('ELINE')?.getCell('A1').value === VERSION_NOTAS) {
    if (!datos || !contexto.alcance) throw new Error('Selecciona la sección y el período de las notas.')
    return leerPestanas(libro,contexto,datos)
  }
  if(contexto.tipo==='notas' && libro.worksheets.some(h=>!['Matriz','Guía','ELINE'].includes(h.name)))
    throw new Error('El archivo anterior contiene hojas adicionales. Descarga el nuevo libro por asignaturas.')
  return leerFilas(libro.getWorksheet('Matriz'))
}

function leerPestanas(libro: Workbook, contexto: ContextoMatriz, datos: LibroNotas): CsvRow[] {
  const materias=pestanas(datos)
  if (!materias.length || libro.worksheets.some(h=>!['Guía','ELINE',...materias.map(m=>m.tab)].includes(h.name)))
    throw new Error('Las hojas no coinciden con las asignaturas de la sección. Descarga una plantilla actualizada.')
  const porId=new Map<string,CsvRow>()
  for (const [i,{area,tab}] of materias.entries()) {
    const h=libro.getWorksheet(tab)
    const columnas=matrizNotas([area],contexto.seccion!,contexto.alcance!,datos.grado).columnas
    if (!h || h.state!=='visible' || h.columnCount!==columnas.length ||
        h.getCell('A1').value!==tituloMateria(area,contexto) ||
        h.getCell(1,columnas.length).value!==selloMateria(area,contexto,datos) ||
        columnas.some((c,j)=>h.getCell(4,j+1).value!==c.clave ||
          h.getCell(3,j+1).value!==(c.clave==='numero_orden'?'N.º':c.formato==='nota'?etiquetaNota(c.clave):c.nombre)))
      throw new Error('Revisa la pestaña «'+tab+'». Falta o no corresponde a esta sección, período o asignatura.')
    const vistos=new Set<string>()
    const filas=leerFilas(h)
    for(const fila of filas) {
      const id=fila.eline_estudiante_id
      const anterior=porId.get(id)
      if(!id || vistos.has(id) || (i>0 && (!anterior || ['numero_orden','nombre_completo','sigerd_id'].some(k=>anterior[k]!==fila[k]))))
        throw new Error(tab+': '+ERROR_IDENTIDAD_MATRIZ)
      vistos.add(id)
      porId.set(id,{...anterior,...fila})
    }
    if(vistos.size!==porId.size) throw new Error(tab+': '+ERROR_IDENTIDAD_MATRIZ)
  }
  return [...porId.values()]
}

function leerFilas(hoja: Worksheet | undefined): CsvRow[] {
  if(!hoja || hoja.rowCount>MAX_FILAS+FILA_CLAVES || hoja.columnCount>MAX_COLUMNAS) throw new Error('La matriz excede el límite de filas o columnas o no tiene la hoja Matriz.')
  const claves=Array.from({length:hoja.columnCount},(_,i)=>valorCelda(hoja.getRow(FILA_CLAVES).getCell(i+1)))
  if(!claves.includes('numero_orden') || new Set(claves).size!==claves.length || claves.some(k=>!/^[a-z0-9_-]+$/.test(k))) throw new Error('No borres, agregues ni repitas columnas. Descarga una plantilla nueva.')
  const resultado: CsvRow[]=[]
  for(let f=FILA_CLAVES+1;f<=hoja.rowCount;f++){
    const fila=hoja.getRow(f)
    const valores=claves.map((k,i)=>{
      const c=fila.getCell(i+1)
      if (['sigerd_id','responsable_cedula','telefono_contacto','responsable_telefono','emergencia_telefono'].includes(k) &&
          typeof c.value==='number' && !Number.isSafeInteger(c.value)) throw new Error('La celda '+c.address+' debe escribirse como texto para conservar el identificador.')
      return [k, valorCelda(c)] as const
    })
    if(valores.some(([,v])=>v!=='')) resultado.push(Object.fromEntries(valores))
  }
  if(!resultado.length) throw new Error('La matriz no contiene filas con datos.')
  return resultado
}

export async function descargarMatriz(modelo: ModeloMatriz, nombre: string) {
  const bytes=await crearMatrizExcel(modelo)
  const url=URL.createObjectURL(new Blob([bytes],{type:MIME}))
  const link=document.createElement('a')
  link.href=url
  link.download=nombre + '.xlsx'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
