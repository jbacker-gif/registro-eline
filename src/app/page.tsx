'use client'

import { useState } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { supabase } from '../lib/supabase'

const servicios = [
  { titulo: 'Empastado', descripcion: 'Acabados resistentes y presentación profesional para libros, tesis y documentos.' },
  {
    titulo: 'Impresiones y copias',
    descripcion: 'Material académico, documentos institucionales y trabajos listos para entregar con terminación profesional.',
  },
  {
    titulo: 'Encuadernación',
    descripcion: 'Presentación cuidada para tesis, monográficos, informes, manuales y documentos educativos.',
  },
  {
    titulo: 'Diagramación',
    descripcion: 'Organización visual de proyectos, portadas, reportes y materiales impresos o digitales.',
  },
  {
    titulo: 'Asesoría de proyectos',
    descripcion: 'Acompañamiento para estructurar ideas, objetivos, metodologías y entregables académicos.',
  },
  {
    titulo: 'Análisis de datos',
    descripcion: 'Apoyo en organización, revisión e interpretación de datos para proyectos e investigaciones.',
  },
  {
    titulo: 'Formato de tesis',
    descripcion: 'Adecuación de trabajos, tesis y monográficos según normas de presentación académica.',
  },
  {
    titulo: 'Corrección de plagio',
    descripcion: 'Revisión, orientación y mejora de textos para fortalecer la originalidad del contenido.',
  },
  {
    titulo: 'Registro Escolar Digital',
    descripcion: 'Panel docente para asistencia, calificaciones, boletines, plantillas y resumen académico.',
  },
]

const valores = [
  {
    titulo: 'Misión',
    texto: 'Ofrecer soluciones tecnológicas y profesionales que optimicen procesos educativos, académicos y administrativos.',
  },
  {
    titulo: 'Vision',
    texto: 'Ser referente nacional en servicios académicos y digitalización escolar con herramientas eficientes.',
  },
  {
    titulo: 'Valores',
    texto: 'Integridad, innovación, compromiso con la educación, confidencialidad y excelencia en el servicio.',
  },
]

const funcionesRegistro = [
  'Registro de asistencia mensual',
  'Carga y resumen de calificaciones',
  'Generación de boletines',
  'Descarga de plantillas CSV',
]

const preguntas = [
  {
    pregunta: '¿Qué incluye el registro escolar digital?',
    respuesta: 'Un entorno para que los maestros gestionen asistencia, calificaciones, boletines, plantillas y reportes escolares.',
  },
  {
    pregunta: '¿Quiénes pueden acceder?',
    respuesta: 'Los docentes y usuarios autorizados por la institución mediante sus credenciales de acceso.',
  },
  {
    pregunta: '¿Cómo entra un maestro a la app?',
    respuesta: 'Desde el botón Acceso docente, el maestro abre el portal e inicia sesión con su correo y contraseña asignados.',
  },
  {
    pregunta: '¿Qué hago si olvidé mi contraseña?',
    respuesta: 'Debe contactar a ADSP o al responsable institucional para validar la cuenta y solicitar asistencia con el acceso.',
  },
  {
    pregunta: '¿La plataforma permite asistencia y calificaciones?',
    respuesta: 'Sí. Permite registrar asistencia, cargar calificaciones, consultar resúmenes y trabajar con plantillas descargables.',
  },
]

const canalesContacto = [
  {
    titulo: 'WhatsApp',
    valor: '(849) 629-7248',
    href: 'https://wa.me/18496297248',
  },
  {
    titulo: 'Correo electrónico',
    valor: 'info@adsp.com.do',
    href: 'mailto:info@adsp.com.do',
  },
  {
    titulo: 'Dirección',
    valor: 'Dr. Dolores Alfonseca, #5, Distrito Nacional, Ciudad Universitaria',
    href: null,
  },
  {
    titulo: 'Redes sociales',
    valor: '@adsp_rd',
    href: 'https://www.instagram.com/adsp_rd',
  },
]

const serviciosContacto = [
  'Empastado',
  'Impresiones y copias',
  'Encuadernación',
  'Diagramación',
  'Asesoría de proyectos',
  'Análisis de datos',
  'Formato de tesis',
  'Corrección de plagio',
  'ELINE Registro Escolar',
  'Otro servicio',
]


