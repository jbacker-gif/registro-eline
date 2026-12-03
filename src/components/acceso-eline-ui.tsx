'use client'

import { useId, useState } from 'react'

export const campoAcceso = 'min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 disabled:opacity-60'
export const labelAcceso = 'mb-1.5 block text-sm font-semibold text-slate-800'
export const accionAcceso = 'inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2 text-center text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-60'
export const principalAcceso = accionAcceso + ' bg-blue-700 text-white hover:bg-blue-800'
export const secundarioAcceso = accionAcceso + ' border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'

export function AvisoAcceso({ texto, tipo }: { texto: string; tipo: string }) {
  return <p role="status" aria-live="polite" className={texto ? 'rounded-lg border p-3 text-sm ' + (
    tipo === 'error' ? 'border-red-200 bg-red-50 text-red-800' :
    tipo === 'exito' ? 'border-emerald-200 bg-emerald-50 text-emerald-900' :
    'border-blue-200 bg-blue-50 text-blue-900'
  ) : 'sr-only'}>{texto}</p>
}

export function CampoContrasena({ label, value, onChange, autoComplete, minLength, disabled, id: campoId }: {
  label: string; value: string; onChange: (value: string) => void
  autoComplete: 'current-password' | 'new-password'; minLength?: number; disabled?: boolean; id?: string
}) {
  const generado = useId()
  const id = campoId ?? generado
  const [visible, setVisible] = useState(false)
  return <div className="min-w-0">
    <label htmlFor={id} className={labelAcceso}>{label}</label>
    <div className="flex min-w-0 gap-2">
      <input id={id} type={visible ? 'text' : 'password'} value={value} onChange={e => onChange(e.target.value)}
        className={campoAcceso} autoComplete={autoComplete} autoCapitalize="none" spellCheck={false}
        disabled={disabled} minLength={minLength} required />
      <button type="button" aria-controls={id} aria-label={(visible ? 'Ocultar: ' : 'Mostrar: ') + label}
        onClick={() => setVisible(v => !v)} className={secundarioAcceso + ' shrink-0 px-3'}>{visible ? 'Ocultar' : 'Mostrar'}</button>
    </div>
  </div>
}
