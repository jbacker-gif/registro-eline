import { notFound } from 'next/navigation'
import { revisionElineIA } from '../../../lib/revision-eline-ia'
import { ConfiguracionElineIA } from './configuracion'

export default function ElineIARevision() {
  if (!revisionElineIA) notFound()
  return <ConfiguracionElineIA />
}
