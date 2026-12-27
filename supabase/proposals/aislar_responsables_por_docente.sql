-- Propuesta de revisión; no forma parte de migrations/ ni se aplica al desplegar.
-- La propiedad del responsable no autoriza el acceso al expediente del estudiante.
-- La política restrictiva se combina con las reglas existentes mediante AND.
begin;

drop policy if exists responsables_requiere_estudiante_propio
  on public.responsables_estudiante;

create policy responsables_requiere_estudiante_propio
  on public.responsables_estudiante
  as restrictive
  for all
  to public
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.estudiantes as estudiante
      where estudiante.id = responsables_estudiante.estudiante_id
        and estudiante.user_id = (select auth.uid())
    )
  )
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.estudiantes as estudiante
      where estudiante.id = responsables_estudiante.estudiante_id
        and estudiante.user_id = (select auth.uid())
    )
  );

commit;
