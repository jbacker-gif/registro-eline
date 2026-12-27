# Aislamiento de responsables: verificación local

El SQL propuesto exige que el responsable y el estudiante asociado pertenezcan al docente autenticado. Las reglas actuales se conservan; la nueva restricción no otorga permisos adicionales. No borra, reasigna ni corrige filas existentes. Si hubiera un vínculo inconsistente, el docente no podría acceder a él bajo la nueva regla; su revisión administrativa sería un trabajo aparte.

La propuesta vive fuera de `supabase/migrations/` para evitar su aplicación automática en el Supabase compartido. La prueba usa únicamente PGlite en memoria, dos docentes ficticios, y la migración original del repositorio. La política base de lectura de estudiantes usada en la prueba es una fixture, no una copia de la instancia alojada.

Desde un clon desechable:

```sh
npm install --no-save --package-lock=false @electric-sql/pglite@0.6.4
node supabase/tests/responsables-aislamiento.local.mjs
```

Antes de cualquier aplicación alojada, verificar en una instancia aislada con el esquema efectivo que el rol docente puede leer a sus propios estudiantes y que no hay otras vías privilegiadas que escriban estos vínculos. El resultado local no certifica la versión de producción.
