import { supabase } from '../../../lib/supabase'
import { anoEscolarCerrado } from '../../../lib/ano-escolar'
import { leerNotasSeguras } from '../../../lib/notas-seguras'
import { asignaturasDeSeccion, canonizarNotasParaInforme } from '../../../lib/asignaturas-notas'
import { obtenerGradoBoletin, fechasPeriodoBoletin, leerAnoBoletin } from '../../../lib/modos-boletin'
import { admiteInformeAvance } from '../../../lib/contexto-informes'
import { esEstudianteRetirado, type Datos, type Origen, type Texto, type Estudiante } from './modelo'

async function paginar<T>(consulta: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const registros: T[] = []
  for (let desde = 0; ; desde += 500) {
    const { data, error } = await consulta(desde, desde + 499)
    if (error || !data) throw new Error('No se pudo verificar la sección completa. Vuelve a intentar.')
    registros.push(...data)
    if (data.length < 500) return registros
  }
}

async function usuarioActual() {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session) throw new Error('Inicia sesión para revisar tus boletines.')
  return data.session.user.id
}

export function origenDocente(id: string): Origen {
  return {
    demo: false,
    async cargar(opciones) {
      const usuario = await usuarioActual()
      const seccionId = id || localStorage.getItem('ultimaSeccionActiva')
      if (!seccionId) throw new Error('Selecciona una sección en el panel principal.')
      const [grupo, perfil, materias] = await Promise.all([
        supabase.from('secciones').select('id,grado,nivel,identificador,ano_escolar,tanda')
          .eq('user_id', usuario).eq('id', seccionId).single(),
        supabase.from('perfiles').select('id,colegio_id,nombre_completo').eq('id', usuario).maybeSingle(),
        supabase.from('asignaturas').select('id,nombre').order('id'),
      ])
      if (grupo.error || !grupo.data || perfil.error || materias.error || !materias.data) {
        throw new Error('No se pudo confirmar la sección, el perfil o las asignaturas.')
      }
      const grado = obtenerGradoBoletin(grupo.data.grado)
      const curso = leerAnoBoletin(grupo.data.ano_escolar)
      if (!grado || !curso || /secund/i.test(grupo.data.nivel || '')) {
        throw new Error('Se necesita un grado de Primaria y un año escolar válido.')
      }
      const seccion = { ...grupo.data, grado, ano_escolar: grupo.data.ano_escolar as string }
      const periodo = opciones.modo === 'periodo' ? opciones.periodo : undefined
      const [inicio, fin] = periodo ? fechasPeriodoBoletin(periodo, curso.inicio, curso.fin)
        : [curso.inicio + '-08-01', curso.fin + '-06-30']
      const catalogo = asignaturasDeSeccion(materias.data, seccion)
      const [estudiantes, notas, observaciones, informes, asistencia, dias] = await Promise.all([
        paginar((a,b) => supabase.from('estudiantes')
          .select('id,colegio_id,numero_orden,nombre_completo,nombres,apellidos,sigerd_id,seccion_id,estado')
          .eq('user_id', usuario).eq('seccion_id', seccionId).order('numero_orden').order('id').range(a,b)),
        leerNotasSeguras(supabase, seccionId, usuario, seccion.ano_escolar,
          { asignaturas: catalogo.flatMap(m => m.ids), periodo }),
        paginar((a,b) => {
          const q = supabase.from('boletin_observaciones')
            .select('estudiante_id,periodo,estado,observacion_final,observacion_ia,actualizado_en')
            .eq('user_id', usuario).eq('seccion_id', seccionId).eq('ano_escolar', seccion.ano_escolar)
          return (periodo ? q.eq('periodo', periodo) : q).order('estudiante_id').order('periodo').order('id').range(a,b)
        }),
        opciones.modo !== 'anual' ? [] : paginar((a,b) => supabase.from('boletin_informes')
          .select('estudiante_id,periodo,tipo,situacion,observacion_final')
          .eq('user_id', usuario).eq('seccion_id', seccionId).eq('ano_escolar', seccion.ano_escolar)
          .eq('estado', 'aprobada').in('tipo', admiteInformeAvance(grado) ? ['informe_avance'] : ['observacion_general','condicion_final'])
          .order('id').range(a,b)),
        paginar((a,b) => supabase.from('asistencia').select('estudiante_id,fecha,estado')
          .eq('user_id', usuario).eq('seccion_id', seccionId).gte('fecha', inicio).lte('fecha', fin)
          .order('fecha').order('id').range(a,b)),
        paginar((a,b) => supabase.from('dias_bloqueados').select('fecha').eq('seccion_id', seccionId)
          .gte('fecha', inicio).lte('fecha', fin).order('fecha').order('id').range(a,b)),
      ])
      const registros = new Set<string>()
      for (const obs of observaciones) {
        const clave = obs.estudiante_id + ':' + obs.periodo
        if (registros.has(clave)) throw new Error('Hay observaciones duplicadas. Solicita una revisión antes de imprimir.')
        registros.add(clave)
      }
      const centro = perfil.data?.colegio_id || estudiantes.find(e => e.colegio_id)?.colegio_id
      const colegio = centro ? await supabase.from('colegios').select('id,nombre,codigo_centro,telefono_centro,distrito_educativo,regional_educacion,provincia,municipio,tanda').eq('id', centro).maybeSingle() : null
      if (colegio?.error) throw new Error('No se pudo comprobar el centro educativo.')
      const asistencias: Datos['asistencias'] = new Map()
      for (const entrada of asistencia) {
        const filas = asistencias.get(entrada.estudiante_id) ?? []
        filas.push(entrada)
        asistencias.set(entrada.estudiante_id, filas)
      }
      return {
        usuario, seccion, estudiantes: estudiantes as Estudiante[], perfil: perfil.data, colegio: colegio?.data ?? null,
        asignaturas: materias.data, notas: canonizarNotasParaInforme(catalogo, notas), asistencias,
        observaciones: observaciones as Texto[], bloqueados: dias.map(d => d.fecha.slice(0,10)),
        informes: informes.filter(i => i.observacion_final?.trim()) as Datos['informes'],
      }
    },
    async guardarTexto(datos, texto) {
      const usuario = await usuarioActual()
      const { seccion } = datos
      if (usuario !== datos.usuario || anoEscolarCerrado(seccion.ano_escolar) ||
        !datos.estudiantes.some(e => e.id === texto.estudiante_id && e.seccion_id === seccion.id && !esEstudianteRetirado(e))) {
        throw new Error('La sesión, el estudiante o el año no permiten editar.')
      }
      const identidad = { estudiante_id: texto.estudiante_id, seccion_id: seccion.id, user_id: usuario,
        ano_escolar: seccion.ano_escolar, periodo: texto.periodo }
      const ahora = new Date().toISOString()
      const aprobada = texto.estado === 'aprobada'
      const cambios = { observacion_final: texto.observacion_final, estado: texto.estado, actualizado_en: ahora,
        aprobado_en: aprobada ? ahora : null, aprobado_por: aprobada ? usuario : null }
      const tabla = supabase.from('boletin_observaciones')
      const consulta = texto.actualizado_en
        ? tabla.update(cambios).match(identidad).eq('actualizado_en', texto.actualizado_en)
        : tabla.insert({ ...identidad, ...cambios })
      const { data, error } = await consulta.select('estudiante_id,periodo,estado,observacion_final,actualizado_en').maybeSingle()
      if (error || !data) throw new Error('No se pudo confirmar el guardado. Copia tu texto y actualiza la sección por si otra sesión lo cambió.')
      return data as Texto
    },
    async eliminarTexto(datos, texto) {
      const usuario = await usuarioActual()
      const { seccion } = datos
      if (usuario !== datos.usuario || anoEscolarCerrado(seccion.ano_escolar) ||
        !datos.estudiantes.some(e => e.id === texto.estudiante_id && e.seccion_id === seccion.id && !esEstudianteRetirado(e))) {
        throw new Error('La sesión, el estudiante o el año no permiten eliminar la observación.')
      }
      const consulta = supabase.from('boletin_observaciones').delete().match({
        estudiante_id: texto.estudiante_id, seccion_id: seccion.id, user_id: usuario,
        ano_escolar: seccion.ano_escolar, periodo: texto.periodo, estado: texto.estado,
      })
      const version = texto.actualizado_en === null
        ? consulta.is('actualizado_en', null)
        : consulta.eq('actualizado_en', texto.actualizado_en)
      const { data, error } = await version.select('estudiante_id').maybeSingle()
      if (error || !data) throw new Error('No se pudo confirmar la eliminación. Actualiza la sección antes de reintentar.')
    },
  }
}
