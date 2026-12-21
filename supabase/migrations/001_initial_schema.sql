-- ============================================================================
-- ALMADINAH SECURE CBT - Migration 001: Initial Relational Schema
-- PostgreSQL / Supabase
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ENUM TYPES
CREATE TYPE user_role AS ENUM ('admin', 'proctor', 'teacher', 'student');
CREATE TYPE exam_status AS ENUM ('draft', 'scheduled', 'active', 'paused', 'completed');
CREATE TYPE question_type AS ENUM (
  'multiple_choice',
  'complex_multiple_choice',
  'true_false',
  'matching',
  'short_answer',
  'essay'
);
CREATE TYPE session_status AS ENUM (
  'not_started',
  'in_progress',
  'paused_by_proctor',
  'flagged',
  'submitted',
  'timed_out'
);
CREATE TYPE violation_type AS ENUM (
  'fullscreen_exit',
  'tab_switch',
  'window_blur',
  'visibility_hidden',
  'copy_attempt',
  'paste_attempt',
  'context_menu',
  'shortcut_blocked',
  'duplicate_session',
  'seb_mismatch'
);
CREATE TYPE proctor_handling_status AS ENUM (
  'pending',
  'reviewed',
  'cleared',
  'flagged_for_action'
);

-- HELPER TRIGGER FOR updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. USERS (Profile table linked to auth.users)
CREATE TABLE public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role user_role NOT NULL DEFAULT 'student',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_role ON public.users(role);
CREATE INDEX idx_users_username ON public.users(username);

-- 2. CLASSES
CREATE TABLE public.classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  grade_level TEXT NOT NULL, -- e.g. 'SD Kelas 6', 'SMP Kelas 9'
  academic_year TEXT NOT NULL DEFAULT '2026/2027',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. TEACHERS (Also serves Proctors / Pengawas when is_proctor = true)
CREATE TABLE public.teachers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  nip TEXT UNIQUE,
  full_name TEXT NOT NULL,
  phone TEXT,
  specialization TEXT,
  is_proctor BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_teachers_user_id ON public.teachers(user_id);

-- 4. STUDENTS
CREATE TABLE public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  nis TEXT UNIQUE NOT NULL,
  nisn TEXT UNIQUE,
  participant_number TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  class_id UUID REFERENCES public.classes(id) ON DELETE SET NULL,
  gender TEXT CHECK (gender IN ('L', 'P')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_students_user_id ON public.students(user_id);
CREATE INDEX idx_students_class_id ON public.students(class_id);
CREATE INDEX idx_students_nis ON public.students(nis);

-- 5. SUBJECTS
CREATE TABLE public.subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  grade_level TEXT NOT NULL DEFAULT 'Umum',
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. EXAMS
CREATE TABLE public.exams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE RESTRICT,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  description TEXT,
  instructions TEXT DEFAULT 'Bacalah soal dengan teliti sebelum menjawab. Pastikan tetap berada dalam mode layar penuh (fullscreen) hingga ujian selesai.',
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0 AND duration_minutes <= 360),
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  status exam_status NOT NULL DEFAULT 'draft',
  shuffle_questions BOOLEAN NOT NULL DEFAULT TRUE,
  shuffle_options BOOLEAN NOT NULL DEFAULT TRUE,
  show_result_immediately BOOLEAN NOT NULL DEFAULT FALSE,
  require_fullscreen BOOLEAN NOT NULL DEFAULT TRUE,
  require_seb BOOLEAN NOT NULL DEFAULT FALSE,
  seb_config_key TEXT,
  passing_grade NUMERIC(5,2) NOT NULL DEFAULT 75.00,
  max_violations_flag INTEGER NOT NULL DEFAULT 3,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_exam_time_window CHECK (end_time > start_time)
);

CREATE INDEX idx_exams_status ON public.exams(status);
CREATE INDEX idx_exams_subject_id ON public.exams(subject_id);

-- EXAM-TO-CLASS ASSIGNMENT JUNCTION
CREATE TABLE public.exam_classes (
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  PRIMARY KEY (exam_id, class_id)
);

CREATE INDEX idx_exam_classes_class_id ON public.exam_classes(class_id);

