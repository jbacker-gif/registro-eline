import { notFound } from 'next/navigation'
import { revisionElineIA } from '../../../lib/revision-eline-ia'
import Ensayo from './ensayo'
export const metadata = {title:'Boletines · Ensayo ELINE-IA',robots:{index:false,follow:false}}
export default function Revision(){
  if(!revisionElineIA)notFound()
  return <Ensayo />
}
