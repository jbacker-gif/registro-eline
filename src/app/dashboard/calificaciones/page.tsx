'use client'

import { IconoAsignatura } from '../icono-asignatura'
import { resumenAvanceNotas, estudianteActivoEnAvance, type EstudianteAvance } from '../../../lib/avance-notas'
import { useEffect, useMemo, useRef, useState } from 'react'
import { asignaturasDeSeccion, normalizarAsignatura, resolverAsignaturaDeCelda, type AsignaturaNotas } from '../../../lib/asignaturas-notas'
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
const tituloClase = 'text-2xl font-bold tracking-tight text-slate-950'
const linkClase = 'inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600'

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
  const [competenciaMovil, setCompetenciaMovil] = useState<(typeof competencias)[number]>('C1')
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
        const materia = params.get('asignatura_id') || params.get('materia')
        const { data: { session } } = await supabase.auth.getSession()
        if (!secId || !session) throw new Error('Selecciona una sección en Inicio e inicia sesión.')
        const [sec, materias] = await Promise.all([
          supabase.from('secciones').select('id,grado,identificador,nivel,tanda,ano_escolar').eq('id', secId).eq('user_id', session.user.id).single(),
          supabase.from('asignaturas').select('id,nombre').order('nombre'),
        ])
        if (sec.error || !sec.data || materias.error || !materias.data) throw new Error('No se pudo confirmar el acceso a esta sección y sus asignaturas.')
        if (!activo) return
        setSeccion(sec.data as Seccion)
        setDocenteId(session.user.id)
        const disponibles = asignaturasDeSeccion(materias.data, sec.data)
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
    siguientes[siguientes.indexOf(campo) + 1]?.focus()
    siguientes[siguientes.indexOf(campo) + 1]?.select()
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
      data-competencia={competencia}
      value={valor}
      disabled={guardando || soloLectura || retirado(e) || (rp && (valorNota(original) == null || Number(original) >= 65))}
      placeholder="—"
      onChange={ev => editar(e, periodo, competencia, ev.target.value)}
      onKeyDown={manejarEnter}
      className={'min-h-11 w-full min-w-0 rounded-md border px-1 text-center text-base font-semibold focus:outline-2 focus:outline-blue-600 disabled:bg-slate-100 disabled:text-slate-500 ' +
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
  return (
    <div className="mx-auto max-w-[1500px] space-y-5 p-4 md:p-8">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-blue-800">Notas · {seccion.grado} {seccion.identificador}</p>
          <h1 className={tituloClase}>{asignatura ? 'Digitar notas · ' + asignatura.nombre : 'Digitar notas'}</h1>
          <p className="text-sm text-slate-600">{seccion.ano_escolar}{seccion.tanda ? ' · ' + seccion.tanda : ''}</p>
          {soloLectura && <p className="font-semibold text-amber-900">Año escolar {anoCerrado ? 'cerrado' : 'no identificado'} · Solo lectura</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {asignatura && <a href={ruta} onClick={salir} className={linkClase}>Cambiar asignatura</a>}
          <a href={rutaCSV} onClick={salir} className={linkClase}>Importar Excel</a>
        </div>
      </header>
      {errorCarga && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{errorCarga}</p>}
        <div role="group" aria-label="Período" className="flex flex-wrap gap-2">
          {[...periodos, 'RESUMEN' as const].map(p => <button key={p} type="button" disabled={guardando} aria-pressed={vista === p}
            onClick={() => cambiarVista(p)} className={'min-h-11 rounded-lg px-3 text-sm font-semibold ' + (vista === p ? 'bg-blue-700 text-white' : 'border border-slate-300 bg-white text-slate-800')}>
            {p === 'RESUMEN' ? 'Resumen final' : p}
          </button>)}
        </div>
        {vista !== 'RESUMEN' ? <>
          <div className="lg:hidden" data-matriz>
            <div className="sticky top-0 z-10 mb-3 bg-slate-50/95 py-2">
              <div role="group" aria-label="Competencia visible" className="grid grid-cols-3 gap-2">
                {competencias.map(c => <button key={c} type="button" aria-pressed={competenciaMovil === c} onClick={() => setCompetenciaMovil(c)}
                  className={'min-h-11 rounded border text-sm font-semibold ' + (competenciaMovil === c ? 'border-blue-700 bg-blue-700 text-white' : 'border-slate-300 bg-white')}>
                  {c}
                </button>)}
              </div>
              <p className="mt-2 text-sm font-semibold text-slate-700">{vista} · {etiqueta[competenciaMovil]}</p>
            </div>
            <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
              {estudiantes.map(e => <li key={e.id} className="grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-2 px-3 py-2">
                <span className="text-sm font-medium text-slate-800">{e.numero_orden}. {e.nombre_completo}{retirado(e) && ' · Retirado'}</span>
                {campo(e, vista, competenciaMovil)}
                {!esPrimerCiclo && valorNota(obtener(e, vista, competenciaMovil)) != null && Number(obtener(e, vista, competenciaMovil)) < 65 &&
                  <><span className="text-right text-xs text-slate-600">Recuperación</span>{campo(e, vista, competenciaMovil, true)}</>}
              </li>)}
            </ul>
          </div>
          <div className="hidden max-h-[65vh] overflow-auto rounded-lg border border-slate-200 bg-white lg:block" data-matriz>
            <table className="w-full min-w-[760px] table-fixed text-sm">
              <thead className="sticky top-0 z-20 bg-slate-100 text-slate-900">
                <tr><th scope="col" className="sticky left-0 w-56 bg-slate-100 p-3 text-left">Estudiante</th>
                  {competencias.map(c => <th scope="colgroup" colSpan={esPrimerCiclo ? 1 : 2} key={c} className="p-2">{etiqueta[c]}</th>)}</tr>
                {!esPrimerCiclo && <tr><th className="sticky left-0 bg-slate-100" aria-hidden="true" />{competencias.flatMap(c =>
                  [<th scope="col" className="p-2" key={c}>Nota</th>, <th scope="col" className="p-2" key={c + '-rp'}>Recuperación</th>])}</tr>}
              </thead>
              <tbody>
                {estudiantes.map(e => <tr className="border-t border-slate-200 odd:bg-white even:bg-slate-50" key={e.id}>
                  <th scope="row" className="sticky left-0 z-10 bg-inherit p-3 text-left font-medium">{e.numero_orden}. {e.nombre_completo}{retirado(e) && ' · Retirado'}</th>
                  {competencias.flatMap(c => [<td key={c} className="p-1">{campo(e, vista, c)}</td>,
                    ...(!esPrimerCiclo ? [<td key={c + '-rp'} className="p-1">{campo(e, vista, c, true)}</td>] : [])])}
                </tr>)}
              </tbody>
            </table>
          </div>
          <p className="hidden text-sm text-slate-600 lg:block">Usa Enter para bajar al siguiente estudiante en la misma columna.</p>
        </> : <div className="space-y-3">
          <section aria-label="Significado de los literales" className="rounded-lg border border-slate-200 bg-white p-3">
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
            <thead className="bg-slate-100"><tr>{['Estudiante','Prom. C1','Prom. C2','Prom. C3','Nota final','Literal'].map(c => <th scope="col" key={c} className="p-3">{c}</th>)}</tr></thead>
            <tbody>{estudiantes.map(e => <tr key={e.id} className="border-t"><th scope="row" className="p-3 text-left">{e.numero_orden}. {e.nombre_completo}</th>
              {(retirado(e) ? ['—', '—', '—', '—', '—'] : resumen(e)).map((n, i) =>
                <td key={i} className="p-3 text-center">{i === 4 && typeof n === 'string' && significadoLiteral[n] ? <strong>{n}</strong> : n ?? '—'}</td>)}</tr>)}</tbody>
          </table>
          </div>
        </div>}
        {estudiantes.length === 0 && <p>No hay estudiantes registrados en esta sección.</p>}
        <footer className="sticky bottom-0 z-30 border-t border-slate-300 bg-white p-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-sm font-semibold text-slate-800">{entradas.length ? `${entradas.length} cambio(s) sin guardar` : 'Sin cambios pendientes'}</p>
              {invalidas > 0 && <p role="alert" className="text-sm text-red-800">Introduce notas entre 0 y 100.</p>}
              {mensaje && <p role="status" className="text-sm text-blue-900">{mensaje}</p>}
              {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
            </div>
            <button type="button" onClick={ahoraGuardar} disabled={soloLectura || guardando || !entradas.length || invalidas > 0} className="min-h-11 rounded-lg bg-emerald-700 px-4 text-sm font-bold text-white disabled:opacity-50">
              {guardando ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        </footer>
    </div>
  )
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
