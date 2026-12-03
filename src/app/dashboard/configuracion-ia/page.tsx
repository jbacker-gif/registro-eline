'use client'

import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../../lib/supabase'

type Proveedor = 'openai' | 'gemini' | 'anthropic'

type Configuracion = {
  proveedor: Proveedor
  modelo: string | null
  activo: boolean
  predeterminado: boolean
  actualizado_en?: string | null
}

type EstadoProveedor = {
  clave: string
  modelo: string
  predeterminado: boolean
  procesando: boolean
  mensaje: string
  tipoMensaje: 'ok' | 'error' | ''
}

const proveedores: Array<{
  id: Proveedor
  nombre: string
  descripcion: string
  claveEjemplo: string
  modeloEjemplo: string
}> = [
  {
    id: 'openai',
    nombre: 'OpenAI',
    descripcion: 'Usa una clave API de la plataforma de OpenAI.',
    claveEjemplo: 'sk-…',
    modeloEjemplo: 'Opcional: modelo predeterminado',
  },
  {
    id: 'gemini',
    nombre: 'Google Gemini',
    descripcion: 'Usa una clave API de Google AI Studio o Google Cloud compatible.',
    claveEjemplo: 'AIza…',
    modeloEjemplo: 'Opcional: modelo predeterminado',
  },
  {
    id: 'anthropic',
    nombre: 'Anthropic Claude',
    descripcion: 'Usa una clave API de Claude Platform.',
    claveEjemplo: 'sk-ant-…',
    modeloEjemplo: 'Opcional: modelo predeterminado',
  },
]

const estadoInicial = (): Record<Proveedor, EstadoProveedor> => ({
  openai: { clave: '', modelo: '', predeterminado: true, procesando: false, mensaje: '', tipoMensaje: '' },
  gemini: { clave: '', modelo: '', predeterminado: true, procesando: false, mensaje: '', tipoMensaje: '' },
  anthropic: { clave: '', modelo: '', predeterminado: true, procesando: false, mensaje: '', tipoMensaje: '' },
})

type ResumenConsumo = {
  proveedor: Proveedor
  solicitudes: number
  respondidas: number
  errores: number
  pendientes: number
  guardadas: number
  con_tokens: number
  entrada: number | null
  salida: number | null
  razonamiento: number | null
  cache_lectura: number | null
  total: number | null
  con_costo: number
  costo_estimado_usd: number | null
}
type IntentoConsumo = {
  referencia: string
  intento: number
  proveedor: Proveedor
  modelo: string
  periodo: string
  estado: string
  guardado: string
  entrada_tokens: number | null
  salida_tokens: number | null
  total_tokens: number | null
  costo_estimado_usd: number | null
  creado_en: string
}
const formatoTokens = (valor: number | null) => valor == null ? '—' : Number(valor).toLocaleString('es-DO')
const formatoCosto = (valor: number | null) => valor == null ? 'Sin estimar' : 'USD ' + Number(valor).toFixed(8)
const nombreProveedor = (id: Proveedor) => proveedores.find(p => p.id === id)?.nombre ?? id
const campo = 'block min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-950 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-200 md:text-sm'
const accionBase = 'inline-flex min-h-11 min-w-0 items-center justify-center rounded-lg px-3 py-2 text-center text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50'
const accionPrimaria = accionBase + ' bg-blue-700 text-white hover:bg-blue-800'
const accionSecundaria = accionBase + ' border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'

function DatosConsumo({ campos }: { campos: [string, string | number][] }) {
  return <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
    {campos.map(([etiqueta, valor]) => <div className="min-w-0" key={etiqueta}>
      <dt className="text-xs text-slate-600">{etiqueta}</dt>
      <dd className="mt-1 break-words font-medium tabular-nums text-slate-900">{valor}</dd>
    </div>)}
  </dl>
}

