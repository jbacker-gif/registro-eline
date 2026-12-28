# Ensayo aislado: borradores y aprobación por lote

Usar `/revision/boletines` en un despliegue no productivo, con estudiantes ficticios y sin Supabase.
El nuevo flujo de escritura por lote permanece deshabilitado por defecto en la ruta de docentes conectada.
No activar `NEXT_PUBLIC_ELINE_BATCH_DRAFTS_ISOLATED=1` salvo en un despliegue separado cuya base se haya confirmado como aislada.
No se requieren migraciones para el ensayo; no se modifica el proveedor de IA ni habilitan cobros.

1. En P2, continuar a Observaciones, seleccionar dos elegibles y simular. Deben verse dos borradores guardados y dos créditos de prueba descontados. Quienes tengan notas pendientes y quienes ya tengan texto se omiten.
2. Recargar en la misma pestaña. En P2 → Observaciones → Ver y aprobar, volver a ver los borradores y el mismo saldo. Reintentar la generación no debe incluirlos ni descontar otra vez.
3. Personalizar y guardar las revisiones. Seleccionar solo una y aprobar. La otra queda pendiente. Probar P1 y volver a P2: ni selección ni lote cruzan el período.
4. En P4 y cierre anual, generar portadas para registros completos sin portada previa. No se consumen créditos. Volver a abrir la revisión en la misma pestaña y comprobar que no se sobrescriben portadas.
5. Ejecutar `node --test scripts/observaciones-lote.test.mjs` en Node con soporte de tipos borrables. La prueba simula fallo de guardado a mitad del lote y reintento.

El saldo simulado es local. El navegador solo descuenta tras confirmarse el guardado; si se interrumpe después de escribir y antes de descontar, podría quedar un borrador sin descuento. No se cobra otra vez en el reintento. La facturación real necesitará un registro idempotente en el servidor que haga transaccionales el guardado y el cargo.
