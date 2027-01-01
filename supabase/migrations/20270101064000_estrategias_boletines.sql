-- La lista de acceso empieza vacía. El alta administrativa es independiente
-- de las recargas y del permiso del ejemplo; no se habilita por iniciar sesión.
SET LOCAL lock_timeout = '2s';
CREATE TABLE eline_ia_piloto.acceso_boletines (
  docente uuid PRIMARY KEY REFERENCES eline_ia_piloto.cupos(docente) ON DELETE CASCADE,
  activo boolean NOT NULL DEFAULT false
);
CREATE TABLE eline_ia_piloto.operaciones (
  docente uuid NOT NULL REFERENCES eline_ia_piloto.cupos(docente) ON DELETE CASCADE,
  solicitud uuid NOT NULL,
  recibo uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  desde timestamptz NOT NULL DEFAULT clock_timestamp(),
  focos text[] NOT NULL CHECK (cardinality(focos) BETWEEN 1 AND 6),
  estado text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','confirmado','liberado')),
  tokens integer NOT NULL DEFAULT 0,
  proveedor_id text UNIQUE,
  CHECK ((estado='confirmado' AND tokens BETWEEN 1 AND 2560 AND proveedor_id IS NOT NULL)
      OR (estado<>'confirmado' AND tokens=0 AND proveedor_id IS NULL)),
  PRIMARY KEY(docente,solicitud)
);
CREATE UNIQUE INDEX una_reserva_boletines ON eline_ia_piloto.operaciones(docente) WHERE estado='pendiente';
ALTER TABLE eline_ia_piloto.acceso_boletines ENABLE ROW LEVEL SECURITY;
ALTER TABLE eline_ia_piloto.operaciones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON eline_ia_piloto.acceso_boletines,eline_ia_piloto.operaciones FROM PUBLIC,anon,authenticated;

-- El servidor nunca recibe notas ni textos de alumnos. Saldo base y recargas
-- siguen en v1; el libro de operaciones solo descuenta las nuevas consultas.
CREATE FUNCTION public.eline_ia_boletines_v1(clave text, accion text, numero integer DEFAULT 0,
  pedido uuid DEFAULT NULL, focos text[] DEFAULT NULL, ticket uuid DEFAULT NULL,
  consumo integer DEFAULT NULL, propuestas jsonb DEFAULT NULL, generacion text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  propio uuid := auth.uid();
  base jsonb;
  banco jsonb;
  habilitado boolean;
  usados integer;
  retenidos integer;
  saldo integer;
  faltan text[];
  op eline_ia_piloto.operaciones%ROWTYPE;
BEGIN
  IF accion IS NULL OR accion NOT IN ('saldo','reservar','confirmar','sin_cargo') OR
     (accion <> 'saldo' AND numero IS DISTINCT FROM 0) THEN
    RAISE EXCEPTION 'Operación inválida';
  END IF;
  -- Verifica la sesión y credencial del servidor. Mantiene FOR UPDATE sobre
  -- el mismo cupo hasta el commit (también frente a recargas concurrentes).
  base := public.eline_ia_recargas_v1(clave,numero);
  IF base->>'estado' IS DISTINCT FROM 'piloto' THEN RETURN jsonb_build_object('estado','local'); END IF;
  SELECT c.biblioteca, EXISTS (SELECT 1 FROM eline_ia_piloto.acceso_boletines a
    WHERE a.docente=propio AND a.activo) AND c.confirmado_at IS NOT NULL
    INTO banco, habilitado FROM eline_ia_piloto.cupos c WHERE c.docente=propio;
  SELECT coalesce(sum(o.tokens),0), count(*) FILTER (WHERE o.estado='pendiente')*2560
    INTO usados,retenidos FROM eline_ia_piloto.operaciones o WHERE o.docente=propio;
  saldo := (base->>'saldo')::integer - usados;
  retenidos := retenidos + (base->>'retenidos')::integer;
  IF accion='saldo' THEN
    RETURN base || jsonb_build_object('saldo',saldo,'retenidos',retenidos,'boletines',habilitado,
      'banco',CASE WHEN habilitado THEN banco ELSE '{}'::jsonb END);
  END IF;
  IF pedido IS NULL THEN RAISE EXCEPTION 'Falta solicitud'; END IF;
  SELECT * INTO op FROM eline_ia_piloto.operaciones o WHERE o.docente=propio AND o.solicitud=pedido;
  IF accion='reservar' THEN
    IF habilitado IS NOT TRUE THEN RETURN jsonb_build_object('estado','local'); END IF;
    IF focos IS NULL OR cardinality(focos) NOT BETWEEN 1 AND 6 OR
      (SELECT count(DISTINCT f) FROM unnest(focos) f WHERE f ~ '^[1-6]:[0-7]:[1-3]:[0-2]$') <> cardinality(focos)
      THEN RAISE EXCEPTION 'Catálogo inválido'; END IF;
    SELECT array_agg(f ORDER BY f) INTO faltan FROM unnest(focos) f WHERE NOT (banco ? f);
    IF faltan IS NULL THEN RETURN jsonb_build_object('estado','cache','actividades',banco,'tokens',0); END IF;
    IF op.recibo IS NOT NULL OR retenidos>0 OR saldo<2560 OR
       (SELECT count(*) FROM eline_ia_piloto.operaciones o WHERE o.docente=propio
        AND o.desde>now()-interval '24 hours')>=20 THEN
      RETURN jsonb_build_object('estado','local');
    END IF;
    INSERT INTO eline_ia_piloto.operaciones(docente,solicitud,focos) VALUES(propio,pedido,faltan)
      RETURNING * INTO op;
    RETURN jsonb_build_object('estado','reservado','ticket',op.recibo,'faltan',faltan);
  END IF;
  IF op.recibo IS NULL OR ticket IS DISTINCT FROM op.recibo OR op.estado<>'pendiente' THEN
    RAISE EXCEPTION 'Reserva no disponible';
  END IF;
  IF accion='sin_cargo' THEN
    UPDATE eline_ia_piloto.operaciones SET estado='liberado' WHERE recibo=ticket;
    RETURN jsonb_build_object('estado','local');
  END IF;
  IF consumo IS NULL OR consumo NOT BETWEEN 1 AND 2560 OR consumo>saldo OR generacion IS NULL OR
      generacion !~ '^[a-zA-Z0-9._:-]{1,160}$' OR propuestas IS NULL OR jsonb_typeof(propuestas)<>'object' OR
      (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(propuestas) k) IS DISTINCT FROM op.focos OR
      EXISTS(SELECT 1 FROM jsonb_each(propuestas) q WHERE banco ? q.key OR jsonb_typeof(q.value)<>'string'
        OR length(q.value::text) NOT BETWEEN 3 AND 160)
      THEN RAISE EXCEPTION 'Respuesta inválida'; END IF;
  -- Acreditación de actividad y débito inseparables, incluso si se pierde
  -- la respuesta HTTP. La siguiente solicitud encontrará la actividad sin pagar.
  UPDATE eline_ia_piloto.operaciones SET estado='confirmado',proveedor_id=generacion,tokens=consumo
    WHERE recibo=ticket;
  UPDATE eline_ia_piloto.cupos SET biblioteca=banco||propuestas WHERE docente=propio;
  RETURN jsonb_build_object('estado','confirmado','actividades',banco||propuestas,'tokens',consumo);
END;
$$;
REVOKE ALL ON FUNCTION public.eline_ia_boletines_v1(text,text,integer,uuid,text[],uuid,integer,jsonb,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.eline_ia_boletines_v1(text,text,integer,uuid,text[],uuid,integer,jsonb,text) TO authenticated;
