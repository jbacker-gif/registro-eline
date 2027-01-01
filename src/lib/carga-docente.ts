import { asignaturasDeSeccion } from './asignaturas-notas'

export const grados = ['1ro','2do','3ro','4to','5to','6to']
export const tandas = ['Matutina','Vespertina','Nocturna','Jornada Extendida']
export const nombres = ['Lengua Española','Matemática','Ciencias Sociales','Ciencias de la Naturaleza','Educación Física','Educación Artística','Formación Integral, Humana y Religiosa','Inglés']
export const catalogo = nombres.map((nombre,i)=>({nombre,id:String(i)}))
const porGrado = grados.map(grado=>asignaturasDeSeccion(catalogo,{grado,nivel:'Primaria'}).map(a=>a.id).sort())
export const materias = (grado:string) => porGrado[grados.indexOf(grado)] ?? []
export type Grupo = {
  centro:string; ano:string; grado:string; letra:string; tanda:string; cantidad:number;
  // null = grupo completo, un arreglo = materias del especialista
  areas:string[] | null
}
export const claveGrupo = (g:Grupo)=>JSON.stringify([g.centro,g.ano,g.grado,g.letra.trim().toUpperCase(),g.tanda])
export const coste = (g:Grupo) => g.areas === null || g.areas.length === materias(g.grado).length ? 8 : g.areas.length
// La jornada extendida ocupa mañana y tarde del docente, incluso entre centros.
// Una asignatura suelta no equivale a ser titular de una sección completa.
export function conflictoExtendida(grupos: Grupo[]) {
  const completas = grupos.filter(g => coste(g) === 8)
  if (!completas.some(g => g.tanda === 'Jornada Extendida')) return ''
  const noches = completas.filter(g => g.tanda === 'Nocturna').length
  if (completas.length - noches > 1) return 'La jornada extendida ocupa mañana y tarde. Solo puedes añadir una sección completa nocturna.'
  return noches > 1 ? 'Ya tienes jornada extendida y una sección nocturna. No puedes agregar otra sección completa.' : ''
}

export type Plan = 'base'|'ampliado'
export const planes = {base:{precio:250,cupo:16},ampliado:{precio:350,cupo:24}}
export function evaluar(grupos:Grupo[], plan:Plan, ano:string) {
  const {precio,cupo}=planes[plan]
  let error='', usados=0
  const vistos=new Set<string>()
  for(const g of grupos){
    const disponibles=materias(g.grado)
    const clave=claveGrupo(g)
    if(!g.centro.trim() || g.ano!==ano || !ano || !disponibles.length || !tandas.includes(g.tanda) || !/^[A-Z]$/.test(g.letra)) error='Revisa el centro, el año, el grado, la sección y la tanda.'
    else if(!Number.isInteger(g.cantidad)||g.cantidad<1||g.cantidad>45) error='Cada sección admite de 1 a 45 estudiantes.'
    else if(vistos.has(clave)) error='Esta sección ya está en tu lista. Edita sus asignaturas en lugar de duplicarla.'
    else if(g.areas!==null && (!g.areas.length || new Set(g.areas).size!==g.areas.length || g.areas.some(a=>!disponibles.includes(a)))) error='Selecciona asignaturas válidas para este grado.'
    if(error) break
    vistos.add(clave)
    usados+=coste(g)
  }
  if(!error) error=conflictoExtendida(grupos)
  if(!error && usados>cupo) error=usados>24?'Superas el máximo de 24. Reduce la carga para continuar.':'Superas el cupo de 16. Reduce la carga o prueba el plan ampliado.'
  return {cupo,precio,usados,restan:cupo-usados,error}
}

// Una simulación de plan nunca concede permisos. El centro define los encargos.
// En una integración real, actor y encargos deben venir del servidor autenticado.
export type Encargo = {docente:string; grupo:string; rol:'titular'|'especialista'; areas:string[]; activo:boolean}
export function acceso(actor:string,grupo:string,encargos:Encargo[],curso:string[]) {
  const lista=encargos.filter(e=>e.grupo===grupo && e.activo)
  const titular=lista.filter(e=>e.rol==='titular')
  const propio=lista.filter(e=>e.docente===actor)
  const valido=actor!=='' && grupo!=='' && titular.length===1 && propio.length===1 && curso.length>0
  const responsable=valido && titular[0].docente===actor
  const editables=curso.filter(a=>{
    const asignados=lista.filter(e=>e.areas.includes(a))
    return valido && asignados.length===1 && asignados[0].docente===actor
  })
  return {editables, visibles:responsable?curso:editables, lista:responsable||editables.length>0, asistencia:responsable, consolidar:responsable}
}
export type Registro={ grupo:string; alumnos: string[]; curso:string[]; encargos:Encargo[]; notas:Record<string,number>; presentes:Record<string,boolean> }
export type Cambio = {grupo:string; alumno:string} & ({tipo:'nota';area:string;valor:number}|{tipo:'asistencia';valor:boolean})
export const llave=(alumno:string,area:string)=>JSON.stringify([alumno,area])
export function registrar(r:Registro,actor:string,c:Cambio):Registro {
  if(r.grupo!==c.grupo||!r.alumnos.includes(c.alumno)) throw Error('Lista incorrecta')
  const a=acceso(actor,r.grupo,r.encargos,r.curso)
  if(c.tipo==='nota' && a.editables.includes(c.area) && Number.isInteger(c.valor) && c.valor>=0 && c.valor<=100) {
    return {...r,notas:{...r.notas,[llave(c.alumno,c.area)]:c.valor}}
  }
  if(c.tipo==='asistencia' && a.asistencia && typeof c.valor==='boolean') return {...r,presentes:{...r.presentes,[c.alumno]:c.valor}}
  throw Error('Operación no permitida')
}
export function vista(r:Registro, actor:string) {
  const a=acceso(actor,r.grupo,r.encargos,r.curso)
  const filas=a.lista?r.alumnos.map(alumno=>({
    alumno, presente:a.asistencia?r.presentes[alumno]:undefined,
    materias:a.visibles.map(area=>({area,editable:a.editables.includes(area),valor:r.notas[llave(alumno,area)]}))
  })):[]
  return {...a,filas,pendientes:filas.flatMap(f=>f.materias.filter(m=>m.valor===undefined)).length}
}
