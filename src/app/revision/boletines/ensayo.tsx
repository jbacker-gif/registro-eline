'use client'
import { useMemo } from 'react'
import PanelBoletines from '../../dashboard/boletines/panel-boletines'
import { origenEjemplo } from './ejemplo'

export default function Ensayo(){
  const origen=useMemo(() => origenEjemplo(),[])
  return <PanelBoletines origen={origen} periodoInicial="P2" ensayoIA herramientas={
    <div className="bn-demo">
      <a href="/revision/eline-ia" className="bn-link">← Asistente IA · Preferencias y tokens</a>
      <strong>Ensayo · 45 estudiantes ficticios</strong>
      <span>Borradores en este navegador. No introduzcas datos reales.</span>
    </div>
  } />
}
