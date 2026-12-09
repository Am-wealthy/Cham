-- ==============================================================================
-- TEACHERS PRIDE - SUPABASE DATABASE SCHEMA (ROBUST & RESILIENT)
-- Execute this entire script in Supabase Dashboard -> SQL Editor -> Run
-- ==============================================================================

-- 1. Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ------------------------------------------------------------------------------
-- 2. RESOLVE TYPE CONFLICTS (If schools.id was previously created as UUID)
-- ------------------------------------------------------------------------------
-- Drop any existing incompatible foreign key constraints first
ALTER TABLE IF EXISTS public.short_links DROP CONSTRAINT IF EXISTS short_links_school_id_fkey;
ALTER TABLE IF EXISTS public.teacher_sync_logs DROP CONSTRAINT IF EXISTS teacher_sync_logs_school_id_fkey;

-- If public.schools already exists with id as UUID, convert it safely to TEXT
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
      AND table_name = 'schools' 
      AND column_name = 'id' 
      AND data_type = 'uuid'
  ) THEN
    ALTER TABLE public.schools ALTER COLUMN id TYPE TEXT USING id::text;
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 3. SCHOOLS TABLE
-- Stores registered school profiles, credentials, branding themes, and classes
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.schools (
  id TEXT PRIMARY KEY,
  school_name TEXT NOT NULL,
  school_logo TEXT DEFAULT '',
  principal_name TEXT NOT NULL,
  admin_email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  sections JSONB DEFAULT '["Secondary"]'::jsonb,
  registered_classes JSONB DEFAULT '[]'::jsonb,
  invite_token TEXT DEFAULT '',
  theme JSONB DEFAULT '{}'::jsonb,
  school_motto TEXT DEFAULT 'Excellence, Knowledge & Virtue',
  lga TEXT DEFAULT '',
  state TEXT DEFAULT '',
  school_address TEXT DEFAULT '',
  school_contact TEXT DEFAULT '',
  google_drive_folder_id TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ensure any existing columns in schools are present (in case table existed previously)
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS school_name TEXT;
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS school_logo TEXT DEFAULT '';
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS principal_name TEXT;
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS admin_email TEXT;
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS sections JSONB DEFAULT '["Secondary"]'::jsonb;
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS registered_classes JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS invite_token TEXT DEFAULT '';
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS theme JSONB DEFAULT '{}'::jsonb;
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS school_motto TEXT DEFAULT 'Excellence, Knowledge & Virtue';
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS lga TEXT DEFAULT '';
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS state TEXT DEFAULT '';
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS school_address TEXT DEFAULT '';
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS school_contact TEXT DEFAULT '';
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS google_drive_folder_id TEXT DEFAULT '';
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS admin_sheet_url TEXT DEFAULT '';
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS public_lookup_enabled BOOLEAN DEFAULT false;
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS price_sync_only NUMERIC DEFAULT 3000;
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS price_sync_and_public_link NUMERIC DEFAULT 3500;
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS public_link_slug TEXT DEFAULT '';
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS last_synced_date TIMESTAMPTZ;
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.schools ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_schools_admin_email ON public.schools (LOWER(admin_email));
CREATE INDEX IF NOT EXISTS idx_schools_created_at ON public.schools (created_at DESC);

-- ------------------------------------------------------------------------------
-- 4. SHORT LINKS TABLE
-- Stores staff access links with 6-character short IDs and analytics click counts
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.short_links (
  id VARCHAR(10) PRIMARY KEY,
  school_id TEXT,
  school_name TEXT NOT NULL,
  school_logo TEXT DEFAULT '',
  principal_name TEXT DEFAULT '',
  admin_email TEXT DEFAULT '',
  admin_sheet_url TEXT DEFAULT '',
  google_drive_folder_id TEXT DEFAULT '',
  registered_classes JSONB DEFAULT '[]'::jsonb,
  sections JSONB DEFAULT '["Secondary"]'::jsonb,
  theme JSONB DEFAULT '{}'::jsonb,
  school_motto TEXT DEFAULT '',
  lga TEXT DEFAULT '',
  state TEXT DEFAULT '',
  school_address TEXT DEFAULT '',
  duration_option TEXT DEFAULT '24hrs',
  expires_at TIMESTAMPTZ,
  click_count INTEGER DEFAULT 0,
  last_clicked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ensure school_id in short_links is TEXT if table already existed
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
      AND table_name = 'short_links' 
      AND column_name = 'school_id' 
      AND data_type = 'uuid'
  ) THEN
    ALTER TABLE public.short_links ALTER COLUMN school_id TYPE TEXT USING school_id::text;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_short_links_school_id ON public.short_links (school_id);
CREATE INDEX IF NOT EXISTS idx_short_links_expires_at ON public.short_links (expires_at);

-- ------------------------------------------------------------------------------
-- 5. TEACHER SYNC LOGS TABLE
-- Stores live broadsheet submissions and results synced by teachers to admin
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.teacher_sync_logs (
  id TEXT PRIMARY KEY,
  school_id TEXT,
  teacher_name TEXT NOT NULL,
  class_name TEXT NOT NULL,
  class_arm TEXT DEFAULT '',
  term TEXT NOT NULL,
  academic_year TEXT NOT NULL,
  generated_sheet_url TEXT NOT NULL,
  spreadsheet_id TEXT DEFAULT '',
  sheet_title TEXT DEFAULT '',
  student_count INTEGER DEFAULT 0,
  average_percentage NUMERIC(5,2) DEFAULT 0,
  student_data JSONB DEFAULT '[]'::jsonb,
  synced_at TIMESTAMPTZ DEFAULT NOW(),
  status TEXT DEFAULT 'synced'
);

-- Ensure school_id in teacher_sync_logs is TEXT if table already existed
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
      AND table_name = 'teacher_sync_logs' 
      AND column_name = 'school_id' 
      AND data_type = 'uuid'
  ) THEN
    ALTER TABLE public.teacher_sync_logs ALTER COLUMN school_id TYPE TEXT USING school_id::text;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_sync_logs_school ON public.teacher_sync_logs (school_id);
