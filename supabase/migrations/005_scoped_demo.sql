begin;
create table public.demo_estates (
  id uuid primary key,
  owner_id uuid not null unique references auth.users(id),
  name text not null,
  last_checkin timestamptz
);
create table public.demo_records (
  id uuid primary key default gen_random_uuid(),
  estate_id uuid not null references public.demo_estates(id),
  title text not null,
  category text not null,
  unique (estate_id, title)
);
alter table public.demo_estates enable row level security;
alter table public.demo_records enable row level security;
revoke all on public.demo_estates, public.demo_records from public, anon, authenticated, service_role;
grant select, insert on public.demo_estates, public.demo_records to authenticated;
grant update(last_checkin) on public.demo_estates to authenticated;
create policy demo_owner_estate on public.demo_estates for all to authenticated
  using (owner_id = auth.uid() and auth.jwt()->'app_metadata'->>'demo_role' = 'owner'
    and id::text = auth.jwt()->'app_metadata'->>'demo_estate_id')
  with check (owner_id = auth.uid() and auth.jwt()->'app_metadata'->>'demo_role' = 'owner'
    and id::text = auth.jwt()->'app_metadata'->>'demo_estate_id');
create policy demo_reviewer_estate on public.demo_estates for select to authenticated
  using (auth.jwt()->'app_metadata'->>'demo_role' = 'reviewer'
    and id::text = auth.jwt()->'app_metadata'->>'demo_estate_id'
    and owner_id::text = auth.jwt()->'app_metadata'->>'demo_owner_id');
create policy demo_owner_records on public.demo_records for all to authenticated
  using (exists (select 1 from public.demo_estates e where e.id = estate_id and e.owner_id = auth.uid()))
  with check (exists (select 1 from public.demo_estates e where e.id = estate_id and e.owner_id = auth.uid()));
commit;
