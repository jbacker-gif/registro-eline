import { notFound } from 'next/navigation'
import resultados from './resultados.json'

export const metadata = { title: 'ELINE-IA · Estrategias GPT-5 en prueba privada', robots: { index: false, follow: false } }
const nombres: Record<string,string> = { '1ro':'1.º','2do':'2.º','3ro':'3.º','4to':'4.º','5to':'5.º','6to':'6.º' }
const competencias: Record<string,string> = { C1:'Comunicativa',C2:'Pensamiento lógico, creativo y crítico; resolución de problemas; tecnológica y científica',C3:'Ética y ciudadana; desarrollo personal y espiritual; ambiental y de la salud' }

export default function EstrategiasGPT5() {
  if (process.env.VERCEL_ENV === 'production') notFound()
  return <main className="min-h-screen bg-slate-100 text-slate-900">
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
      <header className="rounded-2xl bg-slate-900 p-6 text-white sm:p-8">
        <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-emerald-300">ADSP · ELINE-IA · Prueba aislada</p>
        <a className="mb-3 inline-block text-sm text-emerald-200 underline" href="/revision/boletines">Volver a la prueba de boletines</a>
        <a className="mb-3 ml-3 inline-block text-sm text-emerald-200 underline" href="/revision/biblioteca-estrategias">Probar biblioteca pedagógica</a>
        <h1 className="text-2xl font-bold sm:text-3xl">Del análisis académico a la estrategia pedagógica</h1>
        <p className="mt-3 max-w-3xl text-slate-200">ELINE calcula fortalezas y necesidades. GPT-5 propone únicamente actividades futuras, y ELINE une ambos textos. Las observaciones describen las competencias en palabras comprensibles para padres y tutores, sin códigos C1, C2 o C3. Cada caso es ficticio y requiere revisión docente.</p>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[['18/18','Pasaron el filtro de formato'],['6','Grados de primaria'],['0','Datos personales enviados']].map(([valor,etiqueta])=><div key={etiqueta} className="rounded-xl bg-slate-800 p-4"><div className="text-2xl font-bold text-emerald-300">{valor}</div><div className="text-sm text-slate-200">{etiqueta}</div></div>)}
        </div>
      </header>
      <aside className="my-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950">
        Resultados reales obtenidos en Vercel AI Gateway el 30/12/2026 y ensamblados por el motor de ELINE. Esta página es de solo lectura: no vuelve a llamar a GPT-5, no guarda observaciones, no descuenta tokens y no utiliza Supabase. El transporte directo de la aplicación aún requiere una credencial autorizada y controles de consumo. La pertinencia curricular específica debe validarla el docente.
      </aside>
      <nav aria-label="Grados de primaria" className="sticky top-0 z-10 my-4 flex flex-wrap gap-2 rounded-xl bg-white p-3 shadow-sm">
        {Object.entries(nombres).map(([grado,nombre])=><a className="min-h-11 rounded-lg border border-emerald-700 px-4 py-2 font-semibold text-emerald-800" key={grado} href={'#'+grado}>{nombre}</a>)}
      </nav>
      {Object.entries(nombres).map(([grado,nombre])=><section className="scroll-mt-28" key={grado} id={grado}>
        <h2 className="mb-3 mt-7 text-xl font-bold">{nombre} de primaria</h2>
        <div className="grid gap-4 lg:grid-cols-3">
          {resultados.filter(r=>r.grado===grado).map(r=><article key={r.clave} className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-2"><span className="rounded-md bg-emerald-100 px-2 py-1 text-sm font-semibold text-emerald-900">{r.periodo}</span><span className="rounded-md bg-slate-100 px-2 py-1 text-sm font-semibold">{r.competencia}</span><span className="ml-auto text-xs text-slate-500">Caso {r.clave}</span></div>
            <h3 className="mt-3 text-lg font-semibold">{r.area}</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">{competencias[r.competencia]}</p>
            <div className="mt-4 rounded-lg bg-slate-100 p-3"><h4 className="text-xs font-bold uppercase text-slate-700">Motor académico ELINE</h4><p className="mt-1 text-sm leading-relaxed">{r.resumen}</p></div>
            <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3"><h4 className="text-xs font-bold uppercase text-emerald-800">Propuesta real de GPT-5</h4><p className="mt-1 text-sm leading-relaxed">{r.actividad}</p></div>
            <div className="mt-4 flex-1 border-t border-slate-200 pt-3"><h4 className="text-xs font-bold uppercase text-slate-700">Observación resultante · borrador</h4><p className="mt-2 text-sm leading-relaxed">{r.texto}</p></div>
            <p className="mt-3 text-right text-xs font-medium text-slate-600">{r.texto.length}/620 caracteres · pendiente de revisión docente</p>
          </article>)}
        </div>
      </section>)}
      <footer className="my-8 rounded-xl bg-white p-4 text-sm text-slate-700">La IA no evalúa notas, no firma ni aprueba boletines. Los resultados se conservan tal como se recibieron, incluso cuando requieren pulir redacción o ajustar una actividad al contexto del aula.</footer>
    </div>
  </main>
}