CREATE INDEX IF NOT EXISTS idx_sync_logs_teacher ON public.teacher_sync_logs (school_id, LOWER(teacher_name));

-- ------------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY (RLS) POLICIES
-- Enable Row Level Security while ensuring authorized public & app access
-- ------------------------------------------------------------------------------
ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.short_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_sync_logs ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they were already created to prevent duplicate policy errors
DROP POLICY IF EXISTS "Allow public read for schools" ON public.schools;
DROP POLICY IF EXISTS "Allow public insert and update for schools" ON public.schools;
DROP POLICY IF EXISTS "Allow public read and write on short_links" ON public.short_links;
DROP POLICY IF EXISTS "Allow public read and write on teacher_sync_logs" ON public.teacher_sync_logs;

-- Schools: Allow registration and verification
CREATE POLICY "Allow public read for schools" ON public.schools
  FOR SELECT USING (true);

CREATE POLICY "Allow public insert and update for schools" ON public.schools
  FOR ALL USING (true) WITH CHECK (true);

-- Short links: Allow link generation and access
CREATE POLICY "Allow public read and write on short_links" ON public.short_links
  FOR ALL USING (true) WITH CHECK (true);

-- Sync logs: Multi-tenant access for teacher sync and admin monitoring
CREATE POLICY "Allow public read and write on teacher_sync_logs" ON public.teacher_sync_logs
  FOR ALL USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 7. THIRD TERM CUMULATIVE ANNUAL RESULTS & MULTI-TERM SCORES
-- Stores 1st Term, 2nd Term, and 3rd Term scores, cumulative 300 totals,
-- averages out of 100, standard Nigerian grades, remarks, class positions,
-- and promotion status.
-- ------------------------------------------------------------------------------

-- Ensure teacher_sync_logs has columns for multi-term snapshots
ALTER TABLE public.teacher_sync_logs ADD COLUMN IF NOT EXISTS term1_scores JSONB DEFAULT '{}'::jsonb;
ALTER TABLE public.teacher_sync_logs ADD COLUMN IF NOT EXISTS term2_scores JSONB DEFAULT '{}'::jsonb;
ALTER TABLE public.teacher_sync_logs ADD COLUMN IF NOT EXISTS annual_results JSONB DEFAULT '{}'::jsonb;

