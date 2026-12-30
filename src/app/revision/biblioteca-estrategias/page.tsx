import { notFound } from 'next/navigation'
import BibliotecaEjemplo from './biblioteca-cliente'
export const metadata={title:'ELINE-IA · Biblioteca pedagógica en revisión',robots:{index:false,follow:false}}
export default function RevisionBiblioteca(){
  if(process.env.VERCEL_ENV==='production')notFound()
  return <BibliotecaEjemplo/>
}
