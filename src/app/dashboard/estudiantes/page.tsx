'use client'

import { useState, useCallback, useEffect, useMemo, useRef } from 'react'
import { anoEscolarCerrado } from '../../../lib/ano-escolar'
import { bajaSegura } from '../../../lib/bajas-seguras'
import { supabase } from '../../../lib/supabase'
import { getCsvValue } from '../../../lib/csv'
import { EXTENSIONES_MATRIZ, leerMatriz, matrizEstudiantes } from '../../../lib/matriz-excel'
import DescargarMatriz from '../descargar-matriz'

type ResponsablePrincipal = {
  estudiante_id: string
  nombre_completo?: string | null
  parentesco?: string | null
  cedula?: string | null
  telefono?: string | null
  profesion_oficio?: string | null
  nivel_educativo?: string | null
}
type Estudiante = {
  id: string
  numero_orden: number
  nombre_completo: string
  nombres?: string | null
  apellidos?: string | null
  sigerd_id?: string | null
  sexo?: string | null
  nacionalidad?: string | null
  fecha_nacimiento?: string | null
  nombre_tutor?: string | null
  telefono_contacto?: string | null
  libro?: string | null
  folio?: string | null
  parentesco_con_quien_vive?: string | null
  direccion_residencia?: string | null
  fecha_nuevo_inscrito?: string | null
  fecha_retiro?: string | null
  condicion_inicial?: string | null
  neae?: string | null
  enfermedades_alergias?: string | null
  medicamentos_usa?: string | null
  emergencia_nombre?: string | null
  emergencia_telefono?: string | null
  estado?: string | null
  responsable_principal?: ResponsablePrincipal | null
}
type SeccionActiva = { grado: string; identificador: string; tanda?: string | null; ano_escolar?: string | null }

const normalizarBusqueda = (valor: unknown) => String(valor ?? '').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const botonSecundario = 'inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600'
const botonPrincipal = 'inline-flex min-h-11 items-center justify-center rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white transition hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600'
const pestanas = [['generales', 'Generales'], ['salud', 'Salud'], ['responsable', 'Responsable']] as const

