import { createClient } from 'npm:@supabase/supabase-js@2'

type Periodo = 'P1' | 'P2' | 'P3' | 'P4'
type Proveedor = 'gemini' | 'openai' | 'anthropic'

const PERIODOS: Periodo[] = ['P1', 'P2', 'P3', 'P4']
const MESES: Record<Periodo, number[]> = {
  P1: [8, 9, 10],
  P2: [11, 12, 1],
  P3: [2, 3],
  P4: [4, 5, 6],
}

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function adminKey() {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (legacy) return legacy
  const raw = Deno.env.get('SUPABASE_SECRET_KEYS')
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Record<string, string>
    return parsed.default || Object.values(parsed)[0] || null
  } catch {
    return null
  }
}

function numero(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === '') return null
  const n = Number(valor)
  return Number.isFinite(n) ? n : null
}

function periodoAnterior(periodo: Periodo): Periodo | null {
  const index = PERIODOS.indexOf(periodo)
  return index > 0 ? PERIODOS[index - 1] : null
}

function periodoAsistencia(fecha: string): Periodo | null {
  const match = fecha.match(/^\d{4}-(\d{2})-\d{2}$/)
  if (!match) return null
  const mes = Number(match[1])
  return PERIODOS.find((p) => MESES[p].includes(mes)) || null
}

function resumenNotas(
  notas: Array<{ asignatura_id: string; periodo: string; competencia: string; nota: unknown }>,
  asignaturas: Map<string, string>,
  periodo: Periodo
) {
  const porMateria = new Map<string, {
    asignatura: string
    competencias: Record<string, { nota: number | null; recuperacion: number | null; efectiva: number | null }>
  }>()

  for (const fila of notas.filter((n) => n.periodo === periodo)) {
    const comp = String(fila.competencia || '')
    const base = comp.replace(/_RP$/, '')
    if (!['C1', 'C2', 'C3'].includes(base)) continue
    if (!porMateria.has(fila.asignatura_id)) {
      porMateria.set(fila.asignatura_id, {
        asignatura: asignaturas.get(fila.asignatura_id) || 'Área curricular',
        competencias: {},
      })
    }
    const item = porMateria.get(fila.asignatura_id)!
    item.competencias[base] ||= { nota: null, recuperacion: null, efectiva: null }
    const valor = numero(fila.nota)
    if (comp.endsWith('_RP')) item.competencias[base].recuperacion = valor
    else item.competencias[base].nota = valor
  }

  // Las claves de comparación son internas: la evidencia enviada no incluye IDs.
  const notasComparables = new Map<string, number>()
  const materias = Array.from(porMateria.entries()).map(([asignaturaId, materia]) => {
    const competencias = ['C1', 'C2', 'C3'].map((comp) => {
      const registro = materia.competencias[comp] || { nota: null, recuperacion: null, efectiva: null }
      registro.efectiva = registro.recuperacion ?? registro.nota
      if (registro.efectiva !== null) notasComparables.set(JSON.stringify([asignaturaId, comp]), registro.efectiva)
      return { competencia: comp, ...registro }
    })
    const valores = competencias.map((c) => c.efectiva).filter((v): v is number => typeof v === 'number')
    return {
      asignatura: materia.asignatura,
      competencias,
      promedio: valores.length ? Math.round((valores.reduce((a, b) => a + b, 0) / valores.length) * 10) / 10 : null,
    }
  })

  const todos = [...notasComparables.values()]
  return {
    notasComparables,
    resumen: {
      materias,
      cantidad_calificaciones: todos.length,
      promedio_general: todos.length ? Math.round((todos.reduce((a, b) => a + b, 0) / todos.length) * 10) / 10 : null,
    },
  }
}

function compararPeriodos(
  periodo: Periodo,
  actual: ReturnType<typeof resumenNotas>,
  anterior: ReturnType<typeof resumenNotas>,
) {
  const vigentes = actual.notasComparables
  const previas = anterior.notasComparables
  if (!previas.size) return null
  // No inferir una tendencia global usando un subconjunto de competencias.
  if (vigentes.size < 3 || vigentes.size !== previas.size || [...vigentes.keys()].some((clave) => !previas.has(clave))) {
    return { periodo, comparable: false }
  }
  const diferencia = [...vigentes.entries()].reduce((suma, [clave, nota]) => suma + (nota - previas.get(clave)!), 0)
  return {
    periodo,
    comparable: true,
    promedio_general: anterior.resumen.promedio_general,
    variacion_promedio: Math.round((diferencia / vigentes.size) * 10) / 10,
  }
}

