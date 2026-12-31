'use client'

import { formatoPeriodoValido } from '../../../lib/revision-boletines'
import type { ReactNode } from 'react'
import { leerAnoBoletin, obtenerGradoBoletin, esParcialImprimible, periodosTrasladoConDatos, type GradoBoletin } from '../../../lib/modos-boletin'
import { modelosAnualesMinerd } from './modelos-minerd'
import { periodos, competencias, usaOchoAreasCurriculares, usaColumnasRecuperacionPedagogica, etiquetaGrado, obtenerPeriodoAsistencia, type Periodo, type FilaBoletin, type BoletinGenerado, type ResumenAsistencia, type InformePortada, type ObservacionesAprobadas } from './modelo'
import './boletin-periodo.css'

const obtenerImagenBoletin = (grado: GradoBoletin, pagina: 1 | 2) =>
  `/boletines/informe-${grado}-pagina-${pagina}.jpg`

const celda = (valor: unknown) => {
  if (valor === null || valor === undefined || valor === '') return ''
  return String(valor)
}

const ultimosDosDigitos = (valor: number | string) => String(valor).slice(-2)

const calcularTotalesAsistencia = (asistenciaResumen: ResumenAsistencia) => {
  const asistencia = periodos.reduce((total, periodo) => total + asistenciaResumen[periodo].asistencia, 0)
  const ausencia = periodos.reduce((total, periodo) => total + asistenciaResumen[periodo].ausencia, 0)
  const excusa = periodos.reduce((total, periodo) => total + asistenciaResumen[periodo].excusa, 0)
  const tardanza = periodos.reduce((total, periodo) => total + asistenciaResumen[periodo].tardanza, 0)
  const totalReportado = asistencia + ausencia + excusa + tardanza

  return {
    asistencia,
    ausencia,
    excusa,
    tardanza,
    totalReportado,
    porcentajeAsistencia: totalReportado > 0 ? Math.round((asistencia / totalReportado) * 100) : 0,
    porcentajeAusencia: totalReportado > 0 ? Math.round((ausencia / totalReportado) * 100) : 0,
  }
}
export function EstilosImpresion() {
  return (<style jsx global>{`
  .boletin-page,
  .boletin-page * {
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }

  .official-template-page {
    position: relative;
    aspect-ratio: 2048 / 1581;
    width: 100%;
    overflow: hidden;
    background: #fff;
  }

  .template-bg {
    position: absolute;
    inset: 0;
    z-index: 0;
    display: block;
    width: 100%;
    height: 100%;
    object-fit: fill;
    image-rendering: auto;
    user-select: none;
  }

  .observaciones-impresas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    z-index: 2;
    pointer-events: none;
    font-family: Arial, Helvetica, sans-serif;
    fill: #111827;
  }

  .template-text,
  .template-grade {
    position: absolute;
    z-index: 1;
    color: #111827;
    font-family: Arial, Helvetica, sans-serif;
    line-height: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .template-text {
    font-size: clamp(7px, 1.8vw, 28px);
    font-weight: 600;
    transform: translateY(-72%);
  }

  .template-grade {
    min-width: 2.8%;
    text-align: center;
    font-size: clamp(7px, 1.5vw, 50px);
    font-weight: 700;
    transform: translate(-50%, -50%);
  }

  @media print {
    @page {
      size: letter landscape;
      margin: 0;
    }

    html,
    body {
      background: #fff !important;
      height: auto !important;
      margin: 0 !important;
      overflow: visible !important;
    }

    body {
      display: block !important;
      min-height: 0 !important;
    }

    .boletines-module {
      min-height: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
    }

    body * {
      visibility: hidden !important;
    }

    .boletin-print-root,
    .boletin-print-root * {
      visibility: visible !important;
    }

    .overflow-hidden,
    .overflow-x-hidden,
    .overflow-y-auto {
      overflow: visible !important;
    }

    aside,
    nav,
    button,
    .fixed,
    .print\\:hidden {
      display: none !important;
    }

    main,
    .boletin-print-root {
      display: block !important;
      width: auto !important;
      max-width: none !important;
      height: auto !important;
      margin: 0 !important;
      padding: 0 !important;
    }

    .boletin-page {
      display: block;
      margin: 0;
      break-inside: avoid;
      page-break-inside: avoid;
      box-shadow: none !important;
    }

    /* Separar hojas existentes, sin pedir un salto al final. */
    .boletin-page + .boletin-page {
      page-break-before: always;
      break-before: page;
    }

    /* Solo el arte oficial necesita cubrir la cara completa. */
    .boletin-page.official-template-page {
      aspect-ratio: auto;
      width: 11in;
      height: 8.5in;
      overflow: hidden !important;
    }

    .boletin-print-root.boletin-no-imprimible { display: none !important; }
  }
`}</style>)
}

export const claseVistaBoletin = (imprimible: boolean) =>
  'boletin-print-root mx-auto max-w-[1500px] space-y-6 print:max-w-none print:space-y-0' + (imprimible ? '' : ' boletin-no-imprimible')

const tieneNotasAnuales = (boletin: BoletinGenerado) =>
  !boletin.corteParcial && boletin.filasBoletin.length > 0 && boletin.filasBoletin.every(fila => fila.finalArea !== null)

