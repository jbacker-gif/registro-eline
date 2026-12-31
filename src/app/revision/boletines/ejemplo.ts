import { consultarIA, USUARIO_ENSAYO } from '../../../lib/eline-ia-simulacion'
import { aplicarEstilo } from '../eline-ia/estilo'
import { claveNota } from '../../../lib/notas-seguras'
import { competencias, obtenerAsignaturasBoletin, periodos, tipoDePortada, type Datos, type Origen } from '../../dashboard/boletines/modelo'

export const usuario = USUARIO_ENSAYO
export const espacio = 'eline:ensayo:ia:5a:v2'
const areas = obtenerAsignaturasBoletin('5to')
const seis = [['Matemática','C1'],['Matemática','C2'],['Ciencias Sociales','C3'],['Lengua Española','C1'],
  ['Ciencias de la Naturaleza','C2'],['Ciencias de la Naturaleza','C3']]
const todas = areas.flatMap(a => competencias.map(c => [a.nombre,c]))
const orden = [...seis, ...todas.filter(([a,c]) => !seis.some(([x,y]) => x===a && y===c)), ...todas.slice(0,21)]

// Las dos partes del ensayo reconstruyen las mismas notas. Ninguna procede de la cuenta docente.
export function datosEjemplo(): Datos {
  const d: Datos = {
    usuario, seccion:{ id:'ensayo',grado:'5to',nivel:'Primaria',identificador:'A',ano_escolar:'2026-2027' },
    colegio:{id:'ejemplo',nombre:'Escuela de ejemplo · Datos ficticios'},perfil:{id:usuario,nombre_completo:'Docente de prueba'},
    estudiantes:orden.map((_,i)=>({ id:'ejemplo-'+(i+1),numero_orden:i+1,seccion_id:'ensayo',nombre_completo:'Estudiante de prueba '+(i+1) })),
    asignaturas:areas.map(a=>({id:a.key,nombre:a.nombre})),notas:new Map(),observaciones:[],informes:[],asistencias:new Map(),bloqueados:[],
  }
  for (const [i,e] of d.estudiantes.entries()) {
    const [area,c] = orden[i]
    for (const a of d.asignaturas) for(const competencia of competencias) for(const periodo of periodos) {
      const principal = a.nombre===area && competencia===c
      const nota = principal ? (i<24 ? 62 : 94) + (periodo==='P1' ? 1 : 0) : 81
      d.notas.set(claveNota({estudiante_id:e.id,asignatura_id:a.id,competencia,periodo}),nota)
    }
    d.asistencias.set(e.id,[{fecha:'2026-11-12',estado:'P'},{fecha:'2026-12-14',estado:'A'}])
  }
  return d
}

type Archivo = Pick<Datos,'observaciones'|'informes'>
export function origenEjemplo(): Origen {
  const base=datosEjemplo()
  function recuperar(): Datos {
    const raw=localStorage.getItem(espacio)
    if(!raw)return base
    const {observaciones,informes}=JSON.parse(raw) as Archivo
    if(!Array.isArray(observaciones)||!Array.isArray(informes))throw Error('No se pudieron leer los borradores del ensayo.')
    return {...base,observaciones,informes}
  }
  function conservar({observaciones,informes}:Archivo) {
    localStorage.setItem(espacio,JSON.stringify({observaciones,informes}))
  }
  return {
    demo:true,
    async cargar(){return recuperar()},
    async ensayoBiblioteca(_datos,ids,periodo){
      const respuesta=await fetch('/revision/boletines/lote',{method:'POST',redirect:'error',cache:'no-store',
        headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(40000),
        body:JSON.stringify({periodo,indices:ids.map(id=>base.estudiantes.findIndex(e=>e.id===id))})})
      if (!respuesta.ok) throw Error('No se recibió el lote. Vuelve a intentar solo los pendientes.')
      const {textos}=await respuesta.json()
      if(!Array.isArray(textos)||textos.length!==ids.length||textos.some(t=>typeof t!=='string'||!t.trim()))
        throw Error('Respuesta incompleta. Revisa los pendientes.')
      const preferencias = consultarIA(usuario).preferencias
      return {textos:new Map(ids.map((id,i)=>[id,aplicarEstilo(textos[i], preferencias)])),reutilizados:new Set(ids),llamadas:0}
    },
    async guardarTexto(vigente,texto){
      const d=recuperar()
      const coincide=(o:Datos['observaciones'][number])=>o.estudiante_id===texto.estudiante_id && o.periodo===texto.periodo
      const anterior=vigente.observaciones.find(coincide), actual=d.observaciones.find(coincide)
      if (anterior?.actualizado_en!==actual?.actualizado_en || (actual && texto.estado==='sugerida'))
        throw Error('El texto cambió en otra pestaña. Actualiza para revisarlo.')
      const siguiente={...texto,observacion_ia:texto.observacion_ia??actual?.observacion_ia,actualizado_en:crypto.randomUUID()}
      conservar({...d,observaciones:[...d.observaciones.filter(o=>!coincide(o)),siguiente]})
      return siguiente
    },
    async eliminarTexto(_,texto){
      const d=recuperar()
      const o=d.observaciones.find(x=>x.estudiante_id===texto.estudiante_id&&x.periodo===texto.periodo)
      if(!o||o.actualizado_en!==texto.actualizado_en)throw Error('El texto cambió. Actualiza para revisarlo.')
      conservar({...d,observaciones:d.observaciones.filter(x=>x!==o)})
    },
    async guardarPortada(vigente,{estudiante_id,contenido,estado}){
      const d=recuperar()
      const tipo=tipoDePortada(d.seccion.grado)
      const coincide=(o:Datos['informes'][number])=>o.estudiante_id===estudiante_id&&o.tipo===tipo&&o.periodo==='P4'
      const actual=d.informes.find(coincide)
      if(vigente.informes.find(coincide)?.actualizado_en!==actual?.actualizado_en || (actual&&estado==='sugerida'))
        throw Error('La portada cambió. Actualiza para revisarla.')
      const nuevo={id:'portada-'+estudiante_id,estudiante_id,tipo,estado,periodo:'P4',situacion:null,actualizado_en:crypto.randomUUID(),
        observacion_final:estado==='sugerida'?null:contenido,observacion_ia:actual?.observacion_ia??(estado==='sugerida'?contenido:null)} as const
      conservar({...d,informes:[...d.informes.filter(x=>!coincide(x)),nuevo]})
      return nuevo
    },
  }
}
