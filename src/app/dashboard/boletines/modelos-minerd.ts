// Modelos publicados por la Dirección de Educación Primaria, cotejo 22-12-2026.
// Imágenes derivadas sin recorte de los PDF oficiales (792 × 612 puntos).
// Posiciones de texto y tabla en porcentaje; cajas SVG en 1408 × 1086.
export type GradoModeloMinerd = '1ro' | '2do' | '3ro' | '4to' | '5to' | '6to'
type Posicion = { left: number; top: number; width: number }
type Caja = { x: number; ancho: number; primeraLinea: number; paso: number; filas: number }
type CampoPortada = 'anoInicio' | 'anoFin' | 'seccion' | 'numeroOrden' | 'nombres' | 'apellidos' | 'sigerd' | 'docente' | 'centro' | 'codigoCentro' | 'tanda' | 'telefono' | 'distrito' | 'regional' | 'provincia' | 'municipio'
type Modelo = {
  imagenes: [string, string]
  fuente: string
  sha256: string
  portada: Record<CampoPortada, Posicion>
  calificaciones: { rowTops: number[]; columnLefts: number[]; incluyeRecuperacionPedagogica: boolean }
  asistencia: { rowTops: number[]; totalTop: number; columnLefts: { asistencia:number; ausencia:number; porcentajeAsistencia:number; porcentajeAusencia:number } }
  observaciones: number[]
  observacionX: number
  observacionAncho: number
  cajaAvance?: Caja
  cajasPortada?: { general: Caja; final: Caja; marcaY: number; marcaX: number[] }
}
export const modelosAnualesMinerd: Record<GradoModeloMinerd, Modelo> = {
  '1ro': {
    imagenes: ["/boletines/minerd-2026/1ro-1.webp","/boletines/minerd-2026/1ro-2.webp"],
    fuente: "https://www.ministeriodeeducacion.gob.do/docs/direccion-de-educacion-primaria/5VI1-informe-de-aprendizaje-1opdf.pdf",
    sha256: "a3a861db8b75d6085091c9a5a295601147c555e047f9752f79be97243115f859",
    portada: {"anoInicio": {"left": 72.706,"top": 49.878,"width": 6.439},"anoFin": {"left": 81.562,"top": 49.878,"width": 6.439},"seccion": {"left": 59.697,"top": 54.126,"width": 12.5},"numeroOrden": {"left": 84.195,"top": 54.126,"width": 12.5},"nombres": {"left": 61.467,"top": 57.394,"width": 35.227},"apellidos": {"left": 61.623,"top": 60.662,"width": 35.053},"sigerd": {"left": 78.891,"top": 63.93,"width": 17.803},"docente": {"left": 59.827,"top": 67.198,"width": 36.864},"centro": {"left": 65.255,"top": 70.466,"width": 31.439},"codigoCentro": {"left": 66.013,"top": 73.734,"width": 30.682},"tanda": {"left": 58.289,"top": 77.002,"width": 38.384},"telefono": {"left": 66.771,"top": 80.27,"width": 29.924},"distrito": {"left": 66.012,"top": 83.538,"width": 30.682},"regional": {"left": 69.043,"top": 86.806,"width": 27.652},"provincia": {"left": 60.492,"top": 90.074,"width": 36.215},"municipio": {"left": 60.585,"top": 93.342,"width": 36.104}},
    calificaciones: {"rowTops": [18.944,23.356,27.768,32.18,36.592,41.003,45.415],"columnLefts": [24.107,28.796,33.508,38.197,42.956,47.644,52.356,57.045,61.804,66.493,71.205,75.894,80.235,84.086,87.936,91.793],"incluyeRecuperacionPedagogica": false},
    asistencia: {"rowTops": [85.92,89.085,92.25,95.415],"totalTop": 90.572,"columnLefts": {"asistencia": 11.735,"ausencia": 18.0,"porcentajeAsistencia": 24.266,"porcentajeAusencia": 30.532}},
    observaciones: [535.015,607.326,680.081,751.949,824.26],
    observacionX: 136.889,
    observacionAncho: 1224.889,
    cajaAvance: {"x": 74.66,"ancho": 595.627,"primeraLinea": 390.575,"paso": 26.618,"filas": 21},
  },
  '2do': {
    imagenes: ["/boletines/minerd-2026/2do-1.webp","/boletines/minerd-2026/2do-2.webp"],
    fuente: "https://www.ministeriodeeducacion.gob.do/docs/direccion-de-educacion-primaria/qMKQ-informe-de-aprendizaje-2opdf.pdf",
    sha256: "0531e5fe0c2411deaaae5c885e56f8b51949cda4351c1c8c1522836429dde071",
    portada: {"anoInicio": {"left": 72.755,"top": 51.465,"width": 6.439},"anoFin": {"left": 81.611,"top": 51.465,"width": 6.439},"seccion": {"left": 59.746,"top": 55.713,"width": 12.5},"numeroOrden": {"left": 84.244,"top": 55.713,"width": 12.5},"nombres": {"left": 61.516,"top": 58.981,"width": 35.227},"apellidos": {"left": 61.672,"top": 62.249,"width": 35.053},"sigerd": {"left": 78.94,"top": 65.517,"width": 17.803},"docente": {"left": 59.876,"top": 68.785,"width": 36.864},"centro": {"left": 65.303,"top": 72.053,"width": 31.439},"codigoCentro": {"left": 66.062,"top": 75.321,"width": 30.682},"tanda": {"left": 58.338,"top": 78.589,"width": 38.384},"telefono": {"left": 66.82,"top": 81.857,"width": 29.924},"distrito": {"left": 66.061,"top": 85.125,"width": 30.682},"regional": {"left": 69.092,"top": 88.393,"width": 27.652},"provincia": {"left": 60.54,"top": 91.661,"width": 36.215},"municipio": {"left": 60.634,"top": 94.929,"width": 36.104}},
    calificaciones: {"rowTops": [18.944,23.356,27.768,32.18,36.592,41.003,45.415],"columnLefts": [25.686,30.079,34.495,38.887,43.35,47.742,52.158,56.55,61.014,65.406,69.822,74.214,78.598,82.833,87.069,91.313],"incluyeRecuperacionPedagogica": false},
    asistencia: {"rowTops": [85.92,89.085,92.25,95.415],"totalTop": 90.572,"columnLefts": {"asistencia": 11.735,"ausencia": 18.0,"porcentajeAsistencia": 24.266,"porcentajeAusencia": 30.532}},
    observaciones: [538.564,609.988,681.234,752.836,824.26],
    observacionX: 136.889,
    observacionAncho: 1224.889,
    cajaAvance: {"x": 69.54,"ancho": 595.627,"primeraLinea": 394.754,"paso": 26.618,"filas": 21},
  },
  '3ro': {
    imagenes: ["/boletines/minerd-2026/3ro-1.webp","/boletines/minerd-2026/3ro-2.webp"],
    fuente: "https://www.ministeriodeeducacion.gob.do/docs/direccion-de-educacion-primaria/gLtA-informe-de-aprendizaje-3opdf.pdf",
    sha256: "d3efd27044232601d4fbf755eda47205cb6d788b81b463be5abf0a40fb2d7650",
    portada: {"anoInicio": {"left": 72.665,"top": 50.211,"width": 6.439},"anoFin": {"left": 81.521,"top": 50.211,"width": 6.439},"seccion": {"left": 59.656,"top": 54.46,"width": 12.5},"numeroOrden": {"left": 84.155,"top": 54.46,"width": 12.5},"nombres": {"left": 61.427,"top": 57.728,"width": 35.227},"apellidos": {"left": 61.582,"top": 60.996,"width": 35.053},"sigerd": {"left": 78.85,"top": 64.264,"width": 17.803},"docente": {"left": 59.786,"top": 67.532,"width": 36.864},"centro": {"left": 65.214,"top": 70.799,"width": 31.439},"codigoCentro": {"left": 65.973,"top": 74.067,"width": 30.682},"tanda": {"left": 58.248,"top": 77.335,"width": 38.384},"telefono": {"left": 66.73,"top": 80.603,"width": 29.924},"distrito": {"left": 65.971,"top": 83.871,"width": 30.682},"regional": {"left": 69.002,"top": 87.139,"width": 27.652},"provincia": {"left": 60.451,"top": 90.407,"width": 36.215},"municipio": {"left": 60.545,"top": 93.675,"width": 36.104}},
    calificaciones: {"rowTops": [18.944,23.356,27.768,32.18,36.592,41.003,45.415],"columnLefts": [21.052,23.546,26.063,28.58,31.097,33.614,36.131,38.625,41.189,43.683,46.2,48.718,51.235,53.752,56.269,58.763,61.328,63.822,66.339,68.856,71.373,73.891,76.407,78.901,81.678,84.598,87.52,90.492],"incluyeRecuperacionPedagogica": true},
    asistencia: {"rowTops": [85.92,89.085,92.25,95.415],"totalTop": 90.572,"columnLefts": {"asistencia": 11.735,"ausencia": 18.0,"porcentajeAsistencia": 24.266,"porcentajeAusencia": 30.532}},
    observaciones: [544.331,614.424,684.517,754.61,824.26],
    observacionX: 136.889,
    observacionAncho: 1224.889,
    cajasPortada: {"general": {"x": 61.86,"ancho": 595.627,"primeraLinea": 619.095,"paso": 26.618,"filas": 13},"final": {"x": 61.86,"ancho": 595.723,"primeraLinea": 500.305,"paso": 28.392,"filas": 2},"marcaY": 364.743,"marcaX": [79.122,289.762,502.498]},
  },
  '4to': {
    imagenes: ["/boletines/minerd-2026/4to-1.webp","/boletines/minerd-2026/4to-2.webp"],
    fuente: "https://www.ministeriodeeducacion.gob.do/docs/direccion-de-educacion-primaria/3Pnv-informe-de-aprendizaje-4opdf.pdf",
    sha256: "5a81f1247821926cfd631c5abbd17858a601cd4fd56912a833ae64ac791c0398",
    portada: {"anoInicio": {"left": 72.665,"top": 50.242,"width": 6.439},"anoFin": {"left": 81.521,"top": 50.242,"width": 6.439},"seccion": {"left": 59.656,"top": 54.491,"width": 12.5},"numeroOrden": {"left": 84.155,"top": 54.491,"width": 12.5},"nombres": {"left": 61.427,"top": 57.759,"width": 35.227},"apellidos": {"left": 61.582,"top": 61.027,"width": 35.053},"sigerd": {"left": 78.85,"top": 64.295,"width": 17.803},"docente": {"left": 59.786,"top": 67.563,"width": 36.864},"centro": {"left": 65.214,"top": 70.831,"width": 31.439},"codigoCentro": {"left": 65.973,"top": 74.099,"width": 30.682},"tanda": {"left": 58.248,"top": 77.367,"width": 38.384},"telefono": {"left": 66.73,"top": 80.634,"width": 29.924},"distrito": {"left": 65.971,"top": 83.902,"width": 30.682},"regional": {"left": 69.002,"top": 87.17,"width": 27.652},"provincia": {"left": 60.451,"top": 90.438,"width": 36.215},"municipio": {"left": 60.545,"top": 93.706,"width": 36.104}},
    calificaciones: {"rowTops": [18.944,23.356,27.768,32.18,36.592,41.003,45.415,49.827],"columnLefts": [21.047,23.531,26.039,28.547,31.055,33.563,36.07,38.554,41.11,43.594,46.101,48.609,51.117,53.625,56.133,58.617,61.172,63.656,66.163,68.671,71.179,73.687,76.195,78.679,81.462,84.406,87.349,90.366],"incluyeRecuperacionPedagogica": true},
    asistencia: {"rowTops": [85.92,89.085,92.25,95.415],"totalTop": 90.572,"columnLefts": {"asistencia": 11.735,"ausencia": 18.0,"porcentajeAsistencia": 24.266,"porcentajeAusencia": 30.532}},
    observaciones: [592.243,649.914,708.473,766.145,824.26],
    observacionX: 136.889,
    observacionAncho: 1224.889,
    cajasPortada: {"general": {"x": 66.98,"ancho": 595.627,"primeraLinea": 620.352,"paso": 26.618,"filas": 13},"final": {"x": 66.98,"ancho": 595.723,"primeraLinea": 501.563,"paso": 28.392,"filas": 2},"marcaY": 366.001,"marcaX": [84.242,294.882,507.618]},
  },
  '5to': {
    imagenes: ["/boletines/minerd-2026/5to-1.webp","/boletines/minerd-2026/5to-2.webp"],
    fuente: "https://www.ministeriodeeducacion.gob.do/docs/direccion-de-educacion-primaria/4EuK-informe-de-aprendizaje-5opdf.pdf",
    sha256: "b05cc2f69ac16529d192ea90496331722b8d20e2f4f6a0fa5a1f314e37b8b0e3",
    portada: {"anoInicio": {"left": 72.665,"top": 50.242,"width": 6.439},"anoFin": {"left": 81.521,"top": 50.242,"width": 6.439},"seccion": {"left": 59.656,"top": 54.491,"width": 12.5},"numeroOrden": {"left": 84.155,"top": 54.491,"width": 12.5},"nombres": {"left": 61.427,"top": 57.759,"width": 35.227},"apellidos": {"left": 61.582,"top": 61.027,"width": 35.053},"sigerd": {"left": 78.85,"top": 64.295,"width": 17.803},"docente": {"left": 59.786,"top": 67.563,"width": 36.864},"centro": {"left": 65.214,"top": 70.831,"width": 31.439},"codigoCentro": {"left": 65.973,"top": 74.099,"width": 30.682},"tanda": {"left": 58.248,"top": 77.367,"width": 38.384},"telefono": {"left": 66.73,"top": 80.634,"width": 29.924},"distrito": {"left": 65.971,"top": 83.902,"width": 30.682},"regional": {"left": 69.002,"top": 87.17,"width": 27.652},"provincia": {"left": 60.451,"top": 90.438,"width": 36.215},"municipio": {"left": 60.545,"top": 93.706,"width": 36.104}},
    calificaciones: {"rowTops": [18.944,23.356,27.768,32.18,36.592,41.003,45.415,49.827],"columnLefts": [21.048,23.534,26.044,28.554,31.064,33.573,36.083,38.569,41.126,43.612,46.122,48.631,51.142,53.653,56.165,58.653,61.212,63.7,66.212,68.724,71.235,73.746,76.258,78.746,81.529,84.46,87.391,90.404],"incluyeRecuperacionPedagogica": true},
    asistencia: {"rowTops": [85.92,89.085,92.25,95.415],"totalTop": 90.572,"columnLefts": {"asistencia": 11.735,"ausencia": 18.0,"porcentajeAsistencia": 24.266,"porcentajeAusencia": 30.532}},
    observaciones: [582.926,642.816,703.15,763.039,823.373],
    observacionX: 136.889,
    observacionAncho: 1224.889,
    cajasPortada: {"general": {"x": 70.8,"ancho": 595.627,"primeraLinea": 640.815,"paso": 26.618,"filas": 13},"final": {"x": 70.8,"ancho": 595.723,"primeraLinea": 522.025,"paso": 28.392,"filas": 2},"marcaY": 386.463,"marcaX": [88.062,298.702,511.438]},
  },
  '6to': {
    imagenes: ["/boletines/minerd-2026/6to-1.webp","/boletines/minerd-2026/6to-2.webp"],
    fuente: "https://www.ministeriodeeducacion.gob.do/docs/direccion-de-educacion-primaria/flWX-informe-de-aprendizaje-6opdf.pdf",
    sha256: "e28418aae33a391820eb3c8392196bc3fb98c690c858d7249357575630d5de48",
    portada: {"anoInicio": {"left": 71.99,"top": 50.211,"width": 6.439},"anoFin": {"left": 80.846,"top": 50.211,"width": 6.439},"seccion": {"left": 58.981,"top": 54.46,"width": 12.5},"numeroOrden": {"left": 83.479,"top": 54.46,"width": 12.5},"nombres": {"left": 60.751,"top": 57.728,"width": 35.227},"apellidos": {"left": 60.907,"top": 60.996,"width": 35.053},"sigerd": {"left": 78.175,"top": 64.264,"width": 17.803},"docente": {"left": 59.111,"top": 67.532,"width": 36.864},"centro": {"left": 64.539,"top": 70.799,"width": 31.439},"codigoCentro": {"left": 65.298,"top": 74.067,"width": 30.682},"tanda": {"left": 57.573,"top": 77.335,"width": 38.384},"telefono": {"left": 66.055,"top": 80.603,"width": 29.924},"distrito": {"left": 65.296,"top": 83.871,"width": 30.682},"regional": {"left": 68.327,"top": 87.139,"width": 27.652},"provincia": {"left": 59.776,"top": 90.407,"width": 36.215},"municipio": {"left": 59.87,"top": 93.675,"width": 36.104}},
    calificaciones: {"rowTops": [18.944,23.356,27.768,32.18,36.592,41.003,45.415,49.827],"columnLefts": [21.012,23.518,26.046,28.574,31.103,33.631,36.159,38.664,41.24,43.745,46.274,48.769,51.26,53.78,56.299,58.796,61.362,63.859,66.378,68.898,71.417,73.937,76.456,78.952,81.712,84.592,87.473,90.391],"incluyeRecuperacionPedagogica": true},
    asistencia: {"rowTops": [85.9,89.065,92.23,95.395],"totalTop": 90.572,"columnLefts": {"asistencia": 11.735,"ausencia": 18.0,"porcentajeAsistencia": 24.266,"porcentajeAusencia": 30.532}},
    observaciones: [586.475,644.591,702.262,760.821,818.936],
    observacionX: 136.889,
    observacionAncho: 1224.889,
    cajasPortada: {"general": {"x": 72.02,"ancho": 595.627,"primeraLinea": 620.352,"paso": 26.618,"filas": 13},"final": {"x": 72.02,"ancho": 595.723,"primeraLinea": 501.563,"paso": 28.392,"filas": 2},"marcaY": 366.001,"marcaX": [89.282,299.922,512.658]},
  },
}
