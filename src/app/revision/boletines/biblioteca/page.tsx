import { notFound } from 'next/navigation'
import Ensayo from './cliente'
export const metadata={title:'ELINE · Boletines de 5.º A',robots:{index:false,follow:false}}
export default function BoletinesBiblioteca(){
  if(process.env.VERCEL_ENV==='production')notFound()
  return <Ensayo/>
}
