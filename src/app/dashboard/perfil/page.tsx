'use client'

import { useCallback, useEffect, useId, useState } from 'react'
import { supabase } from '../../../lib/supabase'
import { AccesoElineIA } from '../../../components/acceso-eline-ia'
import { MINIMO_CONTRASENA, ayudaContrasena } from '../../../lib/contrasena'
import { campoAcceso as campoBase, labelAcceso as labelClase } from '../../../components/acceso-eline-ui'

type Mensaje = { texto: string; tipo: 'info' | 'exito' | 'error' | '' }

type Colegio = {
  id: string
  nombre?: string | null
  codigo_centro?: string | null
  telefono_centro?: string | null
  distrito_educativo?: string | null
  regional_educacion?: string | null
  provincia?: string | null
  municipio?: string | null
  tanda?: string | null
}

const bloque = 'min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6'
const accion = 'inline-flex min-h-11 min-w-0 items-center justify-center rounded-lg px-4 py-2.5 text-center text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-60'

export default function PerfilMaestro() {
  const [vista, setVista] = useState<'datos' | 'seguridad'>('datos')
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [guardandoPassword, setGuardandoPassword] = useState(false)
  const [mensaje, setMensaje] = useState<Mensaje>({ texto: '', tipo: '' })
  const [mensajePassword, setMensajePassword] = useState<Mensaje>({ texto: '', tipo: '' })
  const [userId, setUserId] = useState<string | null>(null)
  const [emailUsuario, setEmailUsuario] = useState('')
  const [colegios, setColegios] = useState<Colegio[]>([])
  const [colegioId, setColegioId] = useState('')
  const [nombreDocente, setNombreDocente] = useState('')

  const [nombreCentro, setNombreCentro] = useState('')
  const [codigoCentro, setCodigoCentro] = useState('')
  const [telefonoCentro, setTelefonoCentro] = useState('')
  const [distritoEducativo, setDistritoEducativo] = useState('')
  const [regionalEducacion, setRegionalEducacion] = useState('')
  const [provincia, setProvincia] = useState('')
  const [municipio, setMunicipio] = useState('')
  const [tanda, setTanda] = useState('')
  const [passwordActual, setPasswordActual] = useState('')
  const [passwordNueva, setPasswordNueva] = useState('')
  const [passwordConfirmacion, setPasswordConfirmacion] = useState('')
  const [mostrarPasswordActual, setMostrarPasswordActual] = useState(false)
  const [mostrarPasswordNueva, setMostrarPasswordNueva] = useState(false)
  const [mostrarPasswordConfirmacion, setMostrarPasswordConfirmacion] = useState(false)

  const cargarCentroEnFormulario = useCallback((centro: Colegio | null) => {
    setNombreCentro(centro?.nombre || '')
    setCodigoCentro(centro?.codigo_centro || '')
    setTelefonoCentro(centro?.telefono_centro || '')
    setDistritoEducativo(centro?.distrito_educativo || '')
    setRegionalEducacion(centro?.regional_educacion || '')
    setProvincia(centro?.provincia || '')
    setMunicipio(centro?.municipio || '')
    setTanda(centro?.tanda || '')
  }, [])

  const cargarPerfil = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) return

      setUserId(session.user.id)
      setEmailUsuario(session.user.email || '')

      const [{ data: perfil }, { data: centros }] = await Promise.all([
        supabase.from('perfiles').select('*').eq('id', session.user.id).maybeSingle(),
        supabase.from('colegios').select('*').order('nombre', { ascending: true }),
      ])

      setColegios(centros || [])
      setNombreDocente(perfil?.nombre_completo || session.user.email || '')

      const centroSeleccionado = (centros || []).find(centro => centro.id === perfil?.colegio_id) || (centros || [])[0]
      if (centroSeleccionado) {
        cargarCentroEnFormulario(centroSeleccionado)
        setColegioId(centroSeleccionado.id)
      }
    } catch (error) {
      console.error(error)
      setMensaje({ texto: 'No se pudo cargar el perfil.', tipo: 'error' })
    } finally {
      setCargando(false)
    }
  }, [cargarCentroEnFormulario])

  useEffect(() => {
    void cargarPerfil()
  }, [cargarPerfil])

  const manejarCambioCentro = (id: string) => {
    setColegioId(id)
    const centro = colegios.find(item => item.id === id)
    cargarCentroEnFormulario(centro ?? null)
  }

  const guardarPerfil = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!userId) return

    setGuardando(true)
    setMensaje({ texto: 'Guardando perfil...', tipo: 'info' })

    try {
      let centroIdFinal = colegioId
      const datosCentro = {
        nombre: nombreCentro.trim(),
        codigo_centro: codigoCentro.trim() || null,
        telefono_centro: telefonoCentro.trim() || null,
        distrito_educativo: distritoEducativo.trim() || null,
        regional_educacion: regionalEducacion.trim() || null,
        provincia: provincia.trim() || null,
        municipio: municipio.trim() || null,
        tanda: tanda.trim() || null,
      }

      if (!datosCentro.nombre) {
        setMensaje({ texto: 'El nombre del centro educativo es obligatorio.', tipo: 'error' })
        return
      }

      if (centroIdFinal) {
        const { error } = await supabase.from('colegios').update(datosCentro).eq('id', centroIdFinal)
        if (error) throw error
      } else {
        const { data, error } = await supabase.from('colegios').insert(datosCentro).select('id').single()
        if (error) throw error
        centroIdFinal = data.id
      }

      const { error: perfilError } = await supabase.from('perfiles').upsert({
        id: userId,
        nombre_completo: nombreDocente.trim(),
        colegio_id: centroIdFinal,
        rol: 'profesor',
      })
      if (perfilError) throw perfilError

      setColegioId(centroIdFinal)
      await cargarPerfil()
      setMensaje({ texto: 'Perfil guardado. Estos datos se usarán en los boletines.', tipo: 'exito' })
    } catch (error) {
      console.error(error)
      setMensaje({ texto: 'No se pudo guardar. Verifica que los campos SQL ya existan en Supabase.', tipo: 'error' })
    } finally {
      setGuardando(false)
    }
  }

  const cambiarPassword = async (event: React.FormEvent) => {
    event.preventDefault()
    setMensajePassword({ texto: '', tipo: '' })

    const actual = passwordActual
    const nueva = passwordNueva
    const confirmacion = passwordConfirmacion

    if (!emailUsuario) {
      setMensajePassword({ texto: 'No se pudo confirmar el correo de la sesión activa.', tipo: 'error' })
      return
    }

    if (!actual || !nueva || !confirmacion) {
      setMensajePassword({ texto: 'Completa los tres campos de contraseña.', tipo: 'error' })
      return
    }

    if (nueva.length < MINIMO_CONTRASENA) {
      setMensajePassword({ texto: ayudaContrasena, tipo: 'error' })
      return
    }

    if (nueva !== confirmacion) {
      setMensajePassword({ texto: 'La confirmación no coincide con la nueva contraseña.', tipo: 'error' })
      return
    }

    if (actual === nueva) {
      setMensajePassword({ texto: 'La nueva contraseña debe ser diferente a la actual.', tipo: 'error' })
      return
    }

    setGuardandoPassword(true)
    setMensajePassword({ texto: 'Validando contraseña actual...', tipo: 'info' })

    try {
      const { error: validacionError } = await supabase.auth.signInWithPassword({
        email: emailUsuario,
        password: actual,
      })

      if (validacionError) {
        setMensajePassword({ texto: 'La contraseña actual no es correcta.', tipo: 'error' })
        return
      }

      const { error: cambioError } = await supabase.auth.updateUser({ password: nueva })
      if (cambioError) throw cambioError

      setPasswordActual('')
      setPasswordNueva('')
      setPasswordConfirmacion('')
      ocultarContrasenas()
      setMensajePassword({ texto: 'Contraseña actualizada correctamente.', tipo: 'exito' })
    } catch (error) {
      console.error(error)
      setMensajePassword({ texto: 'No se pudo actualizar la contraseña. Intenta nuevamente.', tipo: 'error' })
    } finally {
      setGuardandoPassword(false)
    }
  }

  const ocultarContrasenas = () => {
    setMostrarPasswordActual(false)
    setMostrarPasswordNueva(false)
    setMostrarPasswordConfirmacion(false)
  }

  if (cargando) return <p role="status" className="p-6 text-sm text-slate-600">Cargando perfil…</p>

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6 lg:p-8">
      <header>
        <p className="text-sm font-semibold text-blue-800">Cuenta docente</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">Perfil del maestro</h1>
        <p className="mt-1 text-sm text-slate-600">Actualiza tus datos para los boletines o administra tu contraseña de ELINE.</p>
      </header>

      <AccesoElineIA />

      <div className="grid max-w-md grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1" role="group" aria-label="Opciones del perfil">
        {([['datos', 'Datos y centro'], ['seguridad', 'Seguridad']] as const).map(([id, nombre]) => (
          <button key={id} type="button" aria-pressed={vista === id} aria-controls={'perfil-' + id}
            onClick={() => { ocultarContrasenas(); setVista(id) }}
            className={accion + (vista === id ? ' bg-white text-blue-800 shadow-sm' : ' text-slate-700 hover:bg-white/70')}>
            {nombre}
          </button>
        ))}
      </div>

      <form onSubmit={guardarPerfil} id="perfil-datos" hidden={vista !== 'datos'} className="space-y-4">
        <section className={bloque} aria-labelledby="perfil-docente">
          <h2 id="perfil-docente" className="text-lg font-bold text-slate-950">Datos del docente</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Campo label="Nombre completo" value={nombreDocente} onChange={setNombreDocente} autoComplete="name" required />
            <div className="min-w-0">
              <label htmlFor="perfil-correo" className={labelClase}>Correo de acceso</label>
              <input id="perfil-correo" className={campoBase + ' bg-slate-50 text-slate-700'} value={emailUsuario} type="email" readOnly />
            </div>
          </div>
        </section>

        <section className={bloque} aria-labelledby="perfil-centro">
          <h2 id="perfil-centro" className="text-lg font-bold text-slate-950">Centro educativo</h2>
          <p className="mt-1 text-sm text-slate-600">Los datos de esta sección aparecen en la portada del informe de aprendizaje.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="min-w-0 sm:col-span-2">
              <label htmlFor="perfil-centro-asociado" className={labelClase}>Centro asociado</label>
              <select id="perfil-centro-asociado" className={campoBase} value={colegioId} onChange={e => manejarCambioCentro(e.target.value)}>
                <option value="">Crear nuevo centro</option>
                {colegios.map(centro => <option key={centro.id} value={centro.id}>{centro.nombre}</option>)}
              </select>
            </div>
            <Campo label="Nombre del centro educativo" value={nombreCentro} onChange={setNombreCentro} autoComplete="organization" required />
            <Campo label="Código del centro" value={codigoCentro} onChange={setCodigoCentro} />
            <Campo label="Teléfono del centro" value={telefonoCentro} onChange={setTelefonoCentro} type="tel" />
            <Campo label="Tanda general del centro" value={tanda} onChange={setTanda} />
            <Campo label="Regional educativa" value={regionalEducacion} onChange={setRegionalEducacion} />
            <Campo label="Distrito educativo" value={distritoEducativo} onChange={setDistritoEducativo} />
            <Campo label="Provincia" value={provincia} onChange={setProvincia} />
            <Campo label="Municipio" value={municipio} onChange={setMunicipio} />
          </div>
          <div className="mt-5 flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <MensajePerfil mensaje={mensaje} />
            <button type="submit" disabled={guardando} className={accion + ' shrink-0 bg-blue-700 text-white hover:bg-blue-800'}>
              {guardando ? 'Guardando…' : 'Guardar perfil'}
            </button>
          </div>
        </section>
      </form>

      <form onSubmit={cambiarPassword} id="perfil-seguridad" hidden={vista !== 'seguridad'}>
        <section className={bloque} aria-labelledby="perfil-password">
          <h2 id="perfil-password" className="text-lg font-bold text-slate-950">Cambiar contraseña</h2>
          <p className="mt-1 text-sm text-slate-600">{ayudaContrasena}</p>
          <input name="username" autoComplete="username" value={emailUsuario} readOnly type="email" tabIndex={-1} className="sr-only" aria-label="Correo de esta cuenta" />
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <CampoPassword label="Contraseña actual" value={passwordActual} onChange={setPasswordActual}
                visible={mostrarPasswordActual} onToggle={() => setMostrarPasswordActual(prev => !prev)} autoComplete="current-password" />
            </div>
            <CampoPassword label="Nueva contraseña" value={passwordNueva} onChange={setPasswordNueva}
              visible={mostrarPasswordNueva} onToggle={() => setMostrarPasswordNueva(prev => !prev)} autoComplete="new-password" />
            <CampoPassword label="Confirmar nueva contraseña" value={passwordConfirmacion} onChange={setPasswordConfirmacion}
              visible={mostrarPasswordConfirmacion} onToggle={() => setMostrarPasswordConfirmacion(prev => !prev)} autoComplete="new-password" />
          </div>
          <div className="mt-5 flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <MensajePerfil mensaje={mensajePassword} />
            <button type="submit" disabled={guardandoPassword} className={accion + ' shrink-0 bg-blue-700 text-white hover:bg-blue-800'}>
              {guardandoPassword ? 'Actualizando…' : 'Actualizar contraseña'}
            </button>
          </div>
        </section>
      </form>
    </div>
  )
}

