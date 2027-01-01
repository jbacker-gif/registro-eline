'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { anoEscolarCerrado } from '../../lib/ano-escolar'
import { asignaturasDocente } from '../../lib/asignaturas-notas'
import { supabase } from '../../lib/supabase'

export type SeccionCurricular = {
  id: string
  grado: string
  nivel: string | null
  identificador: string
  areas_docente?: string[] | null
  tanda: string | null
  ano_escolar: string | null
}
type Catalogo = { id: string; nombre: string }[]

export function useSeccionCurricular(ruta: '/dashboard' | '/dashboard/plantillas', sincronizarRuta = true) {
  const router = useRouter()
  const [secciones, setSecciones] = useState<SeccionCurricular[]>([])
  const [seccionId, setSeccionId] = useState('')
  const [catalogo, setCatalogo] = useState<Catalogo>([])
  const [cargando, setCargando] = useState(true)
  const [errorSecciones, setErrorSecciones] = useState(false)
  const [errorCatalogo, setErrorCatalogo] = useState(false)
  const [intento, setIntento] = useState(0)
  const reintentar = useCallback(() => { setCargando(true); setIntento(valor => valor + 1) }, [])

  useEffect(() => {
    let activo = true
    const cargar = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        if (!session) throw Error('Sesión no disponible.')
        const [lectura, materias] = await Promise.all([
          supabase.from('secciones').select('id,grado,nivel,identificador,tanda,ano_escolar,areas_docente')
            .eq('user_id', session.user.id).order('grado').order('identificador').order('ano_escolar', { ascending: false }),
          supabase.from('asignaturas').select('id,nombre'),
        ])
        if (!activo) return
        if (lectura.error || !lectura.data) throw lectura.error ?? Error('No se recibieron las secciones.')
        const lista = lectura.data as SeccionCurricular[]
        const parametros = new URLSearchParams(window.location.search)
        const solicitada = parametros.get('seccion_id')
        const recordada = lista.find(s => s.id === localStorage.getItem('ultimaSeccionActiva'))
        const vigente = lista.find(s => !anoEscolarCerrado(s.ano_escolar))
        const inicial = lista.find(s => s.id === solicitada)
          ?? recordada
          ?? vigente
          ?? lista[0]
        setSecciones(lista)
        setSeccionId(inicial?.id ?? '')
        if (sincronizarRuta && inicial) localStorage.setItem('ultimaSeccionActiva', inicial.id)
        if (sincronizarRuta && solicitada && solicitada !== inicial?.id) {
          if (inicial) parametros.set('seccion_id', inicial.id)
          else parametros.delete('seccion_id')
          router.replace(parametros.size ? ruta + '?' + parametros : ruta, { scroll: false })
        }
        setErrorSecciones(false)
        setCatalogo(materias.data ?? [])
        setErrorCatalogo(Boolean(materias.error || !materias.data))
      } catch {
        if (activo) { setErrorSecciones(true); setSecciones([]); setSeccionId(''); setCatalogo([]) }
      } finally {
        if (activo) setCargando(false)
      }
    }
    void cargar()
    return () => { activo = false }
  }, [intento, ruta, router, sincronizarRuta])

  const elegirSeccion = (id: string) => {
    if (!secciones.some(s => s.id === id)) return
    setSeccionId(id)
    localStorage.setItem('ultimaSeccionActiva', id)
    const parametros = new URLSearchParams(window.location.search)
    parametros.set('seccion_id', id)
    router.replace(ruta + '?' + parametros, { scroll: false })
  }

  const seccion = secciones.find(s => s.id === seccionId)
  const asignaturas = useMemo(() => seccion ? asignaturasDocente(catalogo, seccion) : [], [catalogo, seccion])

  return { secciones, seccion, asignaturas, cargando, errorSecciones, errorCatalogo, reintentar, elegirSeccion }
}
