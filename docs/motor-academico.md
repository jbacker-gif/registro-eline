# Motor académico de Boletines

Se ejecuta en el navegador. El análisis no necesita red ni un modelo de lenguaje. El flujo usa el simulador, con las mismas cuotas locales y las reglas de persistencia del PR #8. El adaptador para estrategias es un contrato de programación. No se configuró una conexión a GPT-5.

## Qué revisa

| Entrada | Tratamiento |
| --- | --- |
| Grado y asignaturas | El catálogo de Boletines exige las siete áreas de 1.º–3.º. En 4.º–6.º se añade Inglés. No se admite Optativa. Se comprueban las áreas esperadas y los identificadores sin duplicados. |
| Período | P1, P2, P3 y P4 son cortes temporales. Cada asignatura exige C1, C2 y C3 ordinarias en el corte elegido. Cero cuenta. Una celda vacía o ausente bloquea el borrador de ese alumno. Las notas no numéricas, no finitas o fuera de 0–100 son inválidas. |
| Recuperación pedagógica | En 1.º y 2.º se ignora. De 3.º a 6.º se considera cuando existe la ordinaria y es inferior a 65. Se conserva la ordinaria para comparar y se identifica si el resultado usado para priorizar procede de recuperación. La recuperación aislada nunca cubre una falta. |
| Comparación | Se compara la ordinaria actual con la ordinaria inmediata anterior de la misma persona, sección, año, área canónica y competencia. Sin antecedente comparable no se afirma una tendencia. P1 no busca datos del año anterior. |
| Observaciones | Se excluyen retirados y textos previos de cualquier estado del período. Los borradores guardados se recuperan con el flujo existente. Solo el docente puede aprobarlos. |
| Formato | Máximo 620 caracteres y ocho líneas, con `formatoPeriodoValido`. P4 pasa también por la comprobación de espacio del reverso MINERD. Si no cabe, se rechaza sin cortar texto. |
| Cierre y traslado | El análisis no determina promoción ni genera una portada o un cierre. P4 continúa en la pestaña anual. Traslado conserva su formato, validaciones y corte por fecha. |

La consulta para comparar se realiza solo al simular. Para P2 y P3 la ruta docente pide las tres ordinarias del período anterior, únicamente de las personas seleccionadas y las materias del catálogo. El resultado se usa en memoria, separado de las vistas de notas, asistencia e impresión. En el cierre se aprovechan los períodos que ya se cargaron. La ruta de ejemplo usa datos ficticios.

## Referencias y límites de interpretación

