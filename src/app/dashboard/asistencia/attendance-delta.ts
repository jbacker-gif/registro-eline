export const ESTADOS = ['P', 'A', 'E', 'T'] as const
export type EstadoAsistencia = (typeof ESTADOS)[number]
export type MapaAsistencia = Record<string, EstadoAsistencia>

export const NOMBRES_ESTADOS: Record<EstadoAsistencia, string> = {
  P: 'Presente',
  A: 'Ausente',
  E: 'Excusa',
  T: 'Tardanza',
}

export function esEstado(valor: unknown): valor is EstadoAsistencia {
  return ESTADOS.some(estado => estado === valor)
}

export function fechaISO(dia: number, mes: number, anio: number) {
  return `${anio}-${String(mes + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}

export function rangoEscolar(ano?: string | null) {
  const limpio = (ano ?? '').replace(/[\s/_.-]/g, '')
  const completo = /^20\d{2}20\d{2}$/.test(limpio) ? limpio
    : /^\d{4}$/.test(limpio) ? '20' + limpio.slice(0, 2) + '20' + limpio.slice(2) : ''
  const inicio = completo.slice(0, 4)
  const fin = completo.slice(4)
  if (!completo || Number(fin) !== Number(inicio) + 1) return null
  return { inicio: inicio + '-08-01', fin: fin + '-06-30' }
}

export function prepararCambios(
  original: MapaAsistencia,
  borrador: MapaAsistencia,
  bloqueosOriginales: string[],
  bloqueosBorrador: string[],
) {
  const marcas = [...new Set([...Object.keys(original), ...Object.keys(borrador)])].sort()
    .flatMap(clave => {
      const anterior = original[clave] ?? null
      const estado = borrador[clave] ?? null
      if (anterior === estado) return []
      return [{ estudiante_id: clave.slice(0, -11), fecha: clave.slice(-10), anterior, estado }]
    })
  const baseBloqueos = new Set(bloqueosOriginales)
  const siguientesBloqueos = new Set(bloqueosBorrador)
  const bloqueos = [...new Set([...baseBloqueos, ...siguientesBloqueos])].sort()
    .flatMap(fecha => {
      const anterior = baseBloqueos.has(fecha)
      const bloqueado = siguientesBloqueos.has(fecha)
      return anterior === bloqueado ? [] : [{ fecha, anterior, bloqueado }]
    })
  return { marcas, bloqueos }
}

export function marcarPresentes(borrador: MapaAsistencia, ids: string[], fecha: string) {
  const marcas = { ...borrador }
  for (const id of ids) {
    const clave = id + '_' + fecha
    if (!marcas[clave]) marcas[clave] = 'P'
  }
  return marcas
}