const INSTRUCCIONES_PEDAGOGICAS = [
  'Eres el asistente pedagógico de ELINE para boletines del Nivel Primario de República Dominicana.',
  'Redacta únicamente a partir de la evidencia académica proporcionada.',
  'No inventes conductas, diagnósticos, causas familiares, condiciones personales, logros no registrados ni información sensible.',
  'No decidas aprobación o reprobación, no cambies notas y no atribuyas causas a las calificaciones.',
  'No menciones nombres propios ni que eres una inteligencia artificial; usa expresiones como “el/la estudiante”.',
  'La observación debe ser profesional, respetuosa, clara y útil para el docente.',
  'Incluye una fortaleza o un aspecto que requiere apoyo solo si la evidencia lo respalda, y una recomendación pedagógica concreta.',
  'Usa la asistencia solo cuando los datos registrados aporten contexto relevante.',
  'Describe avances o retrocesos entre períodos solo si periodo_anterior.comparable es true. Si no es comparable, céntrate en el período actual. Evita repetir una lista de calificaciones exactas.',
].join(' ')

const NOMBRES_PROVEEDOR: Record<Proveedor, string> = {
  gemini: 'Google Gemini',
  openai: 'OpenAI',
  anthropic: 'Anthropic Claude',
}

const MODELOS_PREDETERMINADOS: Record<Proveedor, string> = {
  gemini: 'gemini-3.8-flash',
  openai: 'gpt-6-luna',
  anthropic: 'claude-haiku-5-5',
}

