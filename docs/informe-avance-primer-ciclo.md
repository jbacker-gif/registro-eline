# Información sobre el nivel de avance (1.º y 2.º)

Boletines → Nivel de avance → Generar y revisar informes de avance. El flujo usa el período de trabajo, reúne evidencia de P1 a ese período, y permite generar borradores individuales o en lote. Se puede editar, aprobar y reabrir; solo el informe aprobado del período más reciente se coloca en el recuadro de la primera hoja MINERD. Las observaciones del interior y los informes de 3.º–6.º siguen siendo distintos.

El almacenamiento, consumo y permisos existentes ya contemplan `informe_avance`. No se propone una migración SQL. Se requiere autorización separada para verificar la versión de la función compartida y desplegar `eline-ai-informe` con el nuevo tipo. Hasta entonces la vista previa deshabilita la generación para este informe mediante una consulta de capacidad sin consumo ni escritura. No ejecutar migraciones para habilitar esta pantalla. Antes del despliegue, comparar con la función activa y conservar una copia para reversión; no cambiar las credenciales ni permisos actuales. El despliegue de la función no supone autorización para fusionar ni publicar la rama completa en producción.

Pruebas locales: `node --test scripts/test-*.mjs`. Usar solo registros y credenciales ficticios en pruebas; no generar textos para estudiantes reales ni probar escrituras sobre producción.
