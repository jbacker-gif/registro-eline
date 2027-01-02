// Never forward user-controlled recipients, subjects, HTML, or arbitrary form fields.
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { isIP } from 'node:net'

const reply = (status, body = {}) => Response.json(body, {status, headers: {'Cache-Control': 'private, no-store'}})
const LIMIT = 2048
async function read(req) {
  const length = req.headers.get('content-length')
  if (!req.body || (length !== null && (!/^\d+$/.test(length) || Number(length) > LIMIT))) return null
  const reader = req.body.getReader()
  let size = 0
  const chunks = []
  try {
    while (true) {
      const {done, value} = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > LIMIT) { await reader.cancel(); return null }
      chunks.push(value)
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch { return null } finally { reader.releaseLock() }
}

function validate(data) {
  if (!data || typeof data !== 'object' || Object.keys(data).sort().join(',') !== 'acepto,contacto,grados,medio,nombre,sello,web'
    || data.acepto !== true || data.web !== '' || typeof data.nombre !== 'string'
    || typeof data.contacto !== 'string' || typeof data.sello !== 'string'
    || !Array.isArray(data.grados) || data.grados.length < 1 || data.grados.length > 6
    || data.grados.some(g => typeof g !== 'string' || !/^[1-6]$/.test(g))
    || new Set(data.grados).size !== data.grados.length) return null
  const nombre = data.nombre.normalize('NFC').trim().replace(/ +/g,' ')
  if (!/^\p{L}[\p{L}\p{M} ’'-]{1,79}$/u.test(nombre)) return null
  let contacto = data.contacto.trim()
  if (data.medio === 'correo') {
    contacto = contacto.toLowerCase()
    if (contacto.length > 160 || contacto.includes('..') || !/^[a-z0-9_%+-][a-z0-9._%+-]{0,63}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,24}$/.test(contacto) || contacto.includes('.@')) return null
  } else if (data.medio === 'wa') {
    contacto = contacto.replace(/[ ().-]/g,'')
    if (!/^\+?1?(?:809|829|849)\d{7}$/.test(contacto)) return null
    contacto = '+1' + contacto.slice(-10)
  } else return null
  return {nombre, grados:data.grados.sort(), medio:data.medio, contacto, consentimiento:'contacto-piloto-v1'}
}

export function createPilotHandler({ env = process.env, send = fetch, now = Date.now } = {}) {
  function config(req) {
    const host = req.headers.get('host')
    const key = env.ELINE_INSCRIPCION_CLAVE || ''
    const url = env.ELINE_INSCRIPCION_URL || ''
    const ip = req.headers.get('x-vercel-forwarded-for') || ''
    if (env.VERCEL_ENV !== 'production' || env.ELINE_INSCRIPCION_ACTIVA !== 'true'
      || !['adsp.com.do','www.adsp.com.do'].includes(host)
      || !/^[a-zA-Z0-9_-]{64,128}$/.test(key)
      || !/^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec$/.test(url)
      || !isIP(ip)) return null
    const sign = value => createHmac('sha256',key).update(value).digest('hex')
    const red = sign('red:'+ip).slice(0,32)
    return {url, sign, red, origin:'https://'+host}
  }
  return {
    get(req) {
      const cfg = config(req)
      if (!cfg) return reply(503)
      const id = now()+'.'+randomUUID()
      return reply(200,{sello:id+'.'+cfg.sign('web:'+cfg.origin+':'+id)})
    },
    async post(req) {
      const cfg = config(req)
      if (!cfg) return reply(503)
      if (req.headers.get('origin') !== cfg.origin || (req.headers.has('sec-fetch-site') && req.headers.get('sec-fetch-site') !== 'same-origin')) return reply(403)
      if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(req.headers.get('content-type') || '')) return reply(415)
      const data = await read(req)
      const item = validate(data)
      if (!item) return reply(400)
      const match = /^(\d{13})\.([0-9a-f-]{36})\.([a-f0-9]{64})$/.exec(data.sello)
      if (!match || !timingSafeEqual(Buffer.from(match[3]), Buffer.from(cfg.sign('web:'+cfg.origin+':'+match[1]+'.'+match[2])))) return reply(403)
      const ts = now()
      if (ts - Number(match[1]) < 1500 || ts - Number(match[1]) > 1800000) return reply(409)
      const payload = JSON.stringify({...item,ts,nonce:match[2],red:cfg.red,huella:cfg.sign('contacto:'+item.contacto).slice(0,32)})
      try {
        const signal = AbortSignal.timeout(16000)
        let res = await send(cfg.url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({payload,sig:cfg.sign('eline-inscripcion-v1:'+payload)}),redirect:'manual',signal})
        if ([302,303].includes(res.status)) {
          const to = new URL(res.headers.get('location') || '')
          if (to.origin !== 'https://script.googleusercontent.com' || to.username || to.password) return reply(502)
          res = await send(to.href,{method:'GET',redirect:'error',signal,cache:'no-store'})
        }
        const result = res.ok ? await res.json() : null
        if (result?.nonce !== match[2]) return reply(502)
        if (result.estado === 'limite') return reply(429)
        if (result.estado === 'recibida') return reply(202,{recibida:true})
      } catch { /* ambiguous delivery: no automatic retries, no sensitive logs */ }
      return reply(502)
    }
  }
}
