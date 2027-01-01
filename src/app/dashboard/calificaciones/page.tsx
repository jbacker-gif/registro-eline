'use client'

import { IconoAsignatura } from '../icono-asignatura'
import { resumenAvanceNotas, estudianteActivoEnAvance, type EstudianteAvance } from '../../../lib/avance-notas'
import { useEffect, useMemo, useRef, useState } from 'react'
import { asignaturasDocente, normalizarAsignatura, resolverAsignaturaDeCelda, type AsignaturaNotas } from '../../../lib/asignaturas-notas'
import { anoEscolarCerrado } from '../../../lib/ano-escolar'
import { supabase } from '../../../lib/supabase'
import { claveNota, guardarNotasSeguras, leerNotasSeguras, valorNota, type CambioNota, type PeriodoNota } from '../../../lib/notas-seguras'

type Estudiante = { id: string; nombre_completo: string; numero_orden: number; estado: string | null }
type Seccion = { id: string; grado: string; identificador: string; nivel: string | null; tanda: string | null; ano_escolar: string | null }
type Borrador = Omit<CambioNota, 'nueva_nota'> & { valor: string; retiroRPAuto?: true; borradorRPAnterior?: string }
const periodos = ['P1', 'P2', 'P3', 'P4'] as const
const nombresPeriodo = { P1: 'Primer período', P2: 'Segundo período', P3: 'Tercer período', P4: 'Cuarto período' }
const ordenMaterias = ['lengua_espanola', 'matematica', 'ciencias_sociales', 'ciencias_de_la_naturaleza', 'ingles', 'educacion_fisica', 'educacion_artistica', 'formacion_integral_humana_y_religiosa']
const prioridadMateria = (nombre: string) => {
  const indice = ordenMaterias.indexOf(normalizarAsignatura(nombre))
  return indice < 0 ? ordenMaterias.length : indice
}
const competencias = ['C1', 'C2', 'C3'] as const
const etiqueta = { C1: 'Competencia 1', C2: 'Competencia 2', C3: 'Competencia 3' }
const retirado = (e: Estudiante) => (e.estado ?? '').trim().toLowerCase() === 'retirado'
const linkClase = 'inline-flex min-h-11 items-center rounded-xl border border-teal-200 bg-white px-3 text-sm font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-teal-800'