-- 7. EXAM QUESTIONS
-- SECURITY NOTE: correct_answer_data is NEVER selected or exposed to student browsers.
CREATE TABLE public.exam_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID REFERENCES public.exams(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE RESTRICT,
  question_number INTEGER NOT NULL DEFAULT 1,
  question_type question_type NOT NULL DEFAULT 'multiple_choice',
  prompt TEXT NOT NULL,
  image_url TEXT,
  points NUMERIC(8,2) NOT NULL DEFAULT 1.00 CHECK (points > 0),
  -- Structure per question_type:
  -- multiple_choice: null (stored in answer_options.is_correct)
  -- complex_multiple_choice: { "partial_credit": true } (keys in answer_options.is_correct)
  -- true_false: { "statements": [{ "id": "s1", "is_true": true }] }
  -- matching: { "pairs": [{ "left_id": "l1", "right_id": "r2" }] }
  -- short_answer: { "accepted_answers": ["Jakarta", "DKI Jakarta"], "case_sensitive": false }
  -- essay: { "rubric": "Menjelaskan proses fotosintesis", "keywords": ["klorofil", "cahaya"] }
  correct_answer_data JSONB,
  -- Public non-secret structural metadata sent to student browser:
  -- true_false: { "statements": [{ "id": "s1", "text": "..." }] }
  -- matching: { "left_items": [{ "id": "l1", "text": "..." }], "right_items": [{ "id": "r1", "text": "..." }] }
  -- short_answer: { "placeholder": "Ketik jawaban singkat..." }
  -- essay: { "max_words": 500 }
  metadata JSONB DEFAULT '{}'::JSONB,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_exam_questions_exam_id ON public.exam_questions(exam_id);
CREATE INDEX idx_exam_questions_subject_id ON public.exam_questions(subject_id);

-- 8. ANSWER OPTIONS (for multiple_choice & complex_multiple_choice)
-- SECURITY NOTE: is_correct is NEVER sent to student browsers.
CREATE TABLE public.answer_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES public.exam_questions(id) ON DELETE CASCADE,
  option_label TEXT NOT NULL, -- 'A', 'B', 'C', 'D', 'E'
  option_text TEXT NOT NULL,
  image_url TEXT,
  is_correct BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_answer_options_question_id ON public.answer_options(question_id);

-- 9. EXAM TOKENS
CREATE TABLE public.exam_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  token_code TEXT UNIQUE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ NOT NULL,
  generated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_exam_tokens_exam_id ON public.exam_tokens(exam_id);
CREATE INDEX idx_exam_tokens_code ON public.exam_tokens(token_code);

-- 10. STUDENT SESSIONS
CREATE TABLE public.student_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  session_token UUID UNIQUE NOT NULL DEFAULT gen_random_uuid(),
  status session_status NOT NULL DEFAULT 'not_started',
  started_at TIMESTAMPTZ,
  server_end_time TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ,
  last_heartbeat_at TIMESTAMPTZ,
  question_order JSONB NOT NULL DEFAULT '[]'::JSONB,
  option_orders JSONB NOT NULL DEFAULT '{}'::JSONB,
  violation_count INTEGER NOT NULL DEFAULT 0,
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  device_info JSONB DEFAULT '{}'::JSONB,
  is_seb BOOLEAN NOT NULL DEFAULT FALSE,
  ip_address TEXT,
  recovery_approved_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  recovery_approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exam_id, student_id)
);

CREATE INDEX idx_student_sessions_exam_id ON public.student_sessions(exam_id);
CREATE INDEX idx_student_sessions_student_id ON public.student_sessions(student_id);
CREATE INDEX idx_student_sessions_status ON public.student_sessions(status);
CREATE INDEX idx_student_sessions_token ON public.student_sessions(session_token);

-- 11. STUDENT ANSWERS
CREATE TABLE public.student_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.student_sessions(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.exam_questions(id) ON DELETE CASCADE,
  -- Payload format per question_type:
  -- multiple_choice: { "selected_option_id": "uuid" }
  -- complex_multiple_choice: { "selected_option_ids": ["uuid1", "uuid2"] }
  -- true_false: { "answers": { "s1": true, "s2": false } }
  -- matching: { "pairs": { "l1": "r2", "l2": "r1" } }
  -- short_answer: { "text": "Jakarta" }
  -- essay: { "text": "Penjelasan lengkap..." }
  answer_payload JSONB NOT NULL DEFAULT '{}'::JSONB,
  is_flagged_doubt BOOLEAN NOT NULL DEFAULT FALSE,
  is_correct BOOLEAN,
  score_earned NUMERIC(8,2) NOT NULL DEFAULT 0.00,
  graded_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  grader_notes TEXT,
  answered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_id, question_id)
);

