export type PreferenciasIA = {
  activa: boolean
  tono: 'cercano' | 'formal'
  extension: 'breve' | 'detallada'
}

type Lote = { id: string; restante: number; vence: number | null }
type Cuenta = { preferencias: PreferenciasIA; ultimoMes: number; lotes: Lote[] }

// Solo preferencias y saldo simulado por docente y navegador. Nunca datos del aula.
export const cuentaDocente = (id: string) => 'docente:' + id
export const TOKENS_MES = 20000
export const TOKENS_RECARGA = 5000
export const mostrarTokens = (n: number) => new Intl.NumberFormat('es-DO').format(n)
export const CUOTA_SIMULADA = 40
export const RECARGA_SIMULADA = 10
export const PREF_IA_INICIALES: PreferenciasIA = { activa: true, tono: 'cercano', extension: 'breve' }
const evento = 'eline:ia-simulacion'
const prefijo = 'eline:ia-simulacion:v1:'
const mesTexto = new Intl.DateTimeFormat('es-DO', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const mesRegional = new Intl.DateTimeFormat('en-CA', { month: 'numeric', year: 'numeric', timeZone: 'America/Santo_Domingo' })

export function mesIA(fecha = new Date()) {
  const partes = mesRegional.formatToParts(fecha)
  return Number(partes.find(p => p.type === 'year')?.value) * 12 +
    Number(partes.find(p => p.type === 'month')?.value) - 1
}

export function fechaVencimientoIA(mesExclusivo: number) {
  return mesTexto.format(new Date(Date.UTC(Math.floor(mesExclusivo / 12), mesExclusivo % 12, 0)))
}

export function renovarIA(cuenta: Cuenta | null, mes: number, cuota = CUOTA_SIMULADA): Cuenta {
  const base: Cuenta = cuenta || { preferencias: PREF_IA_INICIALES, ultimoMes: mes - 1, lotes: [] }
  const lotes = base.lotes.filter(lote => lote.restante > 0 && (lote.vence === null || lote.vence > mes))
  for (let i = Math.max(base.ultimoMes + 1, mes - 2); i <= mes; i++) {
    lotes.push({ id: 'mes-' + i, restante: cuota, vence: i + 3 })
  }
  return {
    ...base,
    ultimoMes: Math.max(mes, base.ultimoMes),
    lotes: lotes.sort((a, b) => (a.vence ?? Infinity) - (b.vence ?? Infinity)),
  }
}

const clave = (userId: string) => (userId.startsWith('docente:') ? 'eline:tokens:v1:' : prefijo) + userId
const leer = (userId: string) => {
  const raw = localStorage.getItem(clave(userId))
  const prueba = userId.startsWith('docente:')
  const cuenta = renovarIA(raw ? JSON.parse(raw) as Cuenta : null, mesIA(), prueba ? TOKENS_MES : CUOTA_SIMULADA)
  if (prueba && (typeof cuenta.preferencias?.activa !== 'boolean' ||
      !['formal','cercano'].includes(cuenta.preferencias.tono) ||
      !['breve','detallada'].includes(cuenta.preferencias.extension))) throw Error('Preferencias no válidas.')
  return cuenta
}

function persistir(userId: string, cuenta: Cuenta) {
  localStorage.setItem(clave(userId), JSON.stringify(cuenta))
  window.dispatchEvent(new Event(evento))
}

export function suscribirIA(consultar: () => void) {
  window.addEventListener(evento, consultar)
  window.addEventListener('storage', consultar)
  window.addEventListener('focus', consultar)
  return () => {
    window.removeEventListener(evento, consultar)
    window.removeEventListener('storage', consultar)
    window.removeEventListener('focus', consultar)
  }
}

export function consultarIA(userId: string) {
  const cuenta = leer(userId)
  // Start the simulation in the first month the account is opened on this device.
  if (!localStorage.getItem(clave(userId))) localStorage.setItem(clave(userId), JSON.stringify(cuenta))
  return {
    preferencias: cuenta.preferencias,
    saldo: cuenta.lotes.reduce((n, lote) => n + lote.restante, 0),
    vencimientos: cuenta.lotes.flatMap(lote => lote.vence === null ? [] : [{ mes: lote.vence, creditos: lote.restante }]),
    adicionales: cuenta.lotes.filter(lote => lote.vence === null).reduce((n, lote) => n + lote.restante, 0),
  }
}

export function guardarPreferenciasIA(userId: string, preferencias: PreferenciasIA) {
  persistir(userId, { ...leer(userId), preferencias })
}

export function simularRecargaIA(userId: string) {
  const cuenta = leer(userId)
  const anteriores = cuenta.lotes.filter(lote => lote.vence === null).reduce((n, lote) => n + lote.restante, 0)
  persistir(userId, { ...cuenta,
    lotes: [...cuenta.lotes.filter(lote => lote.vence !== null), { id: 'adicionales', restante: anteriores + (userId.startsWith('docente:') ? TOKENS_RECARGA : RECARGA_SIMULADA), vence: null }],
  })
}

export function consumirIA(cuenta: Cuenta, cantidad = 1): Cuenta | null {
  if (!cuenta.preferencias.activa || !Number.isSafeInteger(cantidad) || cantidad < 1) return null
  if (cuenta.lotes.reduce((saldo, lote) => saldo + lote.restante, 0) < cantidad) return null
  const lotes = [...cuenta.lotes].sort((a, b) => (a.vence ?? Infinity) - (b.vence ?? Infinity))
  let faltan = cantidad
  return { ...cuenta, lotes: lotes.map(lote => {
    const consumir = Math.min(lote.restante, faltan)
    faltan -= consumir
    return { ...lote, restante: lote.restante - consumir }
  }) }
}

export function comprobarCupoSimuladoIA(userId: string, cantidad = 1) {
  const cuenta = leer(userId)
  if (!cuenta.preferencias.activa) throw new Error('Activa las sugerencias en Asistente IA o escribe la observación manualmente.')
  const nueva = consumirIA(cuenta, cantidad)
  if (!nueva) throw new Error('No hay créditos de prueba suficientes. Selecciona menos estudiantes o simula una recarga.')
  return { cuenta, nueva }
}

export function descontarGuardadasSimuladasIA(userId: string, cantidad: number) {
  persistir(userId, comprobarCupoSimuladoIA(userId, cantidad).nueva)
}

export function prepararSugerenciaSimuladaIA(userId: string, cantidad = 1) {
  const { cuenta } = comprobarCupoSimuladoIA(userId, cantidad)
  const { tono, extension } = cuenta.preferencias
  const base = tono === 'formal'
    ? 'Se recomienda reforzar los aprendizajes del período mediante actividades guiadas y revisar los avances en la próxima evaluación.'
    : 'Para seguir avanzando, puede repasar lo trabajado con actividades cortas y comentar lo que aprendió.'
  return extension === 'detallada'
    ? base + (tono === 'formal'
      ? ' Conviene acordar una meta concreta y valorar su progreso al finalizar la siguiente actividad.'
      : ' Una buena forma de empezar es elegir un ejercicio, resolverlo y luego explicar el procedimiento con sus propias palabras.')
    : base
}

export function generarSugerenciaSimuladaIA(userId: string, cantidad = 1) {
  const texto = prepararSugerenciaSimuladaIA(userId, cantidad)
  descontarGuardadasSimuladasIA(userId, cantidad)
  return texto
}
