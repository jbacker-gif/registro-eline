'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { dimensiones } from './evaluacion-academica'
import { simularRecargaIA } from '../../../lib/eline-ia-simulacion'
import { separarLoteObservaciones } from '../../../lib/revision-boletines'
import type { PeriodoBoletin } from '../../../lib/modos-boletin'

type Alumno = { id: string; nombre: string; notasCompletas: boolean }
type Props = {
  asistenteLocal?: boolean
  alumnos: Alumno[]
  demo: boolean
  biblioteca?: boolean
  guardados: Set<string>
  guardarBorradores: (ids: string[]) => Promise<{ guardadas: string[]; sinConfirmar: string[]; descontadas: number; biblioteca?: { reutilizadas:number; solicitadas:number; llamadas:number } }>
  userId: string | null
  periodo: PeriodoBoletin
  preferencias: { activa: boolean; saldo: number } | null
  deshabilitado: boolean
  consultarElegibilidad: (ids: string[]) => Promise<{ existentes: string[]; incompletos: string[] }>
  onBusy: (v: boolean) => void
  onResultado: (ids: string[], aviso: string) => void
}

export default function GeneracionMasivaIA({ asistenteLocal=false, alumnos, demo, biblioteca, guardados, guardarBorradores, userId, periodo, preferencias, deshabilitado, consultarElegibilidad, onBusy, onResultado }: Props) {
  const [seleccion, setSeleccion] = useState<string[]>([])
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState('')
  const enCurso = useRef(false)
  const conNotasPendientes = alumnos.filter(a => !a.notasCompletas)
  const elegibles = alumnos.filter(a => a.notasCompletas && !guardados.has(a.id))
  const ids = elegibles.filter(a => seleccion.includes(a.id)).map(a => a.id)
  const bloqueado = deshabilitado || ocupado
  const saldo = preferencias?.saldo ?? 0
  const sinSaldo = !asistenteLocal && !biblioteca && ids.length > saldo

  async function generar() {
    if (bloqueado || enCurso.current || !userId || !preferencias?.activa || !ids.length || sinSaldo) return
    if (asistenteLocal && !window.confirm('¿Generar y guardar ' + ids.length + ' borrador(es) de ' + periodo + ' en esta sección? Se conservarán los textos existentes.')) return
    enCurso.current = true
    setOcupado(true)
    onBusy(true)
    setAviso('')
    try {
      const estado = await consultarElegibilidad(ids)
      const { nuevos, guardados: existentes, incompletos } = separarLoteObservaciones(ids, estado.existentes, estado.incompletos)
      if (nuevos.length && (existentes.length || incompletos.length) &&
          !window.confirm(`La lista cambió: ${existentes.length} con texto guardado y ${incompletos.length} con calificaciones pendientes. ¿Continuar solo con ${nuevos.length} observaciones nuevas?`)) return
      const resultado = nuevos.length ? await guardarBorradores(nuevos) : { guardadas: [], sinConfirmar: [], descontadas: 0, biblioteca: undefined }
      setSeleccion(resultado.sinConfirmar)
      if(asistenteLocal){
        const resumen='Guardados: '+resultado.guardadas.length+'. Sin confirmar: '+resultado.sinConfirmar.length+'.'
        if(resultado.sinConfirmar.length){
          setAviso(resumen+' Los anteriores se conservan. Reanuda solo los pendientes o abre «Ver y aprobar observaciones».')
        }else onResultado(resultado.guardadas,resumen+' Revisa los borradores antes de aprobarlos.')
        return
      }
      onResultado(resultado.guardadas, 'Borradores guardados · ' + resultado.guardadas.length + '. ' +
        (resultado.biblioteca ? 'Biblioteca · ' + resultado.biblioteca.reutilizadas + '. Estrategias simuladas · ' +
          resultado.biblioteca.solicitadas + ' en ' + resultado.biblioteca.llamadas + ' llamadas simuladas. ' : '') +
        'Créditos de prueba descontados · ' + resultado.descontadas + '. ' +
        (resultado.sinConfirmar.length ? 'Sin guardado confirmado · ' + resultado.sinConfirmar.length + '. Los puedes comprobar antes de reintentar. ' : '') +
        (existentes.length ? 'Se conservaron ' + existentes.length + ' textos ya guardados. ' : '') +
        (incompletos.length ? 'Se omitieron ' + incompletos.length + ' por notas pendientes. ' : '') +
        'No se aprobó ningún texto.')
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
    <details className="my-2 text-sm">
      <summary className="cursor-pointer py-2 font-semibold">Cómo se elige la recomendación</summary>
      <p>ELINE utiliza una fortaleza y una prioridad de práctica como máximo. Si los resultados son favorables, propone consolidarlos. Solo compara notas ordinarias de la misma materia y competencia en períodos consecutivos.</p>
      <ul className="my-2 space-y-1">
        {Object.entries(dimensiones).map(([c, nombre]) => <li key={c}><strong>{c}</strong> · {nombre}</li>)}
      </ul>
      <p>Los códigos P1 a P4 indican períodos. Revisa cada borrador antes de aprobarlo.</p>
    </details>
    {asistenteLocal ? <p className="mt-1">Los borradores se guardarán en tu sección, sin aprobarlos. Si se interrumpe el proceso, actualiza la lista y continúa con los pendientes.</p> : <p className="mt-1">La simulación analiza las calificaciones en este navegador sin usar IA externa. Las sugerencias quedan como borradores para que puedas revisarlas, editarlas y aprobar las seleccionadas.</p>}
    {!demo && !bloqueado && <Link href="/dashboard/configuracion-ia" className="mt-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-4">Preferencias y tokens de prueba</Link>}
    {!asistenteLocal && preferencias && <p className="font-semibold">Saldo de prueba: {saldo}.</p>}
    {!asistenteLocal && demo && userId && preferencias?.activa && (sinSaldo || !saldo || (biblioteca && ids.length>saldo)) && <button type="button" className="bn-link" disabled={bloqueado} onClick={() => {
      try { simularRecargaIA(userId) }
      catch { setAviso('No se pudo actualizar el saldo de prueba.') }
    }}>Simular recarga de prueba</button>}
    {preferencias?.activa === false && <p>ELINE-IA está desactivada. Puedes escribir observaciones manualmente.</p>}
    {asistenteLocal && elegibles.length>0 && <div className="bn-acciones mt-3">
      <button type="button" className="bn-btn" disabled={bloqueado} onClick={()=>setSeleccion(elegibles.map(a=>a.id))}>Seleccionar {elegibles.length} pendientes</button>
      <button type="button" className="bn-btn bn-primary" disabled={bloqueado || !ids.length || !userId || !preferencias?.activa} onClick={generar}>
        {ocupado?'Preparando…':guardados.size?'Generar pendientes ('+ids.length+')':'Generar observaciones por lote'}
      </button>
    </div>}
    {asistenteLocal && aviso && <p role="status" className="bn-alerta">{aviso}</p>}
    <details open className="mt-2 rounded-lg border border-teal-200 bg-white px-3">
      <summary className="min-h-11 cursor-pointer py-3 font-semibold">Elegir estudiantes del lote ({elegibles.length} sin texto)</summary>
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
            {!asistenteLocal && <button type="button" disabled={bloqueado} className="min-h-11 rounded border border-teal-200 px-3 font-semibold" onClick={() => setSeleccion(elegibles.map(a => a.id))}>Seleccionar todos</button>}
            <button type="button" disabled={bloqueado || !ids.length} className="min-h-11 rounded border border-teal-200 px-3 font-semibold disabled:opacity-50" onClick={() => setSeleccion([])}>Quitar selección</button>
          </div>
          <ul className="max-h-60 overflow-auto">
            {elegibles.map(a => <li key={a.id}><label className="flex min-h-11 items-center gap-2">
              <input type="checkbox" disabled={bloqueado} checked={seleccion.includes(a.id)} onChange={e => setSeleccion(prev => e.target.checked ? [...prev, a.id] : prev.filter(id => id !== a.id))} />
              {a.nombre}
            </label></li>)}
          </ul>
          <p className="my-2">Seleccionados: {ids.length}. {asistenteLocal?'No se reemplazan textos anteriores.':biblioteca?'Solo se descuenta un crédito de prueba por cada borrador nuevo guardado que no se resuelva con la biblioteca.':'Hasta '+ids.length+' créditos de prueba, uno por borrador con guardado confirmado.'}</p>
          {sinSaldo && <p className="mb-2 text-amber-900" role="status">Saldo insuficiente. Selecciona menos estudiantes o simula una recarga.</p>}
          {!asistenteLocal && <button type="button" className="bn-btn bn-primary" disabled={bloqueado || !ids.length || !userId || !preferencias?.activa || sinSaldo} onClick={generar}>{ocupado ? 'Preparando lote…' : 'Simular observaciones por lote'}</button>}
        </> : <p>Todos los elegibles ya tienen un texto guardado. Puedes revisarlos sin volver a generar.</p>}
      </div>
    </details>
    {!asistenteLocal && aviso && <p className="mt-3 font-semibold" role="status">{aviso}</p>}
  </section>
}