CREATE INDEX idx_student_answers_session_id ON public.student_answers(session_id);
CREATE INDEX idx_student_answers_question_id ON public.student_answers(question_id);

-- 12. VIOLATION LOGS
CREATE TABLE public.violation_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.student_sessions(id) ON DELETE CASCADE,
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  student_nis TEXT NOT NULL,
  class_name TEXT NOT NULL,
  violation_type violation_type NOT NULL,
  warning_number INTEGER NOT NULL DEFAULT 1,
  details TEXT,
  proctor_status proctor_handling_status NOT NULL DEFAULT 'pending',
  handled_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  handled_at TIMESTAMPTZ,
  proctor_notes TEXT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_violation_logs_exam_id ON public.violation_logs(exam_id);
CREATE INDEX idx_violation_logs_session_id ON public.violation_logs(session_id);
CREATE INDEX idx_violation_logs_student_id ON public.violation_logs(student_id);
CREATE INDEX idx_violation_logs_proctor_status ON public.violation_logs(proctor_status);

-- 13. EXAM RESULTS
CREATE TABLE public.exam_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID UNIQUE NOT NULL REFERENCES public.student_sessions(id) ON DELETE CASCADE,
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  class_id UUID REFERENCES public.classes(id) ON DELETE SET NULL,
  total_questions INTEGER NOT NULL DEFAULT 0,
  answered_count INTEGER NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  wrong_count INTEGER NOT NULL DEFAULT 0,
  essay_pending_count INTEGER NOT NULL DEFAULT 0,
  raw_score NUMERIC(8,2) NOT NULL DEFAULT 0.00,
  max_score NUMERIC(8,2) NOT NULL DEFAULT 0.00,
  final_score NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  passed BOOLEAN NOT NULL DEFAULT FALSE,
  graded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_exam_results_exam_id ON public.exam_results(exam_id);
CREATE INDEX idx_exam_results_student_id ON public.exam_results(student_id);
CREATE INDEX idx_exam_results_class_id ON public.exam_results(class_id);

-- 14. APP SETTINGS (Singleton row id = 1)
CREATE TABLE public.app_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  school_name TEXT NOT NULL DEFAULT 'ALMADINAH SECURE CBT',
  school_subtitle TEXT NOT NULL DEFAULT 'Sistem Ujian Berbasis Komputer Terpadu SD & SMP',
  school_logo_url TEXT,
  academic_year TEXT NOT NULL DEFAULT '2026/2027',
  show_score_default BOOLEAN NOT NULL DEFAULT FALSE,
  allow_kiosk_mode BOOLEAN NOT NULL DEFAULT TRUE,
  seb_download_url TEXT DEFAULT 'https://safeexambrowser.org/download_en.html',
  warning_threshold INTEGER NOT NULL DEFAULT 3,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.app_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ATTACH updated_at TRIGGERS
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_classes_updated_at BEFORE UPDATE ON public.classes FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_teachers_updated_at BEFORE UPDATE ON public.teachers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_students_updated_at BEFORE UPDATE ON public.students FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_subjects_updated_at BEFORE UPDATE ON public.subjects FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_exams_updated_at BEFORE UPDATE ON public.exams FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_exam_questions_updated_at BEFORE UPDATE ON public.exam_questions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_student_sessions_updated_at BEFORE UPDATE ON public.student_sessions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_student_answers_updated_at BEFORE UPDATE ON public.student_answers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_exam_results_updated_at BEFORE UPDATE ON public.exam_results FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_app_settings_updated_at BEFORE UPDATE ON public.app_settings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- IMMUTABILITY GUARD: Prevent modifying student_answers after session is submitted or timed_out
CREATE OR REPLACE FUNCTION public.prevent_answer_change_after_submit()
RETURNS TRIGGER AS $$
DECLARE
  v_status session_status;
BEGIN
  SELECT status INTO v_status FROM public.student_sessions WHERE id = NEW.session_id;
  IF v_status IN ('submitted', 'timed_out') THEN
    -- Allow grading updates (is_correct, score_earned, graded_by, grader_notes) ONLY when answer_payload & is_flagged_doubt are unchanged
    IF TG_OP = 'UPDATE' AND OLD.answer_payload = NEW.answer_payload AND OLD.is_flagged_doubt = NEW.is_flagged_doubt THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Jawaban tidak dapat diubah setelah ujian selesai.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_lock_answers_after_submit
BEFORE INSERT OR UPDATE ON public.student_answers
FOR EACH ROW EXECUTE FUNCTION public.prevent_answer_change_after_submit();
