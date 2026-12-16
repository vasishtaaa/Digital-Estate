begin;

alter table public.emergency_cards
  add column if not exists emergency_contacts jsonb not null default '[]'::jsonb,
  add column if not exists show_blood_group boolean not null default false,
  add column if not exists show_allergies boolean not null default false,
  add column if not exists show_emergency_contacts boolean not null default false;

create table if not exists public.estate_feature_records (
  id uuid primary key default gen_random_uuid(),
  estate_id uuid not null references public.estates(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  record_type text not null,
  record_key text not null,
  payload_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (estate_id, record_type, record_key)
);

create index if not exists idx_estate_feature_records_lookup
  on public.estate_feature_records(record_type, record_key);

alter table public.estate_feature_records enable row level security;
revoke all on public.estate_feature_records from public, anon, authenticated;
grant all on public.estate_feature_records to service_role;

create or replace trigger trg_estate_feature_records_updated_at
  before update on public.estate_feature_records
  for each row execute function public.set_updated_at();

commit;
