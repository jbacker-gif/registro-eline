create table public.ia_generacion_bloqueos (
 user_id uuid not null references auth.users(id) on delete cascade,
 estudiante_id uuid not null references public.estudiantes(id) on delete cascade,
 seccion_id uuid not null references public.secciones(id) on delete cascade,
 ano_escolar text not null,
 periodo text not null check(periodo in ('P1','P2','P3','P4')),
 referencia uuid not null,
 expira_en timestamptz not null,
 primary key(user_id,estudiante_id,seccion_id,ano_escolar,periodo)
);
alter table public.ia_generacion_bloqueos enable row level security;
revoke all on public.ia_generacion_bloqueos from public,anon,authenticated;
grant select,insert,update,delete on public.ia_generacion_bloqueos to service_role;
create function public.eline_ia_adquirir_bloqueo(p_user_id uuid,p_estudiante_id uuid,p_seccion_id uuid,p_ano_escolar text,p_periodo text,p_referencia uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare adquirido uuid;
begin
 if not exists(select 1 from public.estudiantes e join public.secciones s on s.id=e.seccion_id where e.id=p_estudiante_id and e.user_id=p_user_id and s.id=p_seccion_id and s.user_id=p_user_id and s.ano_escolar=p_ano_escolar and lower(s.nivel)='primaria' and lower(coalesce(e.estado,''))<>'retirado') then return false; end if;
 insert into public.ia_generacion_bloqueos as b(user_id,estudiante_id,seccion_id,ano_escolar,periodo,referencia,expira_en)
 values(p_user_id,p_estudiante_id,p_seccion_id,p_ano_escolar,p_periodo,p_referencia,now()+interval '3 minutes')
 on conflict(user_id,estudiante_id,seccion_id,ano_escolar,periodo)
 do update set referencia=excluded.referencia,expira_en=excluded.expira_en where b.expira_en<now()
 returning referencia into adquirido;
 return adquirido=p_referencia and adquirido is not null;
end;
$$;
revoke all on function public.eline_ia_adquirir_bloqueo(uuid,uuid,uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.eline_ia_adquirir_bloqueo(uuid,uuid,uuid,text,text,uuid) to service_role;
create index ia_generacion_bloqueos_estudiante_idx on public.ia_generacion_bloqueos(estudiante_id);
create index ia_generacion_bloqueos_seccion_idx on public.ia_generacion_bloqueos(seccion_id);