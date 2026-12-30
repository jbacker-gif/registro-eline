(() => {
  const byId = id => document.getElementById(id)
  const form = byId('interes-form'), campos = byId('interes-campos')
  const medio = byId('interes-medio'), contacto = byId('interes-contacto')
  const grupo = byId('interes-contacto-grupo'), etiqueta = byId('interes-contacto-etiqueta')
  const nombre = byId('interes-nombre'), grados = byId('interes-grados')
  const error = byId('interes-error'), recibo = byId('interes-recibo')
  const aviso = byId('interes-aviso'), codigo = byId('interes-codigo')
  const grupoCodigo = byId('interes-codigo-grupo'), boton = byId('interes-enviar')
  let pruebaCorreo = false, enviando = false
  function configurar() {
    const correo = medio.value === 'correo'
    grupo.hidden = !medio.value
    contacto.disabled = !medio.value
    contacto.required = Boolean(medio.value)
    contacto.type = correo ? 'email' : 'tel'
    contacto.placeholder = correo ? 'docente@example.test' : '+1 809 555 0100'
    etiqueta.textContent = correo ? 'Correo electrónico' : 'Teléfono de WhatsApp'
    contacto.value = ''
  }
  medio.addEventListener('change', configurar)
  form.addEventListener('input', () => { error.textContent = ''; recibo.textContent = '' })
  form.addEventListener('submit', async event => {
    event.preventDefault()
    if (enviando) return
    error.textContent = ''
    recibo.textContent = ''
    if (!nombre.value.trim()) { error.textContent = 'Escribe un nombre ficticio.'; nombre.focus(); return }
    const seleccionados = [...grados.querySelectorAll('input:checked')].map(input => input.value)
    if (!seleccionados.length) {
      error.textContent = 'Selecciona al menos un grado de primaria.'
      grados.querySelector('input').focus()
      return
    }
    if (medio.value === 'wa') {
      const valor = contacto.value.trim(), digitos = valor.replace(/\D/g, '')
      if (!/^\+?[\d ().-]+$/.test(valor) || digitos.length < 10 || digitos.length > 15) {
        error.textContent = 'Usa un número ficticio de 10 a 15 dígitos.'; contacto.focus(); return
      }
    }
    if (!medio.value || !contacto.reportValidity()) return
    if (!pruebaCorreo) {
      form.reset()
      configurar()
      recibo.textContent = 'Prueba completada. No se envió ni se guardó ninguna solicitud.'
      recibo.focus()
      return
    }
    if (nombre.value.trim() !== 'Docente de prueba' || seleccionados.join(',') !== '5' ||
      medio.value !== 'correo' || contacto.value.trim() !== 'docente@example.com') {
      error.textContent = 'Para enviar esta prueba privada utiliza solo Docente de prueba, 5.º y docente@example.com.'
      return
    }
    const datos = { nombre: nombre.value.trim(), grados: seleccionados, medio: medio.value, contacto: contacto.value.trim(), codigo: codigo.value }
    enviando = true
    boton.disabled = true
    try {
      const resultado = await fetch('/api/piloto-interes-prueba', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos),
      })
      const respuesta = await resultado.json()
      if (resultado.status !== 202 || respuesta.aceptado !== true) {
        error.textContent = respuesta.error || 'No se confirmó el envío. Verifica el buzón antes de repetir.'
        return
      }
      form.reset()
      configurar()
      recibo.textContent = respuesta.mensaje
      recibo.focus()
    } catch {
      error.textContent = 'No se confirmó el envío. Verifica el buzón antes de repetir.'
    } finally {
      codigo.value = ''
      enviando = false
      boton.disabled = false
    }
  })
  configurar()
  campos.disabled = false
  // The default is always the non-transmitting simulation. The status call contains no form data.
  fetch('/api/piloto-interes-prueba', { cache: 'no-store', credentials: 'same-origin' })
    .then(r => r.ok ? r.json() : null)
    .then(data => {
      if (data?.modo !== 'prueba-correo') return
      pruebaCorreo = true
      aviso.textContent = 'Prueba privada de correo. No hay inscripciones abiertas. Usa únicamente Docente de prueba, 5.º de primaria y docente@example.com. Requiere código temporal de ADSP.'
      grupoCodigo.hidden = false
      codigo.disabled = false
      codigo.required = true
      boton.textContent = 'Enviar prueba de correo'
    })
    .catch(() => { /* mantiene la simulación */ })
})()