export default function MisEstudiantes() {
  const [estudiantes, setEstudiantes] = useState<Estudiante[]>([])
  const [cargando, setCargando] = useState(true)
  const [mensaje, setMensaje] = useState({ texto: '', tipo: '' })
  const [busqueda, setBusqueda] = useState('')
  const [filtroEstado, setFiltroEstado] = useState<'todos' | 'activos' | 'retirados'>('todos')
  const [formularioAbierto, setFormularioAbierto] = useState(false)
  const [pestanaFormulario, setPestanaFormulario] = useState<'generales' | 'salud' | 'responsable'>('generales')

  const [seccionId, setSeccionId] = useState<string | null>(null)
  const [infoSeccion, setInfoSeccion] = useState<SeccionActiva | null>(null)
  const [userId, setUserId] = useState<string | null>(null)

  const archivoInputRef = useRef<HTMLInputElement>(null)
  const fichaRef = useRef<HTMLDialogElement>(null)
  const cuerpoFichaRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const ficha = fichaRef.current
    if (!ficha) return
    if (formularioAbierto && !ficha.open) ficha.showModal()
    else if (!formularioAbierto && ficha.open) ficha.close()
  }, [formularioAbierto, cargando])

  useEffect(() => {
    cuerpoFichaRef.current?.scrollTo({ top: 0 })
  }, [formularioAbierto, pestanaFormulario])

  const listaVisible = useMemo(() => {
    const terminos = normalizarBusqueda(busqueda).split(/\s+/).filter(Boolean)
    return estudiantes.filter(est => {
      const retirado = est.estado === 'Retirado'
      if ((filtroEstado === 'activos' && retirado) || (filtroEstado === 'retirados' && !retirado)) return false
      return terminos.every(termino => [est.nombre_completo, est.sigerd_id, est.numero_orden]
        .some(valor => normalizarBusqueda(valor).includes(termino)))
    })
  }, [busqueda, estudiantes, filtroEstado])

  // ==========================================
  // ESTADOS DEL FORMULARIO
  // ==========================================
  const [idEditando, setIdEditando] = useState<string | null>(null)
  const [nuevoNumero, setNuevoNumero] = useState('')
  const [nombres, setNombres] = useState('')
  const [apellidos, setApellidos] = useState('')
  const [sigerdId, setSigerdId] = useState('')
  const [sexo, setSexo] = useState('')
  const [nacionalidad, setNacionalidad] = useState('Dominicana')
  const [fechaNacimiento, setFechaNacimiento] = useState('')
  const [tutor, setTutor] = useState('')
  const [telefono, setTelefono] = useState('')
  const [libro, setLibro] = useState('')
  const [folio, setFolio] = useState('')
  const [parentescoVive, setParentescoVive] = useState('')
  const [direccionResidencia, setDireccionResidencia] = useState('')
  const [fechaNuevoInscrito, setFechaNuevoInscrito] = useState('')
  const [fechaRetiro, setFechaRetiro] = useState('')
  const [condicionInicial, setCondicionInicial] = useState('')
  const [neae, setNeae] = useState('')
  const [enfermedadesAlergias, setEnfermedadesAlergias] = useState('')
  const [medicamentosUsa, setMedicamentosUsa] = useState('')
  const [emergenciaNombre, setEmergenciaNombre] = useState('')
  const [emergenciaTelefono, setEmergenciaTelefono] = useState('')
  const [responsableNombre, setResponsableNombre] = useState('')
  const [responsableParentesco, setResponsableParentesco] = useState('')
  const [responsableCedula, setResponsableCedula] = useState('')
  const [responsableDocumentoExtranjero, setResponsableDocumentoExtranjero] = useState(false)
  const [responsableTelefono, setResponsableTelefono] = useState('')
  const [responsableProfesion, setResponsableProfesion] = useState('')
  const [responsableNivelEducativo, setResponsableNivelEducativo] = useState('')

  const condicionInicialOpciones = ['Promovido', 'Repitiente', 'Reentrante']
  const nacionalidadOpciones = ['Dominicana', 'Haitiana', 'Venezolana', 'Estadounidense', 'Española', 'Colombiana', 'Cubana', 'Otra']
  const parentescoViveOpciones = ['Madre', 'Padre', 'Abuelo/a', 'Tio/a', 'Hermano/a', 'Tutor/a', 'Otro']
  const responsableParentescoOpciones = ['Padre', 'Madre', 'Tutor/a']
  const responsableNivelOpciones = ['Sin escolaridad', 'Primaria incompleta', 'Primaria completa', 'Secundaria incompleta', 'Secundaria completa', 'Superior incompleto', 'Superior completo', 'Desconocido']

  const soloDigitos = (valor: string) => valor.replace(/\D/g, '')

  const formatearTelefono = (valor: string) => {
    const digitos = soloDigitos(valor).slice(0, 10)
    if (digitos.length <= 3) return digitos
    if (digitos.length <= 6) return `(${digitos.slice(0, 3)}) ${digitos.slice(3)}`
    return `(${digitos.slice(0, 3)}) ${digitos.slice(3, 6)}-${digitos.slice(6)}`
  }

  const formatearCedula = (valor: string) => {
    const digitos = soloDigitos(valor).slice(0, 11)
    if (digitos.length <= 3) return digitos
    if (digitos.length <= 10) return `${digitos.slice(0, 3)}-${digitos.slice(3)}`
    return `${digitos.slice(0, 3)}-${digitos.slice(3, 10)}-${digitos.slice(10)}`
  }

  const abrirNuevoEstudiante = () => {
    limpiarFormulario()
    setMensaje({ texto: '', tipo: '' })
    setNuevoNumero(String(estudiantes.reduce((ultimo, est) => Math.max(ultimo, Number(est.numero_orden) || 0), 0) + 1))
    setPestanaFormulario('generales')
    setFormularioAbierto(true)
  }

  const cerrarFormulario = () => {
    limpiarFormulario()
    setFormularioAbierto(false)
    setPestanaFormulario('generales')
  }

  const cargarEstudiantes = useCallback(async (secId: string, maestroId: string) => {
    try {
      const { data, error } = await supabase.from('estudiantes').select('*').eq('seccion_id', secId).eq('user_id', maestroId).order('numero_orden', { ascending: true })
      if (error) throw error
      const idsEstudiantes = (data || []).map(est => est.id)
      let responsablesPorEstudiante = new Map<string, ResponsablePrincipal>()

      if (idsEstudiantes.length > 0) {
        const { data: responsables, error: responsablesError } = await supabase
          .from('responsables_estudiante')
          .select('*')
          .in('estudiante_id', idsEstudiantes)
          .eq('user_id', maestroId)
          .eq('es_principal', true)

        if (!responsablesError) {
          responsablesPorEstudiante = new Map((responsables || []).map(resp => [resp.estudiante_id, resp]))
        }
      }

      setEstudiantes((data || []).map(est => ({
        ...est,
        responsable_principal: responsablesPorEstudiante.get(est.id) || null,
      })))
      
    } catch {
      setMensaje({ texto: 'Error al cargar la lista.', tipo: 'error' })
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    const secId = new URLSearchParams(window.location.search).get('seccion_id')
    if (!secId) {
      setCargando(false)
      return
    }
    setSeccionId(secId)
    const inicializar = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        if (!session) return
        setUserId(session.user.id)

        const { data: secData } = await supabase.from('secciones').select('*').eq('id', secId).eq('user_id', session.user.id).single()
        if (secData) setInfoSeccion(secData)
        await cargarEstudiantes(secId, session.user.id)
      } catch {
        setCargando(false)
      }
    }
    void inicializar()
  }, [cargarEstudiantes])

  // ==========================================
  // LÓGICA DE GUARDAR / ACTUALIZAR
  // ==========================================
  const guardarEstudiante = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!seccionId || !userId) return
    setMensaje({ texto: 'Guardando...', tipo: 'info' })
    
    try {
      if (!nuevoNumero || !nombres.trim() || !apellidos.trim() || !sexo || !nacionalidad.trim()) {
        setPestanaFormulario('generales')
        setMensaje({ texto: 'Completa los datos obligatorios del estudiante.', tipo: 'error' })
        return
      }

      if (!condicionInicial || !fechaNacimiento || !direccionResidencia.trim() || !parentescoVive) {
        setPestanaFormulario('generales')
        setMensaje({ texto: 'Completa condicion inicial, fecha de nacimiento, direccion y parentesco con quien vive.', tipo: 'error' })
        return
      }

      if (!neae.trim() || !enfermedadesAlergias.trim() || !emergenciaNombre.trim() || soloDigitos(emergenciaTelefono).length !== 10) {
        setPestanaFormulario('salud')
        setMensaje({ texto: 'Completa Necesidades Especificas de Apoyo Educativo (NEAE), salud y contacto de emergencia. Marca Ninguna cuando no aplique.', tipo: 'error' })
        return
      }

      const cedulaDigitos = soloDigitos(responsableCedula)
      if (
        !responsableNombre.trim() ||
        !responsableParentesco ||
        !responsableTelefono.trim() ||
        soloDigitos(responsableTelefono).length !== 10 ||
        !responsableNivelEducativo ||
        (!responsableDocumentoExtranjero && cedulaDigitos.length !== 11) ||
        (responsableDocumentoExtranjero && !responsableCedula.trim())
      ) {
        setPestanaFormulario('responsable')
        setMensaje({ texto: 'Completa los datos obligatorios del responsable.', tipo: 'error' })
        return
      }

      const nombreCompletoGenerado = `${apellidos}, ${nombres}`

      const datosEstudiante = {
        numero_orden: Number(nuevoNumero),
        nombre_completo: nombreCompletoGenerado,
        nombres: nombres,
        apellidos: apellidos,
        sigerd_id: sigerdId || null,
        sexo: sexo,
        nacionalidad: nacionalidad,
        fecha_nacimiento: fechaNacimiento || null,
        nombre_tutor: tutor,
        telefono_contacto: telefono,
        libro: libro.trim() || null,
        folio: folio.trim() || null,
        parentesco_con_quien_vive: parentescoVive.trim() || null,
        direccion_residencia: direccionResidencia.trim() || null,
        fecha_nuevo_inscrito: fechaNuevoInscrito || null,
        fecha_retiro: fechaRetiro || null,
        condicion_inicial: condicionInicial || null,
        neae: neae.trim() || null,
        enfermedades_alergias: enfermedadesAlergias.trim() || null,
        medicamentos_usa: medicamentosUsa.trim() || null,
        emergencia_nombre: emergenciaNombre.trim() || null,
        emergencia_telefono: emergenciaTelefono.trim() || null,
        seccion_id: seccionId,
        user_id: userId 
      }

      let estudianteIdFinal = idEditando
      if (idEditando) {
        const { error } = await supabase.from('estudiantes').update(datosEstudiante).eq('id', idEditando).eq('user_id', userId)
        if (error) throw error
        setMensaje({ texto: '✅ ¡Estudiante actualizado!', tipo: 'exito' })
      } else {
        const { data, error } = await supabase.from('estudiantes').insert([datosEstudiante]).select('id').single()
        if (error) throw error
        estudianteIdFinal = data.id
        setMensaje({ texto: '✅ ¡Estudiante registrado!', tipo: 'exito' })
      }

      if (estudianteIdFinal) {
        await guardarResponsablePrincipal(estudianteIdFinal, {
          nombre_completo: responsableNombre,
          parentesco: responsableParentesco,
          cedula: responsableCedula,
          telefono: responsableTelefono,
          profesion_oficio: responsableProfesion,
          nivel_educativo: responsableNivelEducativo,
          borrarSiVacio: Boolean(idEditando),
        })
      }

      limpiarFormulario()
      setFormularioAbierto(false)
      setPestanaFormulario('generales')
      cargarEstudiantes(seccionId, userId)
      setTimeout(() => setMensaje({ texto: '', tipo: '' }), 3000)
    } catch (error) {
      console.error('Error al guardar estudiante:', error)
      const detalle = error instanceof Error ? error.message : 'Revisa la consola para mas detalles.'
      setMensaje({ texto: `Error al guardar datos. ${detalle}`, tipo: 'error' })
    }
  }

  // ==========================================
  // PREPARAR PARA EDITAR
  // ==========================================
  const cargarParaEditar = (est: Estudiante) => {
    const nombreResponsable = est.responsable_principal?.nombre_completo || est.nombre_tutor || ''
    const telefonoResponsable = est.responsable_principal?.telefono || est.telefono_contacto || ''
    const documentoResponsable = est.responsable_principal?.cedula || ''
    const esDocumentoExtranjero = Boolean(documentoResponsable && soloDigitos(documentoResponsable).length !== 11)

    setIdEditando(est.id)
    setNuevoNumero(est.numero_orden.toString())
    setNombres(est.nombres || '')
    setApellidos(est.apellidos || '')
    setSigerdId(est.sigerd_id || '')
    setSexo(est.sexo || '')
    setNacionalidad(est.nacionalidad || 'Dominicana')
    setFechaNacimiento(est.fecha_nacimiento || '')
    setTutor(nombreResponsable)
    setTelefono(formatearTelefono(telefonoResponsable))
    setLibro(est.libro || '')
    setFolio(est.folio || '')
    setParentescoVive(est.parentesco_con_quien_vive || '')
    setDireccionResidencia(est.direccion_residencia || '')
    setFechaNuevoInscrito(est.fecha_nuevo_inscrito || '')
    setFechaRetiro(est.fecha_retiro || '')
    setCondicionInicial(est.condicion_inicial || '')
    setNeae(est.neae || '')
    setEnfermedadesAlergias(est.enfermedades_alergias || '')
    setMedicamentosUsa(est.medicamentos_usa || '')
    setEmergenciaNombre(est.emergencia_nombre || '')
    setEmergenciaTelefono(formatearTelefono(est.emergencia_telefono || ''))
    setResponsableNombre(nombreResponsable)
    setResponsableParentesco(est.responsable_principal?.parentesco || '')
    setResponsableCedula(esDocumentoExtranjero ? documentoResponsable : formatearCedula(documentoResponsable))
    setResponsableTelefono(formatearTelefono(telefonoResponsable))
    setResponsableProfesion(est.responsable_principal?.profesion_oficio || '')
    setResponsableNivelEducativo(est.responsable_principal?.nivel_educativo || '')
    setResponsableDocumentoExtranjero(esDocumentoExtranjero)
    setMensaje({ texto: '', tipo: '' })
    setPestanaFormulario('generales')
    setFormularioAbierto(true)
  }

  const limpiarFormulario = () => {
    setIdEditando(null)
    setNombres(''); setApellidos(''); setSigerdId(''); setSexo(''); setNacionalidad('Dominicana'); setFechaNacimiento(''); setTutor(''); setTelefono('');
    setLibro(''); setFolio(''); setParentescoVive(''); setDireccionResidencia(''); setFechaNuevoInscrito(''); setFechaRetiro(''); setCondicionInicial('');
    setNeae(''); setEnfermedadesAlergias(''); setMedicamentosUsa(''); setEmergenciaNombre(''); setEmergenciaTelefono('');
    setResponsableNombre(''); setResponsableParentesco(''); setResponsableCedula(''); setResponsableTelefono(''); setResponsableProfesion(''); setResponsableNivelEducativo('');
    setResponsableDocumentoExtranjero(false)
  }

  const normalizarFechaNacimientoCSV = (fechaDirecta: string, diaCsv: string, mesCsv: string, anoCsv: string) => {
    const confirmarFechaValida = (valor: string) => {
      const fecha = new Date(`${valor}T00:00:00`)
      if (Number.isNaN(fecha.getTime())) return null

      const [ano, mes, dia] = valor.split('-').map(Number)
      if (fecha.getFullYear() !== ano || fecha.getMonth() + 1 !== mes || fecha.getDate() !== dia) return null
      return valor
    }

    const fecha = fechaDirecta.trim()
    if (fecha) {
      const iso = fecha.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
      if (iso) {
        const [, ano, mes, dia] = iso
        return confirmarFechaValida(`${ano}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`)
      }

      const local = fecha.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/)
      if (local) {
        const [, primero, segundo, ano] = local
        const primerNumero = Number(primero)
        const segundoNumero = Number(segundo)
        const dia = primerNumero > 12 ? primero : segundoNumero > 12 ? segundo : primero
        const mes = primerNumero > 12 ? segundo : segundoNumero > 12 ? primero : segundo
        return confirmarFechaValida(`${ano}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`)
      }

      return null
    }

    const dia = diaCsv.trim()
    const mes = mesCsv.trim()
    const ano = anoCsv.trim()
    if (!dia && !mes && !ano) return null
    if (!dia || !mes || !ano) return null

    return confirmarFechaValida(`${ano}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`)
  }

  const guardarResponsablePrincipal = async (
    estudianteId: string,
    responsable: {
      nombre_completo?: string | null
      parentesco?: string | null
      cedula?: string | null
      telefono?: string | null
      profesion_oficio?: string | null
      nivel_educativo?: string | null
      borrarSiVacio?: boolean
    }
  ) => {
    if (!userId) return

    const nombre = responsable.nombre_completo?.trim() || ''
    if (!nombre) {
      if (!responsable.borrarSiVacio) return

      const { error } = await supabase
        .from('responsables_estudiante')
        .delete()
        .eq('estudiante_id', estudianteId)
        .eq('user_id', userId)
        .eq('es_principal', true)
      if (error) throw error
      return
    }

    const datosResponsable = {
      estudiante_id: estudianteId,
      user_id: userId,
      nombre_completo: nombre,
      parentesco: responsable.parentesco?.trim() || null,
      cedula: responsable.cedula?.trim() || null,
      telefono: responsable.telefono?.trim() || null,
      profesion_oficio: responsable.profesion_oficio?.trim() || null,
      nivel_educativo: responsable.nivel_educativo?.trim() || null,
      es_principal: true,
      updated_at: new Date().toISOString(),
    }

    const { data: responsableExistente, error: responsableBuscarError } = await supabase
      .from('responsables_estudiante')
      .select('id')
      .eq('estudiante_id', estudianteId)
      .eq('user_id', userId)
      .eq('es_principal', true)
      .maybeSingle()
    if (responsableBuscarError) throw responsableBuscarError

    const { error } = responsableExistente
      ? await supabase
          .from('responsables_estudiante')
          .update(datosResponsable)
          .eq('id', responsableExistente.id)
          .eq('user_id', userId)
      : await supabase
          .from('responsables_estudiante')
          .insert([datosResponsable])
    if (error) throw error
  }

  // ==========================================
  // LECTOR DE CSV (Fechas incluidas)
  // ==========================================
  const manejarImportacionCSV = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !seccionId || !userId) return

    const esExcel = /\.xlsx$/i.test(file.name)
    setMensaje({ texto: 'Leyendo archivo…', tipo: 'info' })
    try {
      const filas = await leerMatriz(file,{tipo:'estudiantes',seccion:seccionId})
      const requeridos = [
        ['numero_orden', 'no_lista', 'numero', 'orden'],
        ['nombres', 'nombre'],
        ['apellidos', 'apellido'],
      ]
      const tieneColumnasBase = filas.length > 0 && requeridos.every(opciones =>
        opciones.some(opcion => Object.prototype.hasOwnProperty.call(filas[0], opcion))
      )

      if (!tieneColumnasBase) {
        setMensaje({ texto: 'La plantilla debe incluir numero_orden, nombres y apellidos.', tipo: 'error' })
        return
      }

      let filasIgnoradas = 0
      let fechasInvalidas = 0
      const datosCsv = filas.map(row => {
        const numero = Number(getCsvValue(row, ['numero_orden', 'no_lista', 'numero', 'orden'])) || 0
        const nom = getCsvValue(row, ['nombres', 'nombre']).trim()
        const ape = getCsvValue(row, ['apellidos', 'apellido']).trim()
        const sex = getCsvValue(row, ['sexo']).trim().toUpperCase()
        const nac = getCsvValue(row, ['nacionalidad']).trim() || 'Dominicana'
        const sigerd = getCsvValue(row, ['sigerd_id', 'id_sigerd', 'sigerd']).trim() || null
        const tutorCsv = getCsvValue(row, ['nombre_tutor', 'tutor', 'padre_madre_tutor']).trim()
        const telefonoCsv = getCsvValue(row, ['telefono_contacto', 'telefono', 'celular']).trim()
        const estadoCsv = getCsvValue(row, ['estado']).trim() || 'Activo'
        const fechaDirecta = getCsvValue(row, ['fecha_nacimiento', 'nacimiento']).trim()
        const dia = getCsvValue(row, ['dia_nacimiento', 'dia']).trim()
        const mes = getCsvValue(row, ['mes_nacimiento', 'mes']).trim()
        const ano = getCsvValue(row, ['ano_nacimiento', 'anio_nacimiento', 'ano', 'anio']).trim()
        const fechaSQL = normalizarFechaNacimientoCSV(fechaDirecta, dia, mes, ano)
        const fechaNuevoInscritoCsv = getCsvValue(row, ['fecha_nuevo_inscrito', 'nuevo_inscrito']).trim()
        const fechaRetiroCsv = getCsvValue(row, ['fecha_retiro', 'retiro']).trim()
        const fechaNuevoInscritoSQL = fechaNuevoInscritoCsv ? normalizarFechaNacimientoCSV(fechaNuevoInscritoCsv, '', '', '') : null
        const fechaRetiroSQL = fechaRetiroCsv ? normalizarFechaNacimientoCSV(fechaRetiroCsv, '', '', '') : null
        const responsableNombreCsv = getCsvValue(row, ['responsable_nombre', 'nombre_responsable']).trim() || tutorCsv
        const responsableTelefonoCsv = getCsvValue(row, ['responsable_telefono', 'telefono_responsable']).trim() || telefonoCsv

        if ((fechaDirecta || dia || mes || ano) && !fechaSQL) {
          fechasInvalidas++
        }
        if (fechaNuevoInscritoCsv && !fechaNuevoInscritoSQL) fechasInvalidas++
        if (fechaRetiroCsv && !fechaRetiroSQL) fechasInvalidas++

        return {
          numero_orden: numero,
          nombres: nom,
          apellidos: ape,
          nombre_completo: `${ape}, ${nom}`,
          sigerd_id: sigerd,
          sexo: sex,
          nacionalidad: nac,
          fecha_nacimiento: fechaSQL,
          nombre_tutor: tutorCsv,
          telefono_contacto: telefonoCsv,
          libro: getCsvValue(row, ['libro']).trim() || null,
          folio: getCsvValue(row, ['folio']).trim() || null,
          parentesco_con_quien_vive: getCsvValue(row, ['parentesco_con_quien_vive', 'vive_con', 'parentesco_vive']).trim() || null,
          direccion_residencia: getCsvValue(row, ['direccion_residencia', 'direccion']).trim() || null,
          fecha_nuevo_inscrito: fechaNuevoInscritoSQL,
          fecha_retiro: fechaRetiroSQL,
          condicion_inicial: getCsvValue(row, ['condicion_inicial']).trim() || null,
          neae: getCsvValue(row, ['neae', 'apoyo_educativo']).trim() || null,
          enfermedades_alergias: getCsvValue(row, ['enfermedades_alergias', 'salud']).trim() || null,
          medicamentos_usa: getCsvValue(row, ['medicamentos_usa', 'medicamentos']).trim() || null,
          emergencia_nombre: getCsvValue(row, ['emergencia_nombre', 'contacto_emergencia']).trim() || null,
          emergencia_telefono: getCsvValue(row, ['emergencia_telefono', 'telefono_emergencia']).trim() || null,
          seccion_id: seccionId,
          user_id: userId,
          estado: estadoCsv,
          responsable_principal_csv: {
            nombre_completo: responsableNombreCsv,
            parentesco: getCsvValue(row, ['responsable_parentesco', 'parentesco_responsable']).trim(),
            cedula: getCsvValue(row, ['responsable_cedula', 'cedula_responsable']).trim(),
            telefono: responsableTelefonoCsv,
            profesion_oficio: getCsvValue(row, ['responsable_profesion', 'responsable_oficio', 'profesion_oficio']).trim(),
            nivel_educativo: getCsvValue(row, ['responsable_nivel_educativo', 'nivel_educativo_responsable']).trim(),
          },
        }
      }).filter(est => {
        const valido = Number.isSafeInteger(est.numero_orden) && est.numero_orden > 0 && est.nombres !== '' && est.apellidos !== ''
        if (!valido) filasIgnoradas++
        return valido
      })

      if (datosCsv.length === 0) {
        setMensaje({ texto: 'El archivo está vacío o tiene un formato incorrecto.', tipo: 'error' })
        return
      }

      const { data: existentes, error: errorExistentes } = await supabase
        .from('estudiantes')
        .select('id, numero_orden, sigerd_id')
        .eq('seccion_id', seccionId)
        .eq('user_id', userId)
      if (errorExistentes) throw errorExistentes

      const porSigerd = new Map((existentes || []).filter(est => est.sigerd_id).map(est => [String(est.sigerd_id).trim(), est]))
      const porNumero = new Map((existentes || []).map(est => [Number(est.numero_orden), est]))
      if (esExcel) {
        const numeros = new Set<number>()
        const ids = new Set<string>()
        if (filasIgnoradas || fechasInvalidas) throw new Error('Revisa las filas incompletas y las fechas antes de importar. No se guardó el archivo.')
        for (const est of datosCsv) {
          if (porNumero.has(est.numero_orden) || (est.sigerd_id && porSigerd.has(est.sigerd_id))) {
            throw new Error('El número de orden o ID SIGERD ya existe en la sección. Excel solo agrega estudiantes nuevos.')
          }
          if (numeros.has(est.numero_orden) || (est.sigerd_id && ids.has(est.sigerd_id))) {
            throw new Error('Hay un número de orden o ID SIGERD repetido en la matriz.')
          }
          numeros.add(est.numero_orden)
          if(est.sigerd_id) ids.add(est.sigerd_id)
        }
        if (!window.confirm('¿Registrar '+datosCsv.length+' estudiante(s) nuevos en la sección activa? No se modificarán expedientes existentes.')) {
          setMensaje({texto:'Importación cancelada. No se guardaron cambios.',tipo:''})
          return
        }
      }
      let creados = 0
      let actualizados = 0

      for (const datos of datosCsv) {
        const { responsable_principal_csv: responsableCsv, ...datosEstudianteCsv } = datos
        const existente = (datosEstudianteCsv.sigerd_id ? porSigerd.get(datosEstudianteCsv.sigerd_id) : undefined) || porNumero.get(datosEstudianteCsv.numero_orden)

        if (existente) {
          if (esExcel) throw new Error('El estudiante ya existe. No se reemplazó el expediente.')
          const { error } = await supabase.from('estudiantes').update(datosEstudianteCsv).eq('id', existente.id).eq('user_id', userId)
          if (error) throw error
          await guardarResponsablePrincipal(existente.id, responsableCsv)
          if (datosEstudianteCsv.sigerd_id) porSigerd.set(datosEstudianteCsv.sigerd_id, existente)
          porNumero.set(datosEstudianteCsv.numero_orden, existente)
          actualizados++
        } else {
          const { data: creado, error } = await supabase.from('estudiantes').insert([datosEstudianteCsv]).select('id, numero_orden, sigerd_id').single()
          if (error) throw error
          if (creado?.id) await guardarResponsablePrincipal(creado.id, responsableCsv)
          if (creado?.sigerd_id) porSigerd.set(String(creado.sigerd_id).trim(), creado)
          if (creado) porNumero.set(Number(creado.numero_orden), creado)
          creados++
        }
      }

      cargarEstudiantes(seccionId, userId)
      setMensaje({ texto: `Importación lista: ${creados} creados y ${actualizados} actualizados. Filas ignoradas: ${filasIgnoradas}. Fechas incompletas o inválidas: ${fechasInvalidas}.`, tipo: 'exito' })
      setTimeout(() => setMensaje({ texto: '', tipo: '' }), 5000)
    } catch (error) {
      const detalle = error instanceof Error ? error.message : 'revisa la plantilla de Excel.'
      setMensaje({ texto: `No se pudo completar la importación: ${detalle}`, tipo: 'error' })
    } finally {
      if (archivoInputRef.current) archivoInputRef.current.value = ''
    }
  }

  // ==========================================
  // ACCIONES: RETIRAR Y ELIMINAR
  // ==========================================
  const cambiarEstadoEstudiante = async (id: string, nombre: string, estadoActual: string) => {
    if (!userId) return
    const nuevoEstado = estadoActual === 'Activo' ? 'Retirado' : 'Activo'
    if (!window.confirm(`¿Seguro que quieres marcar a ${nombre} como ${nuevoEstado}?`)) return
    
    setMensaje({ texto: 'Actualizando estado...', tipo: 'info' })
    try {
      const { error } = await supabase.from('estudiantes').update({ estado: nuevoEstado }).eq('id', id).eq('user_id', userId)
      if (error) throw error
      
      setMensaje({ texto: `✅ Estudiante marcado como ${nuevoEstado}`, tipo: 'exito' })
      if (seccionId && userId) cargarEstudiantes(seccionId, userId)
      setTimeout(() => setMensaje({ texto: '', tipo: '' }), 3000)
    } catch {
      setMensaje({ texto: 'Error al cambiar el estado.', tipo: 'error' })
    }
  }

  const [eliminando, setEliminando] = useState<string | null>(null)
  const eliminarEstudiante = async (est: Estudiante) => {
    if (!userId || !seccionId || eliminando || formularioAbierto || !infoSeccion) return
    if (!window.confirm(`¿Eliminar definitivamente la ficha de ${est.nombre_completo} de ${infoSeccion.grado} ${infoSeccion.identificador}? Hazlo solo si se creó por error y no tiene historial. Si salió del curso, usa Retirar.`)) return
    setEliminando(est.id)
    try {
      const motivo = await bajaSegura({ tipo: 'estudiante', id: est.id, seccion: seccionId }, infoSeccion.ano_escolar)
      if (motivo) {
        setMensaje({ texto: motivo, tipo: 'error' })
        window.alert(motivo)
        return
      }
      setEstudiantes(actual => actual.filter(item => item.id !== est.id))
      setMensaje({ texto: 'Ficha eliminada. Se conservaron los números de lista.', tipo: 'exito' })
    } finally {
      setEliminando(null)
    }
  }

  const aviso = mensaje.texto && (
    <p role={mensaje.tipo === 'error' ? 'alert' : 'status'} className={`rounded-lg border p-3 text-sm font-medium ${mensaje.tipo === 'error' ? 'border-red-200 bg-red-50 text-red-800' : mensaje.tipo === 'exito' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-blue-200 bg-blue-50 text-blue-800'}`}>
      {mensaje.texto}
    </p>
  )
  const nombreTutor = (est: typeof estudiantes[number]) =>
    est.responsable_principal?.nombre_completo || est.nombre_tutor || 'No registrado'
  const nacimiento = (fecha?: string | null) => fecha ? new Date(fecha).toLocaleDateString('es-DO', { timeZone: 'UTC' }) : '—'
  const etiquetaSexo = (sexo?: string | null) => sexo === 'M' ? 'Masculino' : sexo === 'F' ? 'Femenino' : '—'
  const insigniaEstado = (est: typeof estudiantes[number]) => (
    <span className={`inline-flex shrink-0 items-center rounded-md border px-2.5 py-1 text-xs font-semibold ${est.estado === 'Retirado' ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
      {est.estado || 'Activo'}
    </span>
  )
  const accionesEstudiante = (est: typeof estudiantes[number]) => {
    const accionEstado = est.estado === 'Retirado' ? 'Reactivar' : 'Retirar'
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={botonSecundario} aria-label={`Editar a ${est.nombre_completo}`} disabled={!!eliminando} onClick={() => cargarParaEditar(est)}>Editar</button>
        <button type="button" className={botonSecundario} aria-label={`${accionEstado} a ${est.nombre_completo}`} disabled={!!eliminando} onClick={() => cambiarEstadoEstudiante(est.id, est.nombre_completo, est.estado || 'Activo')}>{accionEstado}</button>
        <button type="button" className={botonSecundario + ' hover:border-red-200 hover:bg-red-50 hover:text-red-800'} aria-label={`Eliminar a ${est.nombre_completo}`} disabled={!!eliminando || formularioAbierto || !infoSeccion || anoEscolarCerrado(infoSeccion.ano_escolar) || est.estado?.toLowerCase() === 'retirado' || !!est.fecha_retiro}
          onClick={() => void eliminarEstudiante(est)}>{eliminando === est.id ? 'Eliminando…' : 'Eliminar'}</button>
      </div>
    )
  }

  if (cargando) return <p role="status" className="p-6 text-sm text-slate-700">Cargando estudiantes…</p>
  if (!seccionId) return <p role="status" className="p-6 text-sm text-slate-700">Selecciona una sección en Inicio para ver sus estudiantes.</p>

  return (
    <div className="mx-auto max-w-[1500px] space-y-5 p-4 md:p-6 xl:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-blue-800">{infoSeccion ? `Sección ${infoSeccion.grado} ${infoSeccion.identificador}` : 'Panel docente'}</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">Registro de estudiantes</h1>
          <p className="mt-1 text-sm text-slate-600">{[infoSeccion?.tanda, infoSeccion?.ano_escolar].filter(Boolean).join(' · ') || 'Gestiona las fichas de tu sección.'}</p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
          <input type="file" accept={EXTENSIONES_MATRIZ} ref={archivoInputRef} onChange={manejarImportacionCSV} className="hidden" />
          <button type="button" onClick={abrirNuevoEstudiante} className={botonPrincipal + ' col-span-2'}>+ Nuevo estudiante</button>
          <button type="button" onClick={() => archivoInputRef.current?.click()} className={botonSecundario}>Importar Excel o CSV</button>
          <DescargarMatriz modelo={matrizEstudiantes(seccionId)} nombre="plantilla_estudiantes" className={botonSecundario}>Descargar plantilla Excel</DescargarMatriz>
        </div>
      </header>

      {!formularioAbierto && aviso}

      <section aria-labelledby="lista-estudiantes-titulo" className="space-y-3">
        <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
          <h2 id="lista-estudiantes-titulo" className="font-semibold text-slate-950">Lista de estudiantes</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,14rem)]">
            <label className="block min-w-0 text-sm font-medium text-slate-700">
              Buscar estudiante
              <input type="search" placeholder="Nombre, orden o ID SIGERD" value={busqueda} onChange={e => setBusqueda(e.target.value)}
                className="mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-slate-300 px-3 text-base focus-visible:outline-2 focus-visible:outline-blue-600 sm:text-sm" />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Estado
              <select value={filtroEstado} onChange={e => setFiltroEstado(e.target.value as typeof filtroEstado)}
                className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-blue-600 sm:text-sm">
                <option value="todos">Todos</option>
                <option value="activos">Activos</option>
                <option value="retirados">Retirados</option>
              </select>
            </label>
          </div>
          <p role="status" className="mt-3 text-sm text-slate-600">{listaVisible.length} de {estudiantes.length} estudiantes</p>
        </div>

        {listaVisible.length === 0 ? (
          <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-700">
            {estudiantes.length ? 'No hay estudiantes que coincidan con la búsqueda.' : 'Aún no hay estudiantes registrados. Agrega uno o importa tu archivo de Excel.'}
          </p>
        ) : (
          <>
            <ul className="grid gap-3 sm:grid-cols-2 xl:hidden" aria-label="Fichas de estudiantes">
              {listaVisible.map(est => (
                <li key={est.id} className="flex min-w-0 flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-600">Orden {est.numero_orden}</p>
                      <h3 className="mt-0.5 break-words font-semibold text-slate-950">{est.nombre_completo}</h3>
                    </div>
                    {insigniaEstado(est)}
                  </div>
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-slate-100 pt-3 text-sm">
                    <div className="min-w-0"><dt className="text-xs font-medium text-slate-600">SIGERD</dt><dd className="break-words">{est.sigerd_id || '—'}</dd></div>
                    <div className="min-w-0"><dt className="text-xs font-medium text-slate-600">Sexo</dt><dd>{etiquetaSexo(est.sexo)}</dd></div>
                    <div className="min-w-0"><dt className="text-xs font-medium text-slate-600">Nacimiento</dt><dd>{nacimiento(est.fecha_nacimiento)}</dd></div>
                    <div className="min-w-0"><dt className="text-xs font-medium text-slate-600">Nacionalidad</dt><dd className="break-words">{est.nacionalidad || '—'}</dd></div>
                    <div className="col-span-2 min-w-0"><dt className="text-xs font-medium text-slate-600">Tutor</dt><dd className="break-words">{nombreTutor(est)}</dd></div>
                  </dl>
                  <div className="mt-auto border-t border-slate-100 pt-3">{accionesEstudiante(est)}</div>
                </li>
              ))}
            </ul>

            <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white xl:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-slate-100 text-slate-800">
                  <tr>
                    {['Orden', 'Estudiante', 'SIGERD', 'Sexo', 'Nacimiento', 'Estado', 'Acciones'].map(texto =>
                      <th scope="col" key={texto} className="px-3 py-3 font-semibold">{texto}</th>)}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {listaVisible.map(est => (
                    <tr key={est.id} className="hover:bg-slate-50">
                      <td className="p-3 tabular-nums text-slate-600">{est.numero_orden}</td>
                      <th scope="row" className="p-3 font-semibold text-slate-900">
                        <p className="break-words">{est.nombre_completo}</p>
                        <p className="mt-0.5 break-words text-xs font-normal text-slate-600">Tutor: {nombreTutor(est)}</p>
                      </th>
                      <td className="p-3 [overflow-wrap:anywhere]">{est.sigerd_id || '—'}</td>
                      <td className="p-3">{etiquetaSexo(est.sexo)}</td>
                      <td className="p-3">
                        <p>{nacimiento(est.fecha_nacimiento)}</p>
                        <p className="text-xs text-slate-600">{est.nacionalidad}</p>
                      </td>
                      <td className="p-3">{insigniaEstado(est)}</td>
                      <td className="p-3">{accionesEstudiante(est)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <dialog ref={fichaRef} aria-labelledby="titulo-ficha-estudiante"
        onCancel={e => { e.preventDefault(); cerrarFormulario() }}
        onClick={e => { if (e.target === e.currentTarget) cerrarFormulario() }}
        className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-2xl border-0 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/50">
        <div className="flex h-full min-h-0 flex-col">
          <header className="shrink-0 border-b border-slate-200 bg-white px-4 pt-3 sm:px-6">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 id="titulo-ficha-estudiante" className="text-lg font-semibold">{idEditando ? 'Editar estudiante' : 'Nuevo estudiante'}</h2>
              <button type="button" className={botonSecundario} onClick={cerrarFormulario}>Cerrar</button>
            </div>
            <div role="group" aria-label="Apartados de la ficha" className="mb-3 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
              {pestanas.map(([clave, etiqueta]) => (
                <button key={clave} type="button" aria-pressed={pestanaFormulario === clave}
                  onClick={() => setPestanaFormulario(clave)}
                  className={`min-h-11 rounded-md px-1 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-blue-600 sm:text-sm ${pestanaFormulario === clave ? 'bg-white text-blue-800 shadow-sm' : 'text-slate-700 hover:text-slate-950'}`}>
                  {etiqueta}
                </button>
              ))}
            </div>
          </header>
          <form onSubmit={guardarEstudiante} className="flex min-h-0 flex-1 flex-col">
            <div ref={cuerpoFichaRef} className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
              {formularioAbierto && aviso}
              {pestanaFormulario === 'generales' && (
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="min-w-0">
                      <label htmlFor="ficha-estudiante-1" className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">No. de orden</label>
                      <input id="ficha-estudiante-1" type="number" readOnly value={nuevoNumero} className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-100 p-3 text-center font-black text-slate-500 outline-none"/>
                    </div>
                    <div className="min-w-0">
                      <label htmlFor="ficha-estudiante-2" className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">Sexo</label>
                      <select id="ficha-estudiante-2" required value={sexo} onChange={(e) => setSexo(e.target.value)} className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 text-base font-medium text-slate-700 outline-none transition-colors focus:ring-2 focus:ring-blue-500">
                        <option value="">Seleccione</option>
                        <option value="F">Femenino</option>
                        <option value="M">Masculino</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="min-w-0">
                      <label htmlFor="ficha-estudiante-3" className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">Nombres</label>
                      <input id="ficha-estudiante-3" type="text" required value={nombres} onChange={(e) => setNombres(e.target.value)} className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 text-base font-medium text-slate-700 outline-none transition-colors focus:ring-2 focus:ring-blue-500"/>
                    </div>
                    <div className="min-w-0">
                      <label htmlFor="ficha-estudiante-4" className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">Apellidos</label>
                      <input id="ficha-estudiante-4" type="text" required value={apellidos} onChange={(e) => setApellidos(e.target.value)} className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 text-base font-medium text-slate-700 outline-none transition-colors focus:ring-2 focus:ring-blue-500"/>
                    </div>
                  </div>

                  <div className="min-w-0">
                    <label htmlFor="ficha-estudiante-5" className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">Condición inicial de inscripción</label>
                    <select id="ficha-estudiante-5" required value={condicionInicial} onChange={(e) => setCondicionInicial(e.target.value)} className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 text-base font-medium text-slate-700 outline-none transition-colors focus:ring-2 focus:ring-blue-500">
                      <option value="">Seleccione una condición</option>
                      {condicionInicialOpciones.map(opcion => <option key={opcion} value={opcion}>{opcion}</option>)}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="min-w-0">
                      <label htmlFor="ficha-estudiante-6" className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">Fecha de nacimiento</label>
                      <input id="ficha-estudiante-6" type="date" required value={fechaNacimiento} onChange={(e) => setFechaNacimiento(e.target.value)} className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 text-base font-medium text-slate-700 outline-none transition-colors focus:ring-2 focus:ring-blue-500"/>
                    </div>
                    <div className="min-w-0">
                      <label htmlFor="ficha-estudiante-7" className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">Nacionalidad</label>
                      <input id="ficha-estudiante-7" list="nacionalidades-estudiante" required value={nacionalidad} onChange={(e) => setNacionalidad(e.target.value)} className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 text-base font-medium text-slate-700 outline-none transition-colors focus:ring-2 focus:ring-blue-500"/>
                      <datalist id="nacionalidades-estudiante">
                        {nacionalidadOpciones.map(opcion => <option key={opcion} value={opcion} />)}
                      </datalist>
                    </div>
                  </div>

                  <div className="min-w-0">
                    <label htmlFor="ficha-estudiante-8" className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">Dirección donde reside</label>
                    <textarea id="ficha-estudiante-8" required value={direccionResidencia} onChange={(e) => setDireccionResidencia(e.target.value)} rows={3} className="w-full min-w-0 resize-none rounded-xl border border-slate-200 bg-slate-50 p-3 text-base font-medium text-slate-700 outline-none transition-colors focus:ring-2 focus:ring-blue-500"/>
                  </div>

                  <div className="min-w-0">
                    <label htmlFor="ficha-estudiante-9" className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">Parentesco de la persona con quien vive</label>
                    <select id="ficha-estudiante-9" required value={parentescoVive} onChange={(e) => setParentescoVive(e.target.value)} className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 text-base font-medium text-slate-700 outline-none transition-colors focus:ring-2 focus:ring-blue-500">
                      <option value="">Seleccione</option>
                      {parentescoViveOpciones.map(opcion => <option key={opcion} value={opcion}>{opcion}</option>)}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="min-w-0">
                      <label htmlFor="ficha-estudiante-10" className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">ID SIGERD</label>
                      <input id="ficha-estudiante-10" type="text" value={sigerdId} onChange={(e) => setSigerdId(e.target.value)} className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 text-base font-medium text-slate-700 outline-none transition-colors focus:ring-2 focus:ring-blue-500"/>
                    </div>
                    <div className="min-w-0">
                      <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Libro / folio</p>
                      <div className="grid grid-cols-2 gap-2">
                        <input type="text" value={libro} onChange={(e) => setLibro(e.target.value)} aria-label="Libro" placeholder="Libro" className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 text-base font-medium text-slate-700 outline-none transition-colors focus:ring-2 focus:ring-blue-500"/>
                        <input type="text" value={folio} onChange={(e) => setFolio(e.target.value)} aria-label="Folio" placeholder="Folio" className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 text-base font-medium text-slate-700 outline-none transition-colors focus:ring-2 focus:ring-blue-500"/>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <p className="mb-3 text-xs font-black uppercase tracking-widest text-slate-500">Situación de inscripción</p>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="min-w-0">
                        <label htmlFor="ficha-estudiante-11" className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">Nuevo inscrito</label>
                        <input id="ficha-estudiante-11" type="date" value={fechaNuevoInscrito} onChange={(e) => setFechaNuevoInscrito(e.target.value)} className="w-full min-w-0 rounded-xl border border-slate-200 bg-white p-3 text-base font-medium text-slate-700 outline-none transition-colors focus:ring-2 focus:ring-blue-500"/>
                      </div>
                      <div className="min-w-0">
                        <label htmlFor="ficha-estudiante-12" className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">Retirado</label>
                        <input id="ficha-estudiante-12" type="date" value={fechaRetiro} onChange={(e) => setFechaRetiro(e.target.value)} className="w-full min-w-0 rounded-xl border border-slate-200 bg-white p-3 text-base font-medium text-slate-700 outline-none transition-colors focus:ring-2 focus:ring-blue-500"/>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {pestanaFormulario === 'salud' && (
                <div className="space-y-4">
                  <div className="min-w-0">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3">
                      <label htmlFor="est-neae" className="block text-xs font-bold uppercase tracking-wider text-slate-500">Necesidades Específicas de Apoyo Educativo (NEAE)</label>
                      <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-700">
                        <input type="checkbox" checked={neae === 'Ninguna'} onChange={(e) => setNeae(e.target.checked ? 'Ninguna' : '')} className="h-5 w-5 rounded border-slate-300"/>
                        Ninguna
                      </label>
                    </div>
                    <textarea id="est-neae" value={neae === 'Ninguna' ? '' : neae} disabled={neae === 'Ninguna'} onChange={(e) => setNeae(e.target.value)} rows={3} className="w-full min-w-0 resize-none rounded-xl border border-slate-200 bg-slate-50 p-3 text-base font-medium text-slate-700 outline-none transition-colors focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100"/>
                  </div>

                  <div className="min-w-0">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3">
                      <label htmlFor="est-alergias" className="block text-xs font-bold uppercase tracking-wider text-slate-500">Enfermedades o condiciones alérgicas</label>
                      <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-700">
                        <input type="checkbox" checked={enfermedadesAlergias === 'Ninguna'} onChange={(e) => setEnfermedadesAlergias(e.target.checked ? 'Ninguna' : '')} className="h-5 w-5 rounded border-slate-300"/>
                        Ninguna
                      </label>
                    </div>
                    <textarea id="est-alergias" value={enfermedadesAlergias === 'Ninguna' ? '' : enfermedadesAlergias} disabled={enfermedadesAlergias === 'Ninguna'} onChange={(e) => setEnfermedadesAlergias(e.target.value)} rows={3} className="w-full min-w-0 resize-none rounded-xl border border-slate-200 bg-slate-50 p-3 text-base font-medium text-slate-700 outline-none transition-colors focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100"/>
                  </div>

                  <div className="min-w-0">
                    <label htmlFor="ficha-estudiante-13" className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">Medicamentos que usa</label>
                    <input id="ficha-estudiante-13" type="text" value={medicamentosUsa} onChange={(e) => setMedicamentosUsa(e.target.value)} className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 text-base font-medium text-slate-700 outline-none transition-colors focus:ring-2 focus:ring-blue-500"/>
                  </div>

                  <div className="min-w-0">
                    <label htmlFor="ficha-estudiante-14" className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">Contacto de emergencia</label>
                    <input id="ficha-estudiante-14" type="text" required value={emergenciaNombre} onChange={(e) => setEmergenciaNombre(e.target.value)} className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 text-base font-medium text-slate-700 outline-none transition-colors focus:ring-2 focus:ring-blue-500"/>
                  </div>

                  <div className="min-w-0">
                    <label htmlFor="ficha-estudiante-15" className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">Teléfono de emergencia</label>
                    <input id="ficha-estudiante-15" type="tel" inputMode="numeric" maxLength={14} required value={emergenciaTelefono} onChange={(e) => setEmergenciaTelefono(formatearTelefono(e.target.value))} className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 text-base font-medium text-slate-700 outline-none transition-colors focus:ring-2 focus:ring-blue-500"/>
                  </div>
                </div>
              )}

              {pestanaFormulario === 'responsable' && (
                <div className="space-y-4">
                  <div className="min-w-0">
                    <label htmlFor="ficha-estudiante-16" className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">Nombre y apellido del responsable</label>
                    <input id="ficha-estudiante-16" type="text" required value={responsableNombre} onChange={(e) => { setResponsableNombre(e.target.value); setTutor(e.target.value) }} className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 text-base font-medium text-slate-700 outline-none transition-colors focus:ring-2 focus:ring-blue-500"/>
                  </div>

                  <div className="min-w-0">
                    <label htmlFor="ficha-estudiante-17" className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">Parentesco</label>
                    <select id="ficha-estudiante-17" required value={responsableParentesco} onChange={(e) => setResponsableParentesco(e.target.value)} className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 text-base font-medium text-slate-700 outline-none transition-colors focus:ring-2 focus:ring-blue-500">
                      <option value="">Seleccione</option>
                      {responsableParentescoOpciones.map(opcion => <option key={opcion} value={opcion}>{opcion}</option>)}
                    </select>
                  </div>

                  <div className="min-w-0">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3">
                      <label htmlFor="est-cedula" className="block text-xs font-bold uppercase tracking-wider text-slate-500">Cédula o documento</label>
                      <button type="button" onClick={() => { setResponsableDocumentoExtranjero(!responsableDocumentoExtranjero); setResponsableCedula('') }} className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700">
                        {responsableDocumentoExtranjero ? 'Usar cédula' : 'Es extranjero / Pasaporte'}
                      </button>
                    </div>
                    <input id="est-cedula" type="text" required inputMode={responsableDocumentoExtranjero ? 'text' : 'numeric'} maxLength={responsableDocumentoExtranjero ? 30 : 13} value={responsableCedula} onChange={(e) => setResponsableCedula(responsableDocumentoExtranjero ? e.target.value.toUpperCase() : formatearCedula(e.target.value))} className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 text-base font-medium text-slate-700 outline-none transition-colors focus:ring-2 focus:ring-blue-500"/>
                  </div>

                  <div className="min-w-0">
                    <label htmlFor="ficha-estudiante-18" className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">Teléfono</label>
                    <input id="ficha-estudiante-18" type="tel" inputMode="numeric" maxLength={14} required value={responsableTelefono} onChange={(e) => { const telefonoFormateado = formatearTelefono(e.target.value); setResponsableTelefono(telefonoFormateado); setTelefono(telefonoFormateado) }} className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 text-base font-medium text-slate-700 outline-none transition-colors focus:ring-2 focus:ring-blue-500"/>
                  </div>

                  <div className="min-w-0">
                    <label htmlFor="ficha-estudiante-19" className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">Profesión u oficio</label>
                    <input id="ficha-estudiante-19" type="text" value={responsableProfesion} onChange={(e) => setResponsableProfesion(e.target.value)} className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 text-base font-medium text-slate-700 outline-none transition-colors focus:ring-2 focus:ring-blue-500"/>
                  </div>

                  <div className="min-w-0">
                    <label htmlFor="ficha-estudiante-20" className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">Nivel educativo alcanzado</label>
                    <select id="ficha-estudiante-20" required value={responsableNivelEducativo} onChange={(e) => setResponsableNivelEducativo(e.target.value)} className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 text-base font-medium text-slate-700 outline-none transition-colors focus:ring-2 focus:ring-blue-500">
                      <option value="">Seleccione</option>
                      {responsableNivelOpciones.map(opcion => <option key={opcion} value={opcion}>{opcion}</option>)}
                    </select>
                  </div>
                </div>
              )}

            </div>
            <footer className="shrink-0 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
              <button type="submit" className={botonPrincipal + ' w-full'}>{idEditando ? 'Guardar cambios' : 'Guardar estudiante'}</button>
            </footer>
          </form>
        </div>
      </dialog>
    </div>
  )
}