type Categoria = 'cuota_facturacion' | 'limite_temporal' | 'cuota_o_limite' | 'autorizacion' | 'modelo' | 'parametros' | 'saturacion' | 'error_proveedor' | 'red' | 'timeout' | 'respuesta_invalida'
const CODIGOS_SEGUROS = new Set(["insufficient_quota","billing_hard_limit_reached","billing_not_active","organization_usage_limit_exceeded","organization_spend_limit_exceeded","project_spend_limit_exceeded","rate_limit_exceeded","rate_limit_error","slow_down","invalid_api_key","authentication_error","permission_error","model_not_found","not_found_error","invalid_request_error","unsupported_parameter","invalid_parameter","server_error","api_error","overloaded_error","RESOURCE_EXHAUSTED","UNAVAILABLE","INVALID_ARGUMENT","PERMISSION_DENIED","UNAUTHENTICATED","NOT_FOUND","DEADLINE_EXCEEDED","INTERNAL","FAILED_PRECONDITION","API_KEY_INVALID","QUOTA_EXCEEDED","RATE_LIMIT_EXCEEDED","billing_error","insufficient_credits","credit_balance_too_low"])
function codigoSeguro(valor: unknown) {
  if (typeof valor === 'number' && Number.isInteger(valor) && valor >= 100 && valor <= 599) return String(valor)
  return typeof valor === 'string' && CODIGOS_SEGUROS.has(valor) ? valor : null
}
function clasificarError(status: number, payload: any, esperaMs: number | null) {
  const e = payload?.error
  const razon = Array.isArray(e?.details) ? e.details.map((d: any) => codigoSeguro(d?.reason)).find(Boolean) || null : null
  const codigo = codigoSeguro(e?.code) || razon
  const tipo = codigoSeguro(e?.type) || codigoSeguro(e?.status)
  const mensaje = typeof e?.message === 'string' ? e.message.slice(0, 3000) : ''
  const claves = [codigo, tipo, razon].join(' ')
  let categoria: Categoria
  if (/insufficient_quota|billing|spend_limit|usage_limit|insufficient_credits|credit_balance|QUOTA_EXCEEDED/.test(claves) ||
    /insufficient (?:quota|credits)|credit balance|billing|spend (?:cap|limit)|monthly (?:usage|spend)|daily (?:quota|limit)|per.day|quota.*(?:limit: 0|exhausted for the day)/i.test(mensaje) || status === 402) categoria = 'cuota_facturacion'
  else if (status === 401 || status === 403 || /API_KEY_INVALID|invalid_api_key|UNAUTHENTICATED/.test(claves)) categoria = 'autorizacion'
  else if (status === 404 || /model_not_found/.test(claves)) categoria = 'modelo'
  else if (status === 429) categoria = /rate_limit_exceeded|slow_down|RATE_LIMIT_EXCEEDED/.test(claves) || /per.minute|per.second|requests per minute|tokens per minute/i.test(mensaje) ? 'limite_temporal' : 'cuota_o_limite'
  else if (status === 503 || status === 529 || /overloaded_error/.test(claves)) categoria = 'saturacion'
  else if (status === 408 || status === 504) categoria = 'timeout'
  else if (status >= 500) categoria = 'error_proveedor'
  else categoria = 'parametros'
  return {categoria,status,codigo,tipo,razon,esperaMs}
}
class ErrorProveedor extends Error {
  constructor(public categoria: Categoria, public status: number | null, public codigo: string | null = null,
    public tipo: string | null = null, public razon: string | null = null, public esperaMs: number | null = null) {
    super(categoria)
  }
}
function retryAfterMs(valor: string | null): number | null {
  if (!valor) return null
  const n = Number(valor)
  const ms = Number.isFinite(n) ? n * 1000 : Date.parse(valor) - Date.now()
  return Number.isFinite(ms) ? Math.max(0, ms) : null
}
type Medicion = ReturnType<typeof normalizar>
type Capturar = (payload: any, status: number) => void
function normalizar(proveedor: Proveedor, payload: any, modelo: string, fecha: string) {
 const n=(v: unknown): number | null =>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=2147483647?v:null;
 const u=payload?.usage??payload?.interaction?.usage;
 if(!u||typeof u!=='object')return {};
 let entrada: number | null=null,salida: number | null=null,lectura: number | null=null,escritura: number | null=null,razonamiento: number | null=null,total: number | null=null;
 if(proveedor==='openai'){
   entrada=n(u.input_tokens);salida=n(u.output_tokens);lectura=n(u.input_tokens_details?.cached_tokens);escritura=n(u.input_tokens_details?.cache_write_tokens)??0;razonamiento=n(u.output_tokens_details?.reasoning_tokens);total=n(u.total_tokens);
 }else if(proveedor==='gemini'){
   entrada=n(u.total_input_tokens);lectura=n(u.total_cached_tokens);razonamiento=n(u.total_thought_tokens);const visible=n(u.total_output_tokens);salida=visible!==null&&razonamiento!==null?n(visible+razonamiento):null;total=n(u.total_tokens);
 }else if(proveedor==='anthropic'){
   const base=n(u.input_tokens);lectura=n(u.cache_read_input_tokens)??0;escritura=n(u.cache_creation_input_tokens)??0;
   entrada=base===null?null:n(base+lectura+escritura);salida=n(u.output_tokens);
 }
 if(total===null&&entrada!==null&&salida!==null&&proveedor!=='gemini')total=n(entrada+salida);
 let costo: number | null=null,version: string | null=null;
 // Standard, text only. Reasoning already included in salida. Unknown components/rates remain null.
 if(entrada!==null&&salida!==null&&total===entrada+salida&&lectura!==null&&lectura<=entrada){
   if(proveedor==='openai'&&modelo==='gpt-6-luna'&&entrada<=272000&&escritura===0&&(!payload.service_tier||['default','standard','auto'].includes(payload.service_tier))){
     costo=((entrada-lectura)*.10+lectura*.01+salida*.50)/1000000;version='openai-standard-2026-12-01';
   }else if(proveedor==='gemini'&&modelo==='gemini-3.8-flash'&&lectura===0&&n(u.total_tool_use_tokens)===0&&fecha<'2027-01-01'&&(!payload.service_tier||payload.service_tier==='standard')){
     costo=(entrada*.75+salida*3.75)/1000000;version='gemini-paid-standard-2026-12-01';
   }else if(proveedor==='anthropic'&&modelo==='claude-haiku-5-5'&&entrada<=100000&&escritura===0){
     costo=((entrada-lectura)*.10+lectura*.01+salida*.50)/1000000;version='anthropic-standard-2026-12-01';
   }
 }
 return {entrada_tokens:entrada,salida_tokens:salida,cache_lectura_tokens:lectura,cache_escritura_tokens:escritura,razonamiento_tokens:razonamiento,total_tokens:total,costo_estimado_usd:costo===null?null:Number(costo.toFixed(10)),tarifa_version:version};
}

