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

  const materias = Array.from(porMateria.values()).map((materia) => {
    const competencias = ['C1', 'C2', 'C3'].map((comp) => {
      const registro = materia.competencias[comp] || { nota: null, recuperacion: null, efectiva: null }
      registro.efectiva = registro.recuperacion ?? registro.nota
      return { competencia: comp, ...registro }
    })
    const valores = competencias
      .map((c) => c.efectiva)
      .filter((v): v is number => typeof v === 'number')
    return {
      asignatura: materia.asignatura,
      competencias,
      promedio: valores.length ? Math.round((valores.reduce((a, b) => a + b, 0) / valores.length) * 10) / 10 : null,
    }
  })

  const todos = materias
    .flatMap((m) => m.competencias.map((c) => c.efectiva))
    .filter((v): v is number => typeof v === 'number')

  return {
    materias,
    cantidad_calificaciones: todos.length,
    promedio_general: todos.length ? Math.round((todos.reduce((a, b) => a + b, 0) / todos.length) * 10) / 10 : null,
  }
}

function extraerTextoInteraccion(payload: any): string {
  if (typeof payload?.output_text === 'string') return payload.output_text
  if (typeof payload?.interaction?.output_text === 'string') return payload.interaction.output_text

  const steps = payload?.steps || payload?.interaction?.steps || []
  const textos: string[] = []
  for (const step of steps) {
    if (step?.type !== 'model_output') continue
    for (const part of step?.content || []) {
      if (typeof part?.text === 'string') textos.push(part.text)
    }
  }
  return textos.join('')
}

async function generarConGemini(clave: string, modelo: string, evidencia: Record<string, unknown>) {
  const schema = {
    type: 'object',
    properties: {
      observacion: {
        type: 'string',
        description: 'Observación pedagógica breve para el boletín, entre 45 y 80 palabras.',
      },
      fortalezas: {
        type: 'array',
        items: { type: 'string' },
        description: 'Hasta tres fortalezas sustentadas en la evidencia.',
      },
      apoyos: {
        type: 'array',
        items: { type: 'string' },
        description: 'Hasta tres apoyos o recomendaciones pedagógicas concretas.',
      },
    },
    required: ['observacion', 'fortalezas', 'apoyos'],
  }

  const systemInstruction = [
    'Eres el asistente pedagógico de ELINE para boletines del Nivel Primario de República Dominicana.',
    'Redacta únicamente a partir de la evidencia académica proporcionada.',
    'No inventes conductas, diagnósticos, causas familiares, condiciones personales, logros no registrados ni información sensible.',
    'No decidas aprobación o reprobación, no cambies notas y no atribuyas causas a las calificaciones.',
    'No menciones nombres propios ni que eres una inteligencia artificial; usa expresiones como “el/la estudiante”.',
    'La observación debe ser profesional, respetuosa, clara y útil para el docente.',
    'Incluye una fortaleza observable, un aspecto que requiere apoyo y una recomendación pedagógica concreta.',
    'Usa la asistencia solo cuando los datos registrados aporten contexto relevante.',
    'Evita repetir una lista de calificaciones exactas; sintetiza tendencias.',
  ].join(' ')

  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: {
      'x-goog-api-key': clave,
      'Content-Type': 'application/json',
      'Api-Revision': '2026-05-20',
    },
    body: JSON.stringify({
      model: modelo,
      system_instruction: systemInstruction,
      input: `Genera la observación del boletín usando esta evidencia JSON:\n${JSON.stringify(evidencia)}`,
      generation_config: {
        thinking_level: modelo === 'gemini-3.5-flash-lite' ? 'minimal' : 'low',
        max_output_tokens: 600,
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      },
    }),
  })

  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    const providerMessage = payload?.error?.message
    throw new Error(providerMessage || `Gemini respondió con estado ${response.status}.`)
  }

  const text = extraerTextoInteraccion(payload)
  if (!text) throw new Error('Gemini no devolvió una observación utilizable.')

  try {
    const parsed = JSON.parse(text)
    if (typeof parsed?.observacion !== 'string' || !parsed.observacion.trim()) {
      throw new Error('Respuesta estructurada incompleta.')
    }
    return {
      observacion: parsed.observacion.trim(),
      fortalezas: Array.isArray(parsed.fortalezas) ? parsed.fortalezas.slice(0, 3) : [],
      apoyos: Array.isArray(parsed.apoyos) ? parsed.apoyos.slice(0, 3) : [],
    }
  } catch {
    throw new Error('No fue posible interpretar la respuesta de Gemini.')
  }
}

