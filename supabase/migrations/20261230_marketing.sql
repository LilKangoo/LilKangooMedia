-- Single-owner queue. A conditional UPDATE on revision claims work before I/O.
create table public.lkm_marketing (
 id integer primary key check (id=1),
 revision bigint not null default 0,
 next_due timestamptz,
 payload jsonb not null default '{}' check(jsonb_typeof(payload)='object')
);
alter table public.lkm_marketing enable row level security;
revoke all on public.lkm_marketing from public, anon, authenticated;
grant select,update on public.lkm_marketing to service_role;
insert into public.lkm_marketing(id) values(1);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('lkm-marketing','lkm-marketing',false,52428800,
array['image/jpeg','image/png','image/webp','video/mp4','video/webm','audio/mpeg','audio/ogg','audio/mp4']);
create policy "marketing admin insert" on storage.objects for insert to authenticated
with check (bucket_id='lkm-marketing' and public.lkm_is_admin() and name ~ '^[a-z0-9-]+/[0-9a-f-]{36}$');
create policy "marketing admin read" on storage.objects for select to authenticated
using (bucket_id='lkm-marketing' and public.lkm_is_admin());
