-- Solo para cuentas autorizadas. No modifica el consumo, la reserva ni el único
-- intento del ejemplo. El cupo ampliado pertenece a la cuenta, no al dispositivo.
SET LOCAL lock_timeout = '2s';
CREATE TABLE eline_ia_piloto.recargas (
  docente uuid NOT NULL REFERENCES eline_ia_piloto.cupos(docente) ON DELETE CASCADE,
  numero smallint NOT NULL CHECK (numero IN (1, 2)),
  tokens integer NOT NULL DEFAULT 5000 CHECK (tokens = 5000),
  aplicada_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (docente, numero)
);
ALTER TABLE eline_ia_piloto.recargas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE eline_ia_piloto.recargas FROM PUBLIC, anon, authenticated;

-- 0 consulta sin acreditar. 1 y 2 son cupones de un solo uso: al repetir
-- la solicitud desde otra pestaña nunca se consume el cupón siguiente.
CREATE FUNCTION public.eline_ia_recargas_v1(clave text, numero integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  base jsonb;
  total integer;
  aplicada boolean := false;
BEGIN
  IF numero IS NULL OR numero NOT BETWEEN 0 AND 2 THEN
    RAISE EXCEPTION 'Recarga no válida' USING ERRCODE='22023';
  END IF;
  -- La función existente valida la clave y auth.uid(), comprueba activo
  -- y toma FOR UPDATE en el cupo hasta finalizar esta misma transacción.
  base := public.eline_ia_piloto_v1(clave, 'saldo');
  IF base->>'estado' IS DISTINCT FROM 'piloto' THEN
    RETURN jsonb_build_object('estado','local');
  END IF;
  SELECT count(*) INTO total FROM eline_ia_piloto.recargas r WHERE r.docente = auth.uid();
  IF numero > 0 AND numero = total + 1 THEN
    INSERT INTO eline_ia_piloto.recargas(docente,numero) VALUES (auth.uid(),numero)
    ON CONFLICT DO NOTHING;
    aplicada := FOUND;
    IF aplicada THEN total := total + 1; END IF;
  END IF;
  RETURN base || jsonb_build_object('saldo',(base->>'saldo')::integer + total * 5000,
    'recargas',total,'aplicada',aplicada);
END;
$$;
REVOKE ALL ON FUNCTION public.eline_ia_recargas_v1(text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.eline_ia_recargas_v1(text,integer) TO authenticated;
