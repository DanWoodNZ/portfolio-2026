-- =====================================================================
-- WoodOS Unified Schema (Web @ danrwood.com/os & os.danrwood.com + iOS)
-- Run once in Supabase SQL Editor: https://supabase.com/dashboard
-- =====================================================================

-- 1. Notes
CREATE TABLE IF NOT EXISTS public.os_notes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'fun' CHECK (category IN ('fun', 'work', 'life')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Daily Habits
CREATE TABLE IF NOT EXISTS public.os_habits (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  last_completed_day TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Daily Tasks
CREATE TABLE IF NOT EXISTS public.os_tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  is_completed BOOLEAN NOT NULL DEFAULT false,
  source TEXT NOT NULL DEFAULT 'local',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Books (Goodreads TBR & Finished + Drop-in URL imports)
CREATE TABLE IF NOT EXISTS public.os_books (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT 'Unknown Author',
  published_year TEXT NOT NULL DEFAULT '',
  genres JSONB NOT NULL DEFAULT '[]'::jsonb,
  synopsis TEXT NOT NULL DEFAULT '',
  cover_url TEXT NOT NULL DEFAULT '',
  goodreads_url TEXT NOT NULL DEFAULT '',
  shelf TEXT NOT NULL DEFAULT 'tbr' CHECK (shelf IN ('tbr', 'finished')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Weight Tracker Entries (MyFitnessPal import + new logs + R2/Storage photos)
CREATE TABLE IF NOT EXISTS public.os_weight_entries (
  id TEXT PRIMARY KEY,
  recorded_date DATE NOT NULL,
  weight_lbs NUMERIC(6, 2) NOT NULL,
  photo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_os_weight_date ON public.os_weight_entries (recorded_date DESC);

-- 6. Sleep Summaries (Synced from iOS HealthKit & Nightstand sessions)
CREATE TABLE IF NOT EXISTS public.os_sleep_logs (
  recorded_date DATE PRIMARY KEY,
  asleep_minutes INTEGER NOT NULL DEFAULT 0,
  in_bed_minutes INTEGER NOT NULL DEFAULT 0,
  quality_percent INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. Step Summaries (Synced from iOS HealthKit)
CREATE TABLE IF NOT EXISTS public.os_step_logs (
  recorded_date DATE PRIMARY KEY,
  steps INTEGER NOT NULL DEFAULT 0,
  goal INTEGER NOT NULL DEFAULT 10000,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. Alarms (Mirrored from iOS AlarmKit / Sleep tab)
CREATE TABLE IF NOT EXISTS public.os_alarms (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL DEFAULT 'Alarm',
  hour INTEGER NOT NULL,
  minute INTEGER NOT NULL,
  is_pm BOOLEAN NOT NULL DEFAULT false,
  repeat_days JSONB NOT NULL DEFAULT '[false,true,true,true,true,true,false]'::jsonb,
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  sound_title TEXT NOT NULL DEFAULT 'Sweet lullaby',
  math_difficulty TEXT NOT NULL DEFAULT 'Medium',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. WoodFinancial Unified Snapshot & Entities
CREATE TABLE IF NOT EXISTS public.os_finance_snapshots (
  id TEXT PRIMARY KEY DEFAULT 'latest',
  net_worth NUMERIC(12, 2) NOT NULL DEFAULT 0,
  monthly_income NUMERIC(12, 2) NOT NULL DEFAULT 0,
  monthly_expenses NUMERIC(12, 2) NOT NULL DEFAULT 0,
  monthly_surplus NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_debt NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_assets NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable Row Level Security on all WoodOS tables
ALTER TABLE public.os_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.os_habits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.os_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.os_books ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.os_weight_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.os_sleep_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.os_step_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.os_alarms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.os_finance_snapshots ENABLE ROW LEVEL SECURITY;

-- Policies: Restrict direct client access to authenticated sessions (or service-role API routes).
-- NOTE: Server-side Next.js API routes using SUPABASE_SERVICE_ROLE_KEY bypass RLS securely behind your PIN cookie.
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'os_notes', 'os_habits', 'os_tasks', 'os_books',
    'os_weight_entries', 'os_sleep_logs', 'os_step_logs',
    'os_alarms', 'os_finance_snapshots'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "WoodOS authenticated access" ON public.%I;', tbl);
    EXECUTE format(
      'CREATE POLICY "WoodOS authenticated access" ON public.%I FOR ALL TO authenticated USING (true) WITH CHECK (true);',
      tbl
    );
  END LOOP;
END $$;
