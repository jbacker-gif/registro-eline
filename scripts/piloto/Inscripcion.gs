// Separate Apps Script, V8. Run as the owner. Never publish the project source with Script Properties.
function doPost(e) {
  const answer = (estado,nonce) => ContentService.createTextOutput(JSON.stringify({estado,nonce})).setMimeType(ContentService.MimeType.JSON)
  try {
    if (!e.postData || e.postData.length > 4096 || e.postData.contents.length > 4096) return answer('error')
    const {payload,sig} = JSON.parse(e.postData.contents)
    const props = PropertiesService.getScriptProperties()
    const key = props.getProperty('ELINE_INSCRIPCION_CLAVE') || ''
    if (!/^[a-zA-Z0-9_-]{64,128}$/.test(key) || props.getProperty('ELINE_INSCRIPCION_ACTIVA') !== 'true'
        || typeof payload !== 'string' || typeof sig !== 'string' || !/^[0-9a-f]{64}$/.test(sig)) return answer('error')
    const bytes = Utilities.computeHmacSha256Signature('eline-inscripcion-v1:'+payload,key,Utilities.Charset.UTF_8)
    let diff = 0
    for (let i=0;i<32;i++) diff |= (bytes[i]&255) ^ parseInt(sig.substr(i*2,2),16)
    if (diff) return answer('error')
    const r = JSON.parse(payload)
    const {nonce,red,huella} = r
    if (!Number.isSafeInteger(r.ts) || Math.abs(Date.now()-r.ts)>90000 || r.consentimiento !== 'contacto-piloto-v1'
      || !/^[a-f0-9-]{36}$/.test(nonce) || !/^[a-f0-9]{32}$/.test(red) || !/^[a-f0-9]{32}$/.test(huella)) return answer('error')
    const lock = LockService.getScriptLock()
    if (!lock.tryLock(3000)) return answer('limite',nonce)
    try {
      const t = Date.now()
      const entries = depurarPiloto_(props,t)
      const match = entries.find(a=>a.huella===huella || a.nonce===nonce)
      if (match) return answer(match.huella===huella && match.ok ? 'recibida' : 'error',nonce)
      if (entries.length >= 30 || entries.filter(a=>a.red===red && t-a.t<3600000).length >= 5 || MailApp.getRemainingDailyQuota()<1) return answer('limite',nonce)
      const entry = {t,nonce,huella,red,ok:false}
      entries.push(entry)
      props.setProperty('CONTROL',JSON.stringify(entries))
      // Reserve first. An uncertain result remains blocked for manual verification.
      MailApp.sendEmail('eline@adsp.com.do','ELINE | Solicitud de piloto de primaria',[
        'Solicitud de contacto; no es una cuenta verificada.',
        'Nombre: '+r.nombre, 'Primaria: '+r.grados.map(g=>g+'.º').join(', '),
        (r.medio==='correo'?'Correo: ':'WhatsApp: ')+r.contacto,
        'Autorizó contacto exclusivamente para este piloto (v1).',new Date(t).toISOString()
      ].join('\n'))
      entry.ok=true
      props.setProperty('CONTROL',JSON.stringify(entries))
      return answer('recibida',nonce)
    } finally { lock.releaseLock() }
  } catch (_) { return answer('error') }
}

function depurarPiloto_(props,t) {
  const entries = JSON.parse(props.getProperty('CONTROL')||'[]').filter(a=>t-a.t<86400000)
  props.setProperty('CONTROL',JSON.stringify(entries))
  return entries
}

// Configure an hourly trigger so even an inactive campaign drops expired fingerprints.
function limpiarPiloto() {
  const lock=LockService.getScriptLock()
  if (!lock.tryLock(3000)) return
  try { depurarPiloto_(PropertiesService.getScriptProperties(),Date.now()) }
  finally { lock.releaseLock() }
}
