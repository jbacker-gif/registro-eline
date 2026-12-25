import { Suspense } from 'react'
import BoletinesConContexto from './cliente-docente'

export default function GeneradorBoletines() {
  return <Suspense fallback={<p className="p-6">Cargando boletines…</p>}>
    <BoletinesConContexto revision={process.env.VERCEL_ENV !== 'production'} />
  </Suspense>
}
