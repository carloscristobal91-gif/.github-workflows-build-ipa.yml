-- =====================================================================
-- IG Agent Studio — esquema Supabase / PostgreSQL con RLS
-- Ejecutar completo en: Supabase Dashboard > SQL Editor
-- =====================================================================
create extension if not exists "pgcrypto";

-- ---------- Utilidad: updated_at automático ----------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 1. brand_profiles — memoria base del agente (1 por usuario)
-- ---------------------------------------------------------------------
create table if not exists public.brand_profiles (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null unique references auth.users(id) on delete cascade,
  niche            text,
  target_audience  text,
  main_offer       text,
  tone_of_voice    text,
  forbidden_words  text[] not null default '{}',
  content_pillars  jsonb  not null default '[]'::jsonb,
  updated_at       timestamptz not null default now()
);
drop trigger if exists trg_brand_profiles_updated on public.brand_profiles;
create trigger trg_brand_profiles_updated before update on public.brand_profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 2. content_library — historial y activos generados
-- ---------------------------------------------------------------------
create table if not exists public.content_library (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users(id) on delete cascade,
  skill_type        text not null check (skill_type in ('reel','carousel','story','caption','dm','comment')),
  title             text not null,
  raw_output        jsonb not null default '{}'::jsonb,
  humanized_output  text,
  hook_score        int check (hook_score between 0 and 10),
  status            text not null default 'idea' check (status in ('idea','draft','scheduled','published')),
  created_at        timestamptz not null default now()
);
create index if not exists idx_content_library_user_created on public.content_library (user_id, created_at desc);
create index if not exists idx_content_library_user_type    on public.content_library (user_id, skill_type);

-- ---------------------------------------------------------------------
-- 3. weekly_plans — calendario editorial
-- ---------------------------------------------------------------------
create table if not exists public.weekly_plans (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users(id) on delete cascade,
  week_start_date       date not null,
  day_of_week           int  not null check (day_of_week between 0 and 6), -- 0 = lunes
  format                text,
  topic                 text,
  best_time             text,
  engagement_checklist  jsonb not null default '{}'::jsonb,
  content_id            uuid references public.content_library(id) on delete set null,
  unique (user_id, week_start_date, day_of_week)
);
create index if not exists idx_weekly_plans_user_week on public.weekly_plans (user_id, week_start_date);

-- ---------------------------------------------------------------------
-- 4. viral_outliers — análisis de referentes
-- ---------------------------------------------------------------------
create table if not exists public.viral_outliers (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null references auth.users(id) on delete cascade,
  competitor_handle      text not null,
  reel_topic             text not null,
  views                  bigint not null default 0,
  account_median_views   bigint not null default 0,
  outlier_ratio          numeric(10,2) not null default 0,
  detected_hook_formula  text,
  adapted_idea           text,
  created_at             timestamptz not null default now()
);
create index if not exists idx_viral_outliers_user_ratio on public.viral_outliers (user_id, outlier_ratio desc);

-- ---------------------------------------------------------------------
-- 5. account_audits — auditorías de perfil y métricas mensuales
-- ---------------------------------------------------------------------
create table if not exists public.account_audits (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  audit_type   text not null check (audit_type in ('profile','monthly_metrics')),
  score        int check (score between 0 and 100),
  input_data   jsonb not null default '{}'::jsonb,
  ai_diagnosis jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index if not exists idx_account_audits_user_type on public.account_audits (user_id, audit_type, created_at desc);

-- =====================================================================
-- ROW LEVEL SECURITY — cada usuario solo ve y modifica lo suyo
-- =====================================================================
alter table public.brand_profiles  enable row level security;
alter table public.content_library enable row level security;
alter table public.weekly_plans    enable row level security;
alter table public.viral_outliers  enable row level security;
alter table public.account_audits  enable row level security;

-- brand_profiles
drop policy if exists "brand_profiles_owner_all" on public.brand_profiles;
create policy "brand_profiles_owner_all" on public.brand_profiles
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- content_library
drop policy if exists "content_library_owner_all" on public.content_library;
create policy "content_library_owner_all" on public.content_library
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- weekly_plans (además impide enlazar contenido de otro usuario)
drop policy if exists "weekly_plans_owner_all" on public.weekly_plans;
create policy "weekly_plans_owner_all" on public.weekly_plans
  for all to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (content_id is null or exists (
      select 1 from public.content_library c
      where c.id = content_id and c.user_id = auth.uid()
    ))
  );

-- viral_outliers
drop policy if exists "viral_outliers_owner_all" on public.viral_outliers;
create policy "viral_outliers_owner_all" on public.viral_outliers
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- account_audits
drop policy if exists "account_audits_owner_all" on public.account_audits;
create policy "account_audits_owner_all" on public.account_audits
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Sin acceso para el rol anónimo
revoke all on public.brand_profiles, public.content_library, public.weekly_plans,
              public.viral_outliers, public.account_audits from anon;
grant select, insert, update, delete on public.brand_profiles, public.content_library,
              public.weekly_plans, public.viral_outliers, public.account_audits to authenticated;
