# ELINE-IA: prueba de estrategias GPT-5 (30-12-2026)

## Alcance
18 casos sintéticos, tres por grado de primaria; competencias C1, C2 y C3, períodos P1–P4. El motor evaluó las calificaciones en el entorno aislado, incluida nota cero, recuperación y consolidación. Los identificadores enviados son aleatorios y no corresponden a estudiantes; ni calificaciones ni el resumen entran en el mensaje al modelo.

GPT-5 (Vercel AI Gateway, proveedor Azure) ofreció una actividad en cada caso mediante tres lotes de seis. Se usó Playground en la cuenta de ADSP; el primer lote tenía una conversación previa también ficticia, los dos restantes fueron independientes. Todos los resultados se conservaron textualmente sin regenerar. La validación local comprobó los IDs, el contrato JSON, el límite de actividad, términos prohibidos y el espacio del boletín. Los 18 resultados pasaron el filtro estructural. Esto no certifica pertinencia pedagógica ni ausencia universal de alucinaciones. Por ejemplo, el docente debe adaptar la actividad motriz F06 a las condiciones de seguridad del aula; F07 requiere pulir capitalización; F17 no debe implicar que agua filtrada sea potable.

No se modificaron datos, Supabase, producción, credenciales ni configuración de Vercel. El adaptador HTTP se preparó con autenticación externa (credencial autorizada), modelo fijo, JSON Schema, razonamiento mínimo, máximo 2.000 tokens de salida por lote, sin reintentos automáticos. La llamada directa del conector fue rechazada con 401, sin facturación; la prueba real se realizó en Playground. La ruta de revisión muestra una instantánea de resultados reales, no consume nuevos tokens. No se expone una ruta pública de inferencia ni se activa la IA para docentes.

## Reproducción privada y límites
- `node --test scripts/test-estrategias-gpt5.mjs`: pruebas de contrato y transporte con mock.
- `node --experimental-strip-types scripts/qa-gpt5-estrategias.mjs preparar <carpeta>`: genera los focos ficticios de cada lote y la correspondencia local.
- `node --experimental-strip-types scripts/qa-gpt5-estrategias.mjs validar <carpeta>`: valida respuestas originales JSON obtenidas mediante una sesión autorizada de AI Gateway y ensambla las observaciones.
- Visualización de los resultados en `/revision/estrategias-gpt5`.
- Antes de activar el servicio real: validar credencial OIDC de proyecto o API existente, autenticar a cada docente, autorización de sección en servidor, presupuesto/ledger transaccional e idempotencia, control de abuso, reintentos explícitos, aprobación del docente y validación física de boletín. No aceptar prompts arbitrarios del cliente.
- Referencias: https://vercel.com/docs/ai-gateway/authentication-and-byok/oidc y https://vercel.com/docs/ai-gateway/sdks-and-apis/openai-chat-completions/chat-completions.
