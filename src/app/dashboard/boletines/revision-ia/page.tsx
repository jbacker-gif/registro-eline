'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

// Enlaces guardados antes de unificar la revisión del período.
export default function RevisionAnterior() {
  const router = useRouter()
  useEffect(() => {
    const antes = new URLSearchParams(window.location.search)
    const destino = new URLSearchParams({ revisar: '1' })
    const seccion = antes.get('seccion_id')
    const periodo = antes.get('periodo')
    if (seccion) destino.set('seccion_id',seccion)
    if (periodo && /^P[1-4]$/.test(periodo)) destino.set('periodo',periodo)
    else if (antes.get('modo_boletin') === 'anual') destino.set('periodo','P4')
    router.replace('/dashboard/boletines?' + destino.toString())
  }, [router])
  return <p role="status" className="p-6">Abriendo la revisión en Boletines…</p>
}
