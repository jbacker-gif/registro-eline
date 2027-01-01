'use client'

import Link from 'next/link'
import { useEffect, useState, useSyncExternalStore } from 'react'
import {
  consultarIA, TOKENS_MES, TOKENS_RECARGA, fechaVencimientoIA, guardarPreferenciasIA,
  simularRecargaIA, suscribirIA, mostrarTokens, cuentaDocente, type PreferenciasIA,
} from '../../../lib/eline-ia-simulacion'
import { aplicarEstilo } from './estilo'

import { supabase } from '../../../lib/supabase'

export default function AsistenteIA() {
  const [id, cambiar] = useState<string | null>(null)
  useEffect(() => {
    let activo = true
    supabase.auth.getSession().then(({data}) => {
      if (activo) cambiar(data.session?.user.id ?? '')
    }).catch(() => { if (activo) cambiar('') })
    return () => { activo = false }
  }, [])
  if (!id) return <p role="status" className="p-5">{id === null ? 'Cargando preferencias…' : 'Inicia sesión para configurar el asistente.'}</p>
  return <ConfiguracionElineIA key={id} usuario={cuentaDocente(id)} />
}

const leer = (usuario: string) => {
  try { return JSON.stringify(consultarIA(usuario)) }
  catch { return 'error' }
}
const inicial = () => ''
type Estilo = Pick<PreferenciasIA, 'tono' | 'extension'>

const card = 'min-w-0 rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm sm:p-6'
const campo = 'mt-2 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-200'
const boton = 'inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:opacity-50'