async function solicitarProveedor(url: string, init: RequestInit, capturar: Capturar) {
  let status: number | null = null
  const signal = AbortSignal.timeout(12000)
  try {
    const response = await fetch(url, { ...init, signal })
    status = response.status
    const payload = await response.json().catch(() => null)
    capturar(payload, response.status)
    if (!response.ok) {
      const d = clasificarError(response.status, payload, retryAfterMs(response.headers.get('retry-after')))
      throw new ErrorProveedor(d.categoria, d.status, d.codigo, d.tipo, d.razon, d.esperaMs)
    }
    if (signal.aborted) throw new ErrorProveedor('timeout', status)
    return payload
  } catch (error) {
    if (error instanceof ErrorProveedor) throw error
    throw new ErrorProveedor(signal.aborted ? 'timeout' : 'red', status)
  }
}
function mensajeDiagnostico(proveedor: Proveedor, categoria: Categoria) {
  const mensajes: Record<Categoria, string> = {
    cuota_facturacion: 'Revisa créditos, facturación y límites de consumo de la API.',
    limite_temporal: 'Se alcanzó un límite temporal de solicitudes. Espera antes de volver a intentar.',
    cuota_o_limite: 'La solicitud fue rechazada por cuota o límite de uso. Revisa el panel de consumo.',
    autorizacion: 'Revisa la clave API y los permisos del proyecto.',
    modelo: 'El modelo solicitado no está disponible para esta cuenta. Revisa Configuración IA.',
    parametros: 'El proveedor rechazó los parámetros de la solicitud. Se requiere revisión técnica.',
    saturacion: 'El servicio o modelo está temporalmente indisponible.',
    error_proveedor: 'El proveedor devolvió un error de servidor.',
    red: 'No se pudo completar la comunicación con el proveedor.',
    timeout: 'Se agotó el tiempo de espera de la solicitud.',
    respuesta_invalida: 'El proveedor no devolvió una observación utilizable.',
  }
  return NOMBRES_PROVEEDOR[proveedor] + ': ' + mensajes[categoria]
}
function modeloSeguro(proveedor: Proveedor, modelo: string) {
  return modelo === MODELOS_PREDETERMINADOS[proveedor] ? modelo : 'personalizado'
}
function promptEvidencia(evidencia: Record<string, unknown>) {
  return `Genera una observación de boletín de 45 a 80 palabras usando esta evidencia JSON. Devuelve únicamente la observación, sin títulos ni listas:\n${JSON.stringify(evidencia)}`
}

async function generarConGemini(clave: string, modelo: string, evidencia: Record<string, unknown>, capturar: Capturar) {
  const schema = {
    type: 'object',
    properties: {
      observacion: {
        type: 'string',
        description: 'Observación pedagógica breve para el boletín, entre 45 y 80 palabras.',
      },
    },
    required: ['observacion'],
  }

  const payload = await solicitarProveedor('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: {
      'x-goog-api-key': clave,
      'Content-Type': 'application/json',
      'Api-Revision': '2026-05-20',
    },
    body: JSON.stringify({
      model: modelo,
      store: false,
      stream: false,
      background: false,
      system_instruction: INSTRUCCIONES_PEDAGOGICAS,
      input: promptEvidencia(evidencia),
      generation_config: {
        temperature: 0.3,
        thinking_level: 'low',
        max_output_tokens: 300,
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      },
    }),
  }, capturar)


  let text = ''
  if (typeof payload?.output_text === 'string') text = payload.output_text
  if (!text && typeof payload?.interaction?.output_text === 'string') text = payload.interaction.output_text

  if (!text) {
    const steps = payload?.steps || payload?.interaction?.steps || []
    const textos: string[] = []
    for (const step of steps) {
      if (step?.type !== 'model_output') continue
      for (const part of step?.content || []) {
        if (typeof part?.text === 'string') textos.push(part.text)
      }
    }
    text = textos.join('')
  }

  if (!text.trim()) throw new ErrorProveedor('respuesta_invalida', 200)

  try {
    const parsed = JSON.parse(text)
    if (typeof parsed?.observacion !== 'string' || !parsed.observacion.trim()) {
      throw new Error('Respuesta estructurada incompleta.')
    }
    return parsed.observacion.trim()
  } catch {
    throw new ErrorProveedor('respuesta_invalida', 200)
  }
}

