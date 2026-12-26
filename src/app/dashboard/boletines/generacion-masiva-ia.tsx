'use client'

import { useRef, useState, type Dispatch, type SetStateAction } from 'react'
import Link from 'next/link'
import { generarSugerenciaSimuladaIA, simularRecargaIA } from '../../../lib/eline-ia-simulacion'
import { separarLoteObservaciones } from '../../../lib/revision-boletines'
import type { PeriodoBoletin } from '../../../lib/modos-boletin'

type Alumno = { id: string; nombre: string; notasCompletas: boolean }
type Props = {
  alumnos: Alumno[]
  demo: boolean
  guardados: Set<string>
  plantillas: Record<string, string>
  setPlantillas: Dispatch<SetStateAction<Record<string, string>>>
  userId: string | null
  periodo: PeriodoBoletin
  preferencias: { activa: boolean; saldo: number } | null
  deshabilitado: boolean
  consultarElegibilidad: (ids: string[]) => Promise<{ existentes: string[]; incompletos: string[] }>
  onBusy: (v: boolean) => void
  onReview: (id: string, texto: string) => void
}

export default function GeneracionMasivaIA({ alumnos, demo, guardados, plantillas, setPlantillas, userId, periodo, preferencias, deshabilitado, consultarElegibilidad, onBusy, onReview }: Props) {
  const [seleccion, setSeleccion] = useState<string[]>([])
  const [omitidos, setOmitidos] = useState<string[]>([])
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState('')
  const enCurso = useRef(false)
  const conNotasPendientes = alumnos.filter(a => !a.notasCompletas)
  const elegibles = alumnos.filter(a => a.notasCompletas && !guardados.has(a.id) && !Object.hasOwn(plantillas, a.id) && !omitidos.includes(a.id))
  const ids = elegibles.filter(a => seleccion.includes(a.id)).map(a => a.id)
  const bloqueado = deshabilitado || ocupado
  const saldo = preferencias?.saldo ?? 0
  const sinSaldo = ids.length > saldo

  async function generar() {
    if (bloqueado || enCurso.current || !userId || !preferencias?.activa || !ids.length || sinSaldo) return
    enCurso.current = true
    setOcupado(true)
    onBusy(true)
    setAviso('')
    try {
      const estado = await consultarElegibilidad(ids)
      const { nuevos, guardados: existentes, incompletos } = separarLoteObservaciones(ids, estado.existentes, estado.incompletos)
      if (nuevos.length && (existentes.length || incompletos.length) &&
          !window.confirm(`La lista cambió: ${existentes.length} con texto guardado y ${incompletos.length} con calificaciones pendientes. ¿Continuar solo con ${nuevos.length} plantillas nuevas?`)) return
      if (nuevos.length) {
        const plantilla = generarSugerenciaSimuladaIA(userId, nuevos.length)
        setPlantillas(prev => ({ ...prev, ...Object.fromEntries(nuevos.map(id => [id, plantilla])) }))
      }
      setOmitidos(prev => [...new Set([...prev, ...existentes])])
      setSeleccion([])
      setAviso(`Plantillas de prueba: ${nuevos.length}. Observaciones existentes respetadas: ${existentes.length}. Omitidos por calificaciones pendientes: ${incompletos.length}. No se guardó ni aprobó ningún texto.`)
    } catch (error) {
      setAviso(error instanceof Error ? error.message : 'No se pudo simular el lote.')
    } finally {
      enCurso.current = false
      setOcupado(false)
      onBusy(false)
    }
  }

  return <section className="mt-4 rounded-xl border border-teal-100 bg-teal-50 p-4 text-sm text-teal-950" aria-labelledby="lote-ia-titulo">
    <h2 id="lote-ia-titulo" className="font-bold">Observaciones por lote · {periodo}</h2>
    <p className="mt-1">Simulación: crea plantillas genéricas sin analizar notas ni usar IA real. Revísalas una por una antes de guardar. Se pierden al salir de este período o módulo.</p>
    {!demo && <Link href="/dashboard/configuracion-ia" className="mt-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-4">Preferencias y créditos de prueba</Link>}
    {preferencias && <p className="font-semibold">Saldo de prueba: {saldo}.</p>}
    {demo && userId && preferencias?.activa && (sinSaldo || !saldo) && <button type="button" className="bn-link" disabled={bloqueado} onClick={() => {
      try { simularRecargaIA(userId) }
      catch { setAviso('No se pudo actualizar el saldo de prueba.') }
    }}>Simular recarga de prueba</button>}
    {preferencias?.activa === false && <p>ELINE-IA está desactivada. Puedes escribir observaciones manualmente.</p>}
    <details className="mt-2 rounded-lg border border-teal-200 bg-white px-3">
      <summary className="min-h-11 cursor-pointer py-3 font-semibold">Elegir estudiantes del lote</summary>
      <div className="pb-3">
        {guardados.size > 0 && <details className="mb-3 text-sm">
          <summary className="cursor-pointer py-2">Se omiten {guardados.size} con texto guardado</summary>
          <ul className="max-h-40 overflow-auto">{alumnos.filter(a => guardados.has(a.id)).map(a => <li key={a.id}>{a.nombre}</li>)}</ul>
        </details>}
        {conNotasPendientes.length > 0 && <details className="mb-3 text-sm">
          <summary className="cursor-pointer py-2">Se omiten {conNotasPendientes.length} con calificaciones pendientes en {periodo}</summary>
          <ul className="max-h-40 overflow-auto">{conNotasPendientes.map(a => <li key={a.id}>{a.nombre}</li>)}</ul>
        </details>}
        {elegibles.length > 0 ? <>
          <div className="mb-2 flex flex-wrap gap-2">
            <button type="button" disabled={bloqueado} className="min-h-11 rounded border border-teal-200 px-3 font-semibold" onClick={() => setSeleccion(elegibles.map(a => a.id))}>Seleccionar todos</button>
            <button type="button" disabled={bloqueado || !ids.length} className="min-h-11 rounded border border-teal-200 px-3 font-semibold disabled:opacity-50" onClick={() => setSeleccion([])}>Quitar selección</button>
          </div>
          <ul className="max-h-60 overflow-auto">
            {elegibles.map(a => <li key={a.id}><label className="flex min-h-11 items-center gap-2">
              <input type="checkbox" disabled={bloqueado} checked={seleccion.includes(a.id)} onChange={e => setSeleccion(prev => e.target.checked ? [...prev, a.id] : prev.filter(id => id !== a.id))} />
              {a.nombre}
            </label></li>)}
          </ul>
          <p className="my-2">Seleccionados: {ids.length}. Hasta {ids.length} créditos de prueba, uno por plantilla nueva.</p>
          {sinSaldo && <p className="mb-2 text-amber-900" role="status">Saldo insuficiente. Selecciona menos estudiantes o simula una recarga.</p>}
          <button type="button" className="report-action" disabled={bloqueado || !ids.length || !userId || !preferencias?.activa || sinSaldo} onClick={generar}>{ocupado ? 'Preparando lote…' : 'Simular observaciones por lote'}</button>
        </> : <p>No quedan estudiantes para esta simulación.</p>}
      </div>
    </details>
    {aviso && <p className="mt-3 font-semibold" role="status">{aviso}</p>}
    {Object.keys(plantillas).length > 0 && <ul className="mt-3 grid gap-2 sm:grid-cols-2">
      {alumnos.filter(a => a.notasCompletas && Object.hasOwn(plantillas, a.id)).map(a => <li key={a.id}>
        <button type="button" disabled={bloqueado} className="min-h-11 w-full rounded-lg border border-teal-200 bg-white px-3 text-left font-semibold" onClick={() => onReview(a.id, plantillas[a.id])}>Revisar plantilla · {a.nombre}</button>
      </li>)}
    </ul>}
  </section>
}