function ServiceArt({ kind }: { kind: number }) {
  const paths = [
    <g key="bind"><path d="M38 19 100 10l16 12v57l-62 12-16-11Z" fill="#142037"/><path d="m54 31 62-9v57L54 91Z" fill="#087e68"/><path d="m38 19 16 12v60L38 80Z" fill="#0d4b41"/><path d="m60 39 46-7v33l-46 8Z" fill="#cce8d9"/><path d="m67 45 31-5M67 52l22-4" stroke="#087e68" strokeWidth="2"/></g>,
    <g key="print"><rect x="49" y="9" width="61" height="54" rx="3" fill="#fff"/><path d="M59 22h39M59 29h29" stroke="#a6bcb4" strokeWidth="3"/><rect x="26" y="39" width="110" height="37" rx="9" fill="#142037"/><rect x="42" y="59" width="77" height="9" rx="4" fill="#087e68"/><path d="M49 65h64v30H49z" fill="#fff"/><path d="M59 76h43M59 82h34" stroke="#a6bcb4" strokeWidth="3"/><circle cx="123" cy="49" r="3" fill="#9ce3cc"/></g>,
    <g key="spiral"><rect x="44" y="13" width="76" height="79" rx="5" fill="#fff"/><rect x="52" y="17" width="64" height="70" rx="4" fill="#087e68"/><path d="M65 32h37M65 39h29" stroke="#dcf1e8" strokeWidth="3"/>{[24,35,46,57,68,79].map(y=><path key={y} d={'M47 '+y+'h-9q-7 0-7 5t7 5h9'} stroke="#142037" strokeWidth="3" fill="none"/>)}</g>,
    <g key="layout"><rect x="34" y="12" width="92" height="80" rx="7" fill="#fff"/><rect x="44" y="22" width="72" height="19" rx="3" fill="#087e68"/><rect x="44" y="48" width="32" height="33" rx="3" fill="#c9e6d9"/><path d="M84 51h29M84 59h29M84 67h24M84 75h29" stroke="#899f9a" strokeWidth="3"/></g>,
    <g key="advisor"><path d="m25 37 55-24 55 24-55 23Z" fill="#142037"/><path d="M46 51v23q34 24 68 0V51L80 65Z" fill="#087e68"/><path d="M134 38v29" stroke="#087e68" strokeWidth="3"/><circle cx="134" cy="70" r="4" fill="#087e68"/></g>,
    <g key="data"><rect x="32" y="12" width="96" height="80" rx="8" fill="#fff"/><path d="M45 77h70M45 25v52" stroke="#b7c9c0" strokeWidth="2"/><rect x="53" y="51" width="13" height="25" rx="3" fill="#b1ddcb"/><rect x="74" y="40" width="13" height="36" rx="3" fill="#5bb499"/><rect x="95" y="25" width="13" height="51" rx="3" fill="#087e68"/><path d="m53 41 24-12 25-14" stroke="#142037" strokeWidth="2" fill="none"/></g>,
    <g key="thesis"><rect x="48" y="10" width="65" height="83" rx="4" fill="#fff"/><path d="M60 23h41M60 30h29M60 43h41M60 50h41M60 57h31" stroke="#b2c7be" strokeWidth="3"/><circle cx="104" cy="73" r="18" fill="#087e68"/><path d="m96 73 6 6 10-12" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round"/></g>,
    <g key="review"><rect x="39" y="10" width="70" height="83" rx="5" fill="#fff"/><path d="M51 24h44M51 32h34M51 44h43M51 53h29M51 62h38" stroke="#aec6bd" strokeWidth="3"/><circle cx="108" cy="63" r="20" fill="#e0eee8" stroke="#087e68" strokeWidth="5"/><path d="m121 79 14 14" stroke="#142037" strokeWidth="7" strokeLinecap="round"/></g>,
    <g key="school"><rect x="23" y="17" width="114" height="66" rx="6" fill="#142037"/><rect x="30" y="24" width="100" height="52" rx="2" fill="#fff"/><rect x="35" y="29" width="23" height="42" rx="2" fill="#087e68"/><rect x="64" y="30" width="59" height="9" rx="2" fill="#d5e8df"/>{[46,55,64].map(y=><path key={y} d={'M65 '+y+'h57'} stroke="#b4c9bf" strokeWidth="3"/>)}<path d="M14 83h132l-6 8H20Z" fill="#9cb9af"/></g>,
  ]
  return <svg viewBox="0 0 160 106" className="h-full w-full max-w-[190px] drop-shadow-[0_9px_8px_rgba(20,32,55,0.15)] transition-transform duration-500 motion-safe:group-hover:scale-110 motion-safe:group-hover:-rotate-2" aria-hidden="true"><ellipse cx="80" cy="98" rx="57" ry="5" fill="#142037" opacity=".09"/>{paths[kind] ?? paths[0]}</svg>
}

function HeroArtwork() {
  return <svg viewBox="0 0 540 390" className="relative w-full overflow-visible" role="img" aria-label="Ilustración de impresora, libros encuadernados y computadora con registro escolar">
    <defs>
      <linearGradient id="adsp-paper" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff"/><stop offset="1" stopColor="#d9e8df"/></linearGradient>
      <linearGradient id="adsp-cover" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#28ad8f"/><stop offset="1" stopColor="#087e68"/></linearGradient>
      <linearGradient id="adsp-printer" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#eef4ef"/><stop offset="1" stopColor="#a8c0b6"/></linearGradient>
      <radialGradient id="adsp-glow"><stop stopColor="#38b69a" stopOpacity=".35"/><stop offset="1" stopColor="#38b69a" stopOpacity="0"/></radialGradient>
      <filter id="adsp-shadow" x="-35%" y="-35%" width="180%" height="190%"><feDropShadow dx="0" dy="13" stdDeviation="12" floodColor="#031b17" floodOpacity=".42"/></filter>
    </defs>
    <ellipse cx="270" cy="190" rx="260" ry="180" fill="url(#adsp-glow)"/>
    <circle cx="270" cy="183" r="149" fill="none" stroke="#9ce3cc" strokeOpacity=".15" strokeDasharray="3 9"/>
    <circle cx="270" cy="183" r="118" fill="none" stroke="#9ce3cc" strokeOpacity=".16"/>
    <path d="M37 302 280 220 506 293 273 379Z" fill="#1a5249" opacity=".65"/>
    <path d="M37 302v14l236 76 233-84v-15L273 379Z" fill="#0b2925"/>
    <g className="adsp-float-slow" filter="url(#adsp-shadow)">
      <path d="M207 89q0-10 10-10h249q10 0 10 10v167H207Z" fill="#17283a" stroke="#93bcb1" strokeWidth="2"/>
      <rect x="219" y="91" width="245" height="153" rx="5" fill="#f7faf7"/>
      <rect x="219" y="91" width="55" height="153" rx="5" fill="#087e68"/>
      <text x="228" y="109" fontSize="10" fontWeight="700" fill="white">ELINE</text>
      {[126,142,158,174,190].map(y=><rect key={y} x="229" y={y} width="32" height="5" rx="2" fill="#9ce3cc" opacity=".7"/>)}
      <text x="286" y="110" fontSize="12" fontWeight="700" fill="#142037">Registro escolar</text>
      <rect x="286" y="119" width="76" height="34" rx="5" fill="#e0eee8"/><rect x="371" y="119" width="80" height="34" rx="5" fill="#e0eee8"/>
      <path d="M296 141h8v-9h-8zm13 0h8v-15h-8zm13 0h8v-20h-8z" fill="#087e68"/>
      <path d="M380 136h61M380 142h43" stroke="#66b59e" strokeWidth="4" strokeLinecap="round"/>
      {[166,181,196,211,226].map(y=><g key={y}><rect x="286" y={y} width="165" height="10" rx="2" fill="#e5ece7"/><rect x="402" y={y+2} width="42" height="6" rx="3" fill="#82c7b0"/></g>)}
      <path d="M192 254h298l-14 13H207Z" fill="#c6d5ce"/><path d="M312 254h64l-4 5h-56Z" fill="#809c92"/>
    </g>
    <g className="adsp-float" filter="url(#adsp-shadow)">
      <path d="M53 168 211 151l41 27-159 20Z" fill="#dfece5"/>
      <path d="M53 168v92l40 25v-87Z" fill="#b8cfc3"/>
      <path d="m93 198 159-20v92L93 285Z" fill="url(#adsp-printer)"/>
      <path d="m104 211 137-17v20l-137 18Z" fill="#17283a"/>
      <path d="m112 232 105-13v50l-105 13Z" fill="#142037"/>
      <path d="m124 236 80-10v54l-80 13Z" fill="url(#adsp-paper)"/>
      <path d="m133 248 59-8m-59 16 48-7m-48 15 59-8" stroke="#92afa4" strokeWidth="3"/>
      <path d="m84 172 119-14 22 14-119 15Z" fill="#839e91"/>
      <path d="m103 168 1-55 93-11 1 57-93 12Z" fill="url(#adsp-paper)"/>
      <path d="m116 127 67-8m-67 17 51-6m-51 17 67-9" stroke="#93b1a5" strokeWidth="3"/>
      <circle cx="234" cy="203" r="4" fill="#087e68"/>
    </g>
    <g className="adsp-float-book" filter="url(#adsp-shadow)">
      <path d="m271 286 133-35 87 32-134 40Z" fill="#142037"/>
      <path d="m271 286 86 37v25l-86-37Z" fill="#eef4ec"/>
      <path d="m357 323 134-40v25l-134 40Z" fill="#0c6656"/>
      <path d="m269 309 88 38 136-40v7l-136 40-88-39Z" fill="#142037"/>
      <path d="m281 265 133-35 74 30-134 37Z" fill="url(#adsp-cover)"/>
      <path d="m281 265 73 32v24l-73-31Z" fill="#e9f1e8"/>
      <path d="m354 297 134-37v24l-134 37Z" fill="#0b594a"/>
      <path d="m280 289 74 31 135-37v7l-135 38-74-32Z" fill="#087e68"/>
      <path d="m318 265 77-21 33 14-78 22Z" fill="#a1d9c5" opacity=".75"/>
    </g>
    <g fill="#c8f4e4"><path d="M36 102v24m-12-12h24" stroke="#c8f4e4" strokeWidth="2" strokeLinecap="round"/><circle cx="173" cy="63" r="3"/><circle cx="502" cy="113" r="4"/><path d="M487 191v20m-10-10h20" stroke="#c8f4e4" strokeWidth="2" strokeLinecap="round"/></g>
  </svg>
}

