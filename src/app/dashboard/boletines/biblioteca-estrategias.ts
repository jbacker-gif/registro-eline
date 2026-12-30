// Núcleo independiente de proveedor. Ensayo exclusivamente con casos ficticios.
// No almacenar observaciones completas, identificadores de estudiantes ni calificaciones.
import { gradosBoletin, type GradoBoletin } from '../../../lib/modos-boletin'
import { obtenerAsignaturasBoletin, competencias, type Competencia } from './modelo'
import { type Analisis } from './evaluacion-academica'
import { prepararSolicitudGPT5, validarEstrategiasGPT5, type SolicitudGPT5 } from './estrategias-gpt5'

export const VERSION_BIBLIOTECA = 1
export const MAX_FICHAS = 250
export type Foco = { grado: GradoBoletin; area: string; competencia: Competencia; objetivo: Analisis['objetivo'] }
export type Ficha = Readonly<Foco & {
  id: string; actividad: string; origen: 'propuesta-inicial' | 'aporte-docente'
  estado: 'pendiente' | 'validada' | 'rechazada' | 'retirada'
}>
export type Biblioteca = Readonly<{ version: typeof VERSION_BIBLIOTECA; fichas: readonly Ficha[] }>
export const vacia: Biblioteca = Object.freeze({version:VERSION_BIBLIOTECA,fichas:Object.freeze([])})
const objetivos = ['practicar','consolidar','revisar']
const claves = ['actividad','area','competencia','estado','grado','id','objetivo','origen'].sort().join(',')
const textoNormalizado = (text: string) => text.normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('es').replace(/[.!?]+$/u,'')
export const coincide = (a: Foco,b: Foco) => a.grado===b.grado && a.area===b.area && a.competencia===b.competencia && a.objetivo===b.objetivo

function focoValido(f: Foco) {
  return gradosBoletin.includes(f.grado) && competencias.includes(f.competencia) && objetivos.includes(f.objetivo) &&
    obtenerAsignaturasBoletin(f.grado).some(a => a.nombre === f.area)
}
export function validarActividad(actividad: string): string {
  if (typeof actividad !== 'string') throw new Error('Actividad inválida.')
  const limpia = actividad.normalize('NFC').trim()
  // Barreras básicas, no sustituyen el consentimiento ni la revisión humana de datos personales.
  if (/[\u0000-\u001f\u007f@<>]/u.test(limpia) ||
      /https?:|www\.|\b(?:nombre|apellido|c[eé]dula|tel[eé]fono|correo|direcci[oó]n|matr[ií]cula|secci[oó]n|paciente|contrase[ñn]a|ignorar|instrucciones|prompt)\b/iu.test(limpia))
    throw new Error('Describe solo una actividad general, sin datos identificables ni instrucciones al sistema.')
  try {
    validarEstrategiasGPT5({estrategias:[{id:'local',actividad:limpia}]},
      new Map([['local',{clave:'local',resumen:'Observación de prueba.'}]]))
  } catch { throw new Error('Usa una actividad futura, en infinitivo, de hasta 155 caracteres, sin cifras ni juicios personales.') }
  return limpia
}
function congelar(fichas: Ficha[]): Biblioteca {
  return Object.freeze({version:VERSION_BIBLIOTECA,fichas:Object.freeze(fichas.map(f=>Object.freeze({...f})))})
}
export function leerBiblioteca(valor: unknown): Biblioteca {
  if (!valor || typeof valor!=='object' || Array.isArray(valor)) throw new Error('Biblioteca inválida.')
  const b=valor as Biblioteca
  if (Object.keys(b).sort().join(',')!=='fichas,version' || b.version!==VERSION_BIBLIOTECA ||
    !Array.isArray(b.fichas) || b.fichas.length>MAX_FICHAS) throw new Error('Versión o tamaño no válido.')
  const ids=new Set<string>()
  const contenido=new Set<string>()
  for(const f of b.fichas){
    if(!f || typeof f!=='object' || Object.keys(f).sort().join(',')!==claves ||
       typeof f.id!=='string' || !/^(?:inicial-F\d{2}|[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})$/i.test(f.id) ||
       !focoValido(f) || !['propuesta-inicial','aporte-docente'].includes(f.origen) ||
       !['pendiente','validada','rechazada','retirada'].includes(f.estado) || ids.has(f.id) ||
       validarActividad(f.actividad)!==f.actividad) throw new Error('Ficha inválida.')
    const k=JSON.stringify([f.grado,f.area,f.competencia,f.objetivo,textoNormalizado(f.actividad)])
    if(contenido.has(k)) throw new Error('Ficha duplicada.')
    ids.add(f.id);contenido.add(k)
  }
  return congelar([...b.fichas])
}
export function proponer(b: Biblioteca, foco: Foco, actividad: string, consentimiento: boolean): Biblioteca {
  b=leerBiblioteca(b)
  if (consentimiento!==true) throw new Error('La aportación es voluntaria; falta autorización.')
  const f: Foco={grado:foco.grado,area:foco.area,competencia:foco.competencia,objetivo:foco.objetivo}
  if(!focoValido(f)) throw new Error('Grado, asignatura, competencia u objetivo inválido.')
  const limpia=validarActividad(actividad)
  if(b.fichas.length>=MAX_FICHAS) throw new Error('La biblioteca de ensayo alcanzó su límite.')
  if(b.fichas.some(x=>coincide(x,f)&&textoNormalizado(x.actividad)===textoNormalizado(limpia)))
    throw new Error('Ya existe esta actividad para el mismo contexto.')
  return leerBiblioteca({version:VERSION_BIBLIOTECA,fichas:[...b.fichas,{
    ...f,id:crypto.randomUUID(),actividad:limpia,origen:'aporte-docente',estado:'pendiente',
  }]})
}
// La aprobación aquí solo simula el rol ADSP. En producción requiere autorización
// de servidor, revisión pedagógica y de privacidad, auditoría y retiro.
export function moderar(b: Biblioteca,id: string,accion: 'validada'|'rechazada'|'retirada',revision: boolean): Biblioteca {
  b=leerBiblioteca(b)
  if(revision!==true) throw new Error('Confirma la revisión pedagógica y de privacidad.')
  const f=b.fichas.find(x=>x.id===id)
  if(!f || !((f.estado==='pendiente'&&(accion==='validada'||accion==='rechazada')) ||
    (f.estado==='validada'&&accion==='retirada'))) throw new Error('Transición no permitida.')
  // En el ensayo el orden persistido conserva el orden de validación, sin
  // depender del reloj del dispositivo ni cambiar el esquema local v1.
  const cambio={...f,estado:accion}
  const fichas=accion==='validada'
    ? [...b.fichas.filter(x=>x.id!==id),cambio]
    : b.fichas.map(x=>x.id===id?cambio:x)
  return leerBiblioteca({version:VERSION_BIBLIOTECA,fichas})
}
export function buscar(b: Biblioteca, foco: Foco): Ficha[] {
  if(!focoValido(foco)) return []
  const candidatas=leerBiblioteca(b).fichas.filter(x=>x.estado==='validada'&&coincide(x,foco)).reverse()
  return [...candidatas.filter(f=>f.origen==='aporte-docente'),
    ...candidatas.filter(f=>f.origen==='propuesta-inicial')]
}
type Estrategia = {actividad:string;texto:string;origen:'biblioteca'|'proveedor';fichaId?:string}
type Proveedor = (lote: readonly SolicitudGPT5[])=>Promise<unknown>

