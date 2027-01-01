// Simulación en memoria, sin conexión a Auth. No sirve para autorizar datos reales.
export type Rol = 'Titular' | 'ADSP' | 'Rotativo'
export type Estado = 'inicial' | 'revision' | 'invitado' | 'activo' | 'rechazado' | 'declinado' | 'retirado'
export const estados: Record<Estado, string> = {
  inicial: 'Invitar al rotativo',
  revision: 'En revisión por ADSP',
  invitado: 'Falta aceptar la invitación',
  activo: 'Colaboración activa',
  rechazado: 'Aval no confirmado',
  declinado: 'Invitación rechazada',
  retirado: 'Acceso retirado',
}

const pasos = {
  solicitar: { rol: 'Titular', desde: ['inicial','rechazado','declinado','retirado'], hacia: 'revision', detalle: 'Solicitó validar al rotativo' },
  validar: { rol: 'ADSP', desde: ['revision'], hacia: 'invitado', detalle: 'Confirmó el aval del centro' },
  rechazar: { rol: 'ADSP', desde: ['revision'], hacia: 'rechazado', detalle: 'No pudo confirmar el aval' },
  aceptar: { rol: 'Rotativo', desde: ['invitado'], hacia: 'activo', detalle: 'Aceptó la invitación' },
  declinar: { rol: 'Rotativo', desde: ['invitado'], hacia: 'declinado', detalle: 'Rechazó la invitación' },
  retirar: { rol: 'Titular', desde: ['revision','invitado','activo'], hacia: 'retirado', detalle: 'Retiró la autorización' },
} as const
export type Paso = keyof typeof pasos
export type Solicitud = {estado: Estado; historial: string[]}
export const inicio: Solicitud = {estado: 'inicial', historial: []}
export function avanzar(actual: Solicitud, rol: Rol, paso: Paso, aval: boolean): Solicitud {
  const regla = pasos[paso]
  if (rol !== regla.rol || !regla.desde.some(e => e === actual.estado)) return actual
  if (paso === 'validar' && !aval) return actual
  return {estado: regla.hacia, historial: [...actual.historial, rol + ' · ' + regla.detalle]}
}
