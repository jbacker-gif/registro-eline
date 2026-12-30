import { createHmac, timingSafeEqual } from "node:crypto";

const APPROVED = { nombre: "Docente de prueba", grados: ["5"], medio: "correo", contacto: "docente@example.com" };
const LIMIT = 2048;
const WINDOW = 15 * 60 * 1000;
const response = (status, body) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

function settings(env, now) {
  const until = Date.parse(env.ELINE_PILOTO_TEST_UNTIL || "");
  const code = env.ELINE_PILOTO_TEST_CODE || "";
  const key = env.ELINE_PILOTO_GAS_SECRET || "";
  const endpoint = env.ELINE_PILOTO_GAS_URL || "";
  const origins = [env.VERCEL_URL, env.VERCEL_BRANCH_URL].filter(h => typeof h === "string" && /^[a-z0-9.-]+\.vercel\.app$/i.test(h)).map(h => "https://" + h);
  if (env.VERCEL_ENV !== "preview" || env.VERCEL_GIT_COMMIT_REF !== "review/adsp-eline-interes" ||
      env.ELINE_PILOTO_TEST_ENABLED !== "true" || !Number.isFinite(until) || until <= now || until - now > WINDOW ||
      !/^[A-Za-z0-9_-]{32,128}$/.test(code) || !/^[a-zA-Z0-9_-]{64,128}$/.test(key) || !/^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec$/.test(endpoint) || !origins.length) return null;
  return { endpoint, code, key, origins };
}

async function readLimited(req) {
  const length = req.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > LIMIT)) return null;
  if (!req.body) return null;
  const reader = req.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > LIMIT) { await reader.cancel(); return null; }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch { return null; } finally { reader.releaseLock(); }
}

function validTest(data) {
  return data && typeof data === "object" && !Array.isArray(data) &&
    Object.keys(data).length === 5 &&
    data.nombre === APPROVED.nombre && data.medio === APPROVED.medio && data.contacto === APPROVED.contacto &&
    Array.isArray(data.grados) && data.grados.length === 1 && data.grados[0] === "5" &&
    typeof data.codigo === "string" && /^[A-Za-z0-9_-]{32,128}$/.test(data.codigo);
}

export function createPilotMailHandler({ env = process.env, send = fetch, now = Date.now } = {}) {
  // One provider attempt per warm instance, even on ambiguous failures. Not a durable
  // distributed rate limiter: protected preview, expiring operator code and exact payload
  // are required; a separately designed durable anti-abuse gate is mandatory before public launch.
  let attempted = false;

  return {
    get() {
      return response(200, { modo: settings(env, now()) && !attempted ? "prueba-correo" : "simulacion" });
    },
    async post(req) {
      const cfg = settings(env, now());
      if (!cfg) return response(503, { error: "El envío privado no está habilitado." });
      if (!cfg.origins.includes(req.headers.get("origin") || "") ||
          (req.headers.has("sec-fetch-site") && req.headers.get("sec-fetch-site") !== "same-origin")) {
        return response(403, { error: "Origen no autorizado." });
      }
      if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers.get("content-type") || "")) {
        return response(415, { error: "Formato no admitido." });
      }
      const data = await readLimited(req);
      if (!validTest(data)) return response(400, { error: "Solo se permiten los datos ficticios aprobados para esta prueba." });
      const userCode = Buffer.from(data.codigo);
      const serverCode = Buffer.from(cfg.code);
      if (userCode.length !== serverCode.length || !timingSafeEqual(userCode, serverCode)) {
        return response(403, { error: "Código de prueba incorrecto." });
      }
      if (attempted) return response(429, { error: "Ya se hizo un intento en esta instancia. Revisa el buzón antes de repetir." });
      attempted = true;
      try {
        const ts = String(now());
        const sig = createHmac("sha256", cfg.key).update("eline-piloto-prueba:" + ts).digest("base64url");
        const result = await send(cfg.endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ts, sig }),
          redirect: "manual",
          signal: AbortSignal.timeout(10000),
        });
        // Google ContentService redirects the response (not the request body)
        // to a one-time URL. Follow only the documented Google content host.
        let receipt = result;
        if (result.status === 302 || result.status === 303) {
          let next;
          try { next = new URL(result.headers.get("location") || ""); } catch { next = null; }
          if (!next || next.protocol !== "https:" || next.hostname !== "script.googleusercontent.com" || next.username || next.password) {
            return response(502, { error: "No se confirmó el envío. Verifica el buzón antes de repetir." });
          }
          receipt = await send(next.href, {
            method: "GET", redirect: "error", signal: AbortSignal.timeout(10000),
          });
        }
        const payload = receipt.ok ? await receipt.json() : null;
        if (payload?.aceptado !== true) return response(502, { error: "Google no confirmó el envío. No se ha registrado una inscripción; verifica el buzón antes de otro intento." });
        return response(202, { aceptado: true, mensaje: "El servicio de correo aceptó el mensaje ficticio. Falta confirmar su llegada al buzón de ADSP. No se ha creado una cuenta ni reservado un cupo." });
      } catch {
        return response(502, { error: "No se pudo confirmar el envío. No se reintentará automáticamente; verifica el buzón." });
      }
    }
  };
}
