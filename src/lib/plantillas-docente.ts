import type { AsignaturaNotas } from './asignaturas-notas'

const csv = (columnas: string[]) => 'data:text/csv;charset=utf-8,' + encodeURIComponent(columnas.join(';') + '\r\n')

export function plantillaNotas(asignaturas: readonly AsignaturaNotas[]): string | null {
  if (!asignaturas.length) return null
  return csv(['numero_orden', 'sigerd_id', 'nombres', 'apellidos',
    ...asignaturas.flatMap(a => ['c1', 'c2', 'c3'].map(c => a.aliases[0] + '_' + c))])
}

export function plantillaAsistencia(mesISO: string): string | null {
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(mesISO)) return null
  const [anio, mes] = mesISO.split('-').map(Number)
  const dias = new Date(Date.UTC(anio, mes, 0)).getUTCDate()
  const fechas = Array.from({ length: dias }, (_, i) => i + 1).filter(dia => {
    const semana = new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay()
    return semana > 0 && semana < 6
  }).map(dia => mesISO + '-' + String(dia).padStart(2, '0'))
  return csv(['numero_orden', ...fechas])
}