const informesParaImprimir = (boletin: BoletinGenerado, cierreAnual: boolean) =>
  cierreAnual && tieneNotasAnuales(boletin) ? boletin.informesPortada
    : boletin.informesPortada.filter(informe => informe.tipo !== 'condicion_final')

export const periodosImpresosTraslado = (boletin: BoletinGenerado) => periodosTrasladoConDatos(
  obtenerPeriodoAsistencia(boletin.corteParcial || ''),
  p => boletin.filasBoletin.some(f => competencias.some(c => f.notas[c][p] !== null))
    || Object.values(boletin.asistenciaResumen[p]).some(Boolean) || Boolean(boletin.observacionesAprobadas[p]),
)

export function textosQueNoCaben(boletin: BoletinGenerado, cierreAnual: boolean) {
  if (boletin.periodoDocumento || boletin.corteParcial) {
    const incluidos = boletin.periodoDocumento ? [boletin.periodoDocumento] : periodosImpresosTraslado(boletin)
    return incluidos.flatMap(p => {
      const texto = boletin.observacionesAprobadas[p] || ''
      return !formatoPeriodoValido(texto) ? ['Observación · ' + p] : []
    })
  }
  const grado = obtenerGradoBoletin(boletin.infoSeccion?.grado)
  if (!grado) return ['No hay un modelo del grado seleccionado']
  return [
    ...prepararObservacionesImpresas(grado, boletin.observacionesAprobadas, cierreAnual).sinEspacio.map(p => 'Reverso · ' + p),
    ...prepararInformesPortada(grado, informesParaImprimir(boletin, cierreAnual), cierreAnual).sinEspacio.map(t => 'Portada · ' + t),
  ]
}

export function BoletinDePeriodo({ boletin, periodo, traslado = false }: { boletin: BoletinGenerado; periodo: Periodo; traslado?: boolean }) {
  const seccion = boletin.infoSeccion
  const estudiante = boletin.estudiante
  const grado = obtenerGradoBoletin(seccion?.grado)
  const asistencia = boletin.asistenciaResumen[periodo]
  const texto = boletin.observacionesAprobadas[periodo]
  if (!traslado && !esParcialImprimible(periodo)) return null
  const titulo = traslado ? 'Boletín parcial por traslado' : 'Informe de aprendizaje'
  const tieneAsistencia = Object.values(asistencia).some(Boolean)
  return <article className="boletin-page report-paper" aria-label={titulo + ' · ' + periodo} data-modo-boletin={traslado ? 'traslado' : 'periodo'}>
    <header className="report-paper-head">
      <div><small>{boletin.infoColegio?.nombre || 'Centro educativo no registrado'}</small><h2>{titulo}</h2></div>
      <span>{traslado ? periodo : 'Parcial de período · ' + periodo}</span>
    </header>
    <div className="report-paper-student">
      <strong>{estudiante.nombre_completo || [estudiante.nombres, estudiante.apellidos].filter(Boolean).join(' ')}</strong>
      <span>{grado ? etiquetaGrado[grado] : 'Primaria'} · Sección {seccion?.identificador} · Año {seccion?.ano_escolar}</span>
      {traslado && <span className="report-cutoff">Asistencia al <strong>{boletin.corteParcial?.split('-').reverse().join('/')}</strong> · Calificaciones disponibles por período al generar el boletín.</span>}
    </div>
    <div className="report-paper-table">
      <table>
        <thead><tr><th scope="col">Asignatura</th>{competencias.map(c => <th scope="col" key={c}>{c}</th>)}<th scope="col">Promedio</th></tr></thead>
        <tbody>{boletin.filasBoletin.map(fila => {
          const notas = competencias.map(c => fila.notas[c][periodo] === null ? null :
            fila.recuperaciones[c][periodo] ?? fila.notas[c][periodo])
          const promedio = notas.every((n): n is number => n !== null)
            ? Math.round(notas.reduce((total, nota) => total + nota, 0) / notas.length) : null
          return <tr key={fila.id}><th scope="row">{fila.nombre}</th>
            {notas.map((nota, i) => <td key={competencias[i]}>{nota ?? '—'}</td>)}<td><strong>{promedio ?? (traslado ? '' : '—')}</strong></td></tr>
        })}</tbody>
      </table>
    </div>
    <div className="report-paper-attendance" aria-label={'Asistencia de ' + periodo}>
      {traslado && !tieneAsistencia ? <span>Sin asistencia registrada en {periodo} al corte.</span> : <>
        <span>Presencias <strong>{asistencia.asistencia}</strong></span>
        <span>Ausencias <strong>{asistencia.ausencia}</strong></span>
        <span>Tardanzas <strong>{asistencia.tardanza}</strong></span>
      </>}
    </div>
    {(!traslado || texto) && <section className="report-paper-note">
      <h3>Observación · {periodo}</h3>
      <p>{texto || 'Sin observación aprobada.'}</p>
    </section>}
    <div className="report-paper-signatures" role="group" aria-label="Espacios para firmas">
      <span>Firma del docente</span>
      <span>Firma del director del centro</span>
      <span>Firma del padre, madre o tutor</span>
    </div>
    <footer><span>Docente · {boletin.infoPerfil?.nombre_completo || boletin.infoPerfil?.full_name || 'Sin registrar'}</span>
      <span>{traslado ? 'No acredita resultados finales.' : 'No incluye el cierre anual.'}</span></footer>
  </article>
}

