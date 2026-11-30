create or replace function public.eline_ai_editar_configuracion(p_user_id uuid,p_proveedor text,p_accion text,p_modelo text default null)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_user_id is null or p_proveedor is null or p_proveedor not in ('openai','gemini','anthropic') or p_accion is null or p_accion not in ('predeterminar','modelo') then
 raise exception 'Configuracion invalida' using errcode='22023';
 end if;
 if p_modelo is not null and (length(p_modelo)>120 or p_modelo !~ '^[A-Za-z0-9._:/-]+$') then raise exception 'Modelo invalido' using errcode='22023'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,0));
 if not exists(select 1 from public.ia_configuraciones c where c.user_id=p_user_id and c.proveedor=p_proveedor and c.activo and c.vault_secret_id is not null) then return false; end if;
 if p_accion='predeterminar' then
 update public.ia_configuraciones c set predeterminado=false, actualizado_en=now() where c.user_id=p_user_id and c.predeterminado and c.proveedor<>p_proveedor;
 update public.ia_configuraciones c set predeterminado=true, actualizado_en=now() where c.user_id=p_user_id and c.proveedor=p_proveedor and c.activo;
 else
 update public.ia_configuraciones c set modelo=p_modelo, actualizado_en=now() where c.user_id=p_user_id and c.proveedor=p_proveedor and c.activo;
 end if;
 return found;
end; $$;
revoke all on function public.eline_ai_editar_configuracion(uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.eline_ai_editar_configuracion(uuid,text,text,text) to service_role;