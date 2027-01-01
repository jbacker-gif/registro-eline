'use client'

import { useEffect, useRef, useState } from 'react'
import { asignaturasDocente, resolverAsignaturaDeCelda, type AsignaturaNotas } from '../../../lib/asignaturas-notas'
import { anoEscolarCerrado } from '../../../lib/ano-escolar'
import { supabase } from '../../../lib/supabase'
import { EXTENSION_MATRIZ_IDENTIFICADA, gradoConRecuperacion, leerListaParaMatriz, leerMatriz, matrizNotas, nombreLibroNotas, notaAdmiteRecuperacion, resolverFilasMatriz } from '../../../lib/matriz-excel'
import DescargarMatriz from '../descargar-matriz'
import type { CsvRow } from '../../../lib/csv'
import { claveNota, guardarNotasSeguras, leerNotasSeguras, valorNota, type CambioNota, type CeldaNota } from '../../../lib/notas-seguras'

type Periodo = 'P1' | 'P2' | 'P3' | 'P4'

type VistaPrevia = {
  estudiante: string
  numero: number
  asignatura: string
  competencia: string
  nota: number
  anterior?: number | null
}

const periodos: Periodo[] = ['P1', 'P2', 'P3', 'P4']
const competencias = ['C1', 'C1_RP', 'C2', 'C2_RP', 'C3', 'C3_RP']
const etiquetaCompetencia = (competencia: string) => competencia.replace(/_RP$/, ' · Recuperación')
const columnasIdentidad = [
  'eline_estudiante_id',
  'numero_orden',
  'numero_de_orden',
  'no_orden',
  'no_lista',
  'numero_lista',
  'numero',
  'orden',
  'sigerd_id',
  'id_sigerd',
  'sigerd',
  'estudiante',
  'nombre',
  'nombre_completo',
  'nombres',
  'apellidos',
]

const extraerColumnaNota = (columna: string) => {
  const match = columna.match(/^(.+)_(c[123](?:_rp)?)$/)
  if (!match) return null

  return {
    asignaturaAlias: match[1],
    competencia: match[2].toUpperCase(),
  }
}

