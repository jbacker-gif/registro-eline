'use client'

import { useMemo } from 'react'
import { useSearchParams } from 'next/navigation'
import PanelBoletines from './panel-boletines'
import { origenDocente } from './origen-docente'

export default function BoletinesConContexto({ revision }: { revision: boolean }) {
  const params = useSearchParams()
  const seccion = params.get('seccion_id') || ''
  const origen = useMemo(() => origenDocente(seccion), [seccion])
  return <PanelBoletines key={seccion} origen={origen} revisarAlEntrar={params.get('revisar') === '1'}
    herramientas={revision && <div className="bn-demo"><strong>ELINE <span>Revisión</span></strong>
      <span>Estás usando los datos de tu cuenta. Los cambios se guardan en tu registro.</span>
      <a className="bn-link" href="/revision/boletines">Probar con datos ficticios</a>
    </div>} periodoInicial={params.get('periodo')} anual={params.get('modo') === 'anual'} recuperar={params.get('volver') === 'notas'} />
}
