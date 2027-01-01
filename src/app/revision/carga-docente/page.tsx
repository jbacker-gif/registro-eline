import { notFound } from 'next/navigation'
import Prueba from './prueba'
import './carga.css'

export const metadata = { title: 'Mi carga docente | ELINE', robots: { index:false,follow:false } }
export default function Page(){
  if(process.env.VERCEL_ENV==='production') notFound()
  return <Prueba />
}
