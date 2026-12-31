import { notFound } from 'next/navigation'
import { revisionElineIA } from '../../../lib/revision-eline-ia'
import { ConfiguracionElineIA } from '../../revision/eline-ia/configuracion'

export default function AsistenteIA() {
  if (!revisionElineIA) notFound()
  return <ConfiguracionElineIA />
}
