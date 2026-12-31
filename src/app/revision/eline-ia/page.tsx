import { notFound } from 'next/navigation'
import { revisionElineIA } from '../../../lib/revision-eline-ia'
import { ConfiguracionElineIA } from './configuracion'

export default function ElineIARevision() {
  if (!revisionElineIA) notFound()
  return <main className="min-h-dvh bg-[#f5f8f5]"><ConfiguracionElineIA independiente /></main>
}
