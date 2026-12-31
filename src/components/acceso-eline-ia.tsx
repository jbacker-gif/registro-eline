import Link from 'next/link'
import { revisionElineIA } from '../lib/revision-eline-ia'

export function AccesoElineIA() {
  if (!revisionElineIA) return null
  return <Link href="/dashboard/configuracion-ia"
    className="flex min-w-0 items-center gap-3 rounded-2xl border border-teal-200 bg-white p-4 shadow-sm transition hover:border-teal-600 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700">
    <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-800">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-6"><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8ZM18 16v5m-2.5-2.5h5M5 3v4M3 5h4"/></svg>
    </span>
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-bold text-teal-950">Asistente IA <span className="ml-1 inline-block rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-semibold text-teal-900">Revisión</span></span>
      <span className="mt-1 block text-xs text-slate-600">Configura y ensaya el apoyo para las observaciones.</span>
    </span>
    <span aria-hidden="true" className="shrink-0 text-xl text-teal-700">›</span>
  </Link>
}
