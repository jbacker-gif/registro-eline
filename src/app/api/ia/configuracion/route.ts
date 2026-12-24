import { NextResponse } from 'next/server'

// La rama de revisión no lee ni modifica credenciales existentes ni invoca IA real.
export function GET() {
  return NextResponse.json(
    { error: 'ELINE-IA está en modo de simulación en esta versión.' },
    { status: 503, headers: { 'Cache-Control': 'no-store' } },
  )
}
export const POST = GET
export const DELETE = GET
