'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import { consultarIA, CUOTA_SIMULADA, fechaVencimientoIA, guardarPreferenciasIA, PREF_IA_INICIALES, RECARGA_SIMULADA, simularRecargaIA, suscribirIA, type PreferenciasIA } from '../../../lib/eline-ia-simulacion'

const card = 'min-w-0 rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm sm:p-6'
const campo = 'mt-2 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-200'
const boton = 'inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:opacity-50'

export default function AsistenteIA() {
  const [userId, setUserId] = useState('')
  const [forma, setForma] = useState<PreferenciasIA>(PREF_IA_INICIALES)
  const [cuenta, setCuenta] = useState<ReturnType<typeof consultarIA> | null>(null)
  const [estado, setEstado] = useState('')
  const [error, setError] = useState('')
  const [recarga, setRecarga] = useState(false)

  useEffect(() => {
    let vigente = true
    void supabase.auth.getSession().then(({ data: { session } }) => {
      if (!vigente) return
      if (!session) { setError('Inicia sesión para usar el asistente.'); return }
      try {
        const datos = consultarIA(session.user.id)
        setUserId(session.user.id)
        setCuenta(datos)
        setForma(datos.preferencias)
      } catch {
        setError('No fue posible acceder a las preferencias de prueba en este navegador.')
      }
    }).catch(() => { if (vigente) setError('No fue posible verificar la sesión.') })
    return () => { vigente = false }
  }, [])
  useEffect(() => {
    if (!userId) return
    return suscribirIA(() => {
      try { setCuenta(consultarIA(userId)) }
      catch { setError('No se pudo consultar el saldo de prueba.') }
    })
  }, [userId])

  const ejemplo = forma.tono === 'formal'
    ? 'Adriana demuestra fortalezas en Educación Física. Se recomienda reforzar Educación Artística mediante actividades de práctica guiada.'
    : 'Adriana muestra fortalezas en Educación Física. Para seguir avanzando en Educación Artística, conviene repasar lo trabajado y explicarlo con sus propias palabras.'
  const agregar = () => {
    try {
      simularRecargaIA(userId)
      setRecarga(false); setError(''); setEstado('Se agregaron ' + RECARGA_SIMULADA + ' créditos de prueba. No hubo cobro.')
    } catch { setError('No se pudo simular la recarga en este navegador.') }
  }

  return <div className="mx-auto w-full max-w-6xl space-y-5 p-4 text-slate-900 sm:p-6">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-3xl font-bold tracking-tight">Asistente IA</h1><p className="mt-1 text-sm text-slate-600">Configura las sugerencias de ELINE para tus boletines.</p></div>
      <span className="rounded-full bg-violet-100 px-3 py-1 text-sm font-semibold text-violet-800">Simulación</span>
    </header>
    {!cuenta && !error && <p role="status" className="text-sm text-slate-600">Cargando preferencias de prueba…</p>}
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-900">{error}</p>}
    {estado && <p role="status" className="rounded-xl bg-teal-50 p-3 text-sm text-teal-900">{estado}</p>}
    {cuenta && <>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className={card} aria-labelledby="preferencias-ia">
          <h2 id="preferencias-ia" className="text-xl font-bold">Preferencias de escritura</h2>
          <label className="mt-4 flex min-h-11 cursor-pointer items-center justify-between gap-3 font-medium">
            Activar sugerencias en boletines
            <input type="checkbox" role="switch" checked={forma.activa}
              onChange={e => setForma({ ...forma, activa: e.target.checked })}
              className="peer sr-only" />
            <span aria-hidden="true" className="relative h-6 w-11 shrink-0 rounded-full bg-slate-500 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:content-[''] after:transition-transform peer-checked:bg-teal-700 peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-teal-700" />
          </label>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold">Tono<select className={campo} value={forma.tono}
              onChange={e => setForma({ ...forma, tono: e.target.value as PreferenciasIA['tono'] })}>
              <option value="cercano">Cercano</option><option value="formal">Formal</option>
            </select></label>
            <label className="text-sm font-semibold">Extensión<select className={campo} value={forma.extension}
              onChange={e => setForma({ ...forma, extension: e.target.value as PreferenciasIA['extension'] })}>
              <option value="breve">Breve</option><option value="detallada">Detallada</option>
            </select></label>
          </div>
          <p className="mt-4 rounded-xl bg-teal-50 p-4 text-sm leading-relaxed text-teal-950">
            Las preferencias y el saldo de prueba se guardan en este navegador. No se conecta con servicios de IA ni se usan créditos reales.
          </p>
          <button type="button" className={boton + ' mt-4 bg-teal-700 text-white hover:bg-teal-800'}
            onClick={() => {
              try {
                guardarPreferenciasIA(userId, forma); setError(''); setEstado('Preferencias guardadas.')
              } catch { setError('No se pudieron guardar las preferencias.') }
            }}>Guardar preferencias</button>
        </section>
        <section className={card} aria-labelledby="ejemplo-ia">
          <h2 id="ejemplo-ia" className="text-xl font-bold">Ejemplo de observación</h2>
          <div className="mt-4 flex items-center gap-3">
            <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-full bg-violet-100 text-sm font-bold text-violet-800">AA</span>
            <div><p className="font-semibold">Adriana Abreu</p><p className="text-xs text-slate-600">Estudiante ficticia · N.º 01</p></div>
          </div>
          <p className="mt-4 rounded-xl bg-violet-50 p-4 leading-relaxed text-violet-950">
            {forma.activa ? ejemplo + (forma.extension === 'detallada' ? ' Como siguiente paso, puede elegir un ejercicio de esta área y compartir qué estrategia le funcionó.' : '') : 'Las sugerencias están desactivadas. Puedes escribir tus propias observaciones en Boletines.'}
          </p>
          <Link href="/dashboard/boletines" className={boton + ' mt-2 px-0 text-teal-800 underline-offset-4 hover:underline'}>Revisar boletines →</Link>
        </section>
      </div>
      <section id="consumo-ia" className={card} aria-labelledby="saldo-ia">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h2 id="saldo-ia" className="text-xl font-bold">Créditos de ELINE-IA</h2>
          <p className="mt-1 text-sm text-slate-600">Plan de ejemplo: {CUOTA_SIMULADA} al mes. Un saldo compartido para P1–P4.</p></div>
          <p className="rounded-xl bg-teal-50 px-4 py-2 text-sm font-semibold text-teal-900" aria-live="polite"><strong className="text-xl tabular-nums">{cuenta.saldo}</strong> disponibles</p>
        </div>
        <p className="mt-3 text-sm text-slate-700">Los créditos mensuales no usados se conservan dos meses más. Se usan primero los que vencen antes.</p>
        <ul className="mt-2 space-y-1 text-sm text-slate-700">
          {cuenta.vencimientos.map(l => <li key={l.mes}>{l.creditos} créditos · hasta fin de {fechaVencimientoIA(l.mes)}</li>)}
          {cuenta.adicionales > 0 && <li>{cuenta.adicionales} adicionales de prueba · vencimiento comercial por definir</li>}
          {!cuenta.saldo && <li>Sin créditos disponibles. Puedes seguir escribiendo observaciones manualmente.</li>}
        </ul>
        {!recarga ? <button type="button" onClick={() => setRecarga(true)}
          className={boton + ' mt-4 border border-teal-700 text-teal-800 hover:bg-teal-50'}>Simular compra de créditos</button>
          : <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50 p-3">
            <p className="text-sm text-teal-950">Agregar {RECARGA_SIMULADA} créditos de prueba sin pago ni cobro.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className={boton + ' bg-teal-700 text-white'} onClick={agregar}>Confirmar simulación</button>
              <button type="button" className={boton + ' border border-teal-700 text-teal-800'} onClick={() => setRecarga(false)}>Cancelar</button>
            </div>
          </div>}
      </section>
    </>}
  </div>
}
