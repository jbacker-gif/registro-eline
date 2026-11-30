import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

type ProveedorIA = 'openai' | 'gemini' | 'anthropic'
type AccionConfiguracion = 'probar' | 'guardar' | 'predeterminar' | 'modelo'

const PROVEEDORES: ProveedorIA[] = ['openai', 'gemini', 'anthropic']

function clienteUsuario(token: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !anonKey) {
    throw new Error('Supabase no está configurado en el servidor.')
  }

  return createClient(url, anonKey, {
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  })
}

async function llamarConfiguracionSegura(
  token: string,
  method: 'POST' | 'DELETE',
  body: Record<string, unknown>
) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !anonKey) {
    throw new Error('Supabase no está configurado en el servidor.')
  }

  return fetch(`${url}/functions/v1/eline-ai-config`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: anonKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    cache: 'no-store',
  })
}

function obtenerToken(request: NextRequest) {
  const authorization = request.headers.get('authorization') || ''
  if (!authorization.toLowerCase().startsWith('bearer ')) return null
  return authorization.slice(7).trim() || null
}

async function autenticar(request: NextRequest) {
  const token = obtenerToken(request)
  if (!token) {
    return { error: NextResponse.json({ error: 'Sesión requerida.' }, { status: 401 }) }
  }

  const supabase = clienteUsuario(token)
  const { data, error } = await supabase.auth.getUser(token)

  if (error || !data.user) {
    return { error: NextResponse.json({ error: 'Sesión inválida o vencida.' }, { status: 401 }) }
  }

  return { supabase, user: data.user }
}

function esProveedorIA(valor: unknown): valor is ProveedorIA {
  return typeof valor === 'string' && PROVEEDORES.includes(valor as ProveedorIA)
}

async function probarClave(proveedor: ProveedorIA, clave: string) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 10000)

  try {
    let response: Response

    if (proveedor === 'openai') {
      response = await fetch('https://api.openai.com/v1/models', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${clave}`,
        },
        signal: controller.signal,
        cache: 'no-store',
      })
    } else if (proveedor === 'gemini') {
      response = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', {
        method: 'GET',
        headers: {
          'x-goog-api-key': clave,
        },
        signal: controller.signal,
        cache: 'no-store',
      })
    } else {
      response = await fetch('https://api.anthropic.com/v1/models?limit=1', {
        method: 'GET',
        headers: {
          'x-api-key': clave,
          'anthropic-version': '2023-06-01',
        },
        signal: controller.signal,
        cache: 'no-store',
      })
    }

    if (response.ok) {
      return { ok: true as const }
    }

    if (response.status === 401 || response.status === 403) {
      return {
        ok: false as const,
        status: 400,
        mensaje: 'La clave API fue rechazada por el proveedor.',
      }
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
      return {
        ok: false as const,
        status: 504,
        mensaje: 'El proveedor tardó demasiado en responder.',
      }
    }

    return {
      ok: false as const,
      status: 502,
      mensaje: 'No fue posible conectar con el proveedor de IA.',
    }
  } finally {
    clearTimeout(timeout)
  }
}

export async function GET(request: NextRequest) {
  try {
    const auth = await autenticar(request)
    if ('error' in auth) return auth.error

    const { data, error } = await auth.supabase
      .from('ia_configuraciones')
      .select('proveedor, modelo, activo, predeterminado, actualizado_en')
      .eq('user_id', auth.user.id)
      .order('proveedor')

    if (error) {
      return NextResponse.json({ error: 'No fue posible cargar la configuración de IA.' }, { status: 500 })
    }

    return NextResponse.json({ configuraciones: data || [] })
  } catch {
    return NextResponse.json({ error: 'No fue posible cargar la configuración de IA.' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await autenticar(request)
    if ('error' in auth) return auth.error

    const body = await request.json().catch(() => null) as {
      accion?: AccionConfiguracion
      proveedor?: unknown
      clave?: unknown
      modelo?: unknown
      predeterminado?: unknown
    } | null

    const accion = body?.accion === 'guardar' ? 'guardar' : 'probar'
    if (!esProveedorIA(body?.proveedor)) {
      return NextResponse.json({ error: 'Proveedor de IA no válido.' }, { status: 400 })
    }

    if (body?.accion === 'predeterminar' || body?.accion === 'modelo') {
      const token = obtenerToken(request)
      if (!token) return NextResponse.json({ error: 'Sesión requerida.' }, { status: 401 })
      const modelo = typeof body.modelo === 'string' ? body.modelo.trim() || null : null
      if (modelo && !/^[A-Za-z0-9._:/-]{1,120}$/.test(modelo)) return NextResponse.json({ error: 'Modelo no válido.' }, { status: 400 })
      const respuesta = await llamarConfiguracionSegura(token, 'POST', { accion: body.accion, proveedor: body.proveedor, modelo })
      const resultado = await respuesta.json().catch(() => null)
      return NextResponse.json(resultado || { error: 'No fue posible actualizar la configuración.' }, { status: respuesta.status })
    }

    const clave = typeof body?.clave === 'string' ? body.clave.trim() : ''
    if (clave.length < 10) {
      return NextResponse.json({ error: 'Introduce una clave API válida.' }, { status: 400 })
    }

    const validacion = await probarClave(body.proveedor, clave)
    if (!validacion.ok) {
      return NextResponse.json({ error: validacion.mensaje }, { status: validacion.status })
    }

    if (accion === 'probar') {
      return NextResponse.json({
        ok: true,
        mensaje: 'Conexión validada correctamente. La clave no fue guardada.',
      })
    }

    const token = obtenerToken(request)
    if (!token) {
      return NextResponse.json({ error: 'Sesión requerida.' }, { status: 401 })
    }

    const modelo = typeof body?.modelo === 'string' ? body.modelo.trim() || null : null
    const predeterminado = typeof body?.predeterminado === 'boolean' ? body.predeterminado : true

    const respuestaSegura = await llamarConfiguracionSegura(token, 'POST', {
      accion: 'guardar',
      proveedor: body.proveedor,
      clave,
      modelo,
      predeterminado,
    })

    const resultado = await respuestaSegura.json().catch(() => null)

    if (!respuestaSegura.ok) {
      return NextResponse.json(
        { error: resultado?.error || 'No fue posible guardar la conexión de IA.' },
        { status: respuestaSegura.status }
      )
    }

    return NextResponse.json(resultado)
  } catch {
    return NextResponse.json({ error: 'No fue posible procesar la configuración de IA.' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await autenticar(request)
    if ('error' in auth) return auth.error

    const body = await request.json().catch(() => null) as { proveedor?: unknown } | null
    if (!esProveedorIA(body?.proveedor)) {
      return NextResponse.json({ error: 'Proveedor de IA no válido.' }, { status: 400 })
    }

    const token = obtenerToken(request)
    if (!token) {
      return NextResponse.json({ error: 'Sesión requerida.' }, { status: 401 })
    }

    const respuestaSegura = await llamarConfiguracionSegura(token, 'DELETE', {
      proveedor: body.proveedor,
    })

    const resultado = await respuestaSegura.json().catch(() => null)

    if (!respuestaSegura.ok) {
      return NextResponse.json(
        { error: resultado?.error || 'No fue posible desconectar el proveedor.' },
        { status: respuestaSegura.status }
      )
    }

    return NextResponse.json(resultado)
  } catch {
    return NextResponse.json({ error: 'No fue posible desconectar el proveedor.' }, { status: 500 })
  }
}
