import { NextRequest, NextResponse } from 'next/server'

function obtenerToken(request: NextRequest) {
  const authorization = request.headers.get('authorization') || ''
  if (!authorization.toLowerCase().startsWith('bearer ')) return null
  return authorization.slice(7).trim() || null
}

export async function POST(request: NextRequest) {
  try {
    const token = obtenerToken(request)
    if (!token) {
      return NextResponse.json({ error: 'Sesión requerida.' }, { status: 401 })
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    if (!url || !anonKey) {
      return NextResponse.json({ error: 'Supabase no está configurado en el servidor.' }, { status: 500 })
    }

    const body = await request.json().catch(() => null)

    const respuesta = await fetch(`${url}/functions/v1/eline-ai-boletin`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      cache: 'no-store',
    })

    const resultado = await respuesta.json().catch(() => null)
    if (!respuesta.ok) {
      return NextResponse.json(
        { error: resultado?.error || 'No fue posible generar la observación.', codigo: resultado?.codigo || null, diagnostico: resultado?.diagnostico || null },
        { status: respuesta.status }
      )
    }

    return NextResponse.json(resultado)
  } catch {
    return NextResponse.json({ error: 'No fue posible generar la observación.' }, { status: 500 })
  }
}
