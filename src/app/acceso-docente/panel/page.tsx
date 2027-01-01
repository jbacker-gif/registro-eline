import type { Metadata } from 'next'
import FormularioAcceso from '../formulario'

export const metadata: Metadata = {
  title: 'Acceso docente | ELINE',
  robots: { index: false, follow: false },
}

export default function PanelAccesoDocente() {
  return <main className="mx-auto bg-white"><FormularioAcceso flotante /></main>
}
