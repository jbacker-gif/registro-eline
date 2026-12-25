# Prueba de Boletines de Primaria en la versión de revisión

Abre `/revision/boletines` en la vista previa de la rama `review/eline-panel-docente`. El ejercicio se inicia en 5.º A, P2. No requiere iniciar sesión en ELINE. Vercel puede pedir acceso al proyecto.

La demostración utiliza datos ficticios en memoria. Cambiar de grado, reiniciar el ejemplo o recargar restablece los textos y las calificaciones. Los créditos de simulación se guardan en este navegador bajo un identificador propio, sin cobros. Usa solo información inventada. La ruta de demostración devuelve 404 en el entorno de producción de Vercel.

La ruta `/dashboard/boletines` utiliza la cuenta docente y los registros compartidos de Supabase. Las modificaciones allí son reales. Realiza los ensayos de escritura en la demostración. Esta entrega no requiere migraciones ni cambios de permisos.

## Ejercicio de 5.º A

1. Comprueba que hay 30 activos, 28 listos y dos pendientes. Busca «Teresa» y abre «Imprimir solo los 28 listos». La selección abarca toda la sección aunque haya un filtro.
2. Revisa los estudiantes 07 y 19 y los motivos de exclusión. Cancela y confirma que no se abrió la impresión. Repite, confirma y revisa las 28 hojas. Imprime o guarda el PDF desde el navegador.
3. Vuelve a la sección y abre «Ver pendientes del lote». En el registro 07, escribe 0 en Lengua Española y 83 en Matemática. Guarda y comprueba que ya hay 29 listos.
4. En el 19, guarda una revisión y comprueba que sigue pendiente. Aprueba el texto. Usa «Preparar solo los resueltos» para obtener dos páginas sin repetir las anteriores.
5. Si imprimes esos dos, marca el lote como completado. Si cancelas, conserva el seguimiento. Puedes hacer el ejercicio de uno en uno. El navegador no confirma la salida física.

## Otras pruebas

- **Traslado.** Selecciona el registro retirado 31 y el 15 de diciembre de 2026. Se incluyen P1 y P2. Matemática de P2 muestra un guion en C3 y el promedio vacío. La ausencia del día 18 aparece solo al mover el corte hasta ese día.
- **Cierre anual.** Entra desde P4. Comprueba el orden portada y reverso del 19, aun cuando falten textos aprobados. Revisa ambas caras en cada grado y selecciona papel carta horizontal e impresión a doble cara para la prueba física.
- **Observaciones.** En P3 hay cinco estudiantes sin texto para simular. Genera plantillas, adapta una y comprueba que únicamente se aprueba por decisión del docente. Cambia de período con otra pendiente para comprobar el aviso.
- **Control de cambios.** La selección se vuelve a consultar antes de preparar y antes de imprimir. Si cambia la información que se enviaría, se descarta la vista anterior y se solicita otra revisión.

## Medición con docentes

Comparar la misma tarea en la versión anterior y la propuesta. Medir desde la apertura de Boletines hasta conseguir los 28 documentos correctos. Registrar tiempos, solicitudes de ayuda, duplicados y omisiones por dispositivo. Probar con cinco docentes, alternando el orden. Las metas propuestas son reducir en un 25 % la mediana del tiempo, que al menos cuatro completen sin ayuda y que los cinco identifiquen a los excluidos. Son metas pendientes de validación.

Las pruebas de reglas se ejecutan con Node 24 desde la raíz del proyecto mediante `node --test scripts/test-revision-boletines.mjs scripts/test-modos-boletin.mjs`.
