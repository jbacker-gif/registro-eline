import type { Metadata } from 'next'
import Image from 'next/image'
import FormularioAcceso from './formulario'

export const metadata: Metadata = {
  title: 'Acceso docente | ELINE',
  robots: { index: false, follow: false },
}

export default function AccesoDocente() {
  return (
    <div className="min-h-dvh bg-[#f1f6ff] text-[#0b2346]">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex min-h-16 max-w-screen-xl items-center justify-between gap-4 px-4 sm:px-8">
          <a href="/" aria-label="Inicio de ADSP">
            <Image src="/adsp-revision/assets/logo-adsp-header.webp" width={132} height={58} alt="AD Soluciones Profesionales" className="h-11 w-auto" />
          </a>
          <a href="/" className="rounded-lg px-2 py-2 text-sm font-semibold text-blue-800 hover:underline">Volver a ADSP</a>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-lg flex-col px-4 py-8 sm:px-6 sm:py-16">
        <FormularioAcceso />
      </main>
    </div>
  )
}