export async function verificarImagenesAnuales(codigo?: string | null, ano?: string | null) {
  const grado = obtenerGradoBoletin(codigo)
  if (!grado) throw new Error('No hay un modelo MINERD para el grado seleccionado.')
  if (leerAnoBoletin(ano)?.texto !== '2026-2027') {
    throw new Error('No hay un modelo MINERD verificado para el año ' + (ano || 'seleccionado') + '.')
  }
  await Promise.all(([1, 2] as const).map(pagina => new Promise<void>((resolver, rechazar) => {
    const imagen = new window.Image()
    imagen.onload = () => resolver()
    imagen.onerror = () => rechazar(new Error('No se pudo cargar la cara ' + pagina + ' del modelo MINERD de ' + grado + '.'))
    imagen.src = modelosAnualesMinerd[grado].imagenes[pagina - 1]
  })))
}

export function BoletinDocumento({ boletin, cierreAnual = false }: { boletin: BoletinGenerado; cierreAnual?: boolean }) {
  const gradoActual = obtenerGradoBoletin(boletin.infoSeccion?.grado)
  if (!gradoActual) return null
  const anoEscolar = leerAnoBoletin(boletin.infoSeccion?.ano_escolar)
  if (!anoEscolar) return null
  const modelo = cierreAnual ? modelosAnualesMinerd[gradoActual] : null
  const layoutCalificaciones = modelo?.calificaciones ?? obtenerLayoutCalificaciones(gradoActual)
  const layoutAsistencia = modelo?.asistencia ?? obtenerLayoutAsistencia(gradoActual)
  const layoutPortada = modelo?.portada ?? obtenerLayoutPortada(gradoActual)
  const observacionX = modelo?.observacionX ?? 126
  const totalesAsistencia = calcularTotalesAsistencia(boletin.asistenciaResumen)
  const corte = boletin.corteParcial
  const observaciones = prepararObservacionesImpresas(gradoActual, boletin.observacionesAprobadas, cierreAnual)
  const mostrarFinales = cierreAnual && tieneNotasAnuales(boletin)
  const portada = prepararInformesPortada(gradoActual, informesParaImprimir(boletin, cierreAnual), cierreAnual)

  return (
    <>
      <section data-modo-boletin={cierreAnual ? "anual" : "traslado"} className="boletin-page official-template-page official-cover-page bg-white shadow-sm print:shadow-none">
        <TemplateImage src={modelo?.imagenes[0] ?? obtenerImagenBoletin(gradoActual, 1)} alt={`Formato oficial boletin ${gradoActual} pagina 1`} />
        {corte && <div style={{position:'absolute',left:'3%',top:'1%',zIndex:3,fontSize:'clamp(7px,1.2vw,17px)',fontWeight:700,background:'#fff',color:'#172554',padding:'0 3px'}}>
          Boletín parcial por traslado · Corte: {corte.split('-').reverse().join('/')}
        </div>}
        <TemplateText {...layoutPortada.anoInicio}>{ultimosDosDigitos(anoEscolar.inicio)}</TemplateText>
        <TemplateText {...layoutPortada.anoFin}>{ultimosDosDigitos(anoEscolar.fin)}</TemplateText>
        <TemplateText {...layoutPortada.seccion}>{boletin.infoSeccion?.identificador}</TemplateText>
        <TemplateText {...layoutPortada.numeroOrden}>{boletin.estudiante.numero_orden}</TemplateText>
        <TemplateText {...layoutPortada.nombres}>{boletin.estudiante.nombres}</TemplateText>
        <TemplateText {...layoutPortada.apellidos}>{boletin.estudiante.apellidos}</TemplateText>
        <TemplateText {...layoutPortada.sigerd}>{boletin.estudiante.sigerd_id}</TemplateText>
        <TemplateText {...layoutPortada.docente}>{boletin.infoPerfil?.nombre_completo || boletin.infoPerfil?.full_name}</TemplateText>
        <TemplateText {...layoutPortada.centro}>{boletin.infoColegio?.nombre}</TemplateText>
        <TemplateText {...layoutPortada.codigoCentro}>{boletin.infoColegio?.codigo_centro}</TemplateText>
        <TemplateText {...layoutPortada.tanda}>{boletin.infoSeccion?.tanda || boletin.infoColegio?.tanda}</TemplateText>
        <TemplateText {...layoutPortada.telefono}>{boletin.infoColegio?.telefono_centro}</TemplateText>
        <TemplateText {...layoutPortada.distrito}>{boletin.infoColegio?.distrito_educativo}</TemplateText>
        <TemplateText {...layoutPortada.regional}>{boletin.infoColegio?.regional_educacion}</TemplateText>
        <TemplateText {...layoutPortada.provincia}>{boletin.infoColegio?.provincia}</TemplateText>
        <TemplateText {...layoutPortada.municipio}>{boletin.infoColegio?.municipio}</TemplateText>
        <svg className="observaciones-impresas" viewBox="0 0 1408 1086" aria-label="Informes aprobados de portada">
          {portada.marca && <path d={portada.marca} fill="none" stroke="#111827" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"/>}
          {portada.bloques.map(b=><text key={b.titulo} x={b.x} y={b.y} fontSize={b.tamano}>
            {b.lineas.map((linea,i)=><tspan key={i} x={b.x} dy={i===0?0:b.paso}>{linea}</tspan>)}
          </text>)}
        </svg>
      </section>

      <section className="boletin-page official-template-page official-grades-page bg-white shadow-sm print:shadow-none">
        <TemplateImage src={modelo?.imagenes[1] ?? obtenerImagenBoletin(gradoActual, 2)} alt={`Formato oficial boletin ${gradoActual} pagina 2`} />
        {boletin.filasBoletin.map((fila, rowIndex) => (
          <TemplateGradeRow key={fila.id} fila={mostrarFinales ? fila : {...fila, finales: { C1: null, C2: null, C3: null }, finalArea: null}} rowIndex={rowIndex} layout={layoutCalificaciones} />
        ))}
        {periodos.map((periodo, index) => (
          <div key={periodo}>
            <TemplateGrade left={layoutAsistencia.columnLefts.asistencia} top={layoutAsistencia.rowTops[index]}>{corte && !Object.values(boletin.asistenciaResumen[periodo]).some(Boolean) ? null : boletin.asistenciaResumen[periodo].asistencia}</TemplateGrade>
            <TemplateGrade left={layoutAsistencia.columnLefts.ausencia} top={layoutAsistencia.rowTops[index]}>{corte && !Object.values(boletin.asistenciaResumen[periodo]).some(Boolean) ? null : boletin.asistenciaResumen[periodo].ausencia}</TemplateGrade>
          </div>
        ))}
        <TemplateGrade left={layoutAsistencia.columnLefts.porcentajeAsistencia} top={layoutAsistencia.totalTop}>{!corte && totalesAsistencia.totalReportado ? `${totalesAsistencia.porcentajeAsistencia}%` : ''}</TemplateGrade>
        <TemplateGrade left={layoutAsistencia.columnLefts.porcentajeAusencia} top={layoutAsistencia.totalTop}>{!corte && totalesAsistencia.totalReportado ? `${totalesAsistencia.porcentajeAusencia}%` : ''}</TemplateGrade>
        <svg className="observaciones-impresas" viewBox="0 0 1408 1086" aria-label="Observaciones aprobadas por período">
          {observaciones.celdas.map(celda => (
            <text key={celda.periodo} x={observacionX} y={celda.y} fontSize={celda.tamano}>
              {celda.lineas.map((linea, index) => <tspan key={index} x={observacionX} dy={index === 0 ? 0 : celda.tamano * 1.12}>{linea}</tspan>)}
            </text>
          ))}
        </svg>
      </section>
    </>
  )
}

// Portada: coordenadas en el mismo sistema 1408 × 1086 que la plantilla oficial.
type CajaPortada = {x:number; ancho:number; primeraLinea:number; paso:number; filas:number}
type BloquePortada = {titulo:string;x:number;y:number;tamano:number;paso:number;lineas:string[]}
// Coordenadas de las líneas de "Información sobre el nivel de avance" en las portadas 1.º y 2.º.
const cajasAvance: Partial<Record<GradoBoletin,CajaPortada>> = {
  '1ro': {x:65,ancho:604,primeraLinea:414,paso:31.3,filas:17},
  '2do': {x:69,ancho:594,primeraLinea:391,paso:26.6,filas:20},
}
const cajasPortada: Partial<Record<GradoBoletin,{general:CajaPortada;final:CajaPortada;marcaY:number;marcaX:number[]}>> = {
  '3ro': {general:{x:63,ancho:590,primeraLinea:617,paso:26.5,filas:12},final:{x:63,ancho:590,primeraLinea:499,paso:29,filas:2},marcaY:389,marcaX:[89,284,481]},
  '4to': {general:{x:69,ancho:592,primeraLinea:619,paso:26.5,filas:12},final:{x:69,ancho:592,primeraLinea:500,paso:29,filas:2},marcaY:390,marcaX:[95,291,488]},
  '5to': {general:{x:72,ancho:592,primeraLinea:640,paso:26.5,filas:12},final:{x:72,ancho:592,primeraLinea:521,paso:28,filas:2},marcaY:410,marcaX:[98,294,491]},
  '6to': {general:{x:73,ancho:592,primeraLinea:620,paso:26.5,filas:12},final:{x:73,ancho:592,primeraLinea:502,paso:28,filas:2},marcaY:392,marcaX:[99,295,492]},
}
export function prepararInformesPortada(grado:GradoBoletin,informes:InformePortada[],anual=false){
  const bloques:BloquePortada[]=[]
  const sinEspacio:string[]=[]
  let marca:string|null=null
  const caja=anual ? modelosAnualesMinerd[grado].cajasPortada : cajasPortada[grado]
  const cajaAvance=anual ? modelosAnualesMinerd[grado].cajaAvance : cajasAvance[grado]
  if(!caja&&!cajaAvance)return {bloques,sinEspacio,marca}
  const general=informes.filter(i=>i.tipo==='observacion_general'&&(!anual||i.periodo==='P4')).sort((a,b)=>periodos.indexOf(b.periodo)-periodos.indexOf(a.periodo))[0]
  const final=informes.find(i=>i.tipo==='condicion_final'&&i.periodo==='P4'&&['Promovido','Aplazado','Repitente'].includes(i.situacion||''))
  const ctx=typeof document==='undefined'?null:document.createElement('canvas').getContext('2d')
  const colocar=(titulo:string,texto:string,z:CajaPortada)=>{
    for(const tamano of [17,16,15,14,13]){
      if(!ctx)break
      ctx.font=tamano+'px Arial'
      const lineas:string[]=[]
      let linea='',valido=true
      for(const palabra of texto.trim().split(/\s+/)){
        if(ctx.measureText(palabra).width>z.ancho){valido=false;break}
        const siguiente=linea?linea+' '+palabra:palabra
        if(ctx.measureText(siguiente).width>z.ancho){lineas.push(linea);linea=palabra}else linea=siguiente
      }
      if(linea)lineas.push(linea)
      if(valido&&lineas.length<=z.filas){bloques.push({titulo,x:z.x,y:z.primeraLinea,tamano,paso:z.paso,lineas});return}
    }
    sinEspacio.push(titulo)
  }
  if(cajaAvance){
    const avance=informes.filter(i=>i.tipo==='informe_avance'&&(!anual||i.periodo==='P4')).sort((a,b)=>periodos.indexOf(b.periodo)-periodos.indexOf(a.periodo))[0]
    if(avance)colocar('Información sobre el nivel de avance · '+avance.periodo,avance.observacion_final,cajaAvance)
  }
  if(caja&&general)colocar('Avance acumulado',general.observacion_final,caja.general)
  if(caja&&final){
    colocar('Condición final',final.observacion_final,caja.final)
    const indice=['Promovido','Aplazado','Repitente'].indexOf(final.situacion||'')
    if(indice>=0){const x=caja.marcaX[indice],y=caja.marcaY;marca='M '+(x-5)+' '+y+' l 5 5 l 9 -11'}
  }
  return {bloques,sinEspacio,marca}
}

// Coordenadas de las celdas de observaciones de las plantillas oficiales (página 2).
// Primer grado: límites medidos en la captura de la plantilla de ELINE; validar en Preview.
const filasObservaciones: Record<GradoBoletin, number[]> = {
  '1ro': [545, 601, 658, 715, 772],
  '2do': [538, 609, 681, 752, 824],
  '3ro': [543, 613, 683, 753, 824],
  '4to': [591, 649, 707, 766, 824],
  '5to': [582, 642, 702, 762, 823],
  '6to': [587, 645, 703, 761, 819],
}
export function prepararObservacionesImpresas(grado: GradoBoletin, aprobadas: ObservacionesAprobadas, anual=false) {
  const celdas: { periodo: Periodo; y: number; tamano: number; lineas: string[] }[] = []
  const sinEspacio: Periodo[] = []
  const bordes = anual ? modelosAnualesMinerd[grado].observaciones : filasObservaciones[grado]
  const ancho = anual ? modelosAnualesMinerd[grado].observacionAncho : 1228
  const ctx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null
  for (const [i, periodo] of periodos.entries()) {
    const texto = aprobadas[periodo]
    if (!texto) continue
    if (!bordes || !ctx) { sinEspacio.push(periodo); continue }
    let ajuste: { periodo: Periodo; y: number; tamano: number; lineas: string[] } | null = null
    for (const tamano of [17, 16, 15, 14]) {
      ctx.font = `${tamano}px Arial`
      const lineas: string[] = []
      let linea = ''
      let cabe = true
      for (const palabra of texto.trim().split(/\s+/)) {
        if (ctx.measureText(palabra).width > ancho) { cabe = false; break }
        const siguiente = linea ? linea + ' ' + palabra : palabra
        if (ctx.measureText(siguiente).width > ancho) { lineas.push(linea); linea = palabra }
        else linea = siguiente
      }
      if (linea) lineas.push(linea)
      if (grado === '1ro') {
        // Centrar el bloque por sus métricas reales, manteniendo margen de las líneas divisorias.
        const medidas = lineas.map(linea => ctx.measureText(linea))
        const ascenso = Math.max(tamano * 0.8, ...medidas.map(m => m.actualBoundingBoxAscent || 0))
        const descenso = Math.max(tamano * 0.22, ...medidas.map(m => m.actualBoundingBoxDescent || 0))
        const altoTexto = ascenso + descenso + Math.max(0, lineas.length - 1) * tamano * 1.12
        const altoFila = bordes[i + 1] - bordes[i]
        if (cabe && lineas.length > 0 && altoTexto <= altoFila - 8) {
          ajuste = { periodo, y: bordes[i] + (altoFila - altoTexto) / 2 + ascenso, tamano, lineas }
          break
        }
      } else if (cabe && lineas.length * tamano * 1.12 <= bordes[i + 1] - bordes[i] - 9) {
        ajuste = { periodo, y: bordes[i] + tamano + 3, tamano, lineas }
        break
      }
    }
    if (ajuste) celdas.push(ajuste)
    else sinEspacio.push(periodo)
  }
  return { celdas, sinEspacio }
}

type GradeLayout = {
  rowTops: number[]
  columnLefts: number[]
  incluyeRecuperacionPedagogica: boolean
}

type AttendanceLayout = {
  rowTops: number[]
  totalTop: number
  columnLefts: {
    asistencia: number
    ausencia: number
    porcentajeAsistencia: number
    porcentajeAusencia: number
  }
}

type TemplatePosition = {
  left: number
  top: number
  width: number
}

type CoverLayout = {
  anoInicio: TemplatePosition
  anoFin: TemplatePosition
  seccion: TemplatePosition
  numeroOrden: TemplatePosition
  nombres: TemplatePosition
  apellidos: TemplatePosition
  sigerd: TemplatePosition
  docente: TemplatePosition
  centro: TemplatePosition
  codigoCentro: TemplatePosition
  tanda: TemplatePosition
  telefono: TemplatePosition
  distrito: TemplatePosition
  regional: TemplatePosition
  provincia: TemplatePosition
  municipio: TemplatePosition
}

const coverLayoutBasico: CoverLayout = {
  anoInicio: { left: 72.2, top: 50.25, width: 12 },
  anoFin: { left: 81.4, top: 50.25, width: 12 },
  seccion: { left: 59.8, top: 54.65, width: 17 },
  numeroOrden: { left: 84.5, top: 54.65, width: 14 },
  nombres: { left: 61.6, top: 57.6, width: 35 },
  apellidos: { left: 61.6, top: 61.3, width: 35 },
  sigerd: { left: 78.6, top: 64.95, width: 18 },
  docente: { left: 59.5, top: 68.05, width: 37 },
  centro: { left: 65.2, top: 71.8, width: 31 },
  codigoCentro: { left: 65.2, top: 75.15, width: 31 },
  tanda: { left: 58.4, top: 78.45, width: 38 },
  telefono: { left: 66.8, top: 82, width: 29 },
  distrito: { left: 67.1, top: 85.4, width: 29 },
  regional: { left: 69.4, top: 89.15, width: 27 },
  provincia: { left: 61, top: 92.35, width: 34 },
  municipio: { left: 61.5, top: 95.76, width: 35 },
}

const coverLayoutSegundo: CoverLayout = {
  anoInicio: { left: 73.00, top: 51.50, width: 6.4 },
  anoFin: { left: 82.0, top: 51.50, width: 6.4 },
  seccion: { left: 60.70, top: 55.50, width: 12.5 },
  numeroOrden: { left: 85.2, top: 55.50, width: 12.5 },
  nombres: { left: 62.5, top: 58.80, width: 35.2 },
  apellidos: { left: 62.6, top: 62.00, width: 35.2 },
  sigerd: { left: 79.9, top: 65.42, width: 18 },
  docente: { left: 60.8, top: 68.56, width: 37 },
  centro: { left: 66.3, top: 71.80, width: 31.5 },
  codigoCentro: { left: 67, top: 75.10, width: 30.8 },
  tanda: { left: 59.35, top: 78.38, width: 38.5 },
  telefono: { left: 67.8, top: 81.68, width: 30 },
  distrito: { left: 67, top: 85.00, width: 30.8 },
  regional: { left: 70.1, top: 88.21, width: 27.7 },
  provincia: { left: 61.6, top: 91.44, width: 36.2 },
  municipio: { left: 61.7, top: 94.64, width: 36.1 },
}

const coverLayoutTercero: CoverLayout = {
  anoInicio: { left: 72.95, top: 50.00, width: 6.4 },
  anoFin: { left: 81.85, top: 50.00, width: 6.4 },
  seccion: { left: 59.7, top: 54.29, width: 12.5 },
  numeroOrden: { left: 85.1, top: 54.29, width: 12.5 },
  nombres: { left: 62.4, top: 57.57, width: 35.2 },
  apellidos: { left: 62.55, top: 60.70, width: 35.2 },
  sigerd: { left: 79.8, top: 64.00, width: 18 },
  docente: { left: 60.7, top: 67.20, width: 37 },
  centro: { left: 66.2, top: 70.48, width: 31.5 },
  codigoCentro: { left: 66.9, top: 73.77, width: 30.8 },
  tanda: { left: 59.2, top: 77.00, width: 38.5 },
  telefono: { left: 67.7, top: 80.27, width: 30 },
  distrito: { left: 66.9, top: 83.5, width: 30.8 },
  regional: { left: 70, top: 86.78, width: 27.7 },
  provincia: { left: 61.5, top: 90.06, width: 36.2 },
  municipio: { left: 61.6, top: 93.29, width: 36.1 },
}

const coverLayoutCuarto: CoverLayout = {
  anoInicio: { left: 72.95, top: 50.20, width: 6.4 },
  anoFin: { left: 81.85, top: 50.20, width: 6.4 },
  seccion: { left: 59.7, top: 54.53, width: 12.5 },
  numeroOrden: { left: 85.1, top: 54.53, width: 12.5 },
  nombres: { left: 62.4, top: 57.56, width: 35.2 },
  apellidos: { left: 62.55, top: 60.86, width: 35.2 },
  sigerd: { left: 79.8, top: 64.10, width: 18 },
  docente: { left: 60.7, top: 67.39, width: 37 },
  centro: { left: 66.2, top: 70.63, width: 31.5 },
  codigoCentro: { left: 66.9, top: 73.93, width: 30.8 },
  tanda: { left: 59.2, top: 77.22, width: 38.5 },
  telefono: { left: 67.7, top: 80.46, width: 30 },
  distrito: { left: 66.9, top: 83.76, width: 30.8 },
  regional: { left: 70, top: 86.90, width: 27.7 },
  provincia: { left: 61.5, top: 90.29, width: 36.2 },
  municipio: { left: 61.6, top: 93.68, width: 36.1 },
}

const coverLayoutQuinto: CoverLayout = {
  anoInicio: { left: 72.95, top: 50.09, width: 6.4 },
  anoFin: { left: 81.85, top: 50.09, width: 6.4 },
  seccion: { left: 59.7, top: 54.33, width: 12.5 },
  numeroOrden: { left: 85.1, top: 54.33, width: 12.5 },
  nombres: { left: 62.4, top: 57.62, width: 35.2 },
  apellidos: { left: 62.55, top: 60.92, width: 35.2 },
  sigerd: { left: 79.8, top: 64.16, width: 18 },
  docente: { left: 60.7, top: 67.45, width: 37 },
  centro: { left: 66.2, top: 70.69, width: 31.5 },
  codigoCentro: { left: 66.9, top: 73.98, width: 30.8 },
  tanda: { left: 59.2, top: 77.42, width: 38.5 },
  telefono: { left: 67.7, top: 80.52, width: 30 },
  distrito: { left: 66.9, top: 83.81, width: 30.8 },
  regional: { left: 70, top: 87.05, width: 27.7 },
  provincia: { left: 61.5, top: 90.35, width: 36.2 },
  municipio: { left: 61.6, top: 93.58, width: 36.1 },
}

const coverLayoutSexto: CoverLayout = {
  anoInicio: { left: 72.95, top: 50.24, width: 6.4 },
  anoFin: { left: 81.85, top: 50.24, width: 6.4 },
  seccion: { left: 59.7, top: 54.48, width: 12.5 },
  numeroOrden: { left: 85.1, top: 54.48, width: 12.5 },
  nombres: { left: 62.4, top: 57.77, width: 35.2 },
  apellidos: { left: 62.55, top: 61.01, width: 35.2 },
  sigerd: { left: 79.8, top: 64.31, width: 18 },
  docente: { left: 60.7, top: 67.61, width: 37 },
  centro: { left: 66.2, top: 70.85, width: 31.5 },
  codigoCentro: { left: 66.9, top: 74.15, width: 30.8 },
  tanda: { left: 59.2, top: 77.39, width: 38.5 },
  telefono: { left: 67.7, top: 80.68, width: 30 },
  distrito: { left: 66.9, top: 83.92, width: 30.8 },
  regional: { left: 70, top: 87.22, width: 27.7 },
  provincia: { left: 61.5, top: 90.52, width: 36.2 },
  municipio: { left: 61.6, top: 93.76, width: 36.1 },
}

const obtenerLayoutPortada = (grado: GradoBoletin) =>
  grado === '2do'
    ? coverLayoutSegundo
    : grado === '3ro'
      ? coverLayoutTercero
      : grado === '4to'
        ? coverLayoutCuarto
        : grado === '5to'
          ? coverLayoutQuinto
          : grado === '6to'
            ? coverLayoutSexto
            : coverLayoutBasico

const gradeRowTopsBasico = [18.37, 22.93, 27.62, 32.37, 36.97, 41.62, 46.32]
const gradeColumnLeftsBasico = [
  23.54, 28.35, 33.16, 37.97,
  42.78, 47.6, 52.4, 57.22,
  62.03, 66.84, 71.65, 76.46,
  80.85, 84.81, 88.76, 92.71,
]

const gradeRowTopsConRecuperacion = [18.88, 23.27, 27.67, 32.07, 36.46, 40.86, 45.25]
const gradeColumnLeftsConRecuperacion = [
  21.07, 23.58, 26.09, 28.61, 31.13, 33.66, 36.16, 38.67,
  41.2, 43.71, 46.23, 48.75, 51.26, 53.78, 56.29, 58.8,
  61.33, 63.84, 66.35, 68.88, 71.39, 73.91, 76.42, 78.94,
  81.67, 84.6, 87.55, 90.5,
]
const gradeLayoutBasico: GradeLayout = {
  rowTops: gradeRowTopsBasico,
  columnLefts: gradeColumnLeftsBasico,
  incluyeRecuperacionPedagogica: false,
}
const gradeLayoutSegundo: GradeLayout = {
  rowTops: [18.83, 23.24, 27.65, 32.06, 36.47, 40.89, 45.3],
  columnLefts: [
    25.67, 30.09, 34.52, 38.94,
    43.34, 47.75, 52.17, 56.59,
    61, 65.42, 69.84, 74.24,
    78.57, 82.84, 87.11, 91.36,
  ],
  incluyeRecuperacionPedagogica: false,
}
const gradeLayoutConRecuperacion: GradeLayout = {
  rowTops: gradeRowTopsConRecuperacion,
  columnLefts: gradeColumnLeftsConRecuperacion,
  incluyeRecuperacionPedagogica: true,
}
const gradeLayoutSegundoCiclo: GradeLayout = {
  rowTops: [18.8, 23.22, 27.63, 32.05, 36.47, 40.89, 45.32, 49.7],
  columnLefts: gradeColumnLeftsConRecuperacion,
  incluyeRecuperacionPedagogica: true,
}
const obtenerLayoutCalificaciones = (grado: GradoBoletin) => {
  if (grado === '2do') return gradeLayoutSegundo
  if (usaOchoAreasCurriculares(grado)) return gradeLayoutSegundoCiclo
  if (usaColumnasRecuperacionPedagogica(grado)) return gradeLayoutConRecuperacion
  return gradeLayoutBasico
}
const attendanceLayoutBasico: AttendanceLayout = {
  rowTops: [82.27, 86.1, 90, 93.97],
  totalTop: 88.17,
  columnLefts: {
    asistencia: 10.77,
    ausencia: 17.16,
    porcentajeAsistencia: 23.62,
    porcentajeAusencia: 30.08,
  },
}
const attendanceLayoutSegundo: AttendanceLayout = {
  rowTops: [85.77, 88.93, 92.09, 95.27],
  totalTop: 90.52,
  columnLefts: {
    asistencia: 11.75,
    ausencia: 18.02,
    porcentajeAsistencia: 24.29,
    porcentajeAusencia: 30.56,
  },
}
const attendanceLayoutTercero: AttendanceLayout = {
  rowTops: [85.61, 88.78, 91.93, 95.08],
  totalTop: 90.36,
  columnLefts: {
    asistencia: 11.78,
    ausencia: 18.04,
    porcentajeAsistencia: 24.3,
    porcentajeAusencia: 30.56,
  },
}
const attendanceLayoutCuarto: AttendanceLayout = {
  rowTops: [85.78, 88.96, 92.13, 95.28],
  totalTop: 90.55,
  columnLefts: {
    asistencia: 11.78,
    ausencia: 18.04,
    porcentajeAsistencia: 24.3,
    porcentajeAusencia: 30.56,
  },
}
const attendanceLayoutQuinto: AttendanceLayout = {
  rowTops: [85.84, 89.01, 92.17, 95.34],
  totalTop: 90.58,
  columnLefts: {
    asistencia: 11.76,
    ausencia: 18.01,
    porcentajeAsistencia: 24.28,
    porcentajeAusencia: 30.54,
  },
}
const attendanceLayoutSexto: AttendanceLayout = {
  rowTops: [85.95, 89.13, 92.31, 95.49],
  totalTop: 90.72,
  columnLefts: {
    asistencia: 11.78,
    ausencia: 18.03,
    porcentajeAsistencia: 24.28,
    porcentajeAusencia: 30.54,
  },
}
const obtenerLayoutAsistencia = (grado: GradoBoletin) =>
  grado === '2do'
    ? attendanceLayoutSegundo
    : grado === '3ro'
      ? attendanceLayoutTercero
      : grado === '4to'
        ? attendanceLayoutCuarto
        : grado === '5to'
          ? attendanceLayoutQuinto
          : grado === '6to'
            ? attendanceLayoutSexto
            : attendanceLayoutBasico

function TemplateImage({ src, alt }: { src: string; alt: string }) {
  // La impresión necesita la cara oficial completa, precargada a su resolución original.
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="template-bg" src={src} alt={alt} draggable={false} />
}

function TemplateText({
  children,
  left,
  top,
  width,
}: {
  children: ReactNode
  left: number
  top: number
  width: number
}) {
  return (
    <span className="template-text" style={{ left: `${left}%`, top: `${top}%`, width: `${width}%` }}>
      {celda(children)}
    </span>
  )
}

function TemplateGrade({
  children,
  left,
  top,
}: {
  children: ReactNode
  left: number
  top: number
}) {
  return (
    <span className="template-grade" style={{ left: `${left}%`, top: `${top}%` }}>
      {celda(children)}
    </span>
  )
}

function TemplateGradeRow({
  fila,
  rowIndex,
  layout,
}: {
  fila: FilaBoletin
  rowIndex: number
  layout: GradeLayout
}) {
  const valoresPeriodo = layout.incluyeRecuperacionPedagogica
    ? competencias.flatMap(competencia =>
        periodos.flatMap(periodo => [
          fila.notas[competencia][periodo],
          fila.recuperaciones[competencia][periodo],
        ])
      )
    : competencias.flatMap(competencia => periodos.map(periodo => fila.notas[competencia][periodo]))

  const valores = [
    ...valoresPeriodo,
    ...competencias.map(competencia => fila.finales[competencia]),
    fila.finalArea,
  ]

  return (
    <>
      {valores.map((valor, columnIndex) => (
        <TemplateGrade
          key={`${fila.id}-${columnIndex}`}
          left={layout.columnLefts[columnIndex]}
          top={layout.rowTops[rowIndex]}
        >
          {valor}
        </TemplateGrade>
      ))}
    </>
  )
}
