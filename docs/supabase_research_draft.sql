-- DESIGN DRAFT ONLY. Not executed against Supabase.
-- RLS has no public policies: service-role backend integration is a later task.
create table if not exists public.bts_research_records (
  id text primary key, body jsonb not null, revision integer not null check (revision > 0),
  hash text not null, updated_at timestamptz not null default now()
);
create table if not exists public.bts_research_versions (
  id bigint generated always as identity primary key,
  record_id text not null references public.bts_research_records(id),
  revision integer not null, body jsonb not null, created_at timestamptz not null default now(),
  unique(record_id, revision)
);
create table if not exists public.bts_research_candidates (
  id text primary key, body jsonb not null
);
create table if not exists public.bts_research_drafts (
  id text primary key, body jsonb not null
);
create table if not exists public.bts_research_draft_sources (
  draft_id text references public.bts_research_drafts(id),
  record_id text references public.bts_research_records(id),
  evidence_hash text not null, primary key(draft_id, record_id)
);
create table if not exists public.bts_research_reviews (
  id text primary key, entity_type text not null check (entity_type in ('record','draft')),
  entity_id text not null, body jsonb not null, created_at timestamptz not null default now()
);
create table if not exists public.bts_research_audit (
  id bigint generated always as identity primary key, event text not null,
  body jsonb not null, created_at timestamptz not null default now()
);
create table if not exists public.bts_research_jobs (
  id text primary key, body jsonb not null
);
alter table public.bts_research_records enable row level security;
alter table public.bts_research_versions enable row level security;
alter table public.bts_research_candidates enable row level security;
alter table public.bts_research_drafts enable row level security;
alter table public.bts_research_draft_sources enable row level security;
alter table public.bts_research_reviews enable row level security;
alter table public.bts_research_audit enable row level security;
alter table public.bts_research_jobs enable row level security;
create index if not exists bts_research_reviews_entity_idx
  on public.bts_research_reviews(entity_type,entity_id,created_at desc);
