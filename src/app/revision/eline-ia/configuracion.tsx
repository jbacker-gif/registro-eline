'use client'

import Link from 'next/link'
import { useSyncExternalStore, useState } from 'react'
import { consultarIA, guardarPreferenciasIA, suscribirIA } from '../../../lib/eline-ia-simulacion'
import type { PreferenciasIA } from '../../../lib/eline-ia-simulacion'

const usuario = 'ensayo-eline-gpt5'
const estadoServidor = 'pendiente'
const leerPreferencias = () => {
  try { return JSON.stringify(consultarIA(usuario).preferencias) }
  catch { return 'sin-almacenamiento' }
}

const tarjeta = 'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6'
const enlace = 'inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2.5 text-center text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700'

export function ConfiguracionElineIA() {
  const estado = useSyncExternalStore(suscribirIA, leerPreferencias, () => estadoServidor)
  const [mensaje, setMensaje] = useState('')
  const preferencias: PreferenciasIA | null =
    estado === estadoServidor || estado === 'sin-almacenamiento' ? null : JSON.parse(estado)
  const cambiarIA = () => {
    if (!preferencias) return
    try {
      guardarPreferenciasIA(usuario, { ...preferencias, activa: !preferencias.activa })
      setMensaje('Preferencia guardada en este navegador.')
    } catch {
      setMensaje('No se pudo guardar la preferencia. Comprueba el almacenamiento de tu navegador.')
    }
  }

  return <main className="min-h-dvh bg-slate-50 p-4 text-slate-900 sm:p-7">
    <div className="mx-auto max-w-4xl space-y-5">
      <nav aria-label="Navegación de revisión" className="flex flex-wrap items-center justify-between gap-2">
        <Link prefetch={false} className={enlace + ' border border-slate-300 bg-white text-slate-800'} href="/dashboard">← Panel docente</Link>
        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">Ensayo · Datos ficticios</span>
      </nav>
      <header className="rounded-2xl bg-teal-950 p-5 text-white sm:p-7">
        <p className="text-xs font-semibold uppercase tracking-widest text-teal-200">Asistente pedagógico</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">ELINE-IA</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-teal-50 sm:text-base">Prepara observaciones y estrategias para acompañar el aprendizaje. El docente conserva la revisión y aprobación final.</p>
      </header>
      <section className={tarjeta} aria-labelledby="ajustes-ia">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h2 id="ajustes-ia" className="text-lg font-bold">Sugerencias de ELINE-IA</h2>
            <p id="descripcion-ia" className="mt-1 text-sm text-slate-600">Activa o desactiva las sugerencias en el ensayo de boletines.</p>
          </div>
          <button type="button" role="switch" aria-label="Sugerencias de ELINE-IA" aria-checked={preferencias?.activa ?? false}
            aria-describedby="descripcion-ia" disabled={!preferencias} onClick={cambiarIA}
            className={enlace + ' gap-2 border ' + (preferencias?.activa ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-300 bg-slate-100 text-slate-700') + ' disabled:opacity-60'}>
            <span aria-hidden="true" className={'flex h-5 w-9 rounded-full p-0.5 '+(preferencias?.activa?'justify-end bg-teal-100':'justify-start bg-slate-300')}>
              <span className={'h-4 w-4 rounded-full '+(preferencias?.activa?'bg-teal-800':'bg-slate-700')}/>
            </span>
            {preferencias ? (preferencias.activa ? 'Activada' : 'Desactivada') : 'No disponible'}
          </button>
        </div>
        <p className="mt-3 text-sm text-slate-600" aria-live="polite">{mensaje || (estado === 'sin-almacenamiento' ? 'No se pudo acceder al almacenamiento local.' : 'La preferencia solo se aplica en este navegador de revisión.')}</p>
      </section>
      <div className="grid gap-3 md:grid-cols-2">
        <section className={tarjeta}>
          <h2 className="font-bold text-teal-950">Cómo funciona</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-slate-700">
            <li>ELINE determina fortalezas y necesidades con sus reglas académicas.</li>
            <li>El asistente propone estrategias pedagógicas y prioriza la biblioteca de estrategias validadas.</li>
            <li>El docente revisa, corrige si es necesario y aprueba el borrador.</li>
          </ol>
        </section>
        <section className={tarjeta}>
          <h2 className="font-bold text-teal-950">Uso y privacidad</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-700">Usa solo los 45 ejemplos de 5.º A. Los borradores se guardan en este navegador. El ensayo reutiliza estrategias de la biblioteca sin consumir tokens adicionales.</p>
        </section>
      </div>
      <section className={tarjeta}>
        <h2 className="font-bold text-teal-950">Ensayo de boletines</h2>
        <p className="mt-2 text-sm text-slate-600">En P2, pulsa «Continuar con 45 elegibles» y selecciona a quienes necesiten observaciones.</p>
        <Link href="/revision/boletines" className={enlace + ' mt-4 w-full bg-teal-700 text-white hover:bg-teal-800 sm:w-auto'}>Abrir ensayo de boletines →</Link>
      </section>
    </div>
  </main>
}
