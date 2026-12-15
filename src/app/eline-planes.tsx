const centroWhatsApp = 'https://wa.me/18496297248?text=' + encodeURIComponent(
  'Hola, ADSP. Me interesa conocer ELINE para un centro educativo.',
)

const pasosPiloto = [
  'Registra la asistencia diaria y corrige las marcas cuando haga falta.',
  'Digita las notas en ELINE o impórtalas desde una plantilla de Excel.',
  'Revisa, edita y aprueba las observaciones que ELINE-IA propone para el interior del boletín en cada período: P1, P2, P3 y P4.',
  'Comprueba que las notas, la asistencia y las observaciones aprobadas estén correctas en el boletín en formato MINERD antes de imprimir.',
]

const focusStyle = 'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9ce3cc]'

export default function ElinePlanes() {
  return (
    <section id="planes-eline" aria-labelledby="planes-eline-titulo" className="mx-auto mt-16 max-w-6xl scroll-mt-24 border-t border-white/15 pt-12 sm:mt-20 sm:pt-16">
      <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#9ce3cc]">Planes ELINE</p>
      <h3 id="planes-eline-titulo" className="max-w-2xl text-3xl font-semibold tracking-tight md:text-4xl">
        Notas, asistencia y boletines en un solo lugar
      </h3>
      <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/80">
        Lo que registras durante el período se aprovecha en el boletín. Así no tienes que volver a digitar las notas ni llevar la asistencia por separado.
      </p>
      <div className="mt-8 grid items-start gap-4 lg:grid-cols-5">
        <article className="rounded-3xl border border-[#9ce3cc]/60 bg-[#193743] p-6 shadow-xl shadow-black/10 sm:p-7 lg:col-span-3">
          <p className="inline-flex rounded-full bg-[#9ce3cc] px-3 py-1 text-xs font-semibold text-[#102d2a]">Piloto de Primaria</p>
          <h4 className="mt-4 text-2xl font-semibold tracking-tight">Del registro diario al boletín</h4>
          <p className="mt-2 max-w-lg text-sm leading-relaxed text-white/80">
            Prueba con una sección ficticia cómo la asistencia, las notas y las observaciones de P1 a P4 se reúnen en un mismo boletín.
          </p>
          <details className="group mt-5">
            <summary className={`flex min-h-11 w-fit cursor-pointer list-none items-center gap-3 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[#142037] transition hover:bg-[#e2f7ee] [&::-webkit-details-marker]:hidden ${focusStyle}`}>
              Conocer el piloto
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true" className="size-4 shrink-0 transition-transform group-open:rotate-180">
                <path d="m5 8 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </summary>
            <ol className="mt-5 grid gap-3 border-t border-white/15 pt-4 text-sm leading-relaxed text-white/90">
              {pasosPiloto.map((paso, indice) => (
                <li key={paso} className="flex items-start gap-3">
                  <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-[#9ce3cc]/15 text-xs font-semibold text-[#9ce3cc]">{indice + 1}</span>
                  <span>{paso}</span>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-xs leading-relaxed text-white/70">Por ahora, las inscripciones no están abiertas.</p>
          </details>
        </article>
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2 lg:grid-cols-1">
          <article className="rounded-3xl border border-white/15 bg-white/5 p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#9ce3cc]">En preparación</p>
            <h4 className="mt-2 text-xl font-semibold">Docente</h4>
            <p className="mt-2 text-sm leading-relaxed text-white/80">Para maestros que quieren llevar sus secciones, notas, asistencia y boletines desde una sola cuenta.</p>
          </article>
          <article className="rounded-3xl border border-white/15 bg-white/5 p-6">
            <h4 className="text-xl font-semibold">Centro educativo</h4>
            <p className="mt-2 text-sm leading-relaxed text-white/80">Para equipos que quieren evaluar ELINE para varios docentes.</p>
            <a href={centroWhatsApp} target="_blank" rel="noopener noreferrer" aria-label="Consultar con ADSP por WhatsApp sobre ELINE para centros educativos" className={`mt-2 inline-flex min-h-11 items-center rounded-sm text-sm font-semibold text-[#9ce3cc] underline underline-offset-4 hover:text-white ${focusStyle}`}>
              Consultar con ADSP <span aria-hidden="true" className="ml-2">↗</span>
            </a>
          </article>
        </div>
      </div>
    </section>
  )
}
