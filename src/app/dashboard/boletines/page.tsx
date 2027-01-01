import Link from "next/link"
import { Suspense } from 'react'
import BoletinesConContexto from './cliente-docente'

export default function GeneradorBoletines() {
  return <Suspense fallback={<p className="p-6">Cargando boletines…</p>}>
    <Link className="mx-4 inline-flex min-h-11 items-center font-bold text-emerald-800 print:hidden" href="/dashboard/equipo">Lista compartida · Revisar entregas →</Link>
    <BoletinesConContexto revision={false} />
  </Suspense>
}
