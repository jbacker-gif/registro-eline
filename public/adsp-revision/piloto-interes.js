(() => {
  const byId = id => document.getElementById(id)
  const form = byId('interes-form'), campos = byId('interes-campos')
  const medio = byId('interes-medio'), contacto = byId('interes-contacto')
  const grupo = byId('interes-contacto-grupo'), etiqueta = byId('interes-contacto-etiqueta')
  const nombre = byId('interes-nombre'), grados = byId('interes-grados')
  const error = byId('interes-error'), recibo = byId('interes-recibo')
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
  form.addEventListener('submit', event => {
    event.preventDefault()
    error.textContent = ''
    recibo.textContent = ''
    if (!nombre.value.trim()) { error.textContent = 'Escribe un nombre ficticio.'; nombre.focus(); return }
    if (!grados.querySelector('input:checked')) {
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
    form.reset()
    configurar()
    recibo.textContent = 'Prueba completada. No se envió ni se guardó ninguna solicitud.'
    recibo.focus()
  })
  configurar()
  campos.disabled = false
})()