-- Subject-by-subject term scores table across 1st, 2nd, and 3rd terms
CREATE TABLE IF NOT EXISTS public.student_term_scores (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  school_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  student_name TEXT NOT NULL,
  class_name TEXT NOT NULL,
  academic_year TEXT NOT NULL,
  subject TEXT NOT NULL,
  term1_score NUMERIC(5,2) DEFAULT 0,
  term2_score NUMERIC(5,2) DEFAULT 0,
  term3_score NUMERIC(5,2) DEFAULT 0,
  total_score_300 NUMERIC(5,2) GENERATED ALWAYS AS (COALESCE(term1_score, 0) + COALESCE(term2_score, 0) + COALESCE(term3_score, 0)) STORED,
  average_100 NUMERIC(5,2) GENERATED ALWAYS AS (ROUND((COALESCE(term1_score, 0) + COALESCE(term2_score, 0) + COALESCE(term3_score, 0)) / 3.0, 1)) STORED,
  grade TEXT DEFAULT 'F',
  remark TEXT DEFAULT 'Fail',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(school_id, class_name, academic_year, student_id, subject)
);

CREATE INDEX IF NOT EXISTS idx_student_term_scores_lookup 
  ON public.student_term_scores (school_id, class_name, academic_year, student_id);

-- Overall Annual Summary per student (Grand Total out of subjects * 300, Cumulative Average, Position, Promotion Status)
CREATE TABLE IF NOT EXISTS public.student_annual_summaries (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  school_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  student_name TEXT NOT NULL,
  class_name TEXT NOT NULL,
  academic_year TEXT NOT NULL,
  grand_total_score NUMERIC(7,2) DEFAULT 0,
  cumulative_average NUMERIC(5,2) DEFAULT 0,
  class_position INTEGER DEFAULT 0,
  promotion_status TEXT DEFAULT 'PROMOTED TO NEXT CLASS',
  subject_summaries JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(school_id, class_name, academic_year, student_id)
);

CREATE INDEX IF NOT EXISTS idx_student_annual_summaries_rank 
  ON public.student_annual_summaries (school_id, class_name, academic_year, cumulative_average DESC);

-- Enable RLS on term scores and annual summaries
ALTER TABLE public.student_term_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_annual_summaries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read and write on student_term_scores" ON public.student_term_scores;
DROP POLICY IF EXISTS "Allow public read and write on student_annual_summaries" ON public.student_annual_summaries;

CREATE POLICY "Allow public read and write on student_term_scores" ON public.student_term_scores
  FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Allow public read and write on student_annual_summaries" ON public.student_annual_summaries
  FOR ALL USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 8. COMPATIBILITY TABLES: sync_logs and teacher_grades
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sync_logs (
  id TEXT PRIMARY KEY,
  school_id TEXT,
  teacher_name TEXT NOT NULL,
  class_name TEXT NOT NULL,
  term TEXT NOT NULL,
  academic_year TEXT NOT NULL,
  generated_sheet_url TEXT NOT NULL,
  spreadsheet_id TEXT DEFAULT '',
  sheet_title TEXT DEFAULT '',
  student_count INTEGER DEFAULT 0,
  synced_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.teacher_grades (
  id TEXT PRIMARY KEY,
  school_id TEXT,
  teacher_name TEXT NOT NULL,
  class_name TEXT NOT NULL,
  term TEXT NOT NULL,
  academic_year TEXT NOT NULL,
  generated_sheet_url TEXT NOT NULL,
  spreadsheet_id TEXT DEFAULT '',
  sheet_title TEXT DEFAULT '',
  student_count INTEGER DEFAULT 0,
  synced_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.sync_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_grades ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read and write on sync_logs" ON public.sync_logs;
DROP POLICY IF EXISTS "Allow public read and write on teacher_grades" ON public.teacher_grades;

CREATE POLICY "Allow public read and write on sync_logs" ON public.sync_logs
  FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Allow public read and write on teacher_grades" ON public.teacher_grades
  FOR ALL USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 9. STORAGE BUCKET FOR GRADE SHEETS AND GENERATED PDFS
-- ------------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('grade-sheets', 'grade-sheets', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public Access" ON storage.objects;
DROP POLICY IF EXISTS "Public Upload" ON storage.objects;
DROP POLICY IF EXISTS "Public Update" ON storage.objects;

CREATE POLICY "Public Access" ON storage.objects FOR SELECT USING (bucket_id = 'grade-sheets');
CREATE POLICY "Public Upload" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'grade-sheets');
CREATE POLICY "Public Update" ON storage.objects FOR UPDATE USING (bucket_id = 'grade-sheets');



