'use client'

import Link from 'next/link'
import { useEffect, useState, useSyncExternalStore } from 'react'
import {
  consultarIA, TOKENS_PILOTO, guardarPreferenciasIA,
  suscribirIA, mostrarTokens, cuentaDocente, type PreferenciasIA,
} from '../../../lib/eline-ia-simulacion'
import { useSaldoPiloto, probarEjemplo } from '../../../lib/piloto-ia'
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
  return <ConfiguracionElineIA key={id} id={id} />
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

function ConfiguracionElineIA({ id }: { id: string }) {
  const usuario = cuentaDocente(id)
  const {piloto, pendiente: recargando, mensaje, recargar} = useSaldoPiloto(id)
  const [confirmar, setConfirmar] = useState<number|null>(null)
  const [intento, setIntento] = useState('')
  async function probar() {
    if (!piloto?.disponible || !forma.activa || intento ||
        !window.confirm('¿Enviar un ejemplo ficticio de Matemática de 4.º a GPT-5? Se descontarán los tokens de una sola consulta si el resultado es válido.')) return
    setIntento('Consultando el ejemplo…')
    try { setIntento(await probarEjemplo(id)) }
    catch { setIntento('No se pudo confirmar el resultado. No repitas la prueba hasta verificar el consumo.') }
  }
  const datos = useSyncExternalStore(suscribirIA, () => leer(usuario), inicial)
  const cuenta: ReturnType<typeof consultarIA> | null = !datos || datos === 'error' ? null : JSON.parse(datos)
  const [edicion, editar] = useState<Partial<Estilo>>({})
  const [estado, setEstado] = useState('')
  const [error, setError] = useState('')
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
  return <div className="mx-auto w-full max-w-6xl space-y-5 p-4 text-slate-900 sm:p-6">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-3xl font-bold tracking-tight">Asistente IA</h1><p className="mt-1 text-sm text-slate-600">Configura las sugerencias de ELINE para tus boletines.</p></div>
      <span className="rounded-full bg-violet-100 px-3 py-1 text-sm font-semibold text-violet-800">{piloto ? 'Piloto ELINE-IA' : 'Sugerencias locales'}</span>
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
            El interruptor también cambia en Boletines. El tono y la extensión se aplican a nuevos borradores al guardar. Tus preferencias se guardan en este navegador.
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
          <p className="mt-1 text-sm text-slate-600">Piloto · El saldo se comparte entre todas tus secciones y períodos.</p></div>
          <p className="rounded-xl bg-teal-50 px-4 py-2 text-sm font-semibold text-teal-900"><strong className="text-xl tabular-nums">{mostrarTokens(piloto ? piloto.saldo-piloto.retenidos : TOKENS_PILOTO)}</strong> {piloto ? 'tokens disponibles de ' + mostrarTokens(TOKENS_PILOTO + piloto.recargas*5000) : 'tokens previstos'}</p>
        </div>
        <p className="mt-3 text-sm text-slate-700">Al aprobar correcciones, ELINE puede adaptar futuros borradores. Si un estilo se repite, el banco común recibe solo su código para revisión de ADSP, sin el texto ni los datos del estudiante.</p>
        {piloto && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 p-4">
          <div>
            <h3 className="font-semibold text-teal-950">Recargas gratuitas del piloto</h3>
            <p className="mt-1 text-sm text-teal-900">{piloto.recargas === 2 ? 'Ya usaste tus dos recargas gratuitas.' :
              piloto.recargas === 1 ? 'Te queda 1 recarga de 5,000 tokens.' : 'Tienes 2 recargas de 5,000 tokens cada una.'}</p>
          </div>
          {piloto.recargas < 2 && (confirmar === piloto.recargas+1 ?
            <div className="w-full rounded-xl bg-white p-3" role="group" aria-label="Confirmar recarga">
              <p className="text-sm font-medium">¿Usar la recarga {confirmar} de 2? Sumarás 5,000 tokens sin costo.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className={boton+' bg-teal-800 text-white hover:bg-teal-900'} disabled={recargando}
                  onClick={() => { setConfirmar(null); void recargar(confirmar) }}>Confirmar recarga</button>
                <button type="button" className={boton+' text-slate-800 border border-slate-300'} onClick={() => setConfirmar(null)}>Cancelar</button>
              </div>
            </div> :
            <button type="button" disabled={recargando} className={boton+' bg-teal-800 text-white hover:bg-teal-900'}
              onClick={() => setConfirmar(piloto.recargas+1)}>Recargar 5,000 gratis</button>)}
        </div>}
        <p role="status" className="mt-2 text-sm font-medium text-teal-950">{mensaje}</p>
        <p className="mt-3 text-sm text-slate-700">Las sugerencias locales y la redacción manual no gastan tokens.</p>
        <p className="mt-2 text-sm text-teal-900">{piloto?.boletines ? 'Boletines busca primero en la biblioteca. Si falta una estrategia para P1 a P4, te preguntará antes de usar GPT-5. Solo se envían grado, asignatura, competencia y objetivo, sin nombres ni notas. Las estrategias confirmadas se guardan en tu cuenta y no vuelven a consumir tokens.' : 'Boletines usa sugerencias locales. No envía datos a servicios de IA externos.'}</p>
        {piloto && <div className="mt-4 rounded-xl bg-slate-50 p-4">
          <h3 className="font-semibold text-slate-900">Prueba de conexión · Matemática de 4.º</h3>
          <p className="my-2 text-sm text-slate-700">Esta prueba independiente usa un ejemplo ficticio. No se usan datos de estudiantes. Un único intento para toda la cuenta.</p>
          {piloto.disponible && !intento &&
            <button type="button" disabled={!forma.activa} className={boton+' bg-teal-800 text-white'} onClick={probar}>Probar GPT-5 con un ejemplo</button>}
          {!forma.activa && piloto.disponible && <p>Activa las sugerencias para hacer la prueba.</p>}
          <p role="status" className="mt-2">{piloto.ejemplo || intento || (!piloto.disponible ? 'Prueba no disponible. No se enviarán más consultas.' : '')}</p>
        </div>}
        {piloto && piloto.retenidos>0 && <p role="status">{mostrarTokens(piloto.retenidos)} tokens reservados hasta verificar el consumo. Puedes seguir con sugerencias locales.</p>}
      </section>
    </>}
  </div>
}
