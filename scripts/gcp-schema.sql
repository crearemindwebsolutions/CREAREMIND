-- Creare Mind Portable PostgreSQL Schema (Cloud SQL / Oracle / Supabase)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text,
  plan text,
  billing text,
  plan_selected_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_id text NOT NULL,
  resource_type text NOT NULL,
  url text NOT NULL,
  original_filename text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS media_resource_type_created_idx ON public.media (resource_type, created_at DESC);
CREATE INDEX IF NOT EXISTS media_public_id_idx ON public.media (public_id);
CREATE INDEX IF NOT EXISTS media_resource_filename_idx ON public.media (resource_type, original_filename);
