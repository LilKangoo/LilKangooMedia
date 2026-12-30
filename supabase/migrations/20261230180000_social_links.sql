create table public.lkm_social_connections (
  slot text primary key,
  sealed text not null,
  expires_at timestamptz
);
alter table public.lkm_social_connections enable row level security;
revoke all on public.lkm_social_connections from public, anon, authenticated;
grant select,insert,update,delete on public.lkm_social_connections to service_role;
create index lkm_social_expiry on public.lkm_social_connections(expires_at) where expires_at is not null;
