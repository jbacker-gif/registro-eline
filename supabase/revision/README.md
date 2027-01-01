# Lista compartida de Primaria · prueba controlada

Esta revisión no habilita cuentas de forma automática. No pertenece al conjunto de migraciones de despliegue. No ejecutar en una base compartida sin aprobación, respaldo, verificación de los contratos de guardado seguro y prueba de integración aislada.

## Preparación aislada
- En una réplica de estructura sin datos, verificar que existen el guardado seguro activo y el guardado de notas por UUID, curso y cambios JSONB. El guardado debe comprobar auth.uid(), considerar la lista y sección del titular y devolver el número exacto de celdas. Probar conflictos con la digitación y Excel, incluidos los alias de materia.
- Aplicar equipo.sql una vez, como transacción. El esquema eline_equipo es privado: no agregarlo a esquemas expuestos. La única entrada es el RPC autenticado eline_equipo_v1. No usar datos del cliente ni el rol en perfiles para dar privilegios. No modificar las políticas de acceso existentes.
- Un administrador de la base inscribe únicamente UUID verificados y autorizados en eline_equipo.cuentas. Una cuenta distinta para ADSP con revision=true; los dos docentes con revision=false, correo verificado y el mismo colegio_id. Verificar esta pertenencia con el centro, no confiar en un nombre de centro coincidente ni cambiar perfiles automáticamente. No se crean cuentas, invitaciones por correo, cobros ni suscripciones.
- En /dashboard/equipo el rotativo crea un código de un uso que caduca en 24 horas. El titular lo utiliza para la sección, área y período elegidos. ADSP confirma ambas cuentas con un canal oficial del centro antes de validar. El rotativo debe aceptar desde su cuenta. El código no reemplaza la autenticación ni otorga permisos.
- Solo se muestra alumnado activo de la sección. La entrega contiene C1, C2 y C3. Se devuelve para corrección antes de incorporar. El titular no edita los valores entregados: incorpora a través del guardado seguro; si hay notas previas, se detiene todo el lote. Las notas incorporadas siguen el circuito normal de Boletines; no se aprueban observaciones automáticamente.
- El titular o ADSP puede retirar acceso. Se conservan las entregas, no se copia el padrón. La consulta vuelve a comprobar la vigencia al recuperar el foco y cada 30 segundos; las operaciones de servidor se autorizan en cada llamada. Nada puede retirar información ya vista. La autorización termina al cierre escolar.
- Antes de cualquier apertura: probar con Auth/PostgREST reales en aislamiento, establecer retención de borradores y auditoría y confirmar cuentas participantes. No mezclar con secciones independientes preexistentes.

## Pausa
Revocar EXECUTE de public.eline_equipo_v1(text,jsonb) a authenticated y deshabilitar las cuentas del piloto en el esquema privado. No borrar datos ni restaurar sobre calificaciones ya incorporadas. Revertir la interfaz por separado.
