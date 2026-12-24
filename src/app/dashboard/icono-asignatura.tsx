import { normalizarAsignatura } from '../../lib/asignaturas-notas'

// La identidad visual depende de la asignatura, no de su posición en la lista.
const iconosMaterias = new Map<string, { color: string; trazo: string }>([
  ['lengua_espanola', { color: 'bg-blue-100 text-blue-800', trazo: 'M12 6v15m0-15C9 4 5 4 3 5v13c3-1 6-1 9 2 3-3 6-3 9-2V5c-2-1-6-1-9 1Z' }],
  ['matematica', { color: 'bg-violet-100 text-violet-800', trazo: 'M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm2 4h8m-8 4h.1m3.9 0h.1m3.9 0h.1M8 14h.1m3.9 0h.1m3.9 0h.1M8 17h.1m3.9 0h.1m3.9 0h.1' }],
  ['ciencias_sociales', { color: 'bg-amber-100 text-amber-800', trazo: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM4 9h4l3 3v3l2 2v4m7-14-4 2-1 3 2 2h3' }],
  ['ciencias_de_la_naturaleza', { color: 'bg-emerald-100 text-emerald-800', trazo: 'M20 4c1 4 1 10-3 13a7 7 0 0 1-10-1c-2-3-1-7 3-9 3-1 7 0 10-3ZM3 21c2-4 5-7 10-9' }],
  ['ingles', { color: 'bg-pink-100 text-pink-800', trazo: 'M3 5h12M9 3v2M5 8c1.5 3 4 5 7 6m1-9c-.5 4-4 8-9 10m9 6 4.5-10 4.5 10m-7.5-3h6' }],
  ['educacion_fisica', { color: 'bg-cyan-100 text-cyan-800', trazo: 'm9 15 6-6M4 14l6 6m4-16 6 6M3 17l4 4m10-18 4 4M4 14l-1 3m7 3-3 1m7-17 3-1m3 7 1-3' }],
  ['educacion_artistica', { color: 'bg-orange-100 text-orange-800', trazo: 'M12 3a9 9 0 0 0 0 18h.5a1.5 1.5 0 0 0 .8-2.8 1.5 1.5 0 0 1 .8-2.7H17a4 4 0 0 0 4-4C21 6.8 17 3 12 3ZM7 11h.1M9.5 7.5h.1m4.8-.2h.1m3 3h.1' }],
  ['formacion_integral_humana_y_religiosa', { color: 'bg-indigo-100 text-indigo-800', trazo: 'M17 16l3-3a5 5 0 0 0-7-7l-5 5 1 1a2 2 0 0 0 3 0l2-2 4 4a2 2 0 0 1 0 2l-4 4a2 2 0 0 1-3 0l-7-7a5 5 0 0 1 7-7l1 1m0 9 3 3m-1-5 3 3' }],
])

export function IconoAsignatura({ nombre }: { nombre: string }) {
  const clave = normalizarAsignatura(nombre)
  const icono = iconosMaterias.get(clave === 'frances' ? 'ingles' : clave) ?? {
    color: 'bg-slate-100 text-slate-700',
    trazo: 'M12 6v15m0-15C9 4 5 4 3 5v13c3-1 6-1 9 2 3-3 6-3 9-2V5c-2-1-6-1-9 1Z',
  }
  return <span aria-hidden="true" className={'flex size-9 shrink-0 items-center justify-center rounded-xl ' + icono.color}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" className="size-5">
      <path d={icono.trazo} />
    </svg>
  </span>
}