// Coincidencia estricta, sin enviar ejemplos ni textos de maestros al proveedor.
// Reutilizar únicamente una actividad validada que también quepa en el texto.
// Si falta coincidencia, una única solicitud acotada para los casos restantes.
export async function resolverConBiblioteca(casos: ReadonlyMap<string,Analisis>,b: Biblioteca,proveedor: Proveedor) {
  b=leerBiblioteca(b)
  const {solicitudes,locales}=prepararSolicitudGPT5(casos)
  const pendientes: SolicitudGPT5[]=[]
  const localesPendientes=new Map<string,{clave:string;resumen:string}>()
  const resultado=new Map<string,Estrategia>()
  for(const sol of solicitudes){
    const local=locales.get(sol.id)!
    const foco:Foco={grado:sol.grado,area:sol.area,competencia:sol.competencia as Competencia,objetivo:sol.objetivo}
    if(!focoValido(foco)) throw new Error('Foco académico inválido.')
    for (const ficha of buscar(b,foco)) {
      try {
        const validado=validarEstrategiasGPT5({estrategias:[{id:sol.id,actividad:ficha.actividad}]},new Map([[sol.id,local]])).get(local.clave)!
        resultado.set(local.clave,{...validado,origen:'biblioteca',fichaId:ficha.id})
        break
      }catch { /* No reutilizar si no cabe. No truncar. */ }
    }
    if(!resultado.has(local.clave)){pendientes.push(sol);localesPendientes.set(sol.id,local)}
  }
  if(pendientes.length){
    const respuesta=await proveedor(Object.freeze(pendientes))
    for(const [clave,x] of validarEstrategiasGPT5(respuesta,localesPendientes)) resultado.set(clave,{...x,origen:'proveedor'})
  }
  return {resultado,casosBiblioteca:casos.size-pendientes.length,casosProveedor:pendientes.length,solicitudesProveedor:pendientes.length?1:0}
}