Deno.serve(async (req: Request) => {
  try {
    if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405)

    const authHeader = req.headers.get('Authorization') || ''
    if (!authHeader.toLowerCase().startsWith('bearer ')) {
      return json({ error: 'Sesión requerida.' }, 401)
    }

    const token = authHeader.slice(7).trim()
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
    const serviceKey = adminKey()

    if (!supabaseUrl || !anonKey || !serviceKey) {
      return json({ error: 'La configuración segura de Supabase no está disponible.' }, 500)
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    })
    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    const { data: { user }, error: userError } = await userClient.auth.getUser(token)
    if (userError || !user) return json({ error: 'Sesión inválida o vencida.' }, 401)

    const body = await req.json().catch(() => null) as {
      estudiante_id?: unknown
      periodo?: unknown
    } | null

    const estudianteId = typeof body?.estudiante_id === 'string' ? body.estudiante_id : ''
    const periodo = typeof body?.periodo === 'string' && PERIODOS.includes(body.periodo as Periodo)
      ? body.periodo as Periodo
      : null

    if (!estudianteId || !periodo) {
      return json({ error: 'Estudiante y período son requeridos.' }, 400)
    }

    const { data: estudiante, error: estudianteError } = await userClient
      .from('estudiantes')
      .select('id,seccion_id,estado')
      .eq('id', estudianteId)
      .eq('user_id', user.id)
      .maybeSingle()

    if (estudianteError || !estudiante?.seccion_id) {
      return json({ error: 'No se encontró un estudiante autorizado para esta operación.' }, 404)
    }

    if (String(estudiante.estado || '').trim().toLowerCase() === 'retirado') {
      return json({ error: 'No se generan observaciones para estudiantes retirados.' }, 409)
    }

    const { data: seccion, error: seccionError } = await userClient
      .from('secciones')
      .select('id,grado,nivel,ano_escolar')
      .eq('id', estudiante.seccion_id)
      .eq('user_id', user.id)
      .maybeSingle()

    if (seccionError || !seccion?.ano_escolar) {
      return json({ error: 'No se encontró la sección o el año escolar.' }, 404)
    }

    const { data: configuraciones, error: configError } = await userClient
      .from('ia_configuraciones')
      .select('proveedor,modelo,activo,predeterminado')
      .eq('user_id', user.id)
      .eq('activo', true)
      .order('predeterminado', { ascending: false })

    if (configError || !configuraciones?.length) {
      return json({ error: 'Conecta primero un proveedor de IA en Configuración IA.' }, 409)
    }

    const config = configuraciones[0] as {
      proveedor: Proveedor
      modelo: string | null
      activo: boolean
      predeterminado: boolean
    }

    if (config.proveedor !== 'gemini') {
      return json({
        error: 'En esta primera prueba de observaciones, selecciona Google Gemini como proveedor predeterminado.',
      }, 409)
    }

    const { data: clave, error: claveError } = await admin.rpc('eline_ai_obtener_clave', {
      p_user_id: user.id,
      p_proveedor: config.proveedor,
    })

    if (claveError || typeof clave !== 'string' || !clave) {
      return json({ error: 'No fue posible recuperar la conexión segura con Gemini.' }, 500)
    }

    const { data: notas, error: notasError } = await userClient
      .from('calificaciones')
      .select('asignatura_id,periodo,competencia,nota')
      .eq('estudiante_id', estudianteId)
      .eq('seccion_id', estudiante.seccion_id)
      .eq('user_id', user.id)
      .in('periodo', [periodo, periodoAnterior(periodo)].filter(Boolean))

    if (notasError) return json({ error: 'No fue posible leer las calificaciones del período.' }, 500)

    const asignaturaIds = [...new Set((notas || []).map((n: any) => n.asignatura_id).filter(Boolean))]
    const asignaturas = new Map<string, string>()

    if (asignaturaIds.length) {
      const { data: filasAsignaturas } = await admin
        .from('asignaturas')
        .select('id,nombre')
        .in('id', asignaturaIds)

      for (const item of filasAsignaturas || []) asignaturas.set(item.id, item.nombre)
    }

    const actual = resumenNotas(notas || [], asignaturas, periodo)
    if (actual.cantidad_calificaciones < 3) {
      return json({
        error: 'No hay calificaciones suficientes registradas en este período para generar una observación responsable.',
        codigo: 'EVIDENCIA_INSUFICIENTE',
      }, 422)
    }

    const anteriorPeriodo = periodoAnterior(periodo)
    const anterior = anteriorPeriodo ? resumenNotas(notas || [], asignaturas, anteriorPeriodo) : null

    const matchAno = String(seccion.ano_escolar).match(/(\d{4})\D+(\d{4})/)
    const inicio = matchAno ? Number(matchAno[1]) : new Date().getFullYear()
    const fin = matchAno ? Number(matchAno[2]) : inicio + 1

    const { data: asistencia } = await userClient
      .from('asistencia')
      .select('fecha,estado')
      .eq('estudiante_id', estudianteId)
      .eq('seccion_id', estudiante.seccion_id)
      .eq('user_id', user.id)
      .gte('fecha', `${inicio}-08-01`)
      .lte('fecha', `${fin}-06-30`)

    const asistenciaPeriodo = { P: 0, A: 0, E: 0, T: 0 }
    for (const registro of asistencia || []) {
      if (periodoAsistencia(String(registro.fecha)) !== periodo) continue
      const estado = String(registro.estado || '').trim().toUpperCase()
      if (estado in asistenciaPeriodo) {
        asistenciaPeriodo[estado as keyof typeof asistenciaPeriodo] += 1
      }
    }

    const variacion = anterior?.promedio_general !== null && actual.promedio_general !== null
      ? Math.round((actual.promedio_general - anterior.promedio_general) * 10) / 10
      : null

    const evidencia = {
      periodo,
      grado: seccion.grado,
      nivel: seccion.nivel,
      ano_escolar: seccion.ano_escolar,
      calificaciones: actual,
      periodo_anterior: anteriorPeriodo && anterior?.cantidad_calificaciones
        ? {
            periodo: anteriorPeriodo,
            promedio_general: anterior.promedio_general,
            variacion_promedio: variacion,
          }
        : null,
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

    const modelo = config.modelo?.trim() || 'gemini-3.5-flash-lite'
    let resultado: { observacion: string; fortalezas: string[]; apoyos: string[] }

    try {
      resultado = await generarConGemini(clave, modelo, evidencia)
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : 'Error al generar la observación.'
      return json({ error: mensaje }, 502)
    }

    const ahora = new Date().toISOString()
    const { data: guardada, error: guardarError } = await userClient
      .from('boletin_observaciones')
      .upsert({
        estudiante_id: estudianteId,
        seccion_id: estudiante.seccion_id,
        user_id: user.id,
        ano_escolar: seccion.ano_escolar,
        periodo,
        observacion_ia: resultado.observacion,
        observacion_final: null,
        estado: 'sugerida',
        datos_fuente: evidencia,
        proveedor_ia: config.proveedor,
        modelo_ia: modelo,
        generado_en: ahora,
        aprobado_en: null,
        aprobado_por: null,
        actualizado_en: ahora,
      }, {
        onConflict: 'estudiante_id,seccion_id,user_id,ano_escolar,periodo',
      })
      .select('observacion_ia,observacion_final,estado,proveedor_ia,modelo_ia,generado_en')
      .single()

    if (guardarError) {
      return json({ error: 'La observación se generó, pero no pudo guardarse en ELINE.' }, 500)
    }

    return json({
      ok: true,
      observacion: resultado.observacion,
      fortalezas: resultado.fortalezas,
      apoyos: resultado.apoyos,
      registro: guardada,
      mensaje: 'Observación generada como sugerencia. Revísala antes de aprobarla.',
    })
  } catch {
    return json({ error: 'No fue posible generar la observación del boletín.' }, 500)
  }
})
