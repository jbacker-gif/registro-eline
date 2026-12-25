import { notFound } from 'next/navigation'
import Ejemplo from './ejemplo-cliente'

export const metadata = { title: 'Boletines de Primaria · Revisión de ELINE', robots: { index: false, follow: false } }

export default function RevisionBoletines() {
  if (process.env.VERCEL_ENV === 'production') notFound()
  return <Ejemplo />
}