async function generarConOpenAI(clave: string, modelo: string, evidencia: Record<string, unknown>, capturar: Capturar) {
  const payload = await solicitarProveedor('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${clave}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: modelo,
      instructions: INSTRUCCIONES_PEDAGOGICAS,
      input: promptEvidencia(evidencia),
      max_output_tokens: 300,
      reasoning: { effort: 'low' },
      store: false,
    }),
  }, capturar)


  let text = typeof payload?.output_text === 'string' ? payload.output_text : ''
  if (!text) {
    const textos: string[] = []
    for (const item of payload?.output || []) {
      if (item?.type !== 'message') continue
      for (const part of item?.content || []) {
        if (part?.type === 'output_text' && typeof part?.text === 'string') textos.push(part.text)
      }
    }
    text = textos.join('')
  }

  if (!text.trim()) throw new ErrorProveedor('respuesta_invalida', 200)
  return text.trim()
}

async function generarConAnthropic(clave: string, modelo: string, evidencia: Record<string, unknown>, capturar: Capturar) {
  const payload = await solicitarProveedor('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': clave,
      'anthropic-version': '2026-10-21',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: modelo,
      max_tokens: 300,
      system: INSTRUCCIONES_PEDAGOGICAS,
      messages: [
        {
          role: 'user',
          content: promptEvidencia(evidencia),
        },
      ],
    }),
  }, capturar)


  const text = (payload?.content || [])
    .filter((part: any) => part?.type === 'text' && typeof part?.text === 'string')
    .map((part: any) => part.text)
    .join('')
    .trim()

  if (!text) throw new ErrorProveedor('respuesta_invalida', 200)
  return text
}

async function generarConProveedor(
  proveedor: Proveedor,
  clave: string,
  modelo: string,
  evidencia: Record<string, unknown>,
  capturar: Capturar
) {
  if (proveedor === 'gemini') return generarConGemini(clave, modelo, evidencia, capturar)
  if (proveedor === 'openai') return generarConOpenAI(clave, modelo, evidencia, capturar)
  return generarConAnthropic(clave, modelo, evidencia, capturar)
}

async function generarConReintento(proveedor: Proveedor, clave: string, modelo: string, evidencia: Record<string, unknown>, referencia: string,
  iniciar: (intento: number) => Promise<void>,
  finalizar: (intento: number, datos: Record<string, unknown>) => Promise<boolean>) {
  for (let intento = 1; intento <= 2; intento++) {
    await iniciar(intento)
    const inicio = Date.now()
    let medicion: Medicion = {}
    let http: number | null = null
    try {
      const texto = await generarConProveedor(proveedor, clave, modelo, evidencia, (payload, status) => {
        http = status
        medicion = normalizar(proveedor, payload, modelo, new Date().toISOString().slice(0, 10))
      })
      console.info(JSON.stringify({ evento: 'eline_ia_proveedor', referencia, proveedor, modelo: modeloSeguro(proveedor, modelo), intento, resultado: 'ok', duracion_ms: Date.now() - inicio }))
      const registrado = await finalizar(intento, { ...medicion, estado: 'respondido', http_proveedor: http, duracion_ms: Date.now() - inicio })
      return { texto, intento, registrado }
    } catch (error) {
      const fallo = error instanceof ErrorProveedor ? error : new ErrorProveedor('respuesta_invalida', null)
      const espera = fallo.esperaMs ?? 1500
      const registrado = await finalizar(intento, { ...medicion, estado: 'error', guardado: 'no_aplica', http_proveedor: http ?? fallo.status, categoria_error: fallo.categoria, duracion_ms: Date.now() - inicio })
      const reintentar = registrado && intento === 1 && espera <= 3000 &&
        ['limite_temporal','saturacion','error_proveedor'].includes(fallo.categoria)
      const diagnostico = {
        referencia, proveedor, modelo: modeloSeguro(proveedor, modelo),
        http_proveedor: fallo.status, codigo_proveedor: fallo.codigo, tipo_proveedor: fallo.tipo, razon_proveedor: fallo.razon,
        categoria: fallo.categoria, intento, duracion_ms: Date.now() - inicio, reintentar,
      }
      console.warn(JSON.stringify({ evento: 'eline_ia_proveedor', ...diagnostico }))
      if (!reintentar) throw { diagnostico, mensaje: mensajeDiagnostico(proveedor, fallo.categoria) }
      await new Promise(resolve => setTimeout(resolve, espera))
    }
  }
  throw new Error('Intentos agotados')
}

