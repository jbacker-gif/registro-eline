'use client'

import { useMemo, useState } from 'react'
import PanelBoletines from '../../dashboard/boletines/panel-boletines'
import { gradosBoletin, type GradoBoletin } from '../../../lib/modos-boletin'
import { origenEjemplo } from './ejemplo'

export default function Ejemplo() {
  const [grado, setGrado] = useState<GradoBoletin>('5to')
  const [version, setVersion] = useState(0)
  const origen = useMemo(() => origenEjemplo(grado), [grado])
  const cambiar = (nuevo: GradoBoletin) => {
    if (!window.confirm('¿Reiniciar el ejercicio? Se perderán las notas y los textos de prueba de esta sección.')) return
    origen.reiniciar?.()
    setGrado(nuevo)
    setVersion(v => v + 1)
  }
  return <PanelBoletines key={grado + version} periodoInicial="P2" origen={origen}
    herramientas={<div className="bn-demo">
      <strong>ELINE <span>Revisión</span></strong>
      <span>Datos ficticios. Al recargar se reinician las notas del ejemplo; los textos guardados se conservan en esta pestaña.</span>
      <label>Grado <select value={grado} onChange={e => cambiar(e.target.value as GradoBoletin)}>
        {gradosBoletin.map((g,i) => <option key={g} value={g}>{i+1}.º A</option>)}
      </select></label>
      <button type="button" onClick={() => cambiar(grado)}>Reiniciar ejemplo</button>
      <a href="/revision/boletines/biblioteca" style={{fontWeight:600,textDecoration:"underline"}}>Ensayo de 5.º A · 40 estudiantes</a>
      <a href="/revision/estrategias-gpt5" style={{fontWeight:600,textDecoration:"underline"}}>Ver estrategias reales de GPT-5</a>
    </div>} />
}
