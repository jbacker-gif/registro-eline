import { notFound } from 'next/navigation'
import { FichaConsulta } from '../../dashboard/ficha-consulta'

export const metadata = {title: 'ELINE · Revisión del modo de consulta', robots: {index: false, follow: false}}

// Ejemplo estático. No se importa el cliente de datos ni se abre una sesión.
export default function RevisionGuardado() {
  if (process.env.VERCEL_ENV !== 'preview' && process.env.VERCEL_ENV !== undefined) notFound()
  const base = {estudiante_id: 'ejemplo', actualizado_en: null}
  return <main className="mx-auto w-full max-w-3xl space-y-5 p-4 text-slate-900 sm:p-8 print:hidden">
    <header className="rounded-2xl bg-teal-950 p-5 text-white">
      <p className="text-sm font-semibold text-teal-200">ELINE · Primaria · Ejemplo con datos ficticios</p>
      <h1 className="my-2 text-2xl font-semibold">Solo consulta</h1>
      <p>Así se verá el boletín si el guardado se pone en pausa. Puedes consultar los datos, pero no editarlos ni imprimirlos.</p>
    </header>
    <div className="flex flex-wrap justify-between gap-2 font-semibold">
      <span>5.º A · Estudiante de ejemplo</span><span>2026-2027</span>
    </div>
    <aside className="rounded-xl border border-amber-400 bg-amber-50 p-4">
      <h2 className="font-bold">P3 · Texto sin confirmar</h2>
      <p>Solo está en esta pestaña. Cópialo antes de recargar y compáralo con la versión guardada.</p>
      <p className="mt-2">Organiza sus ideas y las ilustra con ejemplos de su comunidad.</p>
    </aside>
    <FichaConsulta datos={{
      periodos: [
        {...base, periodo:'P1', estado:'aprobada', observacion_final:'Lee textos breves y explica sus ideas con ejemplos.'},
        {...base, periodo:'P2', estado:'aprobada', observacion_final:'Comunica con claridad los pasos de una suma.'},
        {...base, periodo:'P3', estado:'revisada', observacion_final:'Organiza sus ideas antes de escribir.'},
        {...base, periodo:'P4', estado:'aprobada', observacion_final:'Distingue los datos y justifica su respuesta.'},
      ],
      portadas: [{...base, id:'portada', tipo:'observacion_general', situacion:null, periodo:'P4', estado:'aprobada',
        observacion_final:'Explica sus procedimientos con claridad. Se recomienda practicar con ejemplos cotidianos.'}],
      nombres: new Map([['mat','Matemática']]),
      notas: [0,91,96].map((nota,i)=>({id:i,periodo:'P2',asignatura_id:'mat',competencia:'C'+(i+1),nota})),
      asistencia: [{fecha:'2026-12-14',estado:'E'}],
    }}/>
  </main>
}
