-- Offer Letters table for Creare Mind Dynamic Internship Offer Letter Generation System
create table if not exists public.offer_letters (
  id uuid primary key default gen_random_uuid(),
  intern_id text,
  offer_id text not null unique,
  intern_name text not null,
  intern_email text,
  position text not null,
  duration text not null,
  start_date date not null,
  end_date date not null,
  location text not null default 'Virtual',
  stipend text not null default '(Performance based)',
  issue_date date not null default (now() at time zone 'Asia/Kolkata')::date,
  pdf_url text,
  image_url text,
  status text not null default 'issued' check (status in ('draft', 'issued', 'revoked')),
  version integer not null default 1,
  parent_offer_id text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_offer_letters_intern_id on public.offer_letters (intern_id);
create index if not exists idx_offer_letters_intern_email on public.offer_letters (lower(intern_email));
create index if not exists idx_offer_letters_status on public.offer_letters (status);

alter table public.offer_letters enable row level security;

-- Interns can only view their own issued (non-draft, non-revoked) offer letters
create policy "Interns can view own issued offer letters"
  on public.offer_letters
  for select
  using (
    status = 'issued'
    and lower(intern_email) = lower(auth.jwt() ->> 'email')
  );
