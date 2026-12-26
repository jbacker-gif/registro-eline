-- Aplicar solamente con aprobación y respaldo del proyecto compartido.
-- La política de propiedad existente y el disparador de año cerrado siguen aplicando.
begin;
create policy eline_informes_borrar_solo_textos_portada
  on public.boletin_informes as restrictive for delete to authenticated
  using (tipo in ('informe_avance', 'observacion_general'));
grant delete on table public.boletin_informes to authenticated;
commit;
