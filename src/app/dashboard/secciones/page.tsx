'use client'

import Link from 'next/link'
import { useState, useEffect, useRef, useCallback } from 'react'
import { anoEscolarCerrado } from '../../../lib/ano-escolar'
import { areasPrimaria } from '../../../lib/asignaturas-notas'
import { horarioDocente, normalizarAnoEscolar, turnos } from '../../../lib/tandas-seccion'
import { bajaSegura } from '../../../lib/bajas-seguras'
import { supabase } from '../../../lib/supabase'

type Seccion = { id: string; grado: string; identificador: string; tanda: string | null; ano_escolar: string | null; areas_docente?: string[] | null }

const grados = ['1ro', '2do', '3ro', '4to', '5to', '6to']
const boton = 'inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-60'
const primario = boton + ' bg-blue-700 text-white hover:bg-blue-800'
const secundario = boton + ' border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
const campo = 'min-h-12 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-950 focus-visible:outline-2 focus-visible:outline-blue-700'
const etiqueta = 'mb-1.5 block text-sm font-semibold text-slate-800'

export default function MisSecciones() {
  const [secciones, setSecciones] = useState<Seccion[]>([])
  const [cargando, setCargando] = useState(true)
  const [mensaje, setMensaje] = useState({ texto: '', tipo: '' })

  const [grado, setGrado] = useState('')
  const [identificador, setIdentificador] = useState('')
  const [seleccion, setSeleccion] = useState<string[] | null>(null)
  const [tanda, setTanda] = useState('Matutina')
  const [anoEscolar, setAnoEscolar] = useState('')
  const [seccionEditando, setSeccionEditando] = useState<Seccion | null>(null)

  const [formularioAbierto, setFormularioAbierto] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [eliminando, setEliminando] = useState<string | null>(null)
  const [errorCarga, setErrorCarga] = useState(false)
  const tituloFormulario = useRef<HTMLHeadingElement>(null)
  const volverA = useRef<HTMLElement | null>(null)
  const [userId, setUserId] = useState<string | null>(null)

  const cargarSecciones = useCallback(async (id: string) => {
    setErrorCarga(false)
    try {
      const { data, error } = await supabase
        .from('secciones')
        .select('*')
        .eq('user_id', id)
        .order('grado', { ascending: true })
        .order('identificador', { ascending: true })
        .order('ano_escolar', { ascending: false })

      if (error) throw error
      setSecciones(data || [])
    } catch {
      setErrorCarga(true)
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    let vigente = true
    void supabase.auth.getSession().then(({ data: { session } }) => {
      if (!vigente) return
      if (session) {
        setUserId(session.user.id)
        void cargarSecciones(session.user.id)
      } else {
        setCargando(false)
      }
    })
    return () => { vigente = false }
  }, [cargarSecciones])

  const limpiarFormulario = () => {
    setSeleccion(null)
    setGrado('')
    setIdentificador('')
    setTanda('Matutina')
    setAnoEscolar('')
    setSeccionEditando(null)
  }

  const mostrarFormulario = (disparador: HTMLElement) => {
    volverA.current = disparador
    setMensaje({ texto: '', tipo: '' })
    setFormularioAbierto(true)
    if (formularioAbierto) tituloFormulario.current?.focus()
  }

  useEffect(() => {
    if (formularioAbierto) tituloFormulario.current?.focus()
  }, [formularioAbierto])

  useEffect(() => {
    if (formularioAbierto || guardando) return
    volverA.current?.focus()
    volverA.current = null
  }, [formularioAbierto, guardando])

  const cerrarFormulario = () => {
    setFormularioAbierto(false)
    limpiarFormulario()
  }

  const editarSeccion = (seccion: Seccion, disparador: HTMLElement) => {
    setSeccionEditando(seccion)
    setSeleccion(seccion.areas_docente ?? null)
    setGrado(seccion.grado || '')
    setIdentificador(seccion.identificador || '')
    setTanda(seccion.tanda || 'Matutina')
    setAnoEscolar(seccion.ano_escolar || '')
    mostrarFormulario(disparador)
  }

  const anoValido = normalizarAnoEscolar(anoEscolar).valor
  const horario = horarioDocente(secciones, anoValido, seccionEditando?.id)
  const materias = areasPrimaria(grado)
  const incompleta = seleccion !== null && seleccion.length === 0
  const rotativa = seleccion !== null && seleccion.length < materias.length
  const permite = (t: string) => rotativa || horario.permite(t)
  const elegida = permite(tanda) ? tanda : ''
  const aviso = rotativa ? 'Las asignaturas seleccionadas no ocupan una jornada completa.'
    : horario.aviso || (elegida === 'Jornada Extendida' ? 'Ocupa mañana y tarde. Puedes añadir una sección completa nocturna.' : '')
  const cambiarGrado = (valor: string) => {
    setGrado(valor)
    const posibles = areasPrimaria(valor)
    setSeleccion(previa => previa?.filter(a => posibles.includes(a)) ?? null)
  }
  const cambiarAno = (valor: string) => {
    setAnoEscolar(valor)
    const control = horarioDocente(secciones, normalizarAnoEscolar(valor).valor, seccionEditando?.id)
    if (!seccionEditando && !rotativa && control.soloNoche) setTanda('Nocturna')
  }

  const normalizarAnoEnFormulario = () => {
    const resultado = normalizarAnoEscolar(anoEscolar)
    if (resultado.valor) setAnoEscolar(resultado.valor)
  }

  const agregarSeccion = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!userId || guardando || eliminando) return

    setGuardando(true)
    setMensaje({ texto: 'Guardando…', tipo: 'info' })

    try {
      const anoNormalizado = normalizarAnoEscolar(anoEscolar)
      if (anoNormalizado.error) {
        setMensaje({ texto: anoNormalizado.error, tipo: 'error' })
        return
      }

      const gradoNormalizado = grado.trim()
      const identificadorNormalizado = identificador.trim().toUpperCase()
      // Otra pestaña pudo cambiar el horario mientras se llenaba el formulario.
      const { data: actuales, count, error: fallo } = await supabase.from('secciones')
        .select('*', { count: 'exact' }).eq('user_id', userId)
      if (fallo || !actuales || actuales.length !== count) {
        setMensaje({ texto: 'No se pudo verificar tu horario. Reintenta antes de guardar.', tipo: 'error' })
        return
      }
      setSecciones(actuales)
      if (seccionEditando) {
        const actual = actuales.find(s => s.id === seccionEditando.id)
        if (!actual || actual.grado !== seccionEditando.grado || actual.identificador !== seccionEditando.identificador ||
          actual.ano_escolar !== seccionEditando.ano_escolar || actual.tanda !== seccionEditando.tanda ||
          JSON.stringify(actual.areas_docente) !== JSON.stringify(seccionEditando.areas_docente)) {
          setMensaje({ texto: 'La sección cambió. Cancela la edición y vuelve a abrirla.', tipo: 'error' })
          return
        }
      }
      const control = horarioDocente(actuales, anoNormalizado.valor, seccionEditando?.id)
      if (incompleta || seleccion?.some(a => !materias.includes(a))) {
        setMensaje({ texto: 'Marca al menos una asignatura válida para el grado.', tipo: 'error' })
        return
      }
      if (!elegida || (!rotativa && !control.permite(elegida))) {
        setMensaje({ texto: control.aviso || 'Selecciona una tanda válida.', tipo: 'error' })
        return
      }
      const tandaNormalizada = elegida
      const existe = actuales.find(s =>
        s.id !== seccionEditando?.id &&
        s.grado === gradoNormalizado &&
        String(s.identificador || '').trim().toUpperCase() === identificadorNormalizado &&
        (s.tanda || 'Matutina') === tandaNormalizada &&
        normalizarAnoEscolar(s.ano_escolar ?? '').valor === anoNormalizado.valor
      )
      if (existe) {
        setMensaje({ texto: 'Ya tienes registrada esta misma sección, tanda y año escolar.', tipo: 'error' })
        return
      }

      const payload = {
        grado: gradoNormalizado,
        identificador: identificadorNormalizado,
        tanda: tandaNormalizada,
        areas_docente: rotativa ? materias.filter(a => seleccion.includes(a)) : null,
        ano_escolar: anoNormalizado.valor,
      }
      const { data: guardada, error } = seccionEditando
        ? await supabase.from('secciones').update(payload).eq('id', seccionEditando.id).eq('user_id', userId).select('id').single()
        : await supabase.from('secciones').insert([{ ...payload, user_id: userId }]).select('id').single()

      if (error?.message === 'ELINE_TANDA_EXTENDIDA') {
        await cargarSecciones(userId)
        setMensaje({ texto: 'El horario cambió. La jornada extendida solo admite una sección nocturna adicional.', tipo: 'error' })
        return
      }
      if (error || !guardada?.id) throw Error('Sin confirmación')

      setMensaje({ texto: seccionEditando ? 'Sección actualizada.' : 'Sección creada.', tipo: 'exito' })
      cerrarFormulario()
      await cargarSecciones(userId)
    } catch {
      setMensaje({ texto: 'No se pudo guardar la sección.', tipo: 'error' })
    } finally {
      setGuardando(false)
    }
  }
  const eliminarSeccion = async ({ id, ano_escolar }: Seccion, nombreCompleto: string) => {
    if (!userId || guardando || eliminando) return
    if (!window.confirm(`¿Eliminar la sección ${nombreCompleto}? Solo se permite si está vacía, sin estudiantes activos ni retirados y sin registros asociados.`)) return

    setEliminando(id)
    try {
      const motivo = await bajaSegura({ tipo: 'seccion', id }, ano_escolar)
      if (motivo) {
        setMensaje({ texto: motivo, tipo: 'error' })
        window.alert(motivo)
        return
      }
      setSecciones(actual => actual.filter(sec => sec.id !== id))

      // Si elimina la sección activa, la quitamos de la memoria
      if (localStorage.getItem('ultimaSeccionActiva') === id) {
        localStorage.removeItem('ultimaSeccionActiva')
      }

      await cargarSecciones(userId)
      setMensaje({ texto: 'Sección eliminada.', tipo: 'exito' })
    } catch {
      setMensaje({ texto: 'Actualiza la página para comprobar la lista de secciones.', tipo: 'error' })
    } finally {
      setEliminando(null)
    }
  }

  if (cargando) return <p role="status" className="p-4 text-sm text-slate-600 md:p-8">Cargando tus secciones…</p>
  const mensajeVisible = mensaje.texto ? (
    <p role={mensaje.tipo === 'error' ? 'alert' : 'status'} className={`rounded-lg border px-3 py-2.5 text-sm font-medium ${
      mensaje.tipo === 'error' ? 'border-red-200 bg-red-50 text-red-800' :
      mensaje.tipo === 'exito' ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-blue-200 bg-blue-50 text-blue-900'
    }`}>{mensaje.texto}</p>
  ) : null

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 md:p-8">
      <header className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-blue-800">Panel docente</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">Mis secciones</h1>
          <p className="mt-1 text-sm text-slate-600">Organiza tus grados, tandas y años escolares.</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row lg:shrink-0">
          <Link className={primario + ' gap-2 text-center sm:flex-1 lg:flex-none'} href="/dashboard/equipo">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-5 shrink-0">
              <circle cx="9" cy="8" r="3.5" />
              <path d="M2 20v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M16 5a3.5 3.5 0 0 1 0 6.5M18 14a6 6 0 0 1 4 5.5" />
            </svg>
            Lista compartida · Boletines
          </Link>
          <button
            type="button" aria-expanded={formularioAbierto} aria-controls={formularioAbierto ? 'formulario-seccion' : undefined}
            className={primario + ' sm:flex-1 lg:flex-none'} disabled={!userId || errorCarga || guardando || !!eliminando}
            onClick={e => { limpiarFormulario(); mostrarFormulario(e.currentTarget) }}
          >
            + Nueva sección
          </button>
        </div>
      </header>

      {errorCarga && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 p-3">
          <p role="alert" className="text-sm font-semibold text-red-800">No se pudieron cargar tus secciones.</p>
          {userId && <button type="button" className={secundario} onClick={() => { setCargando(true); void cargarSecciones(userId) }}>Reintentar</button>}
        </div>
      )}

      {formularioAbierto ? (
        <section id="formulario-seccion" aria-labelledby="titulo-formulario-seccion" className="scroll-mt-4 rounded-xl border border-blue-200 bg-white p-4 sm:p-5">
          <h2 ref={tituloFormulario} tabIndex={-1} id="titulo-formulario-seccion" className="text-lg font-semibold text-slate-950 focus:outline-none">
            {seccionEditando ? `Editar sección: ${seccionEditando.grado} ${seccionEditando.identificador}` : 'Nueva sección'}
          </h2>
          <p className="mt-1 text-sm text-slate-600">El grado y el año escolar identifican el registro que usarás en ELINE.</p>
          <form onSubmit={agregarSeccion} className="mt-4 space-y-4">
            <fieldset disabled={guardando} className="grid min-w-0 gap-4 sm:grid-cols-2">
              <div className="min-w-0">
                <label className={etiqueta} htmlFor="seccion-grado">Grado</label>
                <select id="seccion-grado" required value={grado} onChange={e => cambiarGrado(e.target.value)} className={campo}>
                  <option value="">Selecciona el grado</option>
                  {grados.map((valor, i) => <option value={valor} key={valor}>{i + 1}.º de Primaria</option>)}
                </select>
              </div>
              <div className="min-w-0">
                <label className={etiqueta} htmlFor="seccion-letra">Letra de la sección</label>
                <input id="seccion-letra" type="text" required maxLength={2} autoCapitalize="characters" autoComplete="off"
                  value={identificador} onChange={e => setIdentificador(e.target.value.toUpperCase())} placeholder="Ej.: A" className={campo + ' uppercase'}/>
              </div>
              <div className="min-w-0">
                <label className={etiqueta} htmlFor="seccion-ano">Año escolar</label>
                <input id="seccion-ano" type="text" required autoComplete="off" aria-describedby="seccion-ano-ayuda"
                  value={anoEscolar} onChange={e => cambiarAno(e.target.value)} onBlur={normalizarAnoEnFormulario}
                  placeholder="Ej.: 2026-2027" className={campo}/>
                <p id="seccion-ano-ayuda" className="mt-1.5 text-xs leading-relaxed text-slate-600">Puedes escribir 2627 o 26-27; se ajustará a 2026-2027.</p>
              </div>
              <div className="min-w-0">
                <label className={etiqueta} htmlFor="seccion-tanda">Tanda</label>
                <select id="seccion-tanda" required value={elegida} onChange={e => setTanda(e.target.value)}
                  aria-describedby="ayuda-tanda" className={campo}>
                  {!elegida && <option value="" disabled>Selecciona otra tanda</option>}
                  {turnos.map((t, i) => <option value={t} key={t} disabled={!permite(t)}>
                    {['Matutina (mañana)', 'Vespertina (tarde)', 'Jornada Extendida', 'Nocturna (noche)'][i]}
                  </option>)}
                </select>
                <p id="ayuda-tanda" role="status" className="mt-1.5 text-sm leading-relaxed text-teal-900">
                  {aviso}
                </p>
              </div>
            </fieldset>
            {grado && <fieldset disabled={guardando} className="min-w-0 space-y-3 rounded-xl border border-slate-200 p-3">
              <legend className="px-1 text-sm font-semibold text-slate-900">¿Qué asignaturas impartes?</legend>
              <div className="flex flex-wrap gap-2">
                <button type="button" aria-pressed={seleccion === null} className={seleccion === null ? primario : secundario}
                  onClick={() => { setSeleccion(null); if (horario.soloNoche) setTanda('Nocturna') }}>Todas</button>
                <button type="button" aria-pressed={seleccion !== null} className={seleccion !== null ? primario : secundario}
                  onClick={() => setSeleccion(seleccion ?? [])}>Solo algunas</button>
              </div>
              {seleccion !== null && <>
                <div className="grid gap-1 sm:grid-cols-2">
                  {materias.map(area => <label key={area} className="flex min-h-11 items-center gap-2 rounded-lg bg-slate-50 p-2 text-sm font-medium text-slate-900">
                    <input type="checkbox" className="size-5 shrink-0 accent-blue-700" checked={seleccion.includes(area)}
                      onChange={e => setSeleccion(e.target.checked ? [...seleccion, area] : seleccion.filter(a => a !== area))} />
                    {area}
                  </label>)}
                </div>
                <p role="status" className="text-sm text-slate-700">{incompleta ? 'Marca al menos una asignatura.' :
                  !rotativa ? 'Al marcarlas todas, cuenta como sección completa.' :
                  'En Inicio, Notas y las plantillas de notas verás solo las asignaturas elegidas. Las demás notas se conservan.'}</p>
              </>}
            </fieldset>}
            {mensajeVisible}
            <div className="grid grid-cols-1 gap-2 min-[420px]:flex min-[420px]:flex-wrap">
              <button type="submit" disabled={guardando || incompleta || !elegida || errorCarga} className={primario}>
                {guardando ? 'Guardando…' : seccionEditando ? 'Guardar cambios' : 'Crear sección'}
              </button>
              <button type="button" disabled={guardando} className={secundario} onClick={() => {
                cerrarFormulario()
                setMensaje({ texto: '', tipo: '' })
              }}>Cancelar</button>
            </div>
          </form>
        </section>
      ) : mensajeVisible}

      <section aria-labelledby="titulo-lista-secciones" className="space-y-3">
        <div>
          <h2 id="titulo-lista-secciones" className="text-lg font-semibold text-slate-950">Secciones registradas</h2>
          <p className="mt-0.5 text-sm text-slate-600">Puedes repetir grado, sección y tanda en otro año escolar.</p>
        </div>
        {secciones.length ? (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {secciones.map(sec => {
              const cerrada = anoEscolarCerrado(sec.ano_escolar)
              const grupo = `${sec.grado} ${sec.identificador}`
              const contexto = `${grupo}, ${sec.tanda || 'Matutina'}, ${sec.ano_escolar || 'año sin definir'}`
              return (
                <li key={sec.id} className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-950">{grupo}</h3>
                    {cerrada && <span className="rounded-md bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-900">Año cerrado · Solo lectura</span>}
                  </div>
                  <dl className="my-3 grid grid-cols-2 gap-2 text-sm">
                    <div className="min-w-0"><dt className="text-xs text-slate-600">Tanda</dt><dd className="mt-0.5 font-medium text-slate-900">{sec.tanda || 'Matutina'}</dd></div>
                    <div className="min-w-0"><dt className="text-xs text-slate-600">Año escolar</dt><dd className="mt-0.5 break-words font-medium text-slate-900">{sec.ano_escolar || 'Sin definir'}</dd></div>
                  </dl>
                  {sec.areas_docente?.length ? <p className="mb-3 text-sm font-medium text-teal-900">Solo: {sec.areas_docente.join(' · ')}</p> : null}
                  {!cerrada && (
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-slate-100 pt-3">
                      <button type="button" className={secundario} aria-label={`Editar sección ${contexto}`}
                        disabled={guardando || !!eliminando} onClick={e => editarSeccion(sec, e.currentTarget)}>Editar</button>
                      <button type="button"
                        className={boton + ' border border-transparent text-red-800 hover:bg-red-50'}
                        aria-label={`Eliminar sección ${contexto}`}
                        disabled={guardando || !!eliminando || formularioAbierto}
                        onClick={() => void eliminarSeccion(sec, contexto)}>{eliminando === sec.id ? 'Eliminando…' : 'Eliminar'}</button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        ) : !errorCarga && (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-600">
            Aún no tienes secciones. Usa «Nueva sección» para registrar la primera.
          </p>
        )}
      </section>
    </div>
  )
}