export default function CalificacionesMasivas() {
  const archivoCsvRef = useRef<HTMLInputElement>(null)
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [importando, setImportando] = useState(false)
  const operacionActiva = useRef(false)
  const filasPendientes = useRef<CsvRow[]>([])
  const [mensaje, setMensaje] = useState({ texto: '', tipo: '' })
  const [periodo, setPeriodo] = useState<Periodo>('P1')
  const [seccionId, setSeccionId] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [infoSeccion, setInfoSeccion] = useState<{ grado: string; identificador: string; tanda: string | null; ano_escolar: string | null } | null>(null)
  const anoCerrado = anoEscolarCerrado(infoSeccion?.ano_escolar)
  const soloLectura = anoCerrado || !infoSeccion?.ano_escolar
  const [asignaturas, setAsignaturas] = useState<AsignaturaNotas[]>([])
  const [notasPendientes, setNotasPendientes] = useState<{cambio: CambioNota; vista: VistaPrevia}[]>([])
  const [omitidas, setOmitidas] = useState<string[]>([])
  const [pagina, setPagina] = useState(0)
  const porMateria = new Map<string,number>()
  for (const {vista:fila} of notasPendientes) porMateria.set(fila.asignatura,(porMateria.get(fila.asignatura) ?? 0)+1)
  const seleccion = notasPendientes.filter(({vista})=>!omitidas.includes(vista.asignatura))
  const visibles = seleccion.slice(pagina*40,pagina*40+40).map(({vista})=>vista)
  const [resumen, setResumen] = useState({
    aplicadas: 0,
    celdasVacias: 0,
    columnaInvalida: 0,
    notaInvalida: 0,
    iguales: 0,
  })

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const secId = params.get('seccion_id')
    const periodoInicial = periodos.find(p => p === params.get('periodo'))
    if (periodoInicial) setPeriodo(periodoInicial)

    if (secId) {
      setSeccionId(secId)
      inicializar(secId)
    } else {
      setCargando(false)
    }
  }, [])

  const inicializar = async (secId: string) => {
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) return
      setUserId(session.user.id)

      const [
        { data: secData, error: errorSeccion },
        { data: listaAsignaturas, error: errorAsignaturas },
      ] = await Promise.all([
        supabase.from('secciones').select('*').eq('id', secId).eq('user_id', session.user.id).single(),
        supabase.from('asignaturas').select('id, nombre').order('nombre', { ascending: true }),
      ])

      if (errorSeccion || !secData) {
        setMensaje({ texto: 'No tienes permisos para acceder a esta sección.', tipo: 'error' })
        return
      }

      if (errorAsignaturas) {
        setMensaje({ texto: 'No se pudieron cargar estudiantes o asignaturas. No se puede importar la matriz.', tipo: 'error' })
        return
      }
      setInfoSeccion(secData)
      setAsignaturas(asignaturasDocente(listaAsignaturas ?? [], secData))
    } catch {
      setMensaje({ texto: 'Error al cargar la carga masiva de calificaciones.', tipo: 'error' })
    } finally {
      setCargando(false)
    }
  }

  useEffect(() => {
    if (!notasPendientes.length) return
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
  }, [notasPendientes.length])

  const limpiarImportacion = () => {
    filasPendientes.current = []
    setNotasPendientes([])
    setOmitidas([])
    setPagina(0)
    setMensaje({texto:'',tipo:''})
    setResumen({ aplicadas: 0, celdasVacias: 0, columnaInvalida: 0, notaInvalida: 0, iguales: 0 })
  }

  const buscarAsignatura = (alias: string) =>
    asignaturas.find(asignatura => asignatura.aliases.includes(alias)) ?? null

  const importarCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (soloLectura || operacionActiva.current) return
    const file = e.target.files?.[0]
    if (!file || !seccionId || !userId || !infoSeccion?.ano_escolar) return

    operacionActiva.current = true
    setImportando(true)
    try {
      limpiarImportacion()
      const filas = await leerMatriz(file,{tipo:'notas',seccion:seccionId,alcance:periodo},{asignaturas,grado:infoSeccion.grado,detalle:infoSeccion})
      const lista = await leerListaParaMatriz(supabase, seccionId, userId)
      const vinculadas = resolverFilasMatriz(filas, lista, 'notas')
      const candidatas = new Map<string, { celda: CeldaNota; asignatura: AsignaturaNotas; nota: number; vista: VistaPrevia }>()
      const asignaturasSet = new Set<string>()
      const nuevoResumen = {
        aplicadas: 0,
        celdasVacias: 0,
        columnaInvalida: 0,
        notaInvalida: 0,
        iguales: 0,
      }

      vinculadas.forEach(({fila: row, alumno: estudiante}) => {
        Object.entries(row).forEach(([columna, valor]) => {
          if (columnasIdentidad.includes(columna)) return

          const nota = valorNota(valor)
          if (nota === null) {
            nuevoResumen.celdasVacias++
            return
          }

          const datosColumna = extraerColumnaNota(columna)
          const asignatura = datosColumna ? buscarAsignatura(datosColumna.asignaturaAlias) : null

          if (!datosColumna || !asignatura || !competencias.includes(datosColumna.competencia)) {
            nuevoResumen.columnaInvalida++
            return
          }

          if (nota === undefined) {
            nuevoResumen.notaInvalida++
            return
          }

          const celda = {
            estudiante_id: estudiante.id,
            asignatura_id: asignatura.id,
            periodo,
            competencia: datosColumna.competencia,
          }
          const clave = claveNota(celda)
          if (candidatas.has(clave)) throw new Error('El archivo incluye una nota repetida para el mismo estudiante, asignatura y competencia.')
          candidatas.set(clave, { celda, asignatura, nota, vista: {
            estudiante: estudiante.nombre_completo ?? 'Estudiante',
            numero: Number(estudiante.numero_orden),
            asignatura: asignatura.nombre,
            competencia: datosColumna.competencia,
            nota,
          } })
          asignatura.ids.forEach(id => asignaturasSet.add(id))
        })
      })

      const nuevas: typeof notasPendientes = []
      if (candidatas.size) {
        const base = await leerNotasSeguras(supabase, seccionId, userId, infoSeccion.ano_escolar, { asignaturas: Array.from(asignaturasSet), periodo })
        for (const { celda, asignatura, nota, vista } of candidatas.values()) {
          if (celda.competencia.endsWith('_RP')) {
            const ordinaria = { ...celda, competencia: celda.competencia.slice(0, -3) }
            const ordinariaId = resolverAsignaturaDeCelda(asignatura, id =>
              base.has(claveNota({ ...ordinaria, asignatura_id: id })))
            const regular = candidatas.get(claveNota(ordinaria))?.nota
              ?? base.get(claveNota({ ...ordinaria, asignatura_id: ordinariaId })) ?? null
            if (!gradoConRecuperacion(infoSeccion.grado) || !notaAdmiteRecuperacion(regular)) {
              limpiarImportacion()
              throw new Error(`Revisa la recuperación de ${vista.estudiante} en ${vista.asignatura} · ${ordinaria.competencia}. Solo aplica en grados con recuperación y con nota ordinaria menor de 65. No se aplicó ningún cambio del archivo.`)
            }
          }
          const asignatura_id = resolverAsignaturaDeCelda(asignatura, id =>
            base.has(claveNota({ ...celda, asignatura_id: id })))
          const anterior = base.get(claveNota({ ...celda, asignatura_id })) ?? null
          if (nota === anterior) { nuevoResumen.iguales++; continue }
          nuevas.push({ cambio: { ...celda, asignatura_id, nota_esperada: anterior, nueva_nota: nota }, vista: { ...vista, anterior } })
        }
      }

      nuevoResumen.aplicadas = nuevas.length
      filasPendientes.current = filas
      setNotasPendientes(nuevas)
      setResumen(nuevoResumen)
      setMensaje({
        texto: `Archivo leído: ${nuevas.length} cambios; ${nuevoResumen.iguales} notas iguales. Las celdas vacías no se modificarán.`,
        tipo: 'exito',
      })
    } catch (causa) {
      setMensaje({ texto: causa instanceof Error ? causa.message : 'No se pudo leer el archivo. No se hicieron cambios.', tipo: 'error' })
    } finally {
      operacionActiva.current = false
      setImportando(false)
      if (archivoCsvRef.current) archivoCsvRef.current.value = ''
    }
  }

  const guardarNotas = async () => {
    if (soloLectura || operacionActiva.current || !seccionId || !infoSeccion?.ano_escolar || !seleccion.length) return
    if (!window.confirm(`¿Guardar ${seleccion.length} cambios de ${periodo} en ${infoSeccion.grado} ${infoSeccion.identificador}? Asignaturas: ${[...porMateria.keys()].filter(a=>!omitidas.includes(a)).join(", ")}. Las demás se conservarán.`)) return

    operacionActiva.current = true
    setGuardando(true)
    setMensaje({ texto: 'Guardando los cambios de la matriz…', tipo: 'info' })
    try {
      const { data: { session }, error: sesionError } = await supabase.auth.getSession()
      if (sesionError || !userId || session?.user.id !== userId) throw new Error('La sesión cambió o venció. No se guardó ningún cambio.')
      resolverFilasMatriz(filasPendientes.current, await leerListaParaMatriz(supabase, seccionId, userId), 'notas')
      await guardarNotasSeguras(supabase, seccionId, infoSeccion.ano_escolar, seleccion.map(({cambio})=>cambio))
      limpiarImportacion()
      setMensaje({ texto: `Cambios guardados: ${seleccion.length} notas de ${periodo}. Las demás se conservaron.`, tipo: 'exito' })
    } catch (causa) {
      setMensaje({ texto: causa instanceof Error ? causa.message : 'No se pudo guardar; la vista previa sigue disponible.', tipo: 'error' })
    } finally {
      operacionActiva.current = false
      setGuardando(false)
    }
  }

  if (cargando) return <div className="p-10 text-center text-sm font-medium text-slate-500">Cargando carga masiva...</div>
  if (!seccionId) return <div className="p-10 text-center text-sm font-semibold text-slate-500">Selecciona una sección en el Panel de Control.</div>
  const plantilla = asignaturas.length && seccionId && infoSeccion && userId
    ? async () => matrizNotas(asignaturas, seccionId, periodo, infoSeccion.grado, await leerListaParaMatriz(supabase, seccionId, userId),infoSeccion)
    : null

  const resumenItems = [
    ['Seleccionadas', seleccion.length, 'text-slate-950'],
    ['Vacías', resumen.celdasVacias, 'text-slate-700'],
    ['Columnas inválidas', resumen.columnaInvalida, 'text-red-700'],
    ['Notas inválidas', resumen.notaInvalida, 'text-red-700'],
    ['Sin cambios', resumen.iguales, 'text-slate-700'],
  ] as const

  return (
    <div className="min-h-full bg-slate-50">
      <div className="mx-auto max-w-7xl px-4 py-6 md:px-8 md:py-8">
        <header className="mb-6 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Calificaciones</p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">Importar notas desde Excel</h1>
              {soloLectura && <p className="mt-1 text-sm font-semibold text-amber-800">Año escolar {anoCerrado ? 'cerrado' : 'no identificado'} · Solo lectura</p>}
              <p className="mt-2 text-sm text-slate-500">
                {infoSeccion?.grado} {infoSeccion?.identificador} {infoSeccion?.tanda ? `(${infoSeccion.tanda})` : ''}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-[150px_1fr_1fr]">
              <select
                value={periodo}
                aria-label="Período del archivo"
                disabled={guardando || importando}
                onChange={(e) => {
                  if (notasPendientes.length && !window.confirm('¿Cambiar de período y descartar esta vista previa?')) return
                  setPeriodo(e.target.value as Periodo)
                  limpiarImportacion()
                }}
                className="h-10 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              >
                {periodos.map(item => <option key={item} value={item}>Período {item.replace('P', '')}</option>)}
              </select>
              {plantilla && <DescargarMatriz
                modelo={plantilla}
                nombre={nombreLibroNotas(infoSeccion!, periodo)}
                className="inline-flex min-h-11 items-center justify-center rounded-md border border-slate-300 bg-white px-4 py-2 text-center text-sm font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-700"
              >
                Descargar plantilla Excel
              </DescargarMatriz>}
              <input type="file" accept={EXTENSION_MATRIZ_IDENTIFICADA} ref={archivoCsvRef} onChange={importarCSV} className="hidden" />
              <button
                disabled={soloLectura || guardando || importando} onClick={() => {
                  if (!notasPendientes.length || window.confirm('¿Importar otro archivo y reemplazar la vista previa?')) archivoCsvRef.current?.click()
                }}
                className="h-10 rounded-md bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-700"
              >
                {importando ? 'Leyendo archivo…' : 'Elegir Excel'}
              </button>
            </div>
          </div>
          <p className="mt-3 text-sm text-slate-700">Una pestaña por asignatura. Completa las que necesites sin borrar las demás. También puedes importar la plantilla anterior.</p>
          <a className="mt-3 inline-block text-sm font-semibold text-blue-800 underline" href={'/dashboard/calificaciones?' + new URLSearchParams({ seccion_id: seccionId, periodo })}
            onClick={ev => { if (operacionActiva.current) ev.preventDefault() }}>
            Prefiero digitar notas
          </a>
        </header>

        {mensaje.texto && (
          <div role={mensaje.tipo === 'error' ? 'alert' : 'status'} className={`mb-5 rounded-md border p-4 text-sm font-semibold ${mensaje.tipo === 'error' ? 'border-red-200 bg-red-50 text-red-700' : mensaje.tipo === 'exito' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-blue-200 bg-blue-50 text-blue-700'}`}>
            {mensaje.texto}
          </div>
        )}

        {porMateria.size > 0 && <fieldset disabled={guardando || importando} className="mb-4 rounded-xl border border-slate-200 bg-white p-4">
          <legend className="px-2 text-sm font-semibold text-slate-900">¿Qué asignaturas quieres guardar?</legend>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {[...porMateria].map(([nombre,cantidad]) =>
              <label key={nombre} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm font-medium">
                <input type="checkbox" className="h-5 w-5 shrink-0 accent-emerald-700" checked={!omitidas.includes(nombre)}
                  onChange={e=>{ setPagina(0); setOmitidas(e.target.checked ? omitidas.filter(a=>a!==nombre) : [...omitidas,nombre]) }} />
                <span>{nombre}</span><span className="ml-auto text-emerald-800">{cantidad}</span>
              </label>)}
          </div>
          <p className="mt-2 text-xs text-slate-600">Solo aparecen las asignaturas con cambios válidos. Desmarca las que prefieras dejar para después.</p>
        </fieldset>}
        <section className="mb-5 grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
          {resumenItems.map(([label, value, tone]) => (
            <div key={label} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
              <p className={`mt-2 text-2xl font-semibold ${tone}`}>{value}</p>
            </div>
          ))}
        </section>

        <section className="mb-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-4 py-3">
              <h2 className="text-sm font-semibold text-slate-950">Vista previa de cambios</h2>
              {seleccion.length > 40 && <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                <button type="button" className="min-h-10 font-semibold text-blue-800 disabled:text-slate-400" disabled={!pagina} onClick={()=>setPagina(pagina-1)}>Anterior</button>
                <span>{pagina*40+1}–{pagina*40+visibles.length} de {seleccion.length}</span>
                <button type="button" className="min-h-10 font-semibold text-blue-800 disabled:text-slate-400" disabled={(pagina+1)*40>=seleccion.length} onClick={()=>setPagina(pagina+1)}>Siguiente</button>
              </div>}
            </div>
            <div className="md:hidden">
              {visibles.length === 0 ? <p className="p-4 text-sm text-slate-600">No hay cambios en la vista previa.</p>
                : <ul className="divide-y divide-slate-200">{visibles.map((fila, index) =>
                  <li key={index} className="p-3 text-sm">
                    <p className="font-semibold text-slate-900">{fila.numero}. {fila.estudiante}</p>
                    <p className="text-slate-700">{fila.asignatura} · {etiquetaCompetencia(fila.competencia)}</p>
                    <p className="font-medium text-blue-900">{fila.anterior ?? 'Sin nota'} → {fila.nota}</p>
                  </li>)}</ul>}
            </div>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[660px] border-collapse text-left text-sm">
                <thead className="bg-slate-100 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">No.</th>
                    <th className="px-4 py-3 font-semibold">Estudiante</th>
                    <th className="px-4 py-3 font-semibold">Asignatura</th>
                    <th className="px-4 py-3 text-center font-semibold">Competencia</th>
                    <th className="px-4 py-3 text-center font-semibold">Anterior → Nueva</th>
                  </tr>
                </thead>
                <tbody>
                  {visibles.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-sm font-medium text-slate-400">
                        No hay cambios en la vista previa.
                      </td>
                    </tr>
                  ) : visibles.map((fila, index) => (
                    <tr key={`${fila.numero}-${fila.asignatura}-${fila.competencia}-${index}`} className={index % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                      <td className="border-t border-slate-100 px-4 py-3 font-semibold text-slate-500">{fila.numero}</td>
                      <td className="border-t border-slate-100 px-4 py-3 font-medium text-slate-900">{fila.estudiante}</td>
                      <td className="border-t border-slate-100 px-4 py-3 text-slate-600">{fila.asignatura}</td>
                      <td className="border-t border-slate-100 px-4 py-3 text-center font-semibold text-blue-700">{etiquetaCompetencia(fila.competencia)}</td>
                      <td className="border-t border-slate-100 px-4 py-3 text-center font-semibold text-slate-950">{fila.anterior ?? 'Sin nota'} → {fila.nota}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <aside className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-950">Cómo llenar el libro</h2>
            <div className="mt-4 space-y-3 text-sm text-slate-600">
              <p>Conserva las pestañas, los encabezados y la lista de estudiantes.</p>
              <p>Escribe de 0 a 100 en C1, C2 y C3. El cero sí cuenta.</p>
              {infoSeccion && gradoConRecuperacion(infoSeccion.grado) && <p>RP es la recuperación de la competencia indicada. Solo aplica si la nota es menor de 65.</p>}
              <p>Usa un solo archivo por sección y período.</p>
            </div>
            <div className="mt-5 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs leading-5 text-slate-500">
              Se aplican solo las notas válidas incluidas en el archivo que cambiaron. Las celdas vacías y las demás calificaciones se conservan.
            </div>
          </aside>
        </section>

        <div className="sticky bottom-0 z-20 flex flex-col gap-3 border-t border-slate-300 bg-white p-3 sm:flex-row sm:justify-end">
          <button
            onClick={limpiarImportacion}
            disabled={soloLectura || notasPendientes.length === 0 || guardando || importando}
            className="h-10 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Limpiar
          </button>
          <button
            onClick={guardarNotas}
            disabled={soloLectura || seleccion.length === 0 || guardando || importando}
            className="h-10 rounded-md bg-emerald-600 px-5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {guardando ? 'Guardando…' : `Guardar ${seleccion.length} cambios`}
          </button>
        </div>
      </div>
    </div>
  )
}