function ConfiguracionElineIA({ usuario }: { usuario: string }) {
  const datos = useSyncExternalStore(suscribirIA, () => leer(usuario), inicial)
  const cuenta: ReturnType<typeof consultarIA> | null = !datos || datos === 'error' ? null : JSON.parse(datos)
  const [edicion, editar] = useState<Partial<Estilo>>({})
  const [estado, setEstado] = useState('')
  const [error, setError] = useState('')
  const [recarga, setRecarga] = useState(false)
  const forma: PreferenciasIA = { activa:false, tono:'cercano', extension:'breve', ...cuenta?.preferencias, ...edicion }
  const pendiente = forma.tono !== cuenta?.preferencias.tono || forma.extension !== cuenta?.preferencias.extension
  const cambiar = (cambio: Partial<Estilo>) => {
    editar({ ...edicion, ...cambio })
    setEstado('')
  }
  function guardar(interruptor = false) {
    setEstado('')
    try {
      const anterior = consultarIA(usuario).preferencias
      guardarPreferenciasIA(usuario, interruptor
        ? { ...anterior, activa: !anterior.activa }
        : { ...anterior, ...edicion })
      if (!interruptor) editar({})
      setEstado(interruptor ? (anterior.activa ? 'Sugerencias desactivadas.' : 'Sugerencias activadas.') : 'Preferencias guardadas.')
      setError('')
    } catch { setError('No se pudieron guardar las preferencias en este navegador.') }
  }
  const ejemplo = aplicarEstilo('Adriana muestra fortalezas en Educación Física. Se recomienda repasar lo trabajado en Educación Artística y explicarlo con sus propias palabras.', forma)
  const agregar = () => {
    try {
      simularRecargaIA(usuario)
      setRecarga(false)
      setError('')
    } catch { setError('No se pudo simular la recarga en este navegador.') }
  }

  return <div className="mx-auto w-full max-w-6xl space-y-5 p-4 text-slate-900 sm:p-6">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-3xl font-bold tracking-tight">Asistente IA</h1><p className="mt-1 text-sm text-slate-600">Configura las sugerencias de ELINE para tus boletines.</p></div>
      <span className="rounded-full bg-violet-100 px-3 py-1 text-sm font-semibold text-violet-800">Sugerencias locales</span>
    </header>
    {!datos && <p role="status" className="text-sm text-slate-600">Cargando preferencias de prueba…</p>}
    {datos === 'error' && <p role="alert">No se pudo acceder al almacenamiento de este navegador.</p>}
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-900">{error}</p>}

    {cuenta && <>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className={card} aria-labelledby="preferencias-ia">
          <h2 id="preferencias-ia" className="text-xl font-bold">Preferencias de escritura</h2>
          <button type="button" role="switch" aria-checked={forma.activa} onClick={() => guardar(true)}
            className="mt-4 flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 text-left font-medium">
            Activar sugerencias en boletines
            <span aria-hidden="true" className={'flex h-6 w-11 shrink-0 rounded-full p-0.5 ' + (forma.activa ? 'justify-end bg-teal-700' : 'justify-start bg-slate-500')}>
              <span className="h-5 w-5 rounded-full bg-white" />
            </span>
          </button>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold">Tono<select className={campo} value={forma.tono}
              onChange={e => cambiar({ tono: e.target.value as PreferenciasIA['tono'] })}>
              <option value="cercano">Cercano</option><option value="formal">Formal</option>
            </select></label>
            <label className="text-sm font-semibold">Extensión<select className={campo} value={forma.extension}
              onChange={e => cambiar({ extension: e.target.value as PreferenciasIA['extension'] })}>
              <option value="breve">Breve</option><option value="detallada">Detallada</option>
            </select></label>
          </div>
          <p className="mt-4 rounded-xl bg-teal-50 p-4 text-sm leading-relaxed text-teal-950">
            El interruptor también cambia en Boletines. El tono y la extensión se aplican a nuevos borradores al guardar. Las preferencias y el saldo de prueba se guardan en este navegador.
          </p>
          <button type="button" className={boton + ' mt-4 bg-teal-700 text-white hover:bg-teal-800'}
            onClick={() => guardar()}>Guardar preferencias</button>
          <p role="status" className="mt-2 text-sm text-teal-900">{pendiente ? 'Guarda el nuevo estilo antes de ir a Boletines.' : estado}</p>
        </section>
        <section className={card} aria-labelledby="ejemplo-ia">
          <h2 id="ejemplo-ia" className="text-xl font-bold">Ejemplo de observación</h2>
          <div className="mt-4 flex items-center gap-3">
            <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-full bg-violet-100 text-sm font-bold text-violet-800">AA</span>
            <div><p className="font-semibold">Adriana Abreu</p><p className="text-xs text-slate-600">Estudiante ficticia · N.º 01</p></div>
          </div>
          <p className="mt-4 rounded-xl bg-violet-50 p-4 leading-relaxed text-violet-950">
            {forma.activa ? ejemplo : 'Las sugerencias están desactivadas. Puedes escribir tus propias observaciones en Boletines.'}
          </p>
          <Link href="/dashboard/boletines" onClick={e => {
            if (pendiente && !window.confirm('¿Ir a Boletines sin guardar los cambios de estilo?')) e.preventDefault()
          }} className={boton + ' mt-2 px-0 text-teal-800 underline-offset-4 hover:underline'}>Revisar boletines →</Link>
        </section>
      </div>
      <section id="consumo-ia" className={card} aria-labelledby="saldo-ia">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h2 id="saldo-ia" className="text-xl font-bold">Tokens de ELINE-IA</h2>
          <p className="mt-1 text-sm text-slate-600">Plan de ejemplo: {mostrarTokens(TOKENS_MES)} tokens de prueba al mes para P1–P4.</p></div>
          <p className="rounded-xl bg-teal-50 px-4 py-2 text-sm font-semibold text-teal-900" aria-live="polite"><strong className="text-xl tabular-nums">{mostrarTokens(cuenta.saldo)}</strong> disponibles</p>
        </div>
        <p className="mt-3 text-sm text-slate-700">Los tokens mensuales no usados se conservan dos meses más. Se usan primero los que vencen antes.</p>
        <ul className="mt-2 space-y-1 text-sm text-slate-700">
          {cuenta.vencimientos.map(l => <li key={l.mes}>{mostrarTokens(l.creditos)} tokens · hasta fin de {fechaVencimientoIA(l.mes)}</li>)}
          {cuenta.adicionales > 0 && <li>{mostrarTokens(cuenta.adicionales)} tokens adicionales de prueba</li>}
          {!cuenta.saldo && <li>Sin tokens disponibles. Puedes seguir escribiendo observaciones manualmente.</li>}
        </ul>
        <p className="mt-3 text-sm font-medium text-teal-900">ELINE prepara los borradores en tu dispositivo, sin enviar información a una IA externa. No se descuentan tokens ni se hacen cobros.</p>
        {!recarga ? <button type="button" onClick={() => setRecarga(true)}
          className={boton + ' mt-4 border border-teal-700 text-teal-800 hover:bg-teal-50'}>Simular recarga de tokens</button>
          : <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50 p-3">
            <p className="text-sm text-teal-950">Agregar {mostrarTokens(TOKENS_RECARGA)} tokens de prueba sin pago ni cobro.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className={boton + ' bg-teal-700 text-white'} onClick={agregar}>Confirmar simulación</button>
              <button type="button" className={boton + ' border border-teal-700 text-teal-800'} onClick={() => setRecarga(false)}>Cancelar</button>
            </div>
          </div>}
      </section>
    </>}
  </div>
}
