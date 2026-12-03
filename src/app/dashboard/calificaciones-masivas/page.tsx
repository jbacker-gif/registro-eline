'use client'

import { useEffect, useRef, useState } from 'react'
import { asignaturasDeSeccion, resolverAsignaturaDeCelda, type AsignaturaNotas } from '../../../lib/asignaturas-notas'
import { anoEscolarCerrado } from '../../../lib/ano-escolar'
import { supabase } from '../../../lib/supabase'
import { EXTENSIONES_MATRIZ, gradoConRecuperacion, leerMatriz, matrizNotas, notaAdmiteRecuperacion } from '../../../lib/matriz-excel'
import DescargarMatriz from '../descargar-matriz'
import { CsvRow, getCsvValue } from '../../../lib/csv'
import { claveNota, guardarNotasSeguras, leerNotasSeguras, valorNota, type CambioNota, type CeldaNota } from '../../../lib/notas-seguras'

type Periodo = 'P1' | 'P2' | 'P3' | 'P4'

type Estudiante = {
  id: string
  numero_orden: number
  sigerd_id?: string | null
  nombre_completo: string
  estado?: string | null
}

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
  const [mensaje, setMensaje] = useState({ texto: '', tipo: '' })
  const [periodo, setPeriodo] = useState<Periodo>('P1')
  const [seccionId, setSeccionId] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [infoSeccion, setInfoSeccion] = useState<{ grado: string; identificador: string; tanda: string | null; ano_escolar: string | null } | null>(null)
  const anoCerrado = anoEscolarCerrado(infoSeccion?.ano_escolar)
  const soloLectura = anoCerrado || !infoSeccion?.ano_escolar
  const [estudiantes, setEstudiantes] = useState<Estudiante[]>([])
  const [asignaturas, setAsignaturas] = useState<AsignaturaNotas[]>([])
  const [notasPendientes, setNotasPendientes] = useState<CambioNota[]>([])
  const [vistaPrevia, setVistaPrevia] = useState<VistaPrevia[]>([])
  const [resumen, setResumen] = useState({
    aplicadas: 0,
    celdasVacias: 0,
    sinEstudiante: 0,
    columnaInvalida: 0,
    notaInvalida: 0,
    retirados: 0,
    iguales: 0,
  })

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const secId = params.get('seccion_id')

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
        { data: listaEstudiantes, error: errorEstudiantes },
        { data: listaAsignaturas, error: errorAsignaturas },
      ] = await Promise.all([
        supabase.from('secciones').select('*').eq('id', secId).eq('user_id', session.user.id).single(),
        supabase.from('estudiantes').select('id, numero_orden, sigerd_id, nombre_completo, estado').eq('seccion_id', secId).eq('user_id', session.user.id).order('numero_orden', { ascending: true }),
        supabase.from('asignaturas').select('id, nombre').order('nombre', { ascending: true }),
      ])

      if (errorSeccion || !secData) {
        setMensaje({ texto: 'No tienes permisos para acceder a esta sección.', tipo: 'error' })
        return
      }

      if (errorEstudiantes || errorAsignaturas) {
        setMensaje({ texto: 'No se pudieron cargar estudiantes o asignaturas. No se puede importar la matriz.', tipo: 'error' })
        return
      }
      setInfoSeccion(secData)
      setEstudiantes((listaEstudiantes || []) as Estudiante[])
      setAsignaturas(asignaturasDeSeccion(listaAsignaturas ?? [], secData))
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
    setNotasPendientes([])
    setVistaPrevia([])
    setResumen({ aplicadas: 0, celdasVacias: 0, sinEstudiante: 0, columnaInvalida: 0, notaInvalida: 0, retirados: 0, iguales: 0 })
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
      const esExcel = /\.xlsx$/i.test(file.name)
      const filas = await leerMatriz(file,{tipo:'notas',seccion:seccionId,alcance:periodo})
      const estudiantesPorNumero = new Map(estudiantes.map(est => [Number(est.numero_orden), est]))
      const estudiantesPorSigerd = new Map(
        estudiantes
          .filter(est => est.sigerd_id)
          .map(est => [String(est.sigerd_id).trim(), est])
      )
      const candidatas = new Map<string, { celda: CeldaNota; asignatura: AsignaturaNotas; nota: number; vista: VistaPrevia }>()
      const asignaturasSet = new Set<string>()
      const nuevoResumen = {
        aplicadas: 0,
        celdasVacias: 0,
        sinEstudiante: 0,
        columnaInvalida: 0,
        notaInvalida: 0,
        retirados: 0,
        iguales: 0,
      }

      filas.forEach((row: CsvRow) => {
        const numero = getCsvValue(row, ['numero_orden', 'numero_de_orden', 'no_orden', 'no_lista', 'numero_lista', 'numero', 'orden']).trim()
        const sigerd = getCsvValue(row, ['sigerd_id', 'id_sigerd', 'sigerd']).trim()
        const porNumero = numero ? estudiantesPorNumero.get(Number(numero)) : undefined
        const porSigerd = sigerd ? estudiantesPorSigerd.get(sigerd) : undefined
        const estudiante = sigerd ? porSigerd : porNumero

        if (!estudiante || (sigerd && numero && estudiante.id !== porNumero?.id)) {
          nuevoResumen.sinEstudiante++
          return
        }

        if ((estudiante.estado ?? '').trim().toLowerCase() === 'retirado') {
          nuevoResumen.retirados++
          return
        }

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
            estudiante: estudiante.nombre_completo,
            numero: estudiante.numero_orden,
            asignatura: asignatura.nombre,
            competencia: datosColumna.competencia,
            nota,
          } })
          asignatura.ids.forEach(id => asignaturasSet.add(id))
        })
      })

      const nuevas: CambioNota[] = []
      const nuevaVista: VistaPrevia[] = []
      if (candidatas.size) {
        const base = await leerNotasSeguras(supabase, seccionId, userId, infoSeccion.ano_escolar, { asignaturas: Array.from(asignaturasSet), periodo })
        for (const { celda, asignatura, nota, vista } of candidatas.values()) {
          if (esExcel && celda.competencia.endsWith('_RP')) {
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
          nuevas.push({ ...celda, asignatura_id, nota_esperada: anterior, nueva_nota: nota })
          if (nuevaVista.length < 40) nuevaVista.push({ ...vista, anterior })
        }
      }

      nuevoResumen.aplicadas = nuevas.length
      setNotasPendientes(nuevas)
      setVistaPrevia(nuevaVista)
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
    if (soloLectura || operacionActiva.current || !seccionId || !infoSeccion?.ano_escolar || !notasPendientes.length) return
    if (!window.confirm(`¿Guardar ${notasPendientes.length} cambio(s) de ${periodo}? Solo se actualizarán las notas válidas incluidas en este archivo. Las demás se conservarán.`)) return

    operacionActiva.current = true
    setGuardando(true)
    setMensaje({ texto: 'Guardando los cambios de la matriz…', tipo: 'info' })
    try {
      await guardarNotasSeguras(supabase, seccionId, infoSeccion.ano_escolar, notasPendientes)
      setMensaje({ texto: `Cambios guardados: ${notasPendientes.length} notas de ${periodo}. Las demás se conservaron.`, tipo: 'exito' })
      limpiarImportacion()
    } catch (causa) {
      setMensaje({ texto: causa instanceof Error ? causa.message : 'No se pudo guardar; la vista previa sigue disponible.', tipo: 'error' })
    } finally {
      operacionActiva.current = false
      setGuardando(false)
    }
  }

  if (cargando) return <div className="p-10 text-center text-sm font-medium text-slate-500">Cargando carga masiva...</div>
  if (!seccionId) return <div className="p-10 text-center text-sm font-semibold text-slate-500">Selecciona una sección en el Panel de Control.</div>
  const plantilla = asignaturas.length && seccionId && infoSeccion ? matrizNotas(asignaturas,seccionId,periodo,infoSeccion.grado,estudiantes) : null

  const resumenItems = [
    ['Notas listas', resumen.aplicadas, 'text-slate-950'],
    ['Vacías', resumen.celdasVacias, 'text-slate-700'],
    ['Sin estudiante', resumen.sinEstudiante, 'text-amber-700'],
    ['Columnas inválidas', resumen.columnaInvalida, 'text-red-700'],
    ['Notas inválidas', resumen.notaInvalida, 'text-red-700'],
    ['Retirados', resumen.retirados, 'text-slate-700'],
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
                nombre={'plantilla_calificaciones_'+periodo}
                className="inline-flex min-h-11 items-center justify-center rounded-md border border-slate-300 bg-white px-4 py-2 text-center text-sm font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-700"
              >
                Descargar plantilla Excel
              </DescargarMatriz>}
              <input type="file" accept={EXTENSIONES_MATRIZ} ref={archivoCsvRef} onChange={importarCSV} className="hidden" />
              <button
                disabled={soloLectura || guardando || importando} onClick={() => {
                  if (!notasPendientes.length || window.confirm('¿Importar otro archivo y reemplazar la vista previa?')) archivoCsvRef.current?.click()
                }}
                className="h-10 rounded-md bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-700"
              >
                {importando ? 'Leyendo archivo…' : 'Elegir Excel o CSV'}
              </button>
            </div>
          </div>
          <a className="mt-3 inline-block text-sm font-semibold text-blue-800 underline" href={'/dashboard/calificaciones?seccion_id=' + encodeURIComponent(seccionId)}
            onClick={ev => { if (operacionActiva.current) ev.preventDefault() }}>
            Prefiero digitar notas
          </a>
        </header>

        {mensaje.texto && (
          <div role={mensaje.tipo === 'error' ? 'alert' : 'status'} className={`mb-5 rounded-md border p-4 text-sm font-semibold ${mensaje.tipo === 'error' ? 'border-red-200 bg-red-50 text-red-700' : mensaje.tipo === 'exito' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-blue-200 bg-blue-50 text-blue-700'}`}>
            {mensaje.texto}
          </div>
        )}

        <section className="mb-5 grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-7">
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
              {notasPendientes.length > 40 && <p className="text-xs text-slate-600">Se muestran los primeros 40 de {notasPendientes.length} cambios.</p>}
            </div>
            <div className="md:hidden">
              {vistaPrevia.length === 0 ? <p className="p-4 text-sm text-slate-600">No hay cambios en la vista previa.</p>
                : <ul className="divide-y divide-slate-200">{vistaPrevia.map((fila, index) =>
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
                  {vistaPrevia.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-sm font-medium text-slate-400">
                        No hay cambios en la vista previa.
                      </td>
                    </tr>
                  ) : vistaPrevia.map((fila, index) => (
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
            <h2 className="text-sm font-semibold text-slate-950">Columnas admitidas</h2>
            <div className="mt-4 space-y-3 text-sm text-slate-600">
              <p>Identidad: <span className="font-mono text-xs text-slate-800">numero_orden, sigerd_id</span></p>
              <p>Notas: <span className="font-mono text-xs text-slate-800">lengua_c1, matematica_c2, sociales_c3_rp</span></p>
              <p>El período activo se aplica a todo el archivo importado.</p>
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
            disabled={soloLectura || notasPendientes.length === 0 || guardando || importando}
            className="h-10 rounded-md bg-emerald-600 px-5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {guardando ? 'Guardando…' : `Guardar ${notasPendientes.length} cambios`}
          </button>
        </div>
      </div>
    </div>
  )
}