Deno.serve(async (req: Request) => {
  try {
    if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405)

    const authHeader = req.headers.get('Authorization') || ''
    if (!authHeader.toLowerCase().startsWith('bearer ')) return json({ error: 'Sesión requerida.' }, 401)

    const token = authHeader.slice(7).trim()
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
    const serviceKey = adminKey()
    if (!supabaseUrl || !anonKey || !serviceKey) return json({ error: 'La configuración segura de Supabase no está disponible.' }, 500)

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    const { data: { user }, error: userError } = await userClient.auth.getUser(token)
    if (userError || !user) return json({ error: 'Sesión inválida o vencida.' }, 401)

    const body = await req.json().catch(() => null) as { estudiante_id?: unknown; periodo?: unknown; seccion_id?: unknown; ano_escolar?: unknown; solo_pendiente?: unknown; regenerar?: unknown; version?: unknown; proveedor?: unknown; modelo?: unknown } | null
    const estudianteId = typeof body?.estudiante_id === 'string' ? body.estudiante_id : ''
    const periodo = typeof body?.periodo === 'string' && PERIODOS.includes(body.periodo as Periodo) ? body.periodo as Periodo : null
    if (!estudianteId || !periodo) return json({ error: 'Estudiante y período son requeridos.' }, 400)

    const { data: estudiante, error: estudianteError } = await userClient
      .from('estudiantes').select('id,seccion_id,estado').eq('id', estudianteId).eq('user_id', user.id).maybeSingle()
    if (estudianteError || !estudiante?.seccion_id) return json({ error: 'No se encontró un estudiante autorizado para esta operación.' }, 404)
    if (String(estudiante.estado || '').trim().toLowerCase() === 'retirado') return json({ error: 'No se generan observaciones para estudiantes retirados.' }, 409)

    const { data: seccion, error: seccionError } = await userClient
      .from('secciones').select('id,grado,nivel,ano_escolar').eq('id', estudiante.seccion_id).eq('user_id', user.id).maybeSingle()
    if (seccionError || !seccion?.ano_escolar) return json({ error: 'No se encontró la sección o el año escolar.' }, 404)
    if (String(seccion.nivel).toLowerCase() !== 'primaria' || !['1ro','2do','3ro','4to','5to','6to'].includes(seccion.grado)) return json({error:'La generación está disponible para primaria.'},422)
    if ((body?.seccion_id !== undefined && body.seccion_id !== seccion.id) || (body?.ano_escolar !== undefined && body.ano_escolar !== seccion.ano_escolar)) return json({error:'La sección o el año escolar cambió. Actualiza la selección.'},409)
    const hoyRD = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Santo_Domingo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
    const {data: cerrado,error: errorCierre} = await admin.rpc('eline_ano_escolar_cerrado',{ano:seccion.ano_escolar,fecha:hoyRD})
    if(errorCierre || typeof cerrado !== 'boolean') return json({error:'No se pudo verificar el año escolar.'},500)
    if(cerrado) return json({error:'El año escolar está cerrado.',codigo:'ANO_CERRADO'},409)
    const referencia = crypto.randomUUID()
    const {data: bloqueo,error: errorBloqueo} = await admin.rpc('eline_ia_adquirir_bloqueo',{p_user_id:user.id,p_estudiante_id:estudianteId,p_seccion_id:seccion.id,p_ano_escolar:seccion.ano_escolar,p_periodo:periodo,p_referencia:referencia})
    if(errorBloqueo) return json({error:'No se pudo reservar la generación.'},500)
    if(!bloqueo) return json({error:'Existe otra generación en curso o la sección cambió.',codigo:'EN_CURSO'},409)
    try {
    const {data: previa,error: errorPrevia} = await userClient.from('boletin_observaciones').select('id,estado,actualizado_en').eq('estudiante_id',estudianteId).eq('seccion_id',seccion.id).eq('user_id',user.id).eq('ano_escolar',seccion.ano_escolar).eq('periodo',periodo).maybeSingle()
    if(errorPrevia) return json({error:'No se pudo verificar la observación existente.'},500)
    if(previa && (body?.solo_pendiente===true || previa.estado==='aprobada' || body?.regenerar!==true || body?.version!==previa.actualizado_en)) return json({error:'Se conserva la observación existente. Revísala individualmente.',codigo:'OBSERVACION_EXISTENTE'},409)


    const { data: configuraciones, error: configError } = await userClient
      .from('ia_configuraciones').select('proveedor,modelo,activo,predeterminado')
      .eq('user_id', user.id).eq('activo', true).order('predeterminado', { ascending: false })
    if (configError || !configuraciones?.length) return json({ error: 'Conecta primero un proveedor de IA en Configuración IA.' }, 409)

    const config = configuraciones[0] as { proveedor: Proveedor; modelo: string | null; activo: boolean; predeterminado: boolean }
    const modelo = config.modelo?.trim() || MODELOS_PREDETERMINADOS[config.proveedor]
    if ((body?.proveedor!==undefined && body.proveedor!==config.proveedor) || (body?.modelo!==undefined && body.modelo!==modelo)) return json({error:'El proveedor o modelo cambió. Revisa la configuración antes de continuar.',codigo:'PROVEEDOR_CAMBIO'},409)

    const { data: clave, error: claveError } = await admin.rpc('eline_ai_obtener_clave', {
      p_user_id: user.id,
      p_proveedor: config.proveedor,
    })
    if (claveError || typeof clave !== 'string' || !clave) {
      return json({ error: `No fue posible recuperar la conexión segura con ${NOMBRES_PROVEEDOR[config.proveedor]}.` }, 500)
    }

    const anteriorPeriodo = periodoAnterior(periodo)
    const periodosConsulta = anteriorPeriodo ? [periodo, anteriorPeriodo] : [periodo]
    const { data: notas, error: notasError } = await userClient
      .from('calificaciones').select('asignatura_id,periodo,competencia,nota')
      .eq('estudiante_id', estudianteId).eq('seccion_id', estudiante.seccion_id).eq('user_id', user.id)
      .eq('ano_escolar',seccion.ano_escolar).eq('nivel','Primaria').in('periodo', periodosConsulta)
    if (notasError) return json({ error: 'No fue posible leer las calificaciones del período.' }, 500)

    const asignaturaIds = [...new Set((notas || []).map((n: any) => n.asignatura_id).filter(Boolean))]
    const asignaturas = new Map<string, string>()
    if (asignaturaIds.length) {
      const { data: filasAsignaturas,error: errorAsignaturas } = await admin.from('asignaturas').select('id,nombre').in('id', asignaturaIds)
      if(errorAsignaturas) return json({error:'No se pudieron verificar las asignaturas.'},500)
      for (const item of filasAsignaturas || []) asignaturas.set(item.id, item.nombre)
    }

    const actual = resumenNotas(notas || [], asignaturas, periodo)
    if (actual.resumen.cantidad_calificaciones < 3) {
      return json({
        error: 'No hay calificaciones suficientes registradas en este período para generar una observación responsable.',
        codigo: 'EVIDENCIA_INSUFICIENTE',
      }, 422)
    }

    const anterior = anteriorPeriodo ? resumenNotas(notas || [], asignaturas, anteriorPeriodo) : null
    const matchAno = String(seccion.ano_escolar).match(/(\d{4})\D+(\d{4})/)
    const inicio = matchAno ? Number(matchAno[1]) : new Date().getFullYear()
    const fin = matchAno ? Number(matchAno[2]) : inicio + 1

    const { data: asistencia,error: errorAsistencia } = await userClient
      .from('asistencia').select('fecha,estado').eq('estudiante_id', estudianteId)
      .eq('seccion_id', estudiante.seccion_id).eq('user_id', user.id)
      .gte('fecha', `${inicio}-08-01`).lte('fecha', `${fin}-06-30`)

    if(errorAsistencia) return json({error:'No se pudo verificar la asistencia.'},500)
    const asistenciaPeriodo = { P: 0, A: 0, E: 0, T: 0 }
    for (const registro of asistencia || []) {
      if (periodoAsistencia(String(registro.fecha)) !== periodo) continue
      const estado = String(registro.estado || '').trim().toUpperCase()
      if (estado in asistenciaPeriodo) asistenciaPeriodo[estado as keyof typeof asistenciaPeriodo] += 1
    }

    const evidencia = {
      periodo,
      grado: seccion.grado,
      nivel: seccion.nivel,
      ano_escolar: seccion.ano_escolar,
      calificaciones: actual.resumen,
      periodo_anterior: anteriorPeriodo && anterior ? compararPeriodos(anteriorPeriodo, actual, anterior) : null,
      asistencia: {
        presentes: asistenciaPeriodo.P,
        ausencias: asistenciaPeriodo.A,
        excusas: asistenciaPeriodo.E,
        tardanzas: asistenciaPeriodo.T,
      },
      reglas: {
        no_inferir_aprobacion: true,
        no_inferir_diagnosticos: true,
        usar_solo_evidencia: true,
      },
    }

    if (!/^[A-Za-z0-9._:/-]{1,120}$/.test(modelo)) return json({ error: 'Identificador de modelo no válido.' }, 400)
    const finalizar = async (intento: number, datos: Record<string, unknown>) => {
      try {
        const { error } = await admin.from('ia_consumo').update(datos).eq('referencia', referencia).eq('intento', intento).eq('user_id', user.id).select('id').single()
        if (!error) return true
      } catch { /* No repetir una generación por un fallo de auditoría. */ }
      console.warn(JSON.stringify({ evento: 'eline_ia_consumo_no_actualizado', referencia, intento }))
      return false
    }
    const iniciar = async (intento: number) => {
      const { error } = await admin.from('ia_consumo').insert({
        referencia, intento, user_id: user.id, estudiante_id: estudianteId, seccion_id: seccion.id,
        ano_escolar: seccion.ano_escolar, periodo, proveedor: config.proveedor, modelo, origen: 'byok',
      })
      if (error) throw new Error('No fue posible iniciar el registro de consumo.')
    }
    let observacion: string
    let intentoExitoso: number
    let consumoRegistrado: boolean
    try {
      const resultado = await generarConReintento(config.proveedor, clave, modelo, evidencia, referencia, iniciar, finalizar)
      observacion = resultado.texto
      intentoExitoso = resultado.intento
      consumoRegistrado = resultado.registrado
    } catch (error) {
      const fallo = error as { diagnostico?: Record<string, unknown>; mensaje?: string }
      if (fallo.diagnostico && fallo.mensaje) {
        const d = fallo.diagnostico
        const detalle = [d.http_proveedor == null ? 'sin respuesta HTTP' : 'HTTP ' + d.http_proveedor, d.codigo_proveedor, d.tipo_proveedor, d.razon_proveedor, 'intentos: ' + d.intento].filter(Boolean).join(' / ')
        return json({ error: fallo.mensaje + ' (' + detalle + '). Referencia: ' + referencia, codigo: 'IA_PROVEEDOR', diagnostico: d }, 502)
      }
      console.warn(JSON.stringify({ evento: 'eline_ia_error_interno', referencia }))
      return json({ error: 'Error interno de generación. Referencia: ' + referencia, codigo: 'IA_INTERNO', diagnostico: { referencia } }, 500)
    }

    const ahora = new Date().toISOString()
    const registroNuevo = {
      estudiante_id: estudianteId,
      seccion_id: seccion.id,
      user_id: user.id,
      ano_escolar: seccion.ano_escolar,
      periodo,
      observacion_ia: observacion,
      observacion_final: null,
      estado: 'sugerida',
      datos_fuente: evidencia,
      proveedor_ia: config.proveedor,
      modelo_ia: modelo,
      generado_en: ahora,
      aprobado_en: null,
      aprobado_por: null,
      actualizado_en: ahora,
    }
    // Insert-only for new observations; optimistic version guard for explicit individual regeneration.
    const campos = 'observacion_ia,observacion_final,estado,proveedor_ia,modelo_ia,generado_en,actualizado_en'
    const { data: guardada, error: guardarError } = previa
      ? await userClient.from('boletin_observaciones').update(registroNuevo).eq('id',previa.id).eq('user_id',user.id).eq('actualizado_en',previa.actualizado_en).neq('estado','aprobada').select(campos).single()
      : await userClient.from('boletin_observaciones').insert(registroNuevo).select(campos).single()

    const guardadoRegistrado = await finalizar(intentoExitoso, { guardado: guardarError ? 'fallido' : 'guardado' })
    if (guardarError) return json({ error: 'La observación se generó, pero no pudo guardarse en ELINE. Referencia: ' + referencia }, 500)

    return json({
      ok: true,
      observacion,
      registro: guardada,
      proveedor: config.proveedor,
      modelo,
      referencia,
      consumo_registrado: consumoRegistrado && guardadoRegistrado,
      mensaje: `Observación generada con ${NOMBRES_PROVEEDOR[config.proveedor]} como sugerencia. Revísala antes de aprobarla.` + (!consumoRegistrado || !guardadoRegistrado ? ' El registro de consumo requiere revisión. Referencia: ' + referencia : ''),
    })
    } finally {
      try { await admin.from('ia_generacion_bloqueos').delete().eq('user_id',user.id).eq('referencia',referencia) } catch { /* Expira automáticamente. */ }
    }
  } catch {
    return json({ error: 'No fue posible generar la observación del boletín.' }, 500)
  }
})
