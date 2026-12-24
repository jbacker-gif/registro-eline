'use client'

import Link from 'next/link'

type Periodo = 'P1' | 'P2' | 'P3' | 'P4'
type Props = {
  alumnos: { id: string }[]
  userId: string | null
  seccionInicial?: string
  periodoInicial?: Periodo
  periodoFijo?: Periodo
  deshabilitado?: boolean
  onBusy?: (v: boolean) => void
  onDone?: () => void
  onReview?: (id: string, periodo: Periodo) => void
  onContextChange?: (ctx: { seccionId: string; grado: string; identificador: string; periodo: Periodo }) => void
}

export default function GeneracionMasivaIA(_props: Props) {
  return <section className="mt-4 rounded-xl border border-teal-100 bg-teal-50 p-4 text-sm text-teal-950">
    <h2 className="font-bold">Sugerencias de ELINE-IA · Simulación</h2>
    <p className="mt-1">La generación por lotes está en pausa. Selecciona un estudiante para probar una plantilla individual o escribir una observación.</p>
    <Link href="/dashboard/configuracion-ia" className="mt-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-4">Preferencias y créditos de prueba</Link>
  </section>
}
