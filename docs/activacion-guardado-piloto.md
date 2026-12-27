# Activación del guardado seguro: paquete de revisión

**Estado: no ejecutar todavía en Supabase compartido.** El paquete se probó
en PostgreSQL local, con un esquema auxiliar y datos ficticios. No acredita
las políticas, los tipos ni los permisos del proyecto alojado.

## Cambio que se someterá a aprobación

Una transacción instala las dos funciones de guardado de notas y asistencia
y la regla restrictiva de responsables. No incluye cambios de filas,
importaciones, permisos nuevos sobre tablas, índices nuevos ni migraciones
previas. El permiso de ejecutar las funciones va a `authenticated`; se
ejecutan con los permisos del docente, no con los del propietario. La regla
de responsables limita el acceso a los vínculos del docente con alumnos
propios; no elimina vínculos históricos.

Desde un clon autorizado, el generador **solo escribe SQL a la salida estándar**:

```sh
node scripts/preparar-guardado-piloto.mjs > eline-activacion-candidata.sql
```

No se añade nada a `supabase/migrations/`. La salida contiene una sola
transacción, huellas SHA-256 de las fuentes, límites de espera y controles
antes y después del cambio. Si falta una condición, se cancela la
transacción y no se añaden los objetos. Si ya existe alguno de los tres,
se detiene para cotejar versiones; no se reemplaza a ciegas.

## Requisitos para pasar a una ventana de activación

1. **Esquema.** Conseguir una exportación autorizada, reciente y de solo
   estructura (sin registros, claves ni secretos) que cubra las tablas
   objetivo, tipos, restricciones, índices, funciones, triggers, permisos y
   políticas. Importarla en una base independiente. Ejecutar allí el
   paquete y comprobar con dos docentes ficticios, también desde el cliente,
   que siguen funcionando las operaciones propias, las ajenas se rechazan,
   y el usuario sin sesión no escribe. Las verificaciones de catálogos
   descartan incompatibilidades conocidas; no sustituyen este ensayo.
2. **Recuperación.** Verificar un respaldo reciente de la base que se va a
   intervenir, cifrado, copia separada y SHA-256. Probar su recuperación en
   una instancia aislada y autorizada, sin exposición ni salida pública de
   los registros. La comprobación de integridad del 21 de diciembre y la
   restauración ficticia ya hechas son controles distintos: no certifican
   la restauración de esa copia real. No compartir la clave privada.
3. **Autorización y ventana.** Presentar la referencia exacta del paquete,
   el resultado del esquema y del respaldo y la versión propuesta de ELINE.
   Confirmar por separado la aplicación a la base compartida y, si procede,
   cualquier promoción en Vercel. Antes de la transición, coordinar una
   pausa breve de edición con los docentes y confirmar el despliegue de retorno.
   El cliente antiguo no utiliza los mismos bloqueos que el nuevo.
4. **Activación y comprobación.** Aplicar primero el SQL autorizado en la
   base identificada y verificar permisos, política y disponibilidad de las
   dos funciones; después probar guardado y recarga en la versión de revisión,
   solo con una sección de prueba autorizada. Verificar el cero, el borrador
   pendiente tras error y el rechazo de una plantilla desactualizada.
   Una prueba positiva no autoriza abrir el piloto ni publicar una versión.
5. **Si falla.** Si falla antes del COMMIT, detenerse sin reintentos ciegos.
   Si falla después, suspender escrituras y conservar borradores y datos.
   Una reversión de Vercel no revierte Supabase y no debe devolver a los
   docentes al mecanismo anterior inseguro. Conservar las funciones seguras
   y la restricción mientras se diagnostica, salvo necesidad demostrada y
   aprobación de una reversión de esquema separada. No restaurar sobre la
   base activa ni borrar datos para resolver un fallo de la interfaz.

## Evidencia local

`supabase/tests/guardado-atomico.local.mjs` genera y aplica el paquete en
memoria. Confirma que aborta sin política RLS o sin el índice esperado,
que no reinstala sobre objetos existentes y que ambas funciones conservan el
cero y revierten un lote que falla. El ensayo de responsables confirma la
separación con dos identidades ficticias. No requiere acceso a ningún
proyecto Supabase.
