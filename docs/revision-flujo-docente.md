# ELINE: revisión del flujo docente

## Alcance

- **Asistencia:** vista diaria, registro de excepciones y conservación de la vista mensual y CSV. El guardado envía solo los cambios explícitos en una operación.
- **Notas:** acceso diferenciado a digitación e importación. El CSV es un parche: las celdas vacías u omitidas no reemplazan notas existentes. Un cero válido no se convierte en una celda vacía. El guardado usa una operación para las celdas modificadas.
- **Boletines:** accesos visibles para generar, revisar y preparar para imprimir; sección y período se conservan al revisar. El formato oficial del MINERD, las imágenes de las plantillas y el componente y estilos de impresión no se modifican.

## Seguridad antes de habilitar el guardado

La vista previa y producción apuntan al mismo Supabase. **No usar una cuenta real, ni la cuenta de demostración de la base compartida, para probar escrituras desde una vista previa.** Las pruebas se hacen con datos ficticios en un entorno aislado.

Los SQL de `supabase/proposals/` no son migraciones automáticas. Esta rama no aplica ni instala esos cambios y no contiene un camino alternativo al guardado anterior: si el RPC seguro no está disponible, la operación se rechaza. Mantener el borrador y mostrar el error es preferible a borrar registros o indicar un éxito no confirmado.

Antes de autorizar una salida a producción:

1. Conciliar los identificadores de las migraciones entre Git y Supabase; no volver a ejecutar las que ya se aplicaron. Verificar tipos, restricciones, índices, permisos y políticas de las tablas objetivo.
2. Probar el SQL en un entorno aislado con datos ficticios: edición de un solo valor, cero, CSV parcial, rechazo de sección ajena y año cerrado, reversión completa en caso de error y ediciones simultáneas. Revisar también registros históricos con año vacío o inconsistente; no rellenarlos ni eliminarlos automáticamente.
3. Presentar autorización de despliegue separada, respaldo verificable y plan de reversión. Instalar primero los RPC validados en la ventana acordada; luego desplegar el frontend. No se requieren cambios en el contenido de las plantillas oficiales.
4. Ante un problema, detener el despliegue. No volver a habilitar silenciosamente el mecanismo anterior de borrado y reinserción. La reversión del frontend y cualquier reversión de esquema deben conservar los registros; no usar limpieza automática de datos.