export default function MatrizCalificaciones() {
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')
  const [errorCarga, setErrorCarga] = useState('')
  const [seccion, setSeccion] = useState<Seccion | null>(null)
  const [docenteId, setDocenteId] = useState('')
  const [asignaturas, setAsignaturas] = useState<AsignaturaNotas[]>([])
  const [asignatura, setAsignatura] = useState<AsignaturaNotas | null>(null)
  const [estudiantes, setEstudiantes] = useState<Estudiante[]>([])
  const [base, setBase] = useState<Map<string, number | null>>(new Map())
  const [borradores, setBorradores] = useState<Record<string, Borrador>>({})
  const [vista, setVista] = useState<PeriodoNota | 'RESUMEN'>('P1')
  const [periodoElegido, setPeriodoElegido] = useState<PeriodoNota>('P1')
  const [busqueda, setBusqueda] = useState('')
  const [soloPendientes, setSoloPendientes] = useState(false)
  const [competenciaMovil, setCompetenciaMovil] = useState<(typeof competencias)[number]>('C1')
  const [retorno, setRetorno] = useState<{ enlace: string; alumno: string; competencia: string } | null>(null)
  const guardado = useRef(false)
  const anoCerrado = anoEscolarCerrado(seccion?.ano_escolar)
  const soloLectura = anoCerrado || !seccion?.ano_escolar
  const esPrimerCiclo = ['1ro', '2do'].includes(seccion?.grado ?? '')
  const entradas = useMemo(() => Object.values(borradores), [borradores])
  const invalidas = entradas.filter(item => valorNota(item.valor) === undefined).length

  useEffect(() => {
    let activo = true
    const cargar = async () => {
      try {
        const params = new URLSearchParams(window.location.search)
        const secId = params.get('seccion_id') || localStorage.getItem('ultimaSeccionActiva')
        const periodoInicial = periodos.find(periodo => periodo === params.get('periodo'))
        if (periodoInicial) { setVista(periodoInicial); setPeriodoElegido(periodoInicial) }
        if (params.get('desde') === 'boletines' && secId && periodoInicial) {
          const competencia = competencias.find(c => c === params.get('competencia'))
          const alumno = params.get('estudiante_id')
          if (competencia && alumno) {
            setCompetenciaMovil(competencia)
            const volver = new URLSearchParams({ seccion_id: secId, periodo: periodoInicial, volver: 'notas' })
            if (params.get('modo') === 'anual') volver.set('modo', 'anual')
            setRetorno({ enlace: '/dashboard/boletines?' + volver, alumno, competencia })
          }
        }
        const materia = params.get('asignatura_id') || params.get('materia')
        const { data: { session } } = await supabase.auth.getSession()
        if (!secId || !session) throw new Error('Selecciona una sección en Inicio e inicia sesión.')
        const [sec, materias] = await Promise.all([
          supabase.from('secciones').select('id,grado,identificador,nivel,tanda,ano_escolar,areas_docente').eq('id', secId).eq('user_id', session.user.id).single(),
          supabase.from('asignaturas').select('id,nombre').order('nombre'),
        ])
        if (sec.error || !sec.data || materias.error || !materias.data) throw new Error('No se pudo confirmar el acceso a esta sección y sus asignaturas.')
        if (!activo) return
        setSeccion(sec.data as Seccion)
        setDocenteId(session.user.id)
        const disponibles = asignaturasDocente(materias.data, sec.data)
        setAsignaturas(disponibles)
        if (!materia) return
        const elegida = disponibles.find(item => item.ids.includes(materia) || item.aliases.includes(normalizarAsignatura(materia)))
        if (!elegida) throw new Error('Esa asignatura no está disponible para esta sección. Elige una de la lista.')
        const lista = await supabase.from('estudiantes').select('id,nombre_completo,numero_orden,estado')
          .eq('seccion_id', secId).eq('user_id', session.user.id).order('numero_orden')
        if (lista.error || !lista.data) throw new Error('No se pudo cargar la lista de estudiantes. No se pueden editar notas.')
        if (!sec.data.ano_escolar) throw new Error('No se pudo verificar el año escolar; no se pueden cargar estas notas.')
        const notas = await leerNotasSeguras(supabase, secId, session.user.id, sec.data.ano_escolar, { asignaturas: elegida.ids })
        // No abrir la matriz si la misma celda está guardada bajo dos IDs.
        for (const clave of notas.keys()) {
          const [estudiante_id, , periodo, competencia] = JSON.parse(clave)
          resolverAsignaturaDeCelda(elegida, asignatura_id =>
            notas.has(claveNota({ estudiante_id, asignatura_id, periodo, competencia })))
        }
        if (!activo) return
        setAsignatura(elegida)
        setEstudiantes(lista.data as Estudiante[])
        setBase(notas)
      } catch (causa) {
        if (activo) setErrorCarga(causa instanceof Error ? causa.message : 'No se pudieron cargar las notas.')
      } finally {
        if (activo) setCargando(false)
      }
    }
    void cargar()
    return () => { activo = false }
  }, [])

  useEffect(() => {
    if (!entradas.length) return
    const proteger = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    const protegerNavegacion = (e: Event) => {
      if (e.defaultPrevented || !window.confirm('Hay notas sin guardar. ¿Salir y descartar estos cambios?')) e.preventDefault()
    }
    window.addEventListener('beforeunload', proteger)
    window.addEventListener('eline:antes-navegar', protegerNavegacion)
    return () => {
      window.removeEventListener('beforeunload', proteger)
      window.removeEventListener('eline:antes-navegar', protegerNavegacion)
    }
  }, [entradas.length])

  useEffect(() => {
    if (!retorno || cargando || !asignatura) return
    const frame = requestAnimationFrame(() => {
      const campo = Array.from(document.querySelectorAll<HTMLInputElement>('input[data-estudiante][data-competencia]'))
        .find(el => el.dataset.estudiante === retorno.alumno && el.dataset.competencia === retorno.competencia && el.getClientRects().length)
      campo?.scrollIntoView({ block: 'center', inline: 'nearest' })
      campo?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [retorno, cargando, asignatura])

  const datosCelda = (e: Estudiante, periodo: PeriodoNota, competencia: string) => {
    const celda = { estudiante_id: e.id, periodo, competencia }
    const id = asignatura && resolverAsignaturaDeCelda(asignatura, asignatura_id =>
      base.has(claveNota({ ...celda, asignatura_id })))
    return { ...celda, asignatura_id: id ?? '' }
  }
  const obtener = (e: Estudiante, periodo: PeriodoNota, competencia: string) => {
    const clave = claveNota(datosCelda(e, periodo, competencia))
    return borradores[clave]?.valor ?? String(base.get(clave) ?? '')
  }
  const editar = (e: Estudiante, periodo: PeriodoNota, competencia: string, valor: string) => {
    if (guardado.current || soloLectura || retirado(e)) return
    const nota = valorNota(valor)
    const celda = datosCelda(e, periodo, competencia)
    const clave = claveNota(celda)
    const notaEsperada = base.get(clave) ?? null
    setBorradores(actuales => {
      const siguiente = { ...actuales }
      if (nota === notaEsperada) delete siguiente[clave]
      else siguiente[clave] = { ...celda, valor, nota_esperada: notaEsperada }
      // Mantener la regla previa de RP, pero tratar su retiro como una segunda celda explícita.
      if (!competencia.endsWith('_RP') && !esPrimerCiclo) {
        const rp = datosCelda(e, periodo, competencia + '_RP')
        const claveRp = claveNota(rp)
        const anterior = base.get(claveRp) ?? null
        const borrador = actuales[claveRp]
        if (typeof nota === 'number' && nota >= 65 && (borrador || anterior !== null)) {
          siguiente[claveRp] = { ...rp, valor: '', nota_esperada: anterior, retiroRPAuto: true,
            borradorRPAnterior: borrador?.retiroRPAuto ? borrador.borradorRPAnterior : borrador?.valor }
        } else if (borrador?.retiroRPAuto) {
          if (borrador.borradorRPAnterior !== undefined) {
            siguiente[claveRp] = { ...rp, valor: borrador.borradorRPAnterior, nota_esperada: anterior }
          } else delete siguiente[claveRp]
        }
      }
      return siguiente
    })
    setMensaje('')
  }

  const ahoraGuardar = async () => {
    if (guardado.current || soloLectura || !seccion?.ano_escolar || !entradas.length || invalidas) return
    const cambios: CambioNota[] = entradas
      .filter(({ valor, nota_esperada }) => valorNota(valor) !== nota_esperada)
      .map(({ valor, estudiante_id, asignatura_id, periodo, competencia, nota_esperada }) =>
        ({ estudiante_id, asignatura_id, periodo, competencia, nota_esperada, nueva_nota: valorNota(valor) ?? null }))
    if (!cambios.length) return
    const vaciadas = cambios.filter(cambio => cambio.nueva_nota === null).length
    if (vaciadas && !window.confirm(`Vas a quitar ${vaciadas} nota(s) del registro. Las demás calificaciones no se tocarán. ¿Guardar?`)) return
    guardado.current = true
    setGuardando(true)
    setError('')
    setMensaje('Guardando cambios…')
    try {
      await guardarNotasSeguras(supabase, seccion.id, seccion.ano_escolar, cambios)
      const nuevaBase = new Map(base)
      for (const celda of cambios) nuevaBase.set(claveNota(celda), celda.nueva_nota)
      setBase(nuevaBase)
      setBorradores({})
      setMensaje(`Cambios guardados: ${cambios.length} ${cambios.length === 1 ? 'nota' : 'notas'}.`)
    } catch (causa) {
      setMensaje('')
      setError(causa instanceof Error ? causa.message : 'No se pudo guardar; tus cambios siguen en el borrador.')
    } finally {
      guardado.current = false
      setGuardando(false)
    }
  }

  const manejarEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const campo = e.currentTarget
    const grupo = campo.closest('[data-matriz]')
    const siguientes = [...(grupo?.querySelectorAll<HTMLInputElement>('input[data-competencia]:not(:disabled)') ?? [])]
      .filter(item => item.dataset.competencia === campo.dataset.competencia)
    const siguiente = siguientes[siguientes.indexOf(campo) + 1]
    if (siguiente) {
      siguiente.focus({ preventScroll: true })
      siguiente.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      siguiente.select()
    }
  }

  const campo = (e: Estudiante, periodo: PeriodoNota, c: (typeof competencias)[number], rp = false) => {
    const competencia = rp ? c + '_RP' : c
    const valor = obtener(e, periodo, competencia)
    const original = obtener(e, periodo, c)
    const clave = claveNota(datosCelda(e, periodo, competencia))
    return <input
      type="number" min="0" max="100" step="any" inputMode="decimal"
      aria-label={`${e.numero_orden}. ${e.nombre_completo} · ${etiqueta[c]}${rp ? ' · Recuperación' : ''}`}
      aria-invalid={valorNota(valor) === undefined}
      data-estudiante={e.id}
      data-competencia={competencia}
      value={valor}
      disabled={guardando || soloLectura || retirado(e) || (rp && (valorNota(original) == null || Number(original) >= 65))}
      placeholder="—"
      onChange={ev => editar(e, periodo, competencia, ev.target.value)}
      onKeyDown={manejarEnter}
      className={'min-h-11 w-full min-w-0 scroll-mb-32 scroll-mt-16 rounded-xl border px-1 text-center text-base font-semibold tabular-nums text-teal-950 focus:outline-2 focus:outline-teal-700 disabled:bg-slate-100 disabled:text-slate-500 ' +
        (valorNota(valor) === undefined ? 'border-red-600 bg-red-50' : borradores[clave] ? 'border-amber-600 bg-amber-50' : rp ? 'border-slate-200 bg-orange-50' : 'border-slate-200 bg-white')}
    />
  }

  const significadoLiteral: Record<string, string> = {
    D: 'Destacado', I: 'Insuficiente', L: 'Logrado', P: 'En proceso',
  }

  const resumen = (e: Estudiante) => {
    const promedios = competencias.map(c => {
      const validas = periodos.map(p => {
        const nota = valorNota(obtener(e, p, c))
        return !esPrimerCiclo && nota != null ? valorNota(obtener(e, p, c + '_RP')) ?? nota : nota
      }).filter((n): n is number => n != null)
      return validas.length ? Math.round(validas.reduce((a, b) => a + b, 0) / validas.length) : null
    })
    const presentes = promedios.filter((n): n is number => n !== null)
    const final = presentes.length ? Math.round(presentes.reduce((a, b) => a + b, 0) / presentes.length) : null
    const literal = final === null ? '—' : esPrimerCiclo
      ? final >= 90 ? 'S' : final >= 80 ? 'L' : final >= 70 ? 'P' : 'I'
      : final >= 89 ? 'D' : final >= 77 ? 'L' : final >= 65 ? 'P' : 'I'
    return [...promedios, final, literal]
  }

  const cambiarVista = (seleccion: PeriodoNota | 'RESUMEN') => {
    setVista(seleccion)
    if (seleccion === 'RESUMEN') return
    setPeriodoElegido(seleccion)
    const url = new URL(window.location.href)
    url.searchParams.set('periodo', seleccion)
    window.history.replaceState(null, '', url)
  }

  const salir = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (guardado.current) e.preventDefault()
  }

  if (cargando) return <p className="p-8" role="status">Cargando registro de notas…</p>
  if (!seccion) return <p className="p-8" role="alert">{errorCarga || 'Selecciona una sección en Inicio.'}</p>
  const contexto = new URLSearchParams({ seccion_id: seccion.id, periodo: periodoElegido })
  const ruta = '/dashboard/calificaciones?' + contexto
  const rutaCSV = '/dashboard/calificaciones-masivas?' + contexto
  if (!asignatura) return <div className="min-h-full bg-[#f3f7f7] px-3 pb-8 pt-4 sm:px-5 md:px-8">
    <div className="mx-auto max-w-[1260px] space-y-4">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-teal-950 sm:text-3xl">Calificaciones</h1>
        <p className="mt-1 text-sm text-slate-600">Elige la asignatura para digitar o revisar las notas.</p>
        {soloLectura && <p className="mt-2 text-sm font-semibold text-amber-900">Año escolar {anoCerrado ? 'cerrado' : 'no identificado'} · Solo lectura</p>}
      </header>
      <div className="flex flex-wrap items-center gap-2">
        <select value={periodoElegido} aria-label="Período de calificaciones"
          onChange={e => { const periodo = periodos.find(p => p === e.target.value); if (periodo) cambiarVista(periodo) }}
          className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-teal-950 focus-visible:outline-2 focus-visible:outline-teal-800">
          {periodos.map(p => <option key={p} value={p}>{nombresPeriodo[p]}</option>)}
        </select>
        {!soloLectura && <a href={rutaCSV} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-teal-200 bg-white px-3 text-sm font-semibold text-teal-900 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-teal-800">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V3m-4 4 4-4 4 4M5 16v4h14v-4" /></svg>Importar notas
        </a>}
      </div>
      {errorCarga && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{errorCarga}</p>}
      {!asignaturas.length ? !errorCarga && <p role="status" className="text-sm text-slate-600">No hay asignaturas configuradas para esta sección.</p>
        : <FichasCalificaciones key={JSON.stringify([seccion.id, seccion.ano_escolar, periodoElegido])} seccion={seccion}
          docenteId={docenteId} asignaturas={asignaturas} periodo={periodoElegido} ruta={ruta} soloLectura={soloLectura} />}
    </div>
  </div>
  const plegar = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()
  const termino = plegar(busqueda)
  const activos = estudiantes.filter(e => !retirado(e))
  const tieneTres = (e: Estudiante, p: PeriodoNota, guardadas: boolean) => competencias.every(c =>
    guardadas ? typeof base.get(claveNota(datosCelda(e, p, c))) === 'number' : typeof valorNota(obtener(e, p, c)) === 'number')
  const completas = activos.filter(e => tieneTres(e, periodoElegido, true)).length
  const porcentaje = activos.length ? completas === activos.length ? 100 : Math.min(99, Math.round(100 * completas / activos.length)) : 0
  const visibles = estudiantes.filter(e => plegar(e.nombre_completo ?? '').includes(termino)
    || (termino !== '' && [String(e.numero_orden), String(e.numero_orden).padStart(2, '0')].includes(termino)))
    // El filtro se actualiza al guardar, no mientras el usuario está digitando la última nota.
    .filter(e => !soloPendientes || (!retirado(e) && !tieneTres(e, periodoElegido, true)))
  const promedioPeriodo = (e: Estudiante, p: PeriodoNota) => {
    if (retirado(e) || !tieneTres(e, p, false)) return '—'
    const total = competencias.reduce((suma, c) => {
      const nota = valorNota(obtener(e, p, c)) as number
      return suma + (!esPrimerCiclo && nota < 65 ? valorNota(obtener(e, p, c + '_RP')) ?? nota : nota)
    }, 0)
    return Math.round(total / competencias.length)
  }
  const campoCompetencia = (e: Estudiante, p: PeriodoNota, c: (typeof competencias)[number]) => {
    const nota = valorNota(obtener(e, p, c))
    return <>
      {campo(e, p, c)}
      {!esPrimerCiclo && typeof nota === 'number' && nota < 65 && <div className="mt-1.5">
        <span className="block text-center text-[10px] font-semibold text-amber-900 sm:text-xs">Recuperación</span>
        {campo(e, p, c, true)}
      </div>}
    </>
  }

  return <div className="min-h-full bg-[#f3f7f7] px-3 pb-5 pt-4 sm:px-5 md:px-8">
    <div className="mx-auto max-w-[1500px] space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          {retorno && <a className={linkClase + ' mr-3'} href={retorno.enlace} onClick={salir}>← Volver a Boletines</a>}
          <a href={ruta} onClick={salir} className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-teal-800 hover:underline focus-visible:outline-2 focus-visible:outline-teal-800"><span aria-hidden="true">←</span> Calificaciones</a>
          <h1 className="text-2xl font-bold tracking-tight text-teal-950 sm:text-3xl">{vista === 'RESUMEN' ? 'Resumen final' : 'Digitar notas'} <span className="sr-only">· {asignatura.nombre}</span></h1>
          <p className="mt-1 text-sm text-slate-600">{seccion.grado} {seccion.identificador} · {seccion.ano_escolar}{seccion.tanda ? ' · ' + seccion.tanda : ''}</p>
          {soloLectura && <p className="mt-1 text-sm font-semibold text-amber-900">Año escolar {anoCerrado ? 'cerrado' : 'no identificado'} · Solo lectura</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {!soloLectura && <a href={rutaCSV} onClick={salir} className={linkClase}>Importar notas</a>}
          <button type="button" disabled={guardando} className={linkClase + ' disabled:opacity-50'} onClick={() => cambiarVista(vista === 'RESUMEN' ? periodoElegido : 'RESUMEN')}>
            {vista === 'RESUMEN' ? 'Volver al período' : 'Ver resumen'}
          </button>
        </div>
      </header>

      <section aria-label="Asignatura y período" className="grid grid-cols-1 items-center gap-3 rounded-2xl border border-teal-100 bg-white p-3 shadow-sm sm:grid-cols-2 sm:p-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 items-center gap-2">
          <IconoAsignatura nombre={asignatura.nombre} />
          <select aria-label="Asignatura" value={asignatura.id} disabled={guardando}
            onChange={e => { if (asignaturas.some(a => a.id === e.target.value)) window.location.assign(ruta + '&asignatura_id=' + encodeURIComponent(e.target.value)) }}
            className="min-h-11 w-full min-w-0 rounded-lg border border-transparent bg-white px-1 text-sm font-bold text-teal-950 hover:border-teal-200 focus-visible:outline-2 focus-visible:outline-teal-800 sm:text-base">
            {asignaturas.map(a => <option key={a.id} value={a.id}>{a.nombre}</option>)}
          </select>
        </div>
        <div role="group" aria-label="Período" className="grid grid-cols-4 gap-1 rounded-xl bg-teal-50 p-1">
          {periodos.map(p => <button key={p} type="button" disabled={guardando} aria-pressed={vista === p}
            onClick={() => cambiarVista(p)} className={'min-h-11 rounded-lg text-sm font-bold focus-visible:outline-2 focus-visible:outline-teal-800 disabled:opacity-50 ' +
              (vista === p ? 'bg-white text-teal-900 shadow-sm' : 'text-slate-700 hover:bg-white/70')}>{p}</button>)}
        </div>
        {vista !== 'RESUMEN' && <div className="min-w-0 sm:col-span-2 xl:col-span-1">
          <p className="mb-1 text-xs text-slate-600"><strong className="text-teal-950">{completas} de {activos.length}</strong> con sus tres notas guardadas</p>
          <div className="h-2 overflow-hidden rounded-full bg-teal-50" role="progressbar" aria-label="Notas guardadas del período"
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={porcentaje}>
            <div className="h-full rounded-full bg-teal-600" style={{ width: porcentaje + '%' }} />
          </div>
        </div>}
      </section>

      {vista !== 'RESUMEN' ? <section aria-label="Registro de notas" className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-2 p-3 sm:p-4">
          <label className="flex min-h-11 min-w-0 flex-1 basis-36 items-center gap-2 rounded-xl border border-slate-200 px-3 focus-within:border-teal-700">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0 text-slate-500" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" /></svg>
            <input type="search" aria-label="Buscar estudiante" value={busqueda} onChange={e => setBusqueda(e.target.value)}
              placeholder="Buscar estudiante" className="min-h-11 w-full min-w-0 bg-transparent text-base text-teal-950 outline-none" />
          </label>
          <select aria-label="Estado de calificaciones" value={soloPendientes ? 'pendientes' : 'todos'}
            onChange={e => setSoloPendientes(e.target.value === 'pendientes')}
            className="min-h-11 rounded-xl border border-slate-200 bg-white px-2 text-sm font-semibold text-teal-950 focus-visible:outline-2 focus-visible:outline-teal-800">
            <option value="todos">Todos</option><option value="pendientes">Pendientes</option>
          </select>
          <p aria-live="polite" className="text-xs tabular-nums text-slate-600">{visibles.length} de {estudiantes.length}</p>
        </div>
        <p className="border-y border-teal-100 bg-teal-50/60 px-3 py-2 text-xs text-slate-700 sm:px-4 sm:text-sm">
          Notas de 0 a 100. Pulsa <strong>Enter</strong> para bajar en la misma competencia.
          {!esPrimerCiclo && ' La recuperación aparece cuando la nota es menor de 65.'}
          {soloPendientes && ' Los pendientes se actualizan al guardar.'}
        </p>

        {!visibles.length && <p className="p-4 text-sm text-slate-600">{!estudiantes.length ? 'No hay estudiantes en esta sección.' :
          termino ? 'No hay estudiantes que coincidan con la búsqueda.' : 'No quedan notas pendientes en este período.'}</p>}

        {visibles.length > 0 && <>
          <div className="min-[900px]:hidden" data-matriz>
            <div role="group" aria-label="Competencia visible" className="grid grid-cols-3 gap-1 border-b border-slate-100 p-2 min-[380px]:hidden">
              {competencias.map(c => <button key={c} type="button" aria-pressed={competenciaMovil === c} onClick={() => setCompetenciaMovil(c)}
                className={'min-h-11 rounded-lg text-xs font-bold focus-visible:outline-2 focus-visible:outline-teal-700 ' +
                  (competenciaMovil === c ? 'bg-teal-100 text-teal-950' : 'bg-slate-50 text-slate-700')}>{c}</button>)}
            </div>
            <ul className="divide-y divide-slate-100" aria-label="Estudiantes y notas">
              {visibles.map(e => <li key={e.id} className="p-3 sm:p-4">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <p className="min-w-0 break-words text-sm font-semibold text-teal-950">{e.numero_orden}. {e.nombre_completo}{retirado(e) && ' · Retirado'}</p>
                  <span className="shrink-0 rounded-lg bg-teal-50 px-2 py-1 text-xs font-bold tabular-nums text-teal-900"><span className="sr-only">Promedio del período: </span>{promedioPeriodo(e, vista)}</span>
                </div>
                <div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-3">
                  {competencias.map(c => <div key={c} className={c === competenciaMovil ? 'min-w-0' : 'hidden min-w-0 min-[380px]:block'}>
                    <p className="mb-1 text-center text-xs font-semibold text-slate-600">{c}</p>
                    {campoCompetencia(e, vista, c)}
                  </div>)}
                </div>
              </li>)}
            </ul>
          </div>
          <div className="hidden min-[900px]:block" data-matriz>
            <table className="w-full table-fixed border-separate border-spacing-0 text-sm">
              <caption className="sr-only">Notas por estudiante y competencia del período {vista}</caption>
              <thead className="sticky top-0 z-10 bg-[#edf5f4] text-teal-950">
                <tr><th scope="col" className="w-[38%] border-b border-teal-100 px-4 py-3 text-left">N.º · Estudiante</th>
                  {competencias.map(c => <th scope="col" key={c} title={etiqueta[c]} className="border-b border-teal-100 p-2">{c}</th>)}
                  <th scope="col" className="w-[12%] border-b border-teal-100 p-2" title="Promedio del período">Prom.</th>
                </tr>
              </thead>
              <tbody>{visibles.map(e => <tr key={e.id} className="hover:bg-teal-50/40">
                <th scope="row" className="break-words border-b border-slate-100 px-4 py-2 text-left align-top font-semibold text-teal-950">{e.numero_orden}. {e.nombre_completo}{retirado(e) && ' · Retirado'}</th>
                {competencias.map(c => <td key={c} className="border-b border-slate-100 p-2 align-top"><div className="mx-auto max-w-36">{campoCompetencia(e, vista, c)}</div></td>)}
                <td className="border-b border-slate-100 p-2 text-center align-top font-bold tabular-nums text-teal-900">{promedioPeriodo(e, vista)}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </>}
      </section> : <div className="space-y-3">
          <section aria-label="Significado de los literales" className="rounded-2xl border border-slate-200 bg-white p-3">
            <h2 className="text-sm font-bold text-slate-800">Significado de los literales</h2>
            <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-700">
              {Object.entries(significadoLiteral).map(([literal, significado]) => <div key={literal} className="flex items-baseline gap-1">
                <dt className="font-bold">{literal}:</dt><dd>{significado}</dd>
              </div>)}
            </dl>
          </section>
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full min-w-[550px] text-sm">
            <caption className="sr-only">Resumen final de notas por estudiante</caption>
            <thead className="bg-teal-50"><tr>{['Estudiante','Prom. C1','Prom. C2','Prom. C3','Nota final','Literal'].map(c => <th scope="col" key={c} className="p-3">{c}</th>)}</tr></thead>
            <tbody>{estudiantes.map(e => <tr key={e.id} className="border-t"><th scope="row" className="p-3 text-left">{e.numero_orden}. {e.nombre_completo}</th>
              {(retirado(e) ? ['—', '—', '—', '—', '—'] : resumen(e)).map((n, i) =>
                <td key={i} className="p-3 text-center">{i === 4 && typeof n === 'string' && significadoLiteral[n] ? <strong>{n}</strong> : n ?? '—'}</td>)}</tr>)}</tbody>
          </table>
          </div>
        </div>}

      <footer className="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-teal-100 bg-white px-3 py-2 shadow-lg sm:px-4 sm:py-3">
        <div className="min-w-0 flex-1 basis-36 text-sm">
          <p className="font-semibold text-slate-700">{entradas.length ? entradas.length + ' cambio(s) sin guardar' : 'Sin cambios pendientes'}</p>
          {invalidas > 0 && <p role="alert" className="text-xs font-semibold text-rose-900">Introduce notas entre 0 y 100.</p>}
          {mensaje && <p role="status" className="text-xs text-teal-900">{mensaje}</p>}
          {error && <p role="alert" className="text-xs font-semibold text-rose-900">{error}</p>}
        </div>
        {retorno && <a className={linkClase} href={retorno.enlace} onClick={salir}>Volver a Boletines</a>}
        <button type="button" onClick={ahoraGuardar} disabled={soloLectura || guardando || !entradas.length || invalidas > 0}
          className="min-h-11 rounded-xl bg-teal-800 px-3 text-sm font-bold text-white enabled:hover:bg-teal-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-800 disabled:bg-teal-50 disabled:text-teal-900">
          {guardando ? 'Guardando…' : 'Guardar notas'}
        </button>
      </footer>
    </div>
  </div>
}

function FichasCalificaciones({ seccion, docenteId, asignaturas, periodo, ruta, soloLectura }: {
  seccion: Seccion; docenteId: string; asignaturas: AsignaturaNotas[]; periodo: PeriodoNota; ruta: string; soloLectura: boolean
}) {
  const [resultado, setResultado] = useState<ReturnType<typeof resumenAvanceNotas> | null>(null)
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)
  const { id, ano_escolar: ano } = seccion
  useEffect(() => {
    if (!ano || !docenteId) return
    let vigente = true
    async function cargar(anoEscolar: string) {
      try {
        const lista: EstudianteAvance[] = []
        for (let desde = 0; ; desde += 500) {
          const { data, error } = await supabase.from('estudiantes').select('id,estado')
            .eq('seccion_id', id).eq('user_id', docenteId).order('id').range(desde, desde + 499)
          if (!vigente) return
          if (error || !data) throw Error('No se pudo cargar la lista de estudiantes.')
          lista.push(...data)
          if (data.length < 500) break
          if (lista.length >= 10000) throw Error('La lista supera el límite para calcular el avance.')
        }
        const notas = lista.some(estudianteActivoEnAvance)
          ? await leerNotasSeguras(supabase, id, docenteId, anoEscolar, { periodo, asignaturas: asignaturas.flatMap(a => a.ids) })
          : new Map<string, number | null>()
        if (vigente) setResultado(resumenAvanceNotas(lista, asignaturas, periodo, notas))
      } catch (causa) {
        if (vigente) setError(causa instanceof Error ? causa.message : 'No se pudo calcular el avance.')
      }
    }
    void cargar(ano)
    return () => { vigente = false }
  }, [id, ano, docenteId, asignaturas, periodo, intento])
  const totales = new Map(resultado?.materias.map(materia => [materia.id, materia.completas]))
  const total = resultado?.estudiantes ?? 0
  const materias = [...asignaturas].sort((a, b) => prioridadMateria(a.nombre) - prioridadMateria(b.nombre))
  return <>
    <p className="text-xs text-slate-600">Un estudiante cuenta como completo cuando tiene las tres competencias del período.</p>
    {error && <div className="flex flex-wrap items-center gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-900">
      <p role="alert">{error}</p>
      <button type="button" className="min-h-11 px-2 font-semibold underline focus-visible:outline-2" onClick={() => { setError(''); setIntento(n => n + 1) }}>Reintentar</button>
    </div>}
    {ano && !error && !resultado && <p role="status" className="text-xs text-slate-600">Calculando el avance…</p>}
    <ul aria-label="Avance por asignatura" className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 sm:gap-4 lg:grid-cols-3">
      {materias.map(a => {
        const completas = totales.get(a.id) ?? 0
        const porcentaje = total ? completas === total ? 100 : Math.min(99, Math.round(100 * completas / total)) : null
        const estado = porcentaje === 100 ? 'Completa' : porcentaje != null ? 'En curso' : resultado ? 'Sin estudiantes' : error || !ano ? 'Sin datos' : 'Cargando'
        return <li key={a.id} className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-3 shadow-sm hover:border-teal-200 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <IconoAsignatura nombre={a.nombre} />
            <span className={'rounded-full px-2 py-1 text-[11px] font-bold sm:text-xs ' +
              (porcentaje === 100 ? 'bg-emerald-100 text-emerald-900' : porcentaje != null ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-600')}>{estado}</span>
          </div>
          <h2 className="mb-3 mt-3 grow break-words text-sm font-bold leading-snug text-teal-950 sm:text-lg">{a.nombre}</h2>
          <div className="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-0.5 text-xs text-slate-600">
            <span>{porcentaje != null ? completas + ' de ' + total + ' estudiantes' : '—'}</span>
            {porcentaje != null && <span className="font-bold tabular-nums text-teal-950">{porcentaje}%</span>}
          </div>
          {porcentaje != null && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar"
            aria-label={'Avance de ' + a.nombre} aria-valuemin={0} aria-valuemax={100} aria-valuenow={porcentaje}>
            <div className="h-full rounded-full bg-teal-600" style={{ width: porcentaje + '%' }} />
          </div>}
          <a href={ruta + '&asignatura_id=' + encodeURIComponent(a.id)} aria-label={(soloLectura ? 'Consultar notas · ' : 'Digitar notas · ') + a.nombre}
            className="mt-3 flex min-h-11 items-center justify-between gap-1 rounded-sm border-t border-slate-100 text-xs font-bold text-teal-800 hover:text-teal-950 focus-visible:outline-2 focus-visible:outline-teal-800 sm:text-sm">
            {soloLectura ? 'Consultar notas' : 'Digitar notas'}<span aria-hidden="true">→</span>
          </a>
        </li>
      })}
    </ul>
  </>
}
