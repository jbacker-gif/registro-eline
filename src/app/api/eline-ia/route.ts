import { getVercelOidcToken } from '@vercel/oidc'
import { actividades as incluidas } from '../../dashboard/boletines/actividades-locales'
import { codigoFoco, focoCatalogo } from '../../../lib/focos-piloto'
import { solicitarEstrategias, ErrorEstrategias } from '../../../server/eline-gpt5'
import { validarActividad } from '../../dashboard/boletines/biblioteca-estrategias'

export const runtime = 'nodejs'
export const maxDuration = 60

const responder = (data: unknown, status = 200) =>
  Response.json(data, {status, headers:{'Cache-Control':'private, no-store'}})
const local = () => responder({estado:'local'})

// El servidor usa la sesión del docente ante PostgREST y una credencial
// exclusiva de esta función. Sin service_role ni acceso a registros de alumnos.
export async function POST(req:Request) {
  const clave = process.env.ELINE_IA_PILOTO_SECRET
  if (process.env.VERCEL_ENV !== 'production' || !clave || !/^[a-f0-9]{64}$/.test(clave)) return local()
  const origen = req.headers.get('origin')
  const auth = req.headers.get('authorization')
  if (!origen || !['https://adsp.com.do','https://www.adsp.com.do'].includes(origen) ||
      origen !== 'https://' + req.headers.get('host') || !auth || !/^Bearer [\w.-]{20,8192}$/.test(auth) ||
      req.headers.get('content-type') !== 'application/json') return responder({},403)
  const longitud = Number(req.headers.get('content-length'))
  if (!Number.isInteger(longitud) || longitud <= 0 || longitud > 160) return responder({},400)
  const recarga = req.headers.get('x-eline-recarga')
  if (recarga !== null && (recarga !== '1' && recarga !== '2' || req.headers.has('x-eline-prueba'))) return responder({},400)
  const pedido = req.headers.get('x-eline-pedido')
  const lote = req.headers.get('x-eline-boletines') === 'confirmar-estrategias'
  if ((lote || pedido !== null || req.headers.has('x-eline-boletines')) &&
     (!lote || !pedido || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(pedido) ||
      recarga !== null || req.headers.has('x-eline-prueba'))) return responder({},400)
  let codigos:string[]
  try {
    const raw = await req.text()
    const body = JSON.parse(raw)
    if (raw.length > 160 || !Array.isArray(body) || body.length>6 || new Set(body).size!==body.length) throw Error()
    // Ninguna categoría ya incluida en ELINE requiere pasar por el proveedor.
    if (lote && (!body.length || body.some(c => incluidas.some(f => codigoFoco(f) === c)))) throw Error()
    // Preservar la prueba única sin abrir otro camino a la generación.
    if (!lote && body.length && (body.length !== 1 || body[0] !== '4:1:1:0' ||
        req.headers.get('x-eline-prueba') !== 'confirmar-ejemplo')) throw Error()
    if (recarga !== null && body.length) throw Error()
    body.forEach(focoCatalogo)
    codigos = body
  } catch { return responder({},400) }

  const rpc = async (accion:string, extra:Record<string,unknown> = {}) => {
    const funcion = lote || accion === 'saldo' ? 'eline_ia_boletines_v1' : 'eline_ia_piloto_v1'
    const parametros = accion === 'saldo' ? {clave,accion,numero:Number(recarga ?? 0)} : {clave,accion,...(lote ? {pedido} : {}),...extra}
    const r = await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL + '/rest/v1/rpc/'+funcion,{
      method:'POST', cache:'no-store',redirect:'error',signal:AbortSignal.timeout(6500),
      headers:{apikey:process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,authorization:auth,'content-type':'application/json'},
      body:JSON.stringify(parametros),
    })
    if(!r.ok)throw Error('Cupo no disponible')
    return r.json()
  }
  try {
    if(!codigos.length) {
      const r = await rpc('saldo')
      return r.estado === 'piloto' ? responder({estado:'piloto',saldo:r.saldo,boletines:r.boletines===true,banco:r.boletines===true?r.banco:{},recargas:r.recargas,aplicada:r.aplicada,retenidos:r.retenidos,disponible:r.disponible,ejemplo:r.ejemplo}) : local()
    }
    let r = await rpc('reservar',{focos:codigos})
    if (r.estado === 'reservado') {
      const ticket = r.ticket
      const faltan:string[] = r.faltan
      if (!ticket || !Array.isArray(faltan) || !faltan.length || !faltan.every(c=>codigos.includes(c))) return local()
      const token = await getVercelOidcToken().catch(()=>null)
      // Una sola consulta con saldo existente; si no se comprueba, no generar.
      const conSaldo = token && await fetch('https://ai-gateway.vercel.sh/v1/credits',{
        headers:{authorization:'Bearer '+token}, cache:'no-store', redirect:'error', signal:AbortSignal.timeout(4500),
      }).then(async respuesta => {
        if(!respuesta.ok) return false
        const {balance} = await respuesta.json()
        return (typeof balance === 'string' || typeof balance === 'number') &&
          Number.isFinite(Number(balance)) && Number(balance) >= 0.05
      }).catch(()=>false)
      if(!token || !conSaldo) { await rpc('sin_cargo',{ticket}); return local() }
      try {
        const {actividades,uso,generacion} = await solicitarEstrategias(faltan.map(focoCatalogo),token)
        r = await rpc('confirmar',{ticket,generacion,consumo:uso.entrada + uso.salida,
          propuestas:Object.fromEntries(faltan.map((c,i)=>[c,actividades[i]]))})
      } catch (e) {
        // Nunca repetir una petición incierta ni cobrar por un texto rechazado.
        // Si no se conoce el consumo, mantener la reserva para conciliación.
        if(e instanceof ErrorEstrategias && (e.message==='Gateway HTTP 429' || (lote && e.uso !== null))) await rpc('sin_cargo',{ticket})
        return local()
      }
    }
    if (!['confirmado','cache'].includes(r.estado)) return local()
    return responder({estado:'ok',tokens:r.tokens??0,reutilizada:r.estado==='cache',actividades:codigos.map(c=>validarActividad(r.actividades[c]))})
  } catch { return local() }
}
