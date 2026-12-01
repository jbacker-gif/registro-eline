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
const formatoCosto = (valor: number | null) => valor == null ? 'Sin estimar' : 'US {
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

  if (cargando) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 text-sm font-medium text-slate-500">
        Cargando configuración de IA...
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <div className="mb-7">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">ELINE IA</p>
        <h1 className="mt-2 text-2xl font-semibold text-slate-950">Configuración de inteligencia artificial</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Conecta tu propia clave API. ELINE valida la conexión y, al guardarla, la conserva cifrada.
          La clave completa no vuelve a mostrarse en esta pantalla.
        </p>
      </div>

      {errorGeneral ? (
        <div className="mb-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {errorGeneral}
        </div>
      ) : null}

      <PanelConsumoIA />

      <div className="space-y-4">
        {proveedores.map(proveedor => {
          const guardada = configuraciones.find(item => item.proveedor === proveedor.id && item.activo)
          const estado = estados[proveedor.id]

          return (
            <section key={proveedor.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-semibold text-slate-950">{proveedor.nombre}</h2>
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        guardada ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {guardada ? 'Conectado' : 'No conectado'}
                    </span>
                    {guardada?.predeterminado ? (
                      <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                        Predeterminado
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{proveedor.descripcion}</p>
                </div>
              </div>

              <div className="mt-5 grid gap-4 md:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-slate-700">Clave API</span>
                  <input
                    type="password"
                    autoComplete="off"
                    value={estado.clave}
                    onChange={event => actualizarEstado(proveedor.id, { clave: event.target.value })}
                    placeholder={guardada ? 'Introduce una nueva clave para reemplazarla' : proveedor.claveEjemplo}
                    className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-950 outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                  />
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-slate-700">Modelo predeterminado</span>
                  <input
                    type="text"
                    value={estado.modelo}
                    onChange={event => actualizarEstado(proveedor.id, { modelo: event.target.value })}
                    placeholder={proveedor.modeloEjemplo}
                    className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-950 outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                  />
                  <span className="mt-1 block text-xs text-slate-500">Puedes dejarlo vacío y elegirlo más adelante.</span>
                </label>
              </div>

              {!guardada ? <label className="mt-4 flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={estado.predeterminado}
                  onChange={event => actualizarEstado(proveedor.id, { predeterminado: event.target.checked })}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Usar como proveedor predeterminado para las observaciones
              </label> : null}

              {estado.mensaje ? (
                <div
                  className={`mt-4 rounded-lg px-3 py-2 text-sm ${
                    estado.tipoMensaje === 'ok'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  {estado.mensaje}
                </div>
              ) : null}

              <div className="mt-5 flex flex-wrap gap-2">
                {guardada && !guardada.predeterminado ? (
                  <button type="button" onClick={() => editarPreferencia(proveedor.id, 'predeterminar')}
                    disabled={Object.values(estados).some(e => e.procesando)}
                    className="inline-flex h-10 items-center rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50">
                    Establecer como predeterminado
                  </button>
                ) : null}
                {guardada ? (
                  <button type="button" onClick={() => editarPreferencia(proveedor.id, 'modelo')}
                    disabled={Object.values(estados).some(e => e.procesando)}
                    className="inline-flex h-10 items-center rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 disabled:opacity-50">
                    Guardar modelo
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => enviar(proveedor.id, 'probar')}
                  disabled={Object.values(estados).some(e => e.procesando)}
                  className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {estado.procesando ? 'Procesando...' : 'Probar conexión'}
                </button>

                <button
                  type="button"
                  onClick={() => enviar(proveedor.id, 'guardar')}
                  disabled={Object.values(estados).some(e => e.procesando)}
                  className="inline-flex h-10 items-center justify-center rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {guardada ? 'Reemplazar clave API' : 'Guardar conexión'}
                </button>

                {guardada ? (
                  <button
                    type="button"
                    onClick={() => desconectar(proveedor.id)}
                    disabled={Object.values(estados).some(e => e.procesando)}
                    className="inline-flex h-10 items-center justify-center rounded-lg border border-rose-200 bg-white px-4 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Desconectar
                  </button>
                ) : null}
              </div>
            </section>
          )
        })}
      </div>

      <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
        <strong>Importante:</strong> conecta una clave API, no la contraseña de tu cuenta. Una suscripción de
        ChatGPT, Gemini o Claude no implica necesariamente que la API tenga crédito o facturación habilitada.
      </div>
    </div>
  )
}
 + Number(valor).toFixed(8)
const nombreProveedor = (id: Proveedor) => proveedores.find(p => p.id === id)?.nombre ?? id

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
    <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm" aria-label="Consumo de ELINE IA">
      <h2 className="text-lg font-semibold text-slate-950">Consumo de ELINE IA</h2>
      <p className="mt-1 text-sm text-slate-600">Mediciones de solicitudes realizadas desde ELINE con tu clave API. Los costos son estimaciones a tarifa estándar, no cargos confirmados ni saldo disponible. Las generaciones anteriores al contador no se incluyen.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-4">
        <label className="text-sm font-medium text-slate-700">Desde<input type="date" value={desde} onChange={e => setDesde(e.target.value)} className="mt-1 block h-10 w-full rounded-lg border border-slate-300 px-2"/></label>
        <label className="text-sm font-medium text-slate-700">Hasta<input type="date" value={hasta} onChange={e => setHasta(e.target.value)} className="mt-1 block h-10 w-full rounded-lg border border-slate-300 px-2"/></label>
        <label className="text-sm font-medium text-slate-700">Proveedor<select value={filtro} onChange={e => setFiltro(e.target.value as Proveedor | '')} className="mt-1 block h-10 w-full rounded-lg border border-slate-300 px-2"><option value="">Todos</option>{proveedores.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
        <button type="button" onClick={() => setRevision(v => v + 1)} disabled={estado === 'cargando'} className="self-end h-10 rounded-lg bg-slate-900 px-3 text-sm font-semibold text-white disabled:opacity-50">Actualizar</button>
      </div>
      {estado === 'cargando' && <p role="status" className="mt-4 text-sm text-slate-600">Consultando consumo…</p>}
      {estado === 'error' && <p role="alert" className="mt-4 text-sm text-rose-700">{error}</p>}
      {estado === 'listo' && <>
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
          {metricas.map(([etiqueta, valor]) => <div key={etiqueta} className="rounded-lg border border-slate-200 p-3"><p className="text-xs text-slate-600">{etiqueta}</p><p className="mt-1 break-all text-lg font-semibold tabular-nums text-slate-900">{valor}</p></div>)}
        </div>
        {solicitudes === 0 ? <p className="mt-4 text-sm text-slate-600">No hay solicitudes registradas para este rango. Genera una observación de prueba para comenzar a medir el consumo.</p> : <>
          <p className="mt-4 text-xs text-slate-600">Medición disponible en {conTokens} de {solicitudes} intentos; estimación de costo en {conCosto}. Intentos pendientes: {sumar('pendientes')}. Los importes sin estimar no se suman. Los tokens de caché y razonamiento son subconjuntos de entrada y salida, no se suman de nuevo.</p>
          <h3 className="mt-4 font-semibold text-slate-800">Consumo por proveedor</h3>
          <div className="mt-2 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-slate-600"><th className="p-2">Proveedor</th><th className="p-2">Intentos</th><th className="p-2">Tokens</th><th className="p-2">Razonamiento</th><th className="p-2">Caché lectura</th><th className="p-2">Costo estimado</th></tr></thead><tbody>{resumen.map(r => <tr key={r.proveedor} className="border-b"><td className="p-2">{nombreProveedor(r.proveedor)}</td><td className="p-2">{r.solicitudes}</td><td className="p-2">{formatoTokens(r.total)}</td><td className="p-2">{formatoTokens(r.razonamiento)}</td><td className="p-2">{formatoTokens(r.cache_lectura)}</td><td className="p-2">{formatoCosto(r.costo_estimado_usd)}</td></tr>)}</tbody></table></div>
          <h3 className="mt-5 font-semibold text-slate-800">Últimos 50 intentos</h3>
          <div className="mt-2 overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr className="border-b text-slate-600"><th className="p-2">Fecha RD</th><th className="p-2">Modelo / período</th><th className="p-2">Estado / guardado</th><th className="p-2">Entrada / salida</th><th className="p-2">Costo</th></tr></thead><tbody>{intentos.map(r => <tr key={r.referencia + ':' + r.intento} className="border-b"><td className="p-2 whitespace-nowrap">{new Date(r.creado_en).toLocaleString('es-DO', {timeZone:'America/Santo_Domingo'})}</td><td className="p-2">{nombreProveedor(r.proveedor)} · {r.modelo} · {r.periodo}<div className="text-slate-500">Intento {r.intento}</div></td><td className="p-2">{r.estado} / {r.guardado}</td><td className="p-2">{formatoTokens(r.entrada_tokens)} / {formatoTokens(r.salida_tokens)}</td><td className="p-2">{formatoCosto(r.costo_estimado_usd)}</td></tr>)}</tbody></table></div>
        </>}
      </>}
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

  if (cargando) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 text-sm font-medium text-slate-500">
        Cargando configuración de IA...
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8">
      <div className="mb-7">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">ELINE IA</p>
        <h1 className="mt-2 text-2xl font-semibold text-slate-950">Configuración de inteligencia artificial</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Conecta tu propia clave API. ELINE valida la conexión y, al guardarla, la conserva cifrada.
          La clave completa no vuelve a mostrarse en esta pantalla.
        </p>
      </div>

      {errorGeneral ? (
        <div className="mb-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {errorGeneral}
        </div>
      ) : null}

      <div className="space-y-4">
        {proveedores.map(proveedor => {
          const guardada = configuraciones.find(item => item.proveedor === proveedor.id && item.activo)
          const estado = estados[proveedor.id]

          return (
            <section key={proveedor.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-semibold text-slate-950">{proveedor.nombre}</h2>
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        guardada ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {guardada ? 'Conectado' : 'No conectado'}
                    </span>
                    {guardada?.predeterminado ? (
                      <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                        Predeterminado
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{proveedor.descripcion}</p>
                </div>
              </div>

              <div className="mt-5 grid gap-4 md:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-slate-700">Clave API</span>
                  <input
                    type="password"
                    autoComplete="off"
                    value={estado.clave}
                    onChange={event => actualizarEstado(proveedor.id, { clave: event.target.value })}
                    placeholder={guardada ? 'Introduce una nueva clave para reemplazarla' : proveedor.claveEjemplo}
                    className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-950 outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                  />
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-slate-700">Modelo predeterminado</span>
                  <input
                    type="text"
                    value={estado.modelo}
                    onChange={event => actualizarEstado(proveedor.id, { modelo: event.target.value })}
                    placeholder={proveedor.modeloEjemplo}
                    className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-950 outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                  />
                  <span className="mt-1 block text-xs text-slate-500">Puedes dejarlo vacío y elegirlo más adelante.</span>
                </label>
              </div>

              {!guardada ? <label className="mt-4 flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={estado.predeterminado}
                  onChange={event => actualizarEstado(proveedor.id, { predeterminado: event.target.checked })}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Usar como proveedor predeterminado para las observaciones
              </label> : null}

              {estado.mensaje ? (
                <div
                  className={`mt-4 rounded-lg px-3 py-2 text-sm ${
                    estado.tipoMensaje === 'ok'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  {estado.mensaje}
                </div>
              ) : null}

              <div className="mt-5 flex flex-wrap gap-2">
                {guardada && !guardada.predeterminado ? (
                  <button type="button" onClick={() => editarPreferencia(proveedor.id, 'predeterminar')}
                    disabled={Object.values(estados).some(e => e.procesando)}
                    className="inline-flex h-10 items-center rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50">
                    Establecer como predeterminado
                  </button>
                ) : null}
                {guardada ? (
                  <button type="button" onClick={() => editarPreferencia(proveedor.id, 'modelo')}
                    disabled={Object.values(estados).some(e => e.procesando)}
                    className="inline-flex h-10 items-center rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 disabled:opacity-50">
                    Guardar modelo
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => enviar(proveedor.id, 'probar')}
                  disabled={Object.values(estados).some(e => e.procesando)}
                  className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {estado.procesando ? 'Procesando...' : 'Probar conexión'}
                </button>

                <button
                  type="button"
                  onClick={() => enviar(proveedor.id, 'guardar')}
                  disabled={Object.values(estados).some(e => e.procesando)}
                  className="inline-flex h-10 items-center justify-center rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {guardada ? 'Reemplazar clave API' : 'Guardar conexión'}
                </button>

                {guardada ? (
                  <button
                    type="button"
                    onClick={() => desconectar(proveedor.id)}
                    disabled={Object.values(estados).some(e => e.procesando)}
                    className="inline-flex h-10 items-center justify-center rounded-lg border border-rose-200 bg-white px-4 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Desconectar
                  </button>
                ) : null}
              </div>
            </section>
          )
        })}
      </div>

      <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
        <strong>Importante:</strong> conecta una clave API, no la contraseña de tu cuenta. Una suscripción de
        ChatGPT, Gemini o Claude no implica necesariamente que la API tenga crédito o facturación habilitada.
      </div>
    </div>
  )
}
