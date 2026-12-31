// Exclusivamente para un ensayo explícito en Preview. No hay ruta web.
// La identidad de proyecto de la compilación no se acepta desde la petición.
import 'server-only'
import { validarActividad, type Foco } from '../app/dashboard/boletines/biblioteca-estrategias'
import { dimensiones } from '../app/dashboard/boletines/evaluacion-academica'
import { INSTRUCCIONES_GPT5, MODELO_GPT5, validarEstrategiasGPT5 } from '../app/dashboard/boletines/estrategias-gpt5'
import { competencias, obtenerAsignaturasBoletin } from '../app/dashboard/boletines/modelo'
import { gradosBoletin } from '../lib/modos-boletin'

export type Uso = { entrada:number; salida:number; razonamiento:number | null }
export const MAX_SALIDA = 1024
const objetivos = ['consolidar', 'practicar', 'revisar'] as const

function focoDeCatalogo(f: Foco, i: number) {
  if (!f || Object.keys(f).sort().join(',') !== 'area,competencia,grado,objetivo')
    throw new Error('Solo se admiten focos de catálogo.')
  const grado = gradosBoletin.find(g => g === f.grado)
  const competencia = competencias.find(c => c === f.competencia)
  const objetivo = objetivos.find(o => o === f.objetivo)
  const area = grado && obtenerAsignaturasBoletin(grado).find(a => a.nombre === f.area)?.nombre
  if (!grado || !competencia || !objetivo || !area) throw new Error('Foco fuera de catálogo.')
  return { id:'F' + (i + 1), grado, area, competencia, dimension:dimensiones[competencia], objetivo }
}

const tokens = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0

export class ErrorEstrategias extends Error {
  constructor(mensaje: string, readonly uso: Uso | null = null) { super(mensaje) }
}

export async function solicitarEstrategias(focos: readonly Foco[]) {
  if (process.env.VERCEL_ENV !== 'preview' || process.env.ELINE_GPT5_PRUEBA !== '1')
    throw new Error('La prueba está desactivada.')
  const token = process.env.VERCEL_OIDC_TOKEN
  if (!token) throw new Error('Sin identidad de proyecto.')
  if (!Array.isArray(focos) || !focos.length || focos.length > 6)
    throw new Error('El lote admite de uno a seis focos.')
  const solicitudes = Array.from(focos, focoDeCatalogo)
  const ids = solicitudes.map(s => s.id)
  if (new Set(solicitudes.map(s => [s.grado,s.area,s.competencia,s.objetivo].join('|'))).size !== solicitudes.length)
    throw new Error('Focos repetidos.')
  const body = JSON.stringify({
    model:MODELO_GPT5, reasoning_effort:'minimal', max_completion_tokens:MAX_SALIDA, store:false,
    messages:[
      {role:'system',content:INSTRUCCIONES_GPT5 + ' Procura usar hasta 115 caracteres. Usa materiales cotidianos. No incluyas nombres propios. Evita palabras como instrucciones, nombre, dirección, notas, alumno y estudiante. Empieza con un infinitivo simple sin pronombres. Longitud preferida de 70 a 95 caracteres.'},
      {role:'user',content:JSON.stringify({solicitudes})},
    ],
    response_format:{type:'json_schema',json_schema:{name:'actividades',strict:true,schema:{
      type:'object',additionalProperties:false,required:['estrategias'],
      properties:{estrategias:{type:'array',items:{
        type:'object',additionalProperties:false,required:['id','actividad'],
        properties:{id:{type:'string',enum:ids},actividad:{type:'string'}},
      }}},
    }}},
  })
  let uso: Uso | null = null
  try {
    const res = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions',{
      method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(30000),
      headers:{authorization:'Bearer '+token,'content-type':'application/json'},body,
    })
    if (!res.ok) throw new ErrorEstrategias('Gateway HTTP '+res.status)
    const salida = await res.text()
    if (salida.length > 65536) throw new Error()
    const {usage,choices} = JSON.parse(salida)
    const entrada = usage?.prompt_tokens, resultado = usage?.completion_tokens
    const razonamiento = usage?.completion_tokens_details?.reasoning_tokens ?? null
    if (!tokens(entrada) || !entrada || !tokens(resultado) || !resultado || resultado > MAX_SALIDA ||
        (razonamiento !== null && (!tokens(razonamiento) || razonamiento > resultado))) throw new Error()
    uso = {entrada,salida:resultado,razonamiento}
    if (!Array.isArray(choices) || choices.length !== 1 || choices[0].finish_reason !== 'stop' ||
        choices[0].message?.refusal || typeof choices[0].message?.content !== 'string') throw new Error()
    const validadas = validarEstrategiasGPT5(JSON.parse(choices[0].message.content),
      new Map(ids.map(id => [id,{clave:id,resumen:'Actividad.'}])))
    const actividades = ids.map(id => validarActividad(validadas.get(id)!.actividad))
    return {actividades,uso}
  } catch (error) {
    if (error instanceof ErrorEstrategias) throw error
    throw new ErrorEstrategias('No se confirmó una respuesta válida. No reintentar automáticamente.',uso)
  }
}
