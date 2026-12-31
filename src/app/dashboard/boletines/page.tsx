import { redirect } from 'next/navigation'
import { revisionElineIA } from '../../../lib/revision-eline-ia'
import { Suspense } from 'react'
import BoletinesConContexto from './cliente-docente'

export default function GeneradorBoletines() {
  if (revisionElineIA) redirect('/revision/boletines')
  return <Suspense fallback={<p className="p-6">Cargando boletines…</p>}>
    <BoletinesConContexto revision={false} />
  </Suspense>
}
