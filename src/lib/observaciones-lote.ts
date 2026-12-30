/** Process independently so an interruption never discards earlier saves. */
export async function guardarLoteObservaciones<T>(
  ids: readonly string[],
  guardar: (id: string) => Promise<T>,
  confirmado?: (valor: T) => void,
) {
  const guardadas: T[] = []
  const sinConfirmar: string[] = []
  for (const id of new Set(ids)) {
    let valor: T
    try { valor = await guardar(id) }
    catch { sinConfirmar.push(id); continue }
    guardadas.push(valor)
    confirmado?.(valor)
  }
  return { guardadas, sinConfirmar }
}

export const textoNormalizado = (valor: string) => valor.trim().replace(/\s+/g,' ')
export function requierePersonalizar(texto: string, sugerencia?: string | null) {
  return !!sugerencia && textoNormalizado(texto) === textoNormalizado(sugerencia)
}
