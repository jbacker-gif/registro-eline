'use client'

import { useRef, useState, type ReactNode } from 'react'
import { descargarMatriz } from '../../lib/matriz-excel'

type Modelo = Parameters<typeof descargarMatriz>[0]

export default function DescargarMatriz({ modelo, nombre, className, disabled, children }: {
  modelo: Modelo | (() => Promise<Modelo>); nombre: string; className: string; disabled?: boolean; children: ReactNode
}) {
  const activo = useRef(false)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState('')
  return <>
    <button type="button" disabled={disabled || cargando} className={className + ' disabled:opacity-50'}
      onClick={async () => {
        if (activo.current) return
        activo.current = true; setCargando(true); setError('')
        try { await descargarMatriz(typeof modelo === "function" ? await modelo() : modelo, nombre) }
        catch { setError('No se pudo descargar el Excel. Intenta de nuevo.') }
        finally { activo.current = false; setCargando(false) }
      }}>{cargando ? 'Preparando Excel…' : children}</button>
    {error && <p className="text-sm text-rose-800" role="alert">{error}</p>}
  </>
}
