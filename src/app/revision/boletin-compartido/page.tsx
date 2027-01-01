import { notFound } from 'next/navigation'
import Ensayo from './ensayo'
import './equipo.css'

export const metadata = { title: 'ELINE · Boletín compartido', robots:{index:false,follow:false} }
export default function Page() {
  if (process.env.VERCEL_ENV === 'production') notFound()
  return <Ensayo />
}