La [Adecuación Curricular del Nivel Primario, octubre de 2023](https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-educacion-primaria/VYWP-adecuacion-nivel-primario-oct-2023-finalpdf.pdf) describe las competencias fundamentales. La agrupación para registrar calificaciones se cotejó con el [informe de primero, reverso](https://www.ministeriodeeducacion.gob.do/docs/direccion-de-educacion-primaria/5VI1-informe-de-aprendizaje-1opdf.pdf#page=2) y los modelos de los seis grados conservados en [el cotejo MINERD](cotejo-minerd-2026.md). Se revisaron las leyendas de los seis fondos del candidato. Solo se pudo consultar el primer informe directamente por el buscador en esta pasada. No se certifica una edición posterior ni se verificaron nuevamente los seis PDF de origen por descarga directa.

- **C1** agrupa la competencia Comunicativa.
- **C2** agrupa Pensamiento Lógico, Creativo y Crítico, Resolución de Problemas y Tecnológica y Científica. El modelo llama «Científica y Tecnológica» a esta última. Se usa la denominación solicitada para ELINE.
- **C3** agrupa Ética y Ciudadana, Desarrollo Personal y Espiritual y Ambiental y de la Salud.

El reverso identifica desempeño insuficiente por debajo de 65, en proceso entre 65 y 76, logrado entre 77 y 88 y destacado entre 89 y 100. Los intervalos impresos no resuelven 76,5 ni 88,5. El motor conserva el valor sin redondearlo, deja su nivel sin clasificar y, si corresponde, pide revisar la valoración. La regla de RP sigue la plantilla y los grados implementados en ELINE. La selección de prioridades y las estrategias son decisiones de diseño para revisión docente. No se les atribuye carácter normativo.

## Cómo elige el texto

1. Se describen como máximo una fortaleza y una prioridad. Se elige la mayor valoración lograda o destacada y la menor insuficiente o en proceso. Los empates se resuelven por el orden del formulario y luego C1, C2 y C3.
2. A falta de una necesidad se revisa una valoración sin banda. Si todas son favorables se propone consolidar una fortaleza. La tendencia de la prioridad solo indica la dirección del cambio de la nota ordinaria.
3. La recomendación ofrece una actividad futura del ciclo para el área y el grupo de competencias elegidos. Una calificación agrupada no permite atribuir una conducta, un problema concreto, un estado de salud o una causa. El docente debe revisar la propuesta en su contexto.

Por ejemplo, en 5.º, con las demás notas en 80, Matemática C2 de P2 en 25, recuperación en 50 y ordinaria de P1 en cero, se propone reforzar Matemática C2. La ordinaria subió respecto a P1. Una estrategia posible es comparar dos procedimientos y justificar la elección. Si todo está en 80 se propone consolidar. Si falta Matemática C2, ni una recuperación de 95 permite preparar esa observación.

## Contrato aislado para estrategias

`evaluar` recibe las filas normalizadas del boletín. `prepararBorradores` aplica los filtros del grupo y `redactar` recibe un `ProveedorEstrategias` opcional. El simulador elige A. Un adaptador futuro de GPT-5 podría seleccionar A o B para cada caso según grado, materia, dimensión y objetivo. El modelo no redacta el diagnóstico ni aporta hechos libres.

Cada solicitud tiene exclusivamente `id` aleatorio por envío, `grado`, `area`, `competencia`, `dimension`, `objetivo` y dos `opciones` predeterminadas. No se envían nombres, IDs escolares, centros, sección, calificaciones, series, observaciones ni el resumen. Ejemplo de respuesta con identificadores ilustrativos y orden invertido.

```json
[{"id":"caso-b","opcion":"B"},{"id":"caso-a","opcion":"A"}]
```

La respuesta debe contener exactamente una selección por ID de esa petición. Se rechazan campos extra, texto libre, cifras, opciones desconocidas, IDs ajenos, ausentes o duplicados. La correspondencia se hace por ID. El lote entero se valida antes de intentar guardar. En lote, cada escritura confirmada genera un borrador en estado `sugerida` y descuenta un crédito simulado. Si falla una escritura, las demás confirmadas se conservan y el reintento omite los textos existentes. En el editor individual de período habilitado en revisión, el descuento simulado se realiza al confirmar el guardado de la sugerencia académica; revisarla y aprobarla no exige modificar el texto. Descartarla no consume saldo. La cuota simulada sigue siendo local y carece de atomicidad transaccional con un servidor. No habilitar cobro real con esta interfaz.

## Repetición sin datos escolares

Con Node 24 y las dependencias del proyecto, ejecutar desde la raíz del repositorio.

```sh
node --test scripts/test-*.mjs scripts/observaciones-lote.test.mjs
npx tsc --noEmit
npm run build
```

Para la demostración usar `/revision/boletines` en un servidor local de revisión con Chromium y Playwright. Ejecutar `node scripts/qa-flujo-boletines.mjs`. En P2 continuar con los elegibles, seleccionar todos y simular. Abrir el borrador, revisar, guardar y aprobar de forma explícita. En P3 comprobar que las cuatro sugerencias restantes se conservan al recargar después de aprobar solo una. La prueba reinicia el ejemplo antes del cierre. La generación académica individual y masiva conserva el bloqueo predeterminado del PR #8 para la ruta conectada.

| Control | Evidencia |
| --- | --- |
| 40 casos de 5.º A | `scripts/test-evaluacion-academica.mjs` verifica 32 elegibles, 4 incompletos, 3 textos previos y 1 retirado, orden inverso y reintento sin regeneración. |
| Límites y rechazo | La misma prueba recorre los seis grados y los cuatro períodos, comprueba cero, RP, notas inválidas, tendencias, cambios de orden, campos extra y respuestas incompletas o excesivas. |
| Guardado y aprobación | `scripts/observaciones-lote.test.mjs` verifica fallos y reintento. `scripts/qa-flujo-boletines.mjs` recorre el panel a 390 y 1440 px, la persistencia, la aprobación seleccionada, las firmas, el cierre y el traslado. |
