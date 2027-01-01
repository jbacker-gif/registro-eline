export const turnos = ['Matutina', 'Vespertina', 'Jornada Extendida', 'Nocturna'] as const

type SeccionHorario = {
  id: string
  tanda: string | null
  ano_escolar: string | null
  areas_docente?: string[] | null
}

const turno = (tanda: string | null) => {
  const t = tanda?.trim().toLowerCase().replace(/\s+/g, ' ')
  if (t === 'extendida' || t === 'jornada extendida') return 'extendida'
  if (t === 'nocturna' || t === 'noche') return 'noche'
  return 'dia'
}

// La consulta de origen se limita al docente. Se excluye la propia fila al editar.
// Solo las secciones completas reservan una jornada; los años son independientes.
export function horarioDocente(lista: SeccionHorario[], ano: string, editarId?: string) {
  const mismas = ano ? lista.filter(s => s.id !== editarId && !s.areas_docente?.length &&
    normalizarAnoEscolar(s.ano_escolar ?? '').valor === ano) : []
  const noches = mismas.filter(s => turno(s.tanda) === 'noche').length
  const extendida = mismas.some(s => turno(s.tanda) === 'extendida')
  const aviso = extendida
    ? noches ? 'Ya tienes jornada extendida y una sección nocturna. No puedes agregar otra sección completa en este año escolar.'
      : 'La jornada extendida ocupa mañana y tarde. Solo puedes agregar una sección completa nocturna.'
    : mismas.length > noches || noches > 1
      ? 'La jornada extendida solo se puede combinar con una sección completa nocturna.' : ''
  const permite = (tanda: string) => extendida ? noches === 0 && turno(tanda) === 'noche'
    : turno(tanda) !== 'extendida' || !aviso
  return { permite, aviso, extendida, soloNoche: extendida && noches === 0 }
}

export const normalizarAnoEscolar = (valor: string) => {
  const limpio = valor.trim().replace(/\s+/g, '').replace(/[\/_.]/g, '-')
  if (!limpio) return { valor: '', error: 'El año escolar es obligatorio.' }

  const completoConGuion = limpio.match(/^(20\d{2})-(20\d{2})$/)
  if (completoConGuion) {
    const inicio = Number(completoConGuion[1])
    const fin = Number(completoConGuion[2])
    if (fin !== inicio + 1) return { valor: '', error: 'El año escolar debe ser consecutivo. Ej: 2025-2026.' }
    return { valor: `${inicio}-${fin}`, error: '' }
  }

  const completoSinGuion = limpio.match(/^(20\d{2})(20\d{2})$/)
  if (completoSinGuion) {
    const inicio = Number(completoSinGuion[1])
    const fin = Number(completoSinGuion[2])
    if (fin !== inicio + 1) return { valor: '', error: 'El año escolar debe ser consecutivo. Ej: 2025-2026.' }
    return { valor: `${inicio}-${fin}`, error: '' }
  }

  const cortoConGuion = limpio.match(/^(\d{2})-(\d{2})$/)
  if (cortoConGuion) {
    const inicio = 2000 + Number(cortoConGuion[1])
    const fin = 2000 + Number(cortoConGuion[2])
    if (fin !== inicio + 1) return { valor: '', error: 'El año escolar debe ser consecutivo. Ej: 2025-2026.' }
    return { valor: `${inicio}-${fin}`, error: '' }
  }

  const cortoSinGuion = limpio.match(/^(\d{2})(\d{2})$/)
  if (cortoSinGuion) {
    const inicio = 2000 + Number(cortoSinGuion[1])
    const fin = 2000 + Number(cortoSinGuion[2])
    if (fin !== inicio + 1) return { valor: '', error: 'El año escolar debe ser consecutivo. Ej: 2025-2026.' }
    return { valor: `${inicio}-${fin}`, error: '' }
  }

  return { valor: '', error: 'Usa el formato 20xx-20xx. Ej: 2025-2026.' }
}