function MensajePerfil({ mensaje }: { mensaje: Mensaje }) {
  return <p className={'min-w-0 text-sm font-medium ' + (
    mensaje.tipo === 'error' ? 'text-red-800' : mensaje.tipo === 'exito' ? 'text-emerald-800' : 'text-slate-600'
  )} role="status" aria-live="polite">{mensaje.texto}</p>
}

function Campo({ label, value, onChange, required, autoComplete, type = 'text' }: {
  label: string; value: string; onChange: (value: string) => void
  required?: boolean; autoComplete?: string; type?: 'text' | 'tel'
}) {
  const id = useId()
  return <div className="min-w-0">
    <label htmlFor={id} className={labelClase}>{label}</label>
    <input id={id} type={type} className={campoBase} value={value} required={required}
      autoComplete={autoComplete} onChange={e => onChange(e.target.value)} />
  </div>
}

function CampoPassword({ label, value, onChange, visible, onToggle, autoComplete }: {
  label: string; value: string; onChange: (value: string) => void
  visible: boolean; onToggle: () => void; autoComplete: string
}) {
  const id = useId()
  const etiqueta = (visible ? 'Ocultar: ' : 'Mostrar: ') + label
  return <div className="min-w-0">
    <label htmlFor={id} className={labelClase}>{label}</label>
    <div className="flex min-w-0 gap-2">
      <input id={id} type={visible ? 'text' : 'password'} className={campoBase} value={value}
        onChange={e => onChange(e.target.value)} autoComplete={autoComplete} autoCapitalize="none" spellCheck={false}
        minLength={autoComplete === "new-password" ? MINIMO_CONTRASENA : undefined} />
      <button type="button" aria-label={etiqueta} aria-controls={id} onClick={onToggle}
        className={accion + ' shrink-0 border border-slate-300 bg-white px-3 text-slate-700 hover:bg-slate-100'}>
        {visible ? 'Ocultar' : 'Mostrar'}
      </button>
    </div>
  </div>
}
