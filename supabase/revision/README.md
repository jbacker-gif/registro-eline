# Lista compartida de Primaria · ensayo

Este SQL es para una **base de ensayo vacía con la estructura de ELINE**. No ejecutarlo en la base compartida. No se instala automáticamente. No sustituye la instalación limitada de ADSP: esa instalación solo admite una revisora, sin altas de docentes y sin acceso a estudiantes.

## Preparación aislada

1. En una base desechable sin datos escolares, preparar Auth, perfiles, centros, catálogo, secciones, estudiantes y calificaciones. Verificar guardado seguro activo y public.eline_guardar_notas(text,text,jsonb) con comprobación de identidad, sección y versión, y respuesta de cantidad de celdas.
2. Instalar equipo.sql como transacción única. Mantener el esquema eline_equipo privado, fuera de PostgREST. La única entrada expuesta del módulo es el RPC autenticado eline_equipo_v1. No exponer tablas, claves privilegiadas ni modificar políticas existentes.
3. Dar de alta en el entorno local solamente identidades ficticias. En el registro privado de cuentas se requiere el UUID de Auth y el correo verificado en minúscula. Para la única revisora, revision=true y centro_verificado nulo. Para los dos docentes, revision=false y centro_verificado igual al UUID del mismo centro cotejado por separado. No aceptar valores de autorización desde el navegador ni desde metadatos editables. No se crean usuarios, se envían correos ni se factura desde este módulo.
4. Entrar por Acceso docente con cuentas y sesiones independientes. En Mis secciones → Lista compartida · Boletines, el rotativo genera un código de un solo uso válido por 24 horas y lo entrega al titular en privado. El titular elige sección, materia y período y confirma la solicitud. El código no otorga acceso. ADSP debe verificar con un contacto oficial del centro ambas identidades y la asignación exacta. Una vez validado el aval, el rotativo acepta en su cuenta.
5. Solo se muestra alumnado activo del grupo. La entrega contiene C1, C2 y C3 de la materia y período autorizados. El titular puede devolver una fila antes de incorporarla. Si hay notas anteriores, el lote se detiene y no las sobrescribe. Las observaciones requieren revisión aparte.
6. El titular o ADSP pueden retirar el acceso. Se conservan las entregas para el titular. El servidor comprueba la autorización en cada operación; la interfaz revisa la vigencia al recuperar el foco y cada 30 segundos. La autorización termina al cierre escolar. No es posible retirar información que ya se haya visto.

## Criterios antes de abrir la prueba con personas

Verificar el aval por un canal oficial, acordar la retención de borradores y auditoría, identificar cuentas autorizadas, preparar y aprobar una migración incremental con reversión para la instalación limitada. No reutilizar este script como actualización. No mezclar listas de secciones independientes. Verificar que la cuenta revisora no acceda al alumnado, que una invitación no aceptada no dé acceso, que el retiro conserve las notas y que el guardado de los demás módulos no cambie.

En la vista de práctica de revisión, /revision/boletin-compartido, se utiliza un código ficticio en memoria. No introducir nombres, códigos ni calificaciones reales.