export default function HomeInstitucional() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [emailRecuperacion, setEmailRecuperacion] = useState('')
  const [verPassword, setVerPassword] = useState(false)
  const [cargando, setCargando] = useState(false)
  const [mostrarLogin, setMostrarLogin] = useState(false)
  const [mostrarMenuMovil, setMostrarMenuMovil] = useState(false)
  const [modoAcceso, setModoAcceso] = useState<'login' | 'recuperacion'>('login')
  const [mensaje, setMensaje] = useState({ texto: '', tipo: '' })
  const [contacto, setContacto] = useState({
    nombre: '',
    correo: '',
    telefono: '',
    servicio: 'Impresiones y copias',
    detalle: '',
  })

  const manejarLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setCargando(true)
    setMensaje({ texto: 'Autenticando...', tipo: 'info' })

    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
      setMensaje({ texto: 'Acceso concedido.', tipo: 'exito' })
      router.push('/dashboard')
    } catch {
      setMensaje({ texto: 'Credenciales incorrectas.', tipo: 'error' })
      setCargando(false)
    }
  }

  const manejarRecuperacion = async (e: React.FormEvent) => {
    e.preventDefault()
    setCargando(true)
    setMensaje({ texto: 'Enviando enlace de recuperación...', tipo: 'info' })

    try {
      const redirectTo = `${window.location.origin}/recuperar-contrasena`
      const { error } = await supabase.auth.resetPasswordForEmail(emailRecuperacion, { redirectTo })
      if (error) throw error
      setMensaje({
        texto: 'Si el correo pertenece a una cuenta activa, recibirá un enlace para crear una nueva contraseña.',
        tipo: 'exito',
      })
    } catch (error) {
      const authError = error as {
        message?: string
        name?: string
        status?: number
        code?: string
        cause?: { message?: string }
      }
      const detalle = authError.message || String(error || '')
      const detalleNormalizado = detalle.toLowerCase()
      const diagnostico = [
        authError.name ? `tipo: ${authError.name}` : null,
        typeof authError.status === 'number' ? `status: ${authError.status}` : null,
        authError.code ? `codigo: ${authError.code}` : null,
        authError.cause?.message ? `causa: ${authError.cause.message}` : null,
      ].filter(Boolean).join(' | ')

      if (authError.status === 0 || detalle === '0') {
        setMensaje({
          texto: 'Error de conexión con Supabase Auth. Revisa que NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY estén configuradas en Vercel para esta rama y vuelve a desplegar.',
          tipo: 'error',
        })
      } else if (detalleNormalizado.includes('not authorized')) {
        setMensaje({
          texto: 'Supabase gratis solo envía correos a miembros del equipo del proyecto. Agrega ese correo al equipo o configura SMTP propio.',
          tipo: 'error',
        })
      } else if (detalleNormalizado.includes('rate limit')) {
        setMensaje({
          texto: 'Se alcanzó el límite de correos de Supabase gratis. Espera una hora o configura SMTP propio.',
          tipo: 'error',
        })
      } else if (detalleNormalizado.includes('redirect')) {
        setMensaje({
          texto: 'La URL de recuperación no está autorizada en Supabase. Agrégala en Authentication > URL Configuration > Redirect URLs.',
          tipo: 'error',
        })
      } else {
        setMensaje({
          texto: diagnostico
            ? `${detalle || 'No pudimos enviar el enlace.'} (${diagnostico})`
            : detalle || 'No pudimos enviar el enlace. Revisa la configuración de correo en Supabase Auth.',
          tipo: 'error',
        })
      }

      console.error('Error enviando recuperación de contraseña:', error)
    } finally {
      setCargando(false)
    }
  }

  const abrirLogin = () => {
    setMostrarMenuMovil(false)
    setModoAcceso('login')
    setMensaje({ texto: '', tipo: '' })
    setMostrarLogin(true)
  }

  const abrirRecuperacion = () => {
    setModoAcceso('recuperacion')
    setEmailRecuperacion(email)
    setPassword('')
    setMensaje({ texto: '', tipo: '' })
  }

  const scrollToSection = (id: string) => {
    setMostrarMenuMovil(false)
    const section = document.getElementById(id)
    if (!section) return

    const navOffset = window.innerWidth >= 768 ? 88 : 80
    const top = section.getBoundingClientRect().top + window.scrollY - navOffset
    window.scrollTo({ top, behavior: 'smooth' })
  }

  const manejarContacto = (e: React.FormEvent) => {
    e.preventDefault()

    const texto = [
      'Hola ADSP, deseo solicitar información.',
      `Nombre: ${contacto.nombre}`,
      `Correo: ${contacto.correo}`,
      `Teléfono: ${contacto.telefono || 'No indicado'}`,
      `Servicio: ${contacto.servicio}`,
      `Detalle: ${contacto.detalle}`,
    ].join('\n')

    window.open(`https://wa.me/18496297248?text=${encodeURIComponent(texto)}`, '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="min-h-screen bg-[#fafaf7] text-[#142037] selection:bg-[#efd9a8]">
      <nav className="fixed z-50 w-full border-b border-[#e3e5ea] bg-[#fafaf7]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-[80px] max-w-6xl items-center justify-between px-5 md:h-[88px] md:px-6">
          <button
            className="flex items-center gap-3"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label="Ir al inicio"
          >
            <Image
              src="/logo_adsp.png"
              alt="AD Soluciones Profesionales"
              width={387}
              height={120}
              className="h-[52px] w-[128px] object-contain md:h-[64px] md:w-auto"
              priority
            />
          </button>

          <div className="hidden gap-6 font-sans text-[14px] font-medium uppercase tracking-[0.12em] text-[#5b6472] md:flex">
            <button onClick={() => scrollToSection('nosotros')} className="transition-colors hover:text-[#142037]">Nosotros</button>
            <button onClick={() => scrollToSection('servicios')} className="transition-colors hover:text-[#142037]">Servicios</button>
            <button onClick={() => scrollToSection('registro')} className="transition-colors hover:text-[#142037]">ELINE</button>
            <button onClick={() => scrollToSection('contacto')} className="transition-colors hover:text-[#142037]">Contacto</button>
          </div>

          <div className="flex items-center gap-2 md:block">
            <button
              type="button"
              onClick={() => setMostrarMenuMovil((abierto) => !abierto)}
              className="flex h-10 w-10 flex-col items-center justify-center gap-1.5 border border-[#142037] md:hidden"
              aria-label={mostrarMenuMovil ? 'Cerrar menú' : 'Abrir menú'}
              aria-expanded={mostrarMenuMovil}
              aria-controls="menu-movil"
            >
              <span className="h-px w-[18px] bg-[#142037]" />
              <span className="h-px w-[18px] bg-[#142037]" />
              <span className="h-px w-[18px] bg-[#142037]" />
            </button>

            <button
              onClick={abrirLogin}
              className="rounded-full border border-[#142037] px-3 py-2.5 font-sans text-[11px] font-medium uppercase transition-colors hover:bg-[#142037] hover:text-[#fafaf7] sm:px-4 sm:text-[12px] md:px-6 md:py-3 md:text-[14px]"
            >
              <span className="sm:hidden">Acceso</span>
              <span className="hidden sm:inline">Acceso docente</span>
            </button>
          </div>
        </div>

        {mostrarMenuMovil && (
          <div id="menu-movil" className="border-t border-[#e3e5ea] bg-[#fafaf7] px-5 py-5 shadow-[0_14px_28px_rgba(20,32,55,0.12)] md:hidden">
            <div className="mx-auto grid max-w-6xl gap-px bg-[#d7dbe2] font-sans text-[13px] font-medium uppercase text-[#142037]">
              <button onClick={() => scrollToSection('nosotros')} className="bg-[#fafaf7] px-4 py-3.5 text-left">Nosotros</button>
              <button onClick={() => scrollToSection('servicios')} className="bg-[#fafaf7] px-4 py-3.5 text-left">Servicios</button>
              <button onClick={() => scrollToSection('registro')} className="bg-[#fafaf7] px-4 py-3.5 text-left">ELINE</button>
              <button onClick={() => scrollToSection('contacto')} className="bg-[#fafaf7] px-4 py-3.5 text-left">Contacto</button>
              <a
                href="https://adsp-tienda-libros.vercel.app"
                target="_blank"
                rel="noopener noreferrer"
                className="bg-[#ffc107] px-4 py-3.5"
                onClick={() => setMostrarMenuMovil(false)}
              >
                Tienda de libros
              </a>
            </div>
          </div>
        )}
      </nav>

      <style>{`
        @keyframes adsp-enter { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes adsp-float { 0%,100% { transform: translateY(0px); } 50% { transform: translateY(-7px); } }
        @media (prefers-reduced-motion: no-preference) {
          .adsp-enter { animation: adsp-enter .8s cubic-bezier(.2,.8,.2,1) both; }
          .adsp-float { animation: adsp-float 5s ease-in-out 2; }
          .adsp-float-slow { animation: adsp-float 6s ease-in-out 1; }
          .adsp-float-book { animation: adsp-float 4s ease-in-out 2; }
          @supports (animation-timeline: view()) {
            .adsp-reveal { animation: adsp-enter linear both; animation-timeline: view(); animation-range: entry 0% entry 35%; }
          }
        }
      `}</style>
      <main>
        <section className="overflow-hidden bg-[radial-gradient(ellipse_at_top_left,#e6f1e9_0%,#fafaf7_55%)] px-6 pb-20 pt-32 md:pt-40">
          <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2">
            <div className="adsp-enter">
              <p className="mb-6 text-xs font-semibold uppercase tracking-[0.2em] text-[#087e68]">AD Soluciones Profesionales · Santo Domingo</p>
              <h1 className="text-5xl font-semibold leading-[1.05] tracking-[-0.05em] text-[#142037] sm:text-6xl lg:text-7xl">Tus proyectos.<br/><span className="text-[#087e68]">Nuestra pasión.</span></h1>
              <p className="mt-6 max-w-lg text-lg leading-relaxed text-[#5b6472]">Impresión, acabados profesionales, asesoría académica y tecnología educativa. Todo lo que necesitas para llevar tus ideas más lejos.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href="https://wa.me/18496297248" target="_blank" rel="noopener noreferrer" className="rounded-full bg-[#087e68] px-7 py-4 font-semibold text-white transition hover:bg-[#066352]">Solicitar cotización ↗</a>
                <button onClick={()=>scrollToSection('servicios')} className="rounded-full border border-[#142037]/20 px-7 py-4 font-semibold transition hover:bg-white">Explorar servicios ↓</button>
              </div>
              <p className="mt-7 text-sm text-[#5b6472]">Atención personalizada · Calidad profesional · Precios asequibles</p>
            </div>
            <div className="adsp-enter relative isolate overflow-hidden rounded-[2rem] bg-[radial-gradient(ellipse_at_top_right,#1a5249_0%,#102d2a_65%)] p-5 text-white shadow-[0_26px_70px_rgba(16,45,42,0.22)] sm:p-8">
              <div aria-hidden="true" className="absolute -right-20 -top-20 h-72 w-72 rounded-full border-[45px] border-white/5"/>
              <div className="relative flex items-center justify-between gap-2"><p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9ce3cc]">Ideas que toman forma</p><span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px]">ADSP · Estudio</span></div>
              <HeroArtwork/>
              <div className="relative grid grid-cols-3 gap-2 rounded-2xl border border-white/15 bg-white/5 p-3 text-center sm:p-4">
                {['Impresión','Asesoría','Tecnología'].map((item)=><span key={item} className="text-xs font-medium text-[#d6f4e8]">{item}</span>)}
              </div>
              <a href="https://adsp-tienda-libros.vercel.app" target="_blank" rel="noopener noreferrer" className="relative mt-5 inline-block text-sm font-semibold text-[#9ce3cc] hover:underline">Visitar tienda de libros ↗</a>
            </div>
          </div>
        </section>

        <section id="servicios" className="border-y border-[#e3e5ea] bg-white px-6 py-24">
          <div className="mx-auto max-w-6xl">
            <div className="mb-14 flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div>
                <p className="mb-3 font-sans text-[11px] uppercase tracking-[0.2em] text-[#087e68]">Servicios ADSP</p>
                <h2 className="font-sans text-3xl font-medium leading-snug md:text-[2.25rem]">
                  Soluciones integrales para estudiantes, docentes e instituciones.
                </h2>
              </div>
              <p className="max-w-sm text-[14px] leading-relaxed text-[#5b6472]">
                Desarrollamos cada servicio con un enfoque estrictamente profesional, garantizando presentaciones impecables y una orientación práctica para asegurar el éxito de tus entregas académicas.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {servicios.map((servicio, index) => (
                <article key={servicio.titulo} className="adsp-reveal group flex flex-col overflow-hidden rounded-3xl border border-[#e3e5ea] bg-white p-5 shadow-[0_6px_25px_rgba(20,32,55,0.045)] transition duration-300 motion-safe:hover:-translate-y-1 hover:border-[#087e68]/50 hover:shadow-xl">
                  <div className="relative mb-5 flex h-36 items-center justify-center overflow-hidden rounded-2xl bg-[radial-gradient(ellipse_at_center,#d6eee1,#f1f6ef)]"><span className="absolute left-3 top-3 text-[11px] font-semibold text-[#087e68]">{String(index + 1).padStart(2, '0')}</span><ServiceArt kind={index}/></div>
                  <h3 className="mb-3 text-xl font-semibold">{servicio.titulo}</h3>
                  <p className="flex-1 text-sm leading-relaxed text-[#5b6472]">{servicio.descripcion}</p>
                  <a href={"https://wa.me/18496297248?text="+encodeURIComponent("Hola ADSP, deseo cotizar "+servicio.titulo)} target="_blank" rel="noopener noreferrer" className="mt-6 self-start rounded-full bg-[#e0eee8] px-4 py-2 text-sm font-semibold text-[#087e68] transition-colors hover:bg-[#087e68] hover:text-white">Consultar servicio ↗</a>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="nosotros" className="border-y border-[#e3e5ea] px-6 py-24">
          <div className="mx-auto max-w-6xl">
            <div className="mb-16 max-w-2xl">
              <p className="mb-3 font-sans text-[11px] uppercase tracking-[0.2em] text-[#087e68]">Identidad institucional</p>
              <h2 className="font-sans text-3xl font-medium leading-snug md:text-[2.25rem]">
                ADSP combina atención profesional, soluciones académicas y herramientas digitales.
              </h2>
            </div>

            <div className="grid divide-y divide-[#e3e5ea] border-t border-[#e3e5ea] md:grid-cols-3 md:divide-x md:divide-y-0">
              {valores.map((valor) => (
                <div key={valor.titulo} className="px-0 py-8 first:pl-0 md:px-10 md:py-0">
                  <p className="mb-4 font-sans text-[11px] uppercase tracking-[0.16em] text-[#087e68]">{valor.titulo}</p>
                  <p className="text-[14px] leading-relaxed text-[#5b6472]">{valor.texto}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="registro" className="bg-[#101b31] px-6 py-24 text-white">
          <div className="mx-auto grid max-w-6xl gap-14 lg:grid-cols-[0.85fr_1.15fr] lg:items-center">
            <div>
              <p className="mb-3 font-sans text-[11px] uppercase tracking-[0.2em] text-[#ffc107]">Aplicación destacada</p>
              <div className="mb-5 flex items-center gap-4">
                <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white">
                  <Image src="/logo.png" alt="Logo del registro escolar" width={54} height={54} className="object-contain" />
                </span>
                <h2 className="font-sans text-3xl font-medium leading-snug md:text-[2.25rem]">ELINE para maestros</h2>
              </div>
              <p className="max-w-md text-[15px] leading-relaxed text-white/80">
                Herramienta de ADSP para registrar datos escolares, consultar información por sección y mantener organizado el proceso académico.
              </p>
              <button onClick={abrirLogin} className="mt-7 rounded-full bg-white px-7 py-4 font-semibold text-[#142037]">Entrar a ELINE ↗</button>
            </div>

            <div className="grid gap-3">
              <div className="adsp-reveal relative overflow-hidden rounded-3xl border border-white/15 bg-[#183347] p-5"><div className="mb-3 flex gap-1.5"><span className="h-2 w-2 rounded-full bg-[#9ce3cc]"/><span className="h-2 w-2 rounded-full bg-white/30"/><span className="h-2 w-2 rounded-full bg-white/30"/></div><div className="grid grid-cols-[72px_1fr] gap-3 rounded-xl bg-[#f4f8f4] p-3 text-[#142037] sm:grid-cols-[100px_1fr]"><div className="rounded-lg bg-[#087e68] p-2 text-white"><p className="mb-4 text-sm font-bold">ELINE</p>{['Inicio','Asistencia','Notas','Boletines'].map(x=><p key={x} className="mb-3 text-[9px] text-white/90">{x}</p>)}</div><div><p className="mb-3 text-sm font-semibold">Resumen académico</p><div className="mb-3 grid grid-cols-2 gap-2">{['Asistencia','Calificaciones'].map(x=><div key={x} className="rounded-lg bg-[#e0eee8] p-2 text-[9px] font-semibold text-[#087e68]">{x}<div className="mt-2 h-2 w-3/4 rounded-full bg-[#77c1a9]"/></div>)}</div><div className="rounded-lg border border-[#e0eee8] bg-white p-2">{[0,1,2,3].map(i=><div key={i} className="flex items-center gap-2 border-b border-[#edf2ed] py-2"><span className="h-4 w-4 rounded-full bg-[#d4e8dd]"/><span className="h-2 flex-1 rounded-full bg-[#e0eee8]"/><span className="h-2 w-1/4 rounded-full bg-[#a7d6c3]"/></div>)}</div></div></div><p className="mt-3 text-[10px] text-white/60">Representación ilustrativa del registro escolar</p></div>
              {funcionesRegistro.map((item, index) => (
                <div key={item} className="flex items-center gap-4 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-white transition-colors hover:bg-white/10">
                  <span className="font-sans text-[10px] text-[#9ce3cc]">{String(index + 1).padStart(2, '0')}</span>
                  <span className="text-[14px] font-semibold">{item}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="mx-auto mt-20 max-w-6xl border-t border-white/15 pt-14">
            <div className="max-w-3xl">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#9ce3cc]">Experiencia real · Plan piloto</p>
              <h3 className="text-3xl font-semibold tracking-tight md:text-4xl">Lo que dicen nuestros docentes</h3>
              <p className="mt-4 max-w-2xl text-white/75">Más tiempo para enseñar, menos tiempo para gestionar. Una docente comparte su experiencia con ELINE durante el cierre del año escolar.</p>
            </div>
            <div className="mt-8 grid gap-4 md:grid-cols-2">
              {[
                { tema: 'Facilidad de uso', cita: 'La verdad es que me pareció bastante organizado y visualmente muy cómodo de usar. Me gustó mucho porque facilita bastante el proceso de evaluación y ahorra tiempo al momento de registrar las calificaciones.', fecha: '15 de mayo' },
                { tema: 'Ahorro de tiempo', cita: 'La verdad es que gracias a ustedes y a todo el apoyo brindado durante este proceso, logré completar todo en tiempo récord.', fecha: '18 de junio' },
                { tema: 'Acompañamiento personalizado', cita: 'Nunca nadie se había preocupado tanto por mí. ¡Gracias infinitas!', fecha: '2 de junio' },
                { tema: 'Organización del trabajo', cita: 'La experiencia ha sido excelente y me ha permitido organizar mejor mi trabajo y ahorrar mucho tiempo en esta etapa tan demandante del año escolar.', fecha: '18 de junio' },
              ].map(({ tema, cita, fecha }) => (
                <figure key={tema} className="adsp-reveal flex flex-col rounded-3xl border border-white/15 bg-white/5 p-6 transition-colors hover:bg-white/10 sm:p-8">
                  <span aria-hidden="true" className="text-5xl leading-none text-[#9ce3cc]">“</span>
                  <blockquote className="mt-2 flex-1 text-base leading-relaxed text-white/90">«{cita}»</blockquote>
                  <figcaption className="mt-6 border-t border-white/10 pt-4"><p className="font-semibold text-[#9ce3cc]">{tema}</p><p className="mt-1 text-xs text-white/65">Docente del plan piloto · {fecha}</p></figcaption>
                </figure>
              ))}
            </div>
            <p className="mt-5 text-xs leading-relaxed text-white/65">Fragmentos de una misma conversación de WhatsApp con una participante del plan piloto de ELINE. Identidad reservada.</p>
          </div>

          <div id="faq" className="mx-auto mt-16 max-w-6xl rounded-3xl bg-[#f4f8fb] px-5 py-12 text-[#142037] sm:px-9 lg:px-12">
          <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-[0.82fr_1.18fr] lg:items-start">
            <div className="lg:sticky lg:top-40">
              <p className="mb-3 font-sans text-[11px] uppercase tracking-[0.2em] text-[#007f99]">Preguntas frecuentes</p>
              <h2 className="mb-5 font-sans text-3xl font-medium leading-snug text-[#142037] md:text-[2.25rem]">
                Preguntas frecuentes sobre ELINE.
              </h2>
              <p className="max-w-md text-[15px] leading-relaxed text-[#5b6472]">
                Conoce cómo acceder al registro escolar digital, gestionar calificaciones y asistencia, y recibir acompañamiento de nuestro equipo.
              </p>
              <div className="mt-8 border-l-2 border-[#00a8cc] bg-white px-5 py-4 shadow-[0_18px_45px_rgba(20,32,55,0.08)]">
                <p className="font-sans text-[10px] uppercase tracking-[0.16em] text-[#007f99]">Soporte directo</p>
                <p className="mt-2 text-[14px] leading-relaxed text-[#142037]">
                  Si tu caso necesita revisión personalizada, puedes escribirnos desde el formulario de contacto.
                </p>
              </div>
            </div>

            <div className="grid gap-4">
              {preguntas.map((item, index) => (
                <details key={item.pregunta} className="group border border-[#dfe6ec] bg-white shadow-[0_18px_45px_rgba(20,32,55,0.07)] transition-colors open:border-[#00a8cc]">
                  <summary className="grid cursor-pointer list-none grid-cols-[auto_1fr_auto] items-center gap-4 px-5 py-5 text-left">
                    <span className="font-sans text-[11px] font-semibold text-[#007f99]">{String(index + 1).padStart(2, '0')}</span>
                    <span className="text-[15px] font-semibold leading-snug text-[#142037]">{item.pregunta}</span>
                    <span className="flex h-8 w-8 items-center justify-center border border-[#dfe6ec] font-sans text-[18px] leading-none text-[#007f99] transition-colors group-open:border-[#00a8cc] group-open:bg-[#00a8cc] group-open:text-white">
                      <span className="group-open:hidden">+</span>
                      <span className="hidden group-open:block">-</span>
                    </span>
                  </summary>
                  <div className="px-5 pb-6 pl-[4.25rem]">
                    <p className="max-w-2xl border-t border-[#eef2f5] pt-4 text-[14px] leading-relaxed text-[#5b6472]">{item.respuesta}</p>
                  </div>
                </details>
              ))}

              <div className="mt-2 flex flex-col justify-between gap-4 border border-[#c8e9ef] bg-[#e8f8fb] px-5 py-5 sm:flex-row sm:items-center">
                <p className="text-[14px] font-medium text-[#142037]">¿Tienes otra pregunta sobre ELINE?</p>
                <button
                  onClick={() => scrollToSection('contacto')}
                  className="border border-[#142037] px-5 py-3 font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#142037] transition-colors hover:bg-[#142037] hover:text-white"
                >
                  Ir a contacto
                </button>
              </div>
            </div>
          </div>
          </div>
        </section>
        <section id="contacto" className="border-t border-[#e3e5ea] bg-white px-6 py-24">
          <div className="mx-auto grid max-w-6xl gap-14 lg:grid-cols-[0.85fr_1.15fr]">
            <div>
              <p className="mb-3 font-sans text-[11px] uppercase tracking-[0.2em] text-[#087e68]">Contacto y solicitudes</p>
              <h2 className="mb-5 font-sans text-3xl font-medium leading-snug md:text-[2.25rem]">
                Hablemos de tu proyecto académico, institucional o escolar.
              </h2>
              <p className="mb-10 max-w-md text-[15px] leading-relaxed text-[#5b6472]">
                Escríbenos para cotizar servicios, solicitar orientación, coordinar trabajos académicos o recibir asistencia sobre ELINE Registro Escolar.
              </p>

              <div className="grid border-l border-t border-[#e3e5ea] sm:grid-cols-2">
                {canalesContacto.map((canal) => (
                  <div key={canal.titulo} className="border-b border-r border-[#e3e5ea] p-5">
                    <p className="mb-2 font-sans text-[10px] uppercase tracking-[0.16em] text-[#087e68]">{canal.titulo}</p>
                    {canal.href ? (
                      <a href={canal.href} target="_blank" rel="noreferrer" className="text-[14px] font-semibold text-[#142037] underline-offset-4 hover:underline">
                        {canal.valor}
                      </a>
                    ) : (
                      <p className="text-[14px] font-semibold text-[#142037]">{canal.valor}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <form onSubmit={manejarContacto} className="rounded-3xl border border-[#e3e5ea] bg-[#fafaf7] p-6 md:p-8">
              <div className="grid gap-5 md:grid-cols-2">
                <div>
                  <label className="mb-2 block font-sans text-[10px] uppercase tracking-[0.14em] text-[#5b6472]">Nombre</label>
                  <input
                    required
                    value={contacto.nombre}
                    onChange={(e) => setContacto({ ...contacto, nombre: e.target.value })}
                    className="w-full border border-[#e3e5ea] bg-white px-4 py-3 text-[14px] outline-none transition-colors focus:border-[#142037]"
                    placeholder="Tu nombre"
                  />
                </div>

                <div>
                  <label className="mb-2 block font-sans text-[10px] uppercase tracking-[0.14em] text-[#5b6472]">Teléfono</label>
                  <input
                    value={contacto.telefono}
                    onChange={(e) => setContacto({ ...contacto, telefono: e.target.value })}
                    className="w-full border border-[#e3e5ea] bg-white px-4 py-3 text-[14px] outline-none transition-colors focus:border-[#142037]"
                    placeholder="809 / 829 / 849"
                  />
                </div>

                <div>
                  <label className="mb-2 block font-sans text-[10px] uppercase tracking-[0.14em] text-[#5b6472]">Correo</label>
                  <input
                    type="email"
                    required
                    value={contacto.correo}
                    onChange={(e) => setContacto({ ...contacto, correo: e.target.value })}
                    className="w-full border border-[#e3e5ea] bg-white px-4 py-3 text-[14px] outline-none transition-colors focus:border-[#142037]"
                    placeholder="correo@ejemplo.com"
                  />
                </div>

                <div>
                  <label className="mb-2 block font-sans text-[10px] uppercase tracking-[0.14em] text-[#5b6472]">Servicio</label>
                  <select
                    value={contacto.servicio}
                    onChange={(e) => setContacto({ ...contacto, servicio: e.target.value })}
                    className="w-full border border-[#e3e5ea] bg-white px-4 py-3 text-[14px] outline-none transition-colors focus:border-[#142037]"
                  >
                    {serviciosContacto.map((servicio) => (
                      <option key={servicio} value={servicio}>{servicio}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-5">
                <label className="mb-2 block font-sans text-[10px] uppercase tracking-[0.14em] text-[#5b6472]">Mensaje</label>
                <textarea
                  required
                  rows={5}
                  value={contacto.detalle}
                  onChange={(e) => setContacto({ ...contacto, detalle: e.target.value })}
                  className="w-full resize-none border border-[#e3e5ea] bg-white px-4 py-3 text-[14px] outline-none transition-colors focus:border-[#142037]"
                  placeholder="Cuéntanos qué necesitas, fecha estimada, cantidad de documentos o tipo de asistencia."
                />
              </div>

              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <button
                  type="submit"
                  className="bg-[#142037] px-7 py-3.5 font-sans text-[12px] font-medium uppercase tracking-[0.12em] text-white transition-colors hover:bg-[#26344f]"
                >
                  Enviar por WhatsApp
                </button>
                <a
                  href="mailto:info@adsp.com.do"
                  className="border border-[#142037] px-7 py-3.5 text-center font-sans text-[12px] font-medium uppercase tracking-[0.12em] text-[#142037] transition-colors hover:bg-white"
                >
                  Escribir por correo
                </a>
              </div>
            </form>
          </div>
        </section>
      </main>

      <a href="https://wa.me/18496297248" target="_blank" rel="noopener noreferrer" className="fixed bottom-5 right-5 z-40 rounded-full bg-[#087e68] px-5 py-3 text-sm font-semibold text-white shadow-lg">WhatsApp ↗</a>
      <footer className="bg-[#142037] text-[#fafaf7]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-10 px-6 py-16 md:flex-row md:items-end">
          <div className="flex items-center gap-3">
            <Image
              src="/logo_footer_gris.png"
              alt="AD Soluciones Profesionales"
              width={320}
              height={160}
              className="h-20 w-auto object-contain"
            />
          </div>
          <div className="text-left md:text-right">
            <p className="mb-2 font-sans text-[12px] text-white/70">Tel/WhatsApp (849) 629-7248 · info@adsp.com.do · @adsp_rd</p>
            <p className="font-sans text-[10px] uppercase tracking-[0.14em] text-white/50">Desarrollado por AD Soluciones Profesionales</p>
            <p className="mt-1 font-sans text-[10px] text-white/30">
              &copy; {new Date().getFullYear()} ADSP S.R.L. Dr. Dolores Alfonseca, #5, Distrito Nacional, Ciudad Universitaria.
            </p>
          </div>
        </div>
      </footer>

      {mostrarLogin && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#142037]/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Acceso docente">
          <div className="w-full max-w-md rounded-3xl border border-[#e3e5ea] bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#e3e5ea] px-7 pb-6 pt-7">
              <div>
                <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-full border border-[#142037]">
                  <span className="font-sans text-[10px]">EL</span>
                </span>
                <h2 className="font-sans text-xl font-medium">
                  {modoAcceso === 'login' ? 'Acceso docente' : 'Recuperar contraseña'}
                </h2>
                <p className="mt-1 font-sans text-[10px] uppercase tracking-[0.14em] text-[#5b6472]">
                  {modoAcceso === 'login' ? 'Registro escolar digital' : 'Enlace seguro por correo'}
                </p>
              </div>
              <button
                onClick={() => {
                  setMostrarLogin(false)
                  setModoAcceso('login')
                  setMensaje({ texto: '', tipo: '' })
                }}
                className="font-sans text-lg text-[#5b6472] transition-colors hover:text-[#142037]"
                aria-label="Cerrar acceso docente"
              >
                ×
              </button>
            </div>

            {modoAcceso === 'login' ? (
            <form className="space-y-5 px-7 py-7" onSubmit={manejarLogin}>
              <div>
                <label className="mb-2 block font-sans text-[10px] uppercase tracking-[0.14em] text-[#5b6472]">Email institucional</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full border border-[#e3e5ea] bg-transparent px-4 py-3 text-[14px] outline-none transition-colors focus:border-[#142037]"
                  placeholder="usuario@adsp.com.do"
                  disabled={cargando}
                />
              </div>

              <div>
                <label className="mb-2 block font-sans text-[10px] uppercase tracking-[0.14em] text-[#5b6472]">Contraseña</label>
                <div className="relative">
                  <input
                    type={verPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full border border-[#e3e5ea] bg-transparent px-4 py-3 pr-20 text-[14px] outline-none transition-colors focus:border-[#142037]"
                    placeholder="********"
                    disabled={cargando}
                  />
                  <button
                    type="button"
                    onClick={() => setVerPassword(!verPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 font-sans text-[10px] uppercase tracking-[0.12em] text-[#5b6472] hover:text-[#142037]"
                  >
                    {verPassword ? 'Ocultar' : 'Ver'}
                  </button>
                </div>
              </div>

              {mensaje.texto && (
                <div className={`border px-4 py-3 text-[12px] font-medium ${
                  mensaje.tipo === 'error'
                    ? 'border-red-200 bg-red-50 text-red-700'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                }`}>
                  {mensaje.texto}
                </div>
              )}

              <button
                type="submit"
                disabled={cargando}
                className="w-full bg-[#142037] py-3.5 font-sans text-[12px] uppercase tracking-[0.14em] text-[#fafaf7] transition-colors hover:bg-[#26344f] disabled:cursor-not-allowed disabled:bg-[#5b6472]"
              >
                {cargando ? 'Cargando...' : 'Entrar al registro'}
              </button>

              <button
                type="button"
                onClick={abrirRecuperacion}
                className="w-full text-center font-sans text-[11px] uppercase tracking-[0.12em] text-[#5b6472] underline-offset-4 transition-colors hover:text-[#142037] hover:underline"
              >
                Olvidé mi contraseña
              </button>
            </form>
            ) : (
            <form className="space-y-5 px-7 py-7" onSubmit={manejarRecuperacion}>
              <div>
                <label className="mb-2 block font-sans text-[10px] uppercase tracking-[0.14em] text-[#5b6472]">Email institucional</label>
                <input
                  type="email"
                  required
                  value={emailRecuperacion}
                  onChange={(e) => setEmailRecuperacion(e.target.value)}
                  className="w-full border border-[#e3e5ea] bg-transparent px-4 py-3 text-[14px] outline-none transition-colors focus:border-[#142037]"
                  placeholder="usuario@adsp.com.do"
                  disabled={cargando}
                />
              </div>

              {mensaje.texto && (
                <div className={`border px-4 py-3 text-[12px] font-medium ${
                  mensaje.tipo === 'error'
                    ? 'border-red-200 bg-red-50 text-red-700'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                }`}>
                  {mensaje.texto}
                </div>
              )}

              <button
                type="submit"
                disabled={cargando}
                className="w-full bg-[#142037] py-3.5 font-sans text-[12px] uppercase tracking-[0.14em] text-[#fafaf7] transition-colors hover:bg-[#26344f] disabled:cursor-not-allowed disabled:bg-[#5b6472]"
              >
                {cargando ? 'Enviando...' : 'Enviar enlace'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setModoAcceso('login')
                  setMensaje({ texto: '', tipo: '' })
                }}
                className="w-full text-center font-sans text-[11px] uppercase tracking-[0.12em] text-[#5b6472] underline-offset-4 transition-colors hover:text-[#142037] hover:underline"
              >
                Volver al acceso
              </button>
            </form>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
