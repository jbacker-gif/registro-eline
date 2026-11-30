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
