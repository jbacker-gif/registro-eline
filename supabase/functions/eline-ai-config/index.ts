import { createClient } from 'npm:@supabase/supabase-js@2'

type ProveedorIA = 'openai' | 'gemini' | 'anthropic'

const PROVEEDORES: ProveedorIA[] = ['openai', 'gemini', 'anthropic']

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function esProveedorIA(valor: unknown): valor is ProveedorIA {
  return typeof valor === 'string' && PROVEEDORES.includes(valor as ProveedorIA)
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

async function probarClave(proveedor: ProveedorIA, clave: string) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 10000)

  try {
    let response: Response

    if (proveedor === 'openai') {
      response = await fetch('https://api.openai.com/v1/models', {
        method: 'GET',
        headers: { Authorization: `Bearer ${clave}` },
        signal: controller.signal,
      })
    } else if (proveedor === 'gemini') {
      response = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', {
        method: 'GET',
        headers: { 'x-goog-api-key': clave },
        signal: controller.signal,
      })
    } else {
      response = await fetch('https://api.anthropic.com/v1/models?limit=1', {
        method: 'GET',
        headers: {
          'x-api-key': clave,
          'anthropic-version': '2023-06-01',
        },
        signal: controller.signal,
      })
    }

    if (response.ok) return { ok: true as const }

    if (response.status === 401 || response.status === 403) {
      return { ok: false as const, status: 400, mensaje: 'La clave API fue rechazada por el proveedor.' }
    }

    if (response.status === 429) {
      return {
        ok: false as const,
        status: 429,
        mensaje: 'El proveedor limitó temporalmente la validación. Intenta nuevamente más tarde.',
      }
    }

    return {
      ok: false as const,
      status: 400,
      mensaje: 'No fue posible validar la clave con el proveedor seleccionado.',
    }
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      return { ok: false as const, status: 504, mensaje: 'El proveedor tardó demasiado en responder.' }
    }

    return { ok: false as const, status: 502, mensaje: 'No fue posible conectar con el proveedor de IA.' }
  } finally {
    clearTimeout(timeout)
  }
}

Deno.serve(async (req: Request) => {
  try {
    if (req.method !== 'POST' && req.method !== 'DELETE') {
      return json({ error: 'Método no permitido.' }, 405)
    }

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

    const {
      data: { user },
      error: userError,
    } = await userClient.auth.getUser(token)

    if (userError || !user) {
      return json({ error: 'Sesión inválida o vencida.' }, 401)
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    const body = await req.json().catch(() => null) as {
      accion?: unknown
      proveedor?: unknown
      clave?: unknown
      modelo?: unknown
      predeterminado?: unknown
    } | null

    if (!esProveedorIA(body?.proveedor)) {
      return json({ error: 'Proveedor de IA no válido.' }, 400)
    }

    if (req.method === 'DELETE') {
      const { data, error } = await admin.rpc('eline_ai_desconectar_proveedor', {
        p_user_id: user.id,
        p_proveedor: body.proveedor,
      })

      if (error) return json({ error: 'No fue posible desconectar el proveedor.' }, 500)

      return json({
        ok: true,
        desconectado: Boolean(data),
        mensaje: 'Proveedor desconectado.',
      })
    }

    if (body?.accion === 'predeterminar' || body?.accion === 'modelo') {
      const modelo = typeof body.modelo === 'string' ? body.modelo.trim() || null : null
      if (modelo && !/^[A-Za-z0-9._:/-]{1,120}$/.test(modelo)) return json({ error: 'Modelo no válido.' }, 400)
      const { data, error } = await admin.rpc('eline_ai_editar_configuracion', {
        p_user_id: user.id, p_proveedor: body.proveedor, p_accion: body.accion, p_modelo: modelo,
      })
      if (error) return json({ error: 'No fue posible actualizar la configuración.' }, 500)
      if (!data) return json({ error: 'Conecta primero este proveedor.' }, 409)
      return json({ ok: true, mensaje: body.accion === 'predeterminar' ? 'Proveedor predeterminado actualizado.' : 'Modelo actualizado.' })
    }

    const clave = typeof body?.clave === 'string' ? body.clave.trim() : ''
    if (clave.length < 10) {
      return json({ error: 'Introduce una clave API válida.' }, 400)
    }

    const validacion = await probarClave(body.proveedor, clave)
    if (!validacion.ok) {
      return json({ error: validacion.mensaje }, validacion.status)
    }

    if (body?.accion !== 'guardar') {
      return json({
        ok: true,
        mensaje: 'Conexión validada correctamente. La clave no fue guardada.',
      })
    }

    const modelo = typeof body?.modelo === 'string' ? body.modelo.trim() || null : null
    const predeterminado = typeof body?.predeterminado === 'boolean' ? body.predeterminado : true

    const { data, error } = await admin.rpc('eline_ai_guardar_clave', {
      p_user_id: user.id,
      p_proveedor: body.proveedor,
      p_clave: clave,
      p_modelo: modelo,
      p_predeterminado: predeterminado,
    })

    if (error) {
      return json({ error: 'No fue posible guardar la conexión de IA.' }, 500)
    }

    return json({
      ok: true,
      configuracion: Array.isArray(data) ? data[0] ?? null : data,
      mensaje: 'Proveedor conectado de forma segura.',
    })
  } catch {
    return json({ error: 'No fue posible procesar la configuración de IA.' }, 500)
  }
})
