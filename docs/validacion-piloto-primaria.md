# Validación aislada del piloto de Primaria

Validación del 27 de diciembre de 2026. Punto de partida: revisión `734ad049`.
No se consultó ni modificó Supabase compartido, ni se usaron expedientes reales,
IA real, cobros o una impresora física.

| Control | Resultado y alcance |
| --- | --- |
| Aplicación completa | Compilación Next.js y TypeScript con URL local ficticia. |
| 5.º A, 40 estudiantes | Repetición en Chromium de la matrícula, P1–P4, importación diaria y mensual y Sábana con el adaptador local. Se conciliaron 3.841 calificaciones, 160 marcas de asistencia y 320 resultados de la Sábana. |
| Excel y errores de identidad | Ocho combinaciones de plantilla original sin identificación válida, otra sección, orden cambiado o lista modificada entre vista y guardado: cero escrituras. Cero y vacíos se comportaron de forma distinta. |
| Guardado atómico | Se ejecutaron las dos funciones SQL contra tablas con datos ficticios y políticas auxiliares. Se conservó el cero, se corrigió asistencia y se revirtió íntegramente un lote por conflicto o regla inválida. Las funciones no están habilitadas en Supabase compartido por este cambio. |
| Separación de responsables | Diez comprobaciones con dos docentes ficticios: lectura, creación, edición y borrado propios y rechazo de cambios de pertenencia. No valida las políticas efectivas del servicio alojado. |
| Currículo y parciales | Reglas P1–P3 comprobadas para los seis grados; 2.º no ofrece Inglés, Optativa ni recuperación. En el ensayo de 5.º, 40 boletines P2 distintos, una página por estudiante con tres firmas; alumnos sin notas o sin observación aprobada quedaron fuera. |
| Traslado | La prueba de reglas confirmó asistencia al día inclusive, inclusión de notas disponibles, aceptación de faltantes sin promedios ni portada anual, y exclusión de periodos posteriores. Las calificaciones son las registradas al preparar el traslado; no se reconstruye un historial de versiones. |
| P4 y cierre anual | Se excluye al estudiante sin una observación aprobada o sin portada P4 aprobada; P3 no la sustituye. La impresión se bloqueó si se retiró la aprobación después de previsualizar. |
| Formatos MINERD | Chromium presentó los modelos de 1.º a 6.º con ambas caras correctas. Se verificaron seis PDF de dos páginas Carta horizontal. La Sábana de 40 ocupó dos páginas al 100 % y una al 80 %. Falta prueba física. |

## Repetir las pruebas nuevas de reglas

Ejecutar solo en un clon desechable, sin URL, claves ni variables del entorno real.

```sh
npm install --no-save --package-lock=false tsx@4.23.16 @electric-sql/pglite@0.6.4
node --require ./tests/entorno-piloto.local.cjs --import tsx ./tests/piloto-reglas.local.ts
node supabase/tests/guardado-atomico.local.mjs
node supabase/tests/responsables-aislamiento.local.mjs
```

La prueba Node usa una medición ficticia del texto para examinar reglas; no
sustituye la prueba de impresión de Chromium. La interfaz se probó con un
adaptador de datos ficticios, no con la API alojada.

## Antes de usar datos reales

1. Validar estructura, permisos, reglas de acceso y restricciones efectivas de
   secciones, estudiantes, notas, asistencia y textos en una instancia aislada,
   usando una exportación autorizada sin registros ni credenciales. Las
   migraciones del repositorio no incluyen el esquema base completo.
2. Verificar una copia cifrada reciente y demostrar la recuperación en un entorno
   autorizado y aislado. La suma de la copia de Drive del día 21 coincide, pero no
   se restauró ese archivo real. La prueba de restauración fue ficticia.
3. Confirmar en papel el tamaño, firmas y dúplex; completar el ensayo guiado
   únicamente por la guía con un docente voluntario y datos ficticios.
4. Presentar el paquete para aprobación separada: funciones de guardado de
   notas y asistencia, regla de responsables y plan de verificación y retorno.
   Los tres SQL siguen en `supabase/proposals/`, fuera de las migraciones
   automáticas. No abrir inscripciones ni habilitar escrituras reales por este
   ensayo.
