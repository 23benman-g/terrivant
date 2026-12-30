-- Provision only on the approved Supabase project. No client table grants.
begin;
create schema if not exists terrivant;
revoke all on schema terrivant from public, anon, authenticated;
create table if not exists terrivant.server_keys (
 key_digest bytea primary key check(octet_length(key_digest) = 32)
);
create table if not exists terrivant.documents (
 key text primary key check(length(key) between 1 and 220),
 value jsonb not null,
 revision bigint not null default 1,
 updated_at timestamptz not null default now()
);
alter table terrivant.server_keys enable row level security;
alter table terrivant.documents enable row level security;
revoke all on all tables in schema terrivant from public,anon,authenticated;
create or replace function public.terrivant_store(secret text, operation text, k text, v jsonb, expected bigint)
returns jsonb
language plpgsql security definer set search_path = ''
as $fn$
declare result jsonb;
begin
 if secret is null or length(secret)<48 or not exists (
   select 1 from terrivant.server_keys where key_digest=sha256(convert_to(secret,'UTF8'))
 ) then raise exception 'Access denied' using errcode='42501'; end if;
 if operation='read' then
  select jsonb_build_object('value',value,'revision',revision) into result from terrivant.documents where key=k;
  return result;
 elsif operation='alerts' then
  select coalesce(jsonb_agg(value),'[]'::jsonb) into result from terrivant.documents
  where key like 'alerts/%' and (value->>'enabled'='true' or value->>'priority'='true');
  return result;
 elsif operation='write' and k is not null and v is not null then
  if expected is null then
   insert into terrivant.documents (key,value) values(k,v) on conflict do nothing;
  else
   update terrivant.documents set value=v,revision=revision+1,updated_at=now() where key=k and revision=expected;
  end if;
  return to_jsonb(found);
 end if;
 raise exception 'Invalid request';
end;
$fn$;
revoke all on function public.terrivant_store(text,text,text,jsonb,bigint) from public,anon,authenticated;
grant execute on function public.terrivant_store(text,text,text,jsonb,bigint) to anon;
commit;
