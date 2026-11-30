revoke execute on function public.eline_proteger_registro_cerrado() from anon, authenticated;

create index if not exists boletin_observaciones_seccion_idx
  on public.boletin_observaciones (seccion_id);

create index if not exists boletin_observaciones_aprobado_por_idx
  on public.boletin_observaciones (aprobado_por);
