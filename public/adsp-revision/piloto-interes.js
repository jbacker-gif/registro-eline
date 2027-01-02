(() => {
  const field = id => document.getElementById('interes-' + id)
  const form = field('form'), campos = field('campos'), medio = field('medio'), contacto = field('contacto')
  const error = field('error'), recibo = field('recibo'), aviso = field('aviso'), boton = field('enviar')
  let sello = '', enviando = false
  const detalle = 'Enviar tu solicitud no crea una cuenta ni garantiza un cupo. ADSP te confirmará la disponibilidad.'
  function configurar() {
    const correo = medio.value === 'correo'
    field('contacto-grupo').hidden = !medio.value
    contacto.disabled = !medio.value
    contacto.required = Boolean(medio.value)
    contacto.type = correo ? 'email' : 'tel'
    contacto.autocomplete = correo ? 'email' : 'tel'
    contacto.placeholder = correo ? 'nombre@ejemplo.com' : '809 555 0100'
    field('contacto-etiqueta').textContent = correo ? 'Correo electrónico' : 'WhatsApp (República Dominicana)'
    contacto.value = ''
  }
  async function preparar() {
    sello = ''
    campos.disabled = true
    try {
      const r = await fetch('/api/piloto', {cache:'no-store',credentials:'omit'})
      if (r.ok) sello = (await r.json()).sello
    } catch { /* el envío permanece deshabilitado */ }
    aviso.textContent = sello ? detalle : 'El formulario no está disponible ahora. Vuelve más tarde o consulta a eline@adsp.com.do.'
    campos.disabled = !sello
    if (!sello) campos.hidden = true
  }
  medio.addEventListener('change',configurar)
  form.addEventListener('input',()=>{error.textContent = ''})
  form.addEventListener('submit',async e => {
    e.preventDefault()
    if (!sello || enviando) return
    const grados = [...field('grados').querySelectorAll('input:checked')].map(input=>input.value)
    if (!grados.length) {
      error.textContent = 'Selecciona al menos un grado de primaria.'
      field('grados').querySelector('input').focus()
      return
    }
    const datos = {nombre:field('nombre').value.trim(),grados,medio:medio.value,contacto:contacto.value.trim(),acepto:field('acepto').checked,web:field('web').value,sello}
    enviando = true
    campos.disabled = true
    boton.textContent = 'Enviando…'
    error.textContent = ''
    const incierto = 'No pudimos confirmar el envío. Antes de repetirlo, consulta a eline@adsp.com.do.'
    try {
      const r = await fetch('/api/piloto',{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(datos)})
      if (r.status === 202 && (await r.json()).recibida === true) {
        form.reset()
        form.hidden = true
        sello = ''
        aviso.textContent = ''
        recibo.textContent = 'Solicitud recibida. Si ya la enviaste en las últimas 24 horas, conservamos la primera. ADSP te confirmará la disponibilidad por el medio que indicaste.'
        recibo.focus()
      } else if (r.status === 409) {
        await preparar()
        error.textContent = 'Espera unos segundos y vuelve a pulsar Enviar solicitud.'
      } else if (r.status === 400) error.textContent = 'Revisa el nombre, los grados y el contacto. Usa un correo válido o un número de WhatsApp dominicano.'
      else if (r.status === 429) error.textContent = 'Hay muchas solicitudes. Inténtalo más tarde o escribe a eline@adsp.com.do.'
      else error.textContent = incierto
    } catch { error.textContent = incierto }
    finally {
      campos.disabled = !sello
      enviando = false
      boton.textContent = 'Enviar solicitud'
    }
  })
  configurar()
  preparar()
})()

// Keep the floating contact button away from consent and submit controls.
if ('IntersectionObserver' in window) {
  new IntersectionObserver(([entry]) => {
    document.body.classList.toggle('leyendo-solicitud',entry.isIntersecting)
  }).observe(document.getElementById('interes-piloto'))
}
