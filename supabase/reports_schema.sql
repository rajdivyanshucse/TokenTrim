-- Reference schema for TokenTrim's Supabase `reports` table
create table if not exists public.reports (
  id uuid primary key,
  email text not null,
  company_name text,
  role text,
  spend_band text,
  workload jsonb not null,
  results jsonb not null,
  created_at timestamptz not null default now()
);
