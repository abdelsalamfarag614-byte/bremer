-- سيستم باب بريمر: كل البيانات في docs، والصلاحيات في staff
create schema if not exists private;
create table public.staff(user_id uuid primary key references auth.users(id) on delete cascade, name text not null unique, role text not null check(role in('owner','door','hall','off')), created_at timestamptz not null default now());
create table public.docs(col text not null, id text not null, data jsonb not null default '{}', updated_at timestamptz not null default now(), primary key(col,id), check(jsonb_typeof(data)='object' and pg_column_size(data)<60000 and length(col)<100 and length(id)<100));
create table public.door_locks(k text primary key, holder text not null, until timestamptz not null);
create table public.setup(code_hash text primary key, used boolean not null default false);

create function private.my_role() returns text language sql stable security definer set search_path='' as $$ select role from public.staff where user_id=(select auth.uid()) $$;
revoke all on function private.my_role() from public;
grant usage on schema private to authenticated;
grant execute on function private.my_role() to authenticated;

alter table public.staff enable row level security;
alter table public.docs enable row level security;
alter table public.door_locks enable row level security;
alter table public.setup enable row level security;
revoke all on public.staff,public.docs,public.door_locks,public.setup from anon,authenticated;
grant select on public.staff to authenticated;
grant select,insert,update,delete on public.docs to authenticated;
grant all on public.staff,public.docs,public.door_locks,public.setup to service_role;

create policy staff_read on public.staff for select to authenticated using(user_id=(select auth.uid()) or (select private.my_role())='owner');
create policy docs_read on public.docs for select to authenticated using((select private.my_role()) in('owner','door','hall'));
create policy docs_add on public.docs for insert to authenticated with check((select private.my_role())='owner' or (col<>'config' and (select private.my_role()) in('door','hall')));
create policy docs_edit on public.docs for update to authenticated using((select private.my_role())='owner' or (col<>'config' and (select private.my_role()) in('door','hall'))) with check((select private.my_role())='owner' or (col<>'config' and (select private.my_role()) in('door','hall')));
create policy docs_del on public.docs for delete to authenticated using((select private.my_role())='owner');

-- دمج جزء من البيانات من غير ما يمسح تعديل جهاز تاني
create function public.doc_merge(c text,i text,p jsonb) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update public.docs d set updated_at=now(), data=d.data||(select coalesce(jsonb_object_agg(k, case when jsonb_typeof(v)='object' and jsonb_typeof(d.data->k)='object' then (d.data->k)||v else v end),'{}') from jsonb_each(p) as e(k,v)) where d.col=c and d.id=i;
 return found;
end $$;
-- قفل قصير: بيرجع 0 لو أخدته، أو كام مللي ثانية تستنى
create function public.door_lock(h text,ttl int) returns int language plpgsql security definer set search_path='' as $$
declare u timestamptz;
begin
 if coalesce(private.my_role(),'off')='off' then raise exception 'denied' using errcode='42501'; end if;
 insert into public.door_locks as l values('door',h,clock_timestamp()+least(ttl,5000)*interval '1 ms')
  on conflict(k) do update set holder=excluded.holder,until=excluded.until where l.holder=excluded.holder or l.until<clock_timestamp();
 if found then return 0; end if;
 select until into u from public.door_locks where k='door';
 return greatest(50,ceil(extract(epoch from u-clock_timestamp())*1000))::int;
end $$;
revoke all on function public.doc_merge(text,text,jsonb),public.door_lock(text,int) from public,anon;
grant execute on function public.doc_merge(text,text,jsonb),public.door_lock(text,int) to authenticated;
alter publication supabase_realtime add table public.docs;