function PanelConsumoIA() {
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santo_Domingo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const [desde, setDesde] = useState(hoy.slice(0, 7) + '-01')
  const [hasta, setHasta] = useState(hoy)
  const [filtro, setFiltro] = useState<Proveedor | ''>('')
  const [resumen, setResumen] = useState<ResumenConsumo[]>([])
  const [intentos, setIntentos] = useState<IntentoConsumo[]>([])
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'error'>('cargando')
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let vigente = true
    async function consultar() {
      setEstado('cargando')
      setError('')
      setResumen([])
      setIntentos([])
      if (!desde || !hasta || hasta < desde || (Date.parse(hasta) - Date.parse(desde)) / 86400000 > 366) {
        setEstado('error')
        setError('Selecciona un rango válido de hasta 367 días.')
        return
      }
      try {
        const siguiente = new Date(Date.parse(hasta) + 86400000).toISOString().slice(0, 10)
        let consulta = supabase.from('ia_consumo')
          .select('referencia,intento,proveedor,modelo,periodo,estado,guardado,entrada_tokens,salida_tokens,total_tokens,costo_estimado_usd,creado_en')
          .gte('creado_en', desde + 'T00:00:00-04:00').lt('creado_en', siguiente + 'T00:00:00-04:00')
          .order('creado_en', { ascending: false }).limit(50)
        if (filtro) consulta = consulta.eq('proveedor', filtro)
        const [r, detalle] = await Promise.all([
          supabase.rpc('eline_ia_resumen_consumo', { p_desde: desde, p_hasta: hasta, p_proveedor: filtro || null }),
          consulta,
        ])
        if (!vigente) return
        if (r.error || detalle.error) throw new Error('No se pudo consultar el consumo. Comprueba tu sesión e inténtalo nuevamente.')
        setResumen((r.data || []) as ResumenConsumo[])
        setIntentos((detalle.data || []) as IntentoConsumo[])
        setEstado('listo')
      } catch (e) {
        if (!vigente) return
        setError(e instanceof Error ? e.message : 'No se pudo consultar el consumo.')
        setEstado('error')
      }
    }
    void consultar()
    return () => { vigente = false }
  }, [desde, hasta, filtro, revision])
  const sumar = (campo: keyof ResumenConsumo) => resumen.reduce((n, r) => n + Number(r[campo] ?? 0), 0)
  const solicitudes = sumar('solicitudes')
  const conTokens = sumar('con_tokens')
  const conCosto = sumar('con_costo')
  const metricas = [
    ['Tokens de entrada', formatoTokens(conTokens ? sumar('entrada') : null)],
    ['Tokens de salida', formatoTokens(conTokens ? sumar('salida') : null)],
    ['Total de tokens medidos', formatoTokens(conTokens ? sumar('total') : null)],
    ['Observaciones guardadas', formatoTokens(sumar('guardadas'))],
    ['Intentos / errores', formatoTokens(solicitudes) + ' / ' + formatoTokens(sumar('errores'))],
    ['Costo estimado registrado', formatoCosto(conCosto ? sumar('costo_estimado_usd') : null)],
  ]
  return (
    <section id="consumo-ia" className="min-w-0 scroll-mt-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" aria-labelledby="titulo-consumo-ia">
      <h2 id="titulo-consumo-ia" className="text-lg font-semibold text-slate-950">Consumo de ELINE IA</h2>
      <p className="mt-1 text-sm text-slate-600">Consulta las solicitudes hechas desde ELINE. Los costos son estimaciones, no cargos confirmados ni saldo disponible. No se incluyen las solicitudes anteriores al contador.</p>
      <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <label className="min-w-0 text-sm font-medium text-slate-700">Desde
          <input type="date" value={desde} onChange={e => setDesde(e.target.value)} className={campo + ' mt-1 px-2'} />
        </label>
        <label className="min-w-0 text-sm font-medium text-slate-700">Hasta
          <input type="date" value={hasta} onChange={e => setHasta(e.target.value)} className={campo + ' mt-1 px-2'} />
        </label>
        <div className="min-w-0">
          <label htmlFor="filtro-proveedor-ia" className="text-sm font-medium text-slate-700">Proveedor</label>
          <select id="filtro-proveedor-ia" value={filtro} onChange={e => setFiltro(e.target.value as Proveedor | '')} className={campo + ' mt-1 px-2'}>
            <option value="">Todos</option>
            {proveedores.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        </div>
        <button type="button" onClick={() => setRevision(v => v + 1)} disabled={estado === 'cargando'} className={accionSecundaria + ' self-end'}>Actualizar</button>
      </div>
      {estado === 'cargando' && <p role="status" className="mt-4 text-sm text-slate-600">Consultando consumo…</p>}
      {estado === 'error' && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {estado === 'listo' && <div aria-live="polite" className="mt-4">
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
          {metricas.map(([etiqueta, valor]) => <div key={etiqueta} className="min-w-0 rounded-lg bg-slate-50 p-3 ring-1 ring-inset ring-slate-200">
            <dt className="text-xs text-slate-600">{etiqueta}</dt>
            <dd className="mt-1 text-sm font-semibold tabular-nums break-words text-slate-950 sm:text-base">{valor}</dd>
          </div>)}
        </dl>
        {solicitudes === 0 ? <p className="mt-4 text-sm text-slate-600">No hay solicitudes registradas para este rango.</p> : <>
          <p className="mt-4 text-xs leading-5 text-slate-600">Se midieron tokens en {conTokens} de {solicitudes} intentos y se estimó el costo de {conCosto}. Intentos pendientes: {sumar('pendientes')}. Los tokens de caché y razonamiento ya forman parte de los totales.</p>
          <h3 className="mt-4 text-base font-semibold text-slate-900">Consumo por proveedor</h3>
          <ul className="mt-2 grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
            {resumen.map(r => <li key={r.proveedor} className="min-w-0 rounded-lg border border-slate-200 p-3">
              <h4 className="mb-2 font-semibold text-slate-900">{nombreProveedor(r.proveedor)}</h4>
              <DatosConsumo campos={[
                ['Intentos', r.solicitudes], ['Tokens', formatoTokens(r.total)],
                ['Razonamiento', formatoTokens(r.razonamiento)], ['Lectura de caché', formatoTokens(r.cache_lectura)],
                ['Costo estimado', formatoCosto(r.costo_estimado_usd)],
              ]} />
            </li>)}
          </ul>
          {intentos.length > 0 && <details className="mt-4 rounded-lg border border-slate-200">
            <summary className="min-h-11 cursor-pointer rounded-lg px-3 py-3 text-sm font-semibold text-slate-900 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600">
              Últimos 50 intentos <span className="ml-1 text-xs font-normal text-slate-600">({intentos.length} en este rango)</span>
            </summary>
            <ul className="grid gap-2 border-t border-slate-200 p-2 sm:grid-cols-2">
              {intentos.map(r => <li key={r.referencia + ':' + r.intento} className="min-w-0 rounded-lg border border-slate-200 bg-white p-3">
                <p className="break-words text-sm font-semibold text-slate-950">{nombreProveedor(r.proveedor)} · {r.modelo}</p>
                <p className="mb-2 text-xs text-slate-600">{r.periodo} · Intento {r.intento}</p>
                <DatosConsumo campos={[
                  ['Fecha RD', new Date(r.creado_en).toLocaleString('es-DO', { timeZone: 'America/Santo_Domingo' })],
                  ['Estado / guardado', r.estado + ' / ' + r.guardado],
                  ['Tokens de entrada / salida', formatoTokens(r.entrada_tokens) + ' / ' + formatoTokens(r.salida_tokens)],
                  ['Costo estimado', formatoCosto(r.costo_estimado_usd)],
                ]} />
              </li>)}
            </ul>
          </details>}
        </>}
      </div>}
    </section>
  )
}

export default function ConfiguracionIA() {
  const [configuraciones, setConfiguraciones] = useState<Configuracion[]>([])
  const [estados, setEstados] = useState<Record<Proveedor, EstadoProveedor>>(estadoInicial)
  const [cargando, setCargando] = useState(true)
  const [errorGeneral, setErrorGeneral] = useState('')

  const obtenerToken = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession()
    return session?.access_token || null
  }, [])

  const cargarConfiguraciones = useCallback(async () => {
    try {
      setErrorGeneral('')
      const token = await obtenerToken()
      if (!token) {
        setErrorGeneral('Tu sesión venció. Inicia sesión nuevamente.')
        return
      }

      const response = await fetch('/api/ia/configuracion', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })
      const data = await response.json()

      if (!response.ok) throw new Error(data.error || 'No fue posible cargar la configuración.')

      const lista = (data.configuraciones || []) as Configuracion[]
      setConfiguraciones(lista)

      setEstados(prev => {
        const siguiente = { ...prev }
        for (const proveedor of proveedores) {
          const guardada = lista.find(item => item.proveedor === proveedor.id)
          siguiente[proveedor.id] = {
            ...siguiente[proveedor.id],
            modelo: guardada ? (guardada.modelo ?? '') : siguiente[proveedor.id].modelo,
            predeterminado: guardada?.predeterminado ?? siguiente[proveedor.id].predeterminado,
          }
        }
        return siguiente
      })
    } catch (error) {
      setErrorGeneral(error instanceof Error ? error.message : 'No fue posible cargar la configuración.')
    } finally {
      setCargando(false)
    }
  }, [obtenerToken])

  useEffect(() => {
    cargarConfiguraciones()
  }, [cargarConfiguraciones])

  const actualizarEstado = (proveedor: Proveedor, cambios: Partial<EstadoProveedor>) => {
    setEstados(prev => ({
      ...prev,
      [proveedor]: {
        ...prev[proveedor],
        ...cambios,
      },
    }))
  }

  const enviar = async (proveedor: Proveedor, accion: 'probar' | 'guardar') => {
    const estado = estados[proveedor]
    if (estado.clave.trim().length < 10) {
      actualizarEstado(proveedor, {
        mensaje: 'Introduce la clave API para continuar.',
        tipoMensaje: 'error',
      })
      return
    }

    actualizarEstado(proveedor, { procesando: true, mensaje: '', tipoMensaje: '' })

    try {
      const token = await obtenerToken()
      if (!token) throw new Error('Tu sesión venció. Inicia sesión nuevamente.')

      const response = await fetch('/api/ia/configuracion', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          accion,
          proveedor,
          clave: estado.clave,
          modelo: estado.modelo,
          predeterminado: configuraciones.find(c => c.proveedor === proveedor)?.predeterminado ?? estado.predeterminado,
        }),
      })
      const data = await response.json()

      if (!response.ok) throw new Error(data.error || 'No fue posible completar la operación.')

      actualizarEstado(proveedor, {
        clave: accion === 'guardar' ? '' : estado.clave,
        mensaje: data.mensaje || (accion === 'probar' ? 'Conexión validada.' : 'Proveedor conectado.'),
        tipoMensaje: 'ok',
      })

      if (accion === 'guardar') await cargarConfiguraciones()
    } catch (error) {
      actualizarEstado(proveedor, {
        mensaje: error instanceof Error ? error.message : 'No fue posible completar la operación.',
        tipoMensaje: 'error',
      })
    } finally {
      actualizarEstado(proveedor, { procesando: false })
    }
  }

  const editarPreferencia = async (proveedor: Proveedor, accion: 'predeterminar' | 'modelo') => {
    actualizarEstado(proveedor, { procesando: true, mensaje: '', tipoMensaje: '' })
    try {
      const token = await obtenerToken()
      if (!token) throw new Error('Tu sesión venció. Inicia sesión nuevamente.')
      const response = await fetch('/api/ia/configuracion', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion, proveedor, ...(accion === 'modelo' ? { modelo: estados[proveedor].modelo } : {}) }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'No fue posible actualizar la configuración.')
      await cargarConfiguraciones()
      actualizarEstado(proveedor, { mensaje: data.mensaje, tipoMensaje: 'ok' })
    } catch (error) {
      actualizarEstado(proveedor, { mensaje: error instanceof Error ? error.message : 'No fue posible actualizar la configuración.', tipoMensaje: 'error' })
    } finally {
      actualizarEstado(proveedor, { procesando: false })
    }
  }

  const desconectar = async (proveedor: Proveedor) => {
    actualizarEstado(proveedor, { procesando: true, mensaje: '', tipoMensaje: '' })

    try {
      const token = await obtenerToken()
      if (!token) throw new Error('Tu sesión venció. Inicia sesión nuevamente.')

      const response = await fetch('/api/ia/configuracion', {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ proveedor }),
      })
      const data = await response.json()

      if (!response.ok) throw new Error(data.error || 'No fue posible desconectar el proveedor.')

      actualizarEstado(proveedor, {
        clave: '',
        modelo: '',
        predeterminado: true,
        mensaje: data.mensaje || 'Proveedor desconectado.',
        tipoMensaje: 'ok',
      })
      await cargarConfiguraciones()
    } catch (error) {
      actualizarEstado(proveedor, {
        mensaje: error instanceof Error ? error.message : 'No fue posible desconectar el proveedor.',
        tipoMensaje: 'error',
      })
    } finally {
      actualizarEstado(proveedor, { procesando: false })
    }
  }

  const operacionEnCurso = Object.values(estados).some(e => e.procesando)
  const conectados = configuraciones.filter(item => item.activo).length

  if (cargando) {
    return <p role="status" className="mx-auto max-w-5xl p-4 text-sm text-slate-600 sm:p-6">Cargando configuración de IA…</p>
  }

  return (
    <div className="mx-auto max-w-5xl min-w-0 space-y-5 p-4 sm:p-6 xl:p-8">
      <header className="space-y-2">
        <p className="text-sm font-semibold text-blue-800">ELINE IA</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">Configuración de inteligencia artificial</h1>
        <p className="max-w-2xl text-sm leading-6 text-slate-700">
          Conecta tu propia clave API para generar observaciones. ELINE la valida y la guarda cifrada. La clave guardada no vuelve a mostrarse aquí.
        </p>
        <nav aria-label="Configuración de IA" className="flex flex-wrap gap-2">
          <a className={accionSecundaria} href="#proveedores-ia">Proveedores</a>
          <a className={accionSecundaria} href="#consumo-ia">Consultar consumo</a>
        </nav>
      </header>

      {errorGeneral && <p role="alert" className="break-words rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{errorGeneral}</p>}

      <section id="proveedores-ia" aria-labelledby="titulo-proveedores-ia" className="min-w-0 scroll-mt-4 space-y-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 id="titulo-proveedores-ia" className="text-lg font-semibold text-slate-950">Proveedores de IA</h2>
          {!errorGeneral && <p className="text-sm text-slate-600">{conectados} de {proveedores.length} conectados</p>}
        </div>
        <p className="rounded-lg border border-slate-200 bg-white p-3 text-sm leading-6 text-slate-700">
          Usa una clave API, no la contraseña de tu cuenta. Una suscripción a ChatGPT, Gemini o Claude no garantiza acceso al crédito o la facturación de la API.
        </p>
        {proveedores.map(proveedor => {
          const guardada = configuraciones.find(item => item.proveedor === proveedor.id && item.activo)
          const estado = estados[proveedor.id]

          return (
            <section key={proveedor.id} aria-labelledby={proveedor.id + '-titulo'} className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h3 id={proveedor.id + '-titulo'} className="text-base font-semibold text-slate-950">{proveedor.nombre}</h3>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${guardada ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>
                  {guardada ? 'Conectado' : errorGeneral ? 'Sin verificar' : 'No conectado'}
                </span>
                {guardada?.predeterminado && <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800">Predeterminado</span>}
              </div>
              <p className="mt-1 text-sm text-slate-600">{proveedor.descripcion}</p>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <label htmlFor={proveedor.id + '-clave'} className="mb-1 block text-sm font-medium text-slate-800">{guardada ? 'Nueva clave API' : 'Clave API'}</label>
                  <input
                    id={proveedor.id + '-clave'}
                    type="password"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={estado.clave}
                    onChange={event => actualizarEstado(proveedor.id, { clave: event.target.value })}
                    placeholder={proveedor.claveEjemplo}
                    className={campo}
                    aria-describedby={guardada ? proveedor.id + '-ayuda-clave' : undefined}
                  />
                  {guardada && <span id={proveedor.id + '-ayuda-clave'} className="mt-1 block text-xs text-slate-600">Rellena este campo solo si vas a probar o reemplazar la clave.</span>}
                </div>

                <div className="min-w-0">
                  <label htmlFor={proveedor.id + '-modelo'} className="mb-1 block text-sm font-medium text-slate-800">Modelo predeterminado</label>
                  <input
                    id={proveedor.id + '-modelo'}
                    aria-describedby={proveedor.id + '-ayuda-modelo'}
                    type="text"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={estado.modelo}
                    onChange={event => actualizarEstado(proveedor.id, { modelo: event.target.value })}
                    placeholder={proveedor.modeloEjemplo}
                    className={campo}
                  />
                  <p id={proveedor.id + '-ayuda-modelo'} className="mt-1 text-xs text-slate-600">Déjalo vacío si quieres usar el modelo que ELINE elija.</p>
                </div>
              </div>

              {!guardada && <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-2 py-2 text-sm text-slate-800">
                <input
                  type="checkbox"
                  checked={estado.predeterminado}
                  onChange={event => actualizarEstado(proveedor.id, { predeterminado: event.target.checked })}
                  className="h-5 w-5 shrink-0 rounded border-slate-300 accent-blue-700"
                />
                Usar como proveedor predeterminado para las observaciones
              </label>}

              {estado.mensaje && <p
                role={estado.tipoMensaje === 'error' ? 'alert' : 'status'}
                className={`mt-3 break-words rounded-lg p-3 text-sm ${estado.tipoMensaje === 'ok' ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}
              >
                {estado.mensaje}
              </p>}

              <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                <button type="button" onClick={() => enviar(proveedor.id, 'probar')} disabled={operacionEnCurso} className={accionSecundaria}>
                  {estado.procesando ? 'Procesando…' : 'Probar conexión'}
                </button>
                <button type="button" onClick={() => enviar(proveedor.id, 'guardar')} disabled={operacionEnCurso} className={accionPrimaria}>
                  {guardada ? 'Reemplazar clave API' : 'Guardar conexión'}
                </button>
                {guardada && <button type="button" onClick={() => editarPreferencia(proveedor.id, 'modelo')} disabled={operacionEnCurso} className={accionSecundaria}>
                  Guardar modelo
                </button>}
                {guardada && !guardada.predeterminado && <button type="button" onClick={() => editarPreferencia(proveedor.id, 'predeterminar')} disabled={operacionEnCurso} className={accionSecundaria + ' col-span-2'}>
                  Establecer como predeterminado
                </button>}
              </div>
              {guardada && <div className="mt-4 border-t border-slate-200 pt-3">
                <button type="button"
                  onClick={() => {
                    if (window.confirm(`¿Desconectar ${proveedor.nombre}? Para volver a usarlo tendrás que guardar su clave API otra vez.`)) {
                      void desconectar(proveedor.id)
                    }
                  }}
                  disabled={operacionEnCurso}
                  className={accionBase + ' border border-rose-200 text-rose-700 hover:bg-rose-50'}
                >
                  Desconectar
                </button>
              </div>}
            </section>
          )
        })}
      </section>

      <PanelConsumoIA />
    </div>
  )
}
