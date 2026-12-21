-- ============================================================================
-- ALMADINAH SECURE CBT - Migration 002: Strict Row Level Security (RLS)
-- Guarantees:
--   1. Students only see their own exams, sessions, answers, and permitted results.
--   2. Students NEVER have direct SELECT on exam_questions or answer_options
--      (so answer keys cannot be read via Supabase client / anon key).
--   3. Proctors & teachers only access data within their authorized role scope.
--   4. Admins have full management permissions.
-- ============================================================================

-- SECURITY HELPER FUNCTIONS
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS user_role AS $$
  SELECT role FROM public.users WHERE id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin' AND is_active = TRUE
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.is_proctor_or_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users WHERE id = auth.uid() AND role IN ('admin', 'proctor') AND is_active = TRUE
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users WHERE id = auth.uid() AND role IN ('admin', 'proctor', 'teacher') AND is_active = TRUE
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.current_student_id()
RETURNS UUID AS $$
  SELECT id FROM public.students WHERE user_id = auth.uid() LIMIT 1;
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION public.current_student_class_id()
RETURNS UUID AS $$
  SELECT class_id FROM public.students WHERE user_id = auth.uid() LIMIT 1;
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- ENABLE RLS ON EVERY TABLE
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answer_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.violation_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 1. USERS
-- ============================================================================
CREATE POLICY "users_self_read" ON public.users
  FOR SELECT USING (id = auth.uid() OR public.is_staff());

CREATE POLICY "users_admin_manage" ON public.users
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============================================================================
-- 2. CLASSES
-- ============================================================================
CREATE POLICY "classes_read_authenticated" ON public.classes
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "classes_admin_manage" ON public.classes
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============================================================================
-- 3. TEACHERS
-- ============================================================================
CREATE POLICY "teachers_staff_read" ON public.teachers
  FOR SELECT USING (user_id = auth.uid() OR public.is_staff());

CREATE POLICY "teachers_admin_manage" ON public.teachers
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============================================================================
-- 4. STUDENTS
-- ============================================================================
CREATE POLICY "students_self_or_staff_read" ON public.students
  FOR SELECT USING (user_id = auth.uid() OR public.is_staff());

CREATE POLICY "students_admin_manage" ON public.students
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============================================================================
-- 5. SUBJECTS
-- ============================================================================
CREATE POLICY "subjects_read_authenticated" ON public.subjects
  FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "subjects_admin_manage" ON public.subjects
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============================================================================
-- 6. EXAMS & EXAM_CLASSES
-- ============================================================================
CREATE POLICY "exams_staff_read" ON public.exams
  FOR SELECT USING (public.is_staff());

CREATE POLICY "exams_student_assigned_read" ON public.exams
  FOR SELECT USING (
    public.current_user_role() = 'student'
    AND status IN ('scheduled', 'active', 'paused', 'completed')
    AND EXISTS (
      SELECT 1 FROM public.exam_classes ec
      WHERE ec.exam_id = exams.id AND ec.class_id = public.current_student_class_id()
    )
  );

CREATE POLICY "exams_admin_manage" ON public.exams
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "exams_proctor_status_update" ON public.exams
  FOR UPDATE USING (public.is_proctor_or_admin()) WITH CHECK (public.is_proctor_or_admin());

CREATE POLICY "exam_classes_read" ON public.exam_classes
  FOR SELECT USING (
    public.is_staff() OR class_id = public.current_student_class_id()
  );

CREATE POLICY "exam_classes_admin_manage" ON public.exam_classes
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============================================================================
-- 7 & 8. EXAM QUESTIONS & ANSWER OPTIONS (STRICT ANSWER-KEY PROTECTION)
-- Students have NO direct SELECT policy here. Student questions are served
-- exclusively through server-side Next.js API routes that strip answer keys.
-- ============================================================================
CREATE POLICY "questions_admin_teacher_manage" ON public.exam_questions
  FOR ALL USING (
    public.is_admin() OR public.current_user_role() = 'teacher'
  ) WITH CHECK (
    public.is_admin() OR public.current_user_role() = 'teacher'
  );

CREATE POLICY "options_admin_teacher_manage" ON public.answer_options
  FOR ALL USING (
    public.is_admin() OR public.current_user_role() = 'teacher'
  ) WITH CHECK (
    public.is_admin() OR public.current_user_role() = 'teacher'
  );

-- ============================================================================
-- 9. EXAM TOKENS (Never readable by students - verified server-side only)
-- ============================================================================
CREATE POLICY "tokens_proctor_admin_read" ON public.exam_tokens
  FOR SELECT USING (public.is_proctor_or_admin());

CREATE POLICY "tokens_admin_manage" ON public.exam_tokens
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============================================================================
-- 10. STUDENT SESSIONS
-- ============================================================================
CREATE POLICY "sessions_student_own_read" ON public.student_sessions
  FOR SELECT USING (student_id = public.current_student_id());

CREATE POLICY "sessions_proctor_admin_read" ON public.student_sessions
  FOR SELECT USING (public.is_staff());

CREATE POLICY "sessions_proctor_admin_update" ON public.student_sessions
  FOR UPDATE USING (public.is_proctor_or_admin()) WITH CHECK (public.is_proctor_or_admin());

CREATE POLICY "sessions_admin_manage" ON public.student_sessions
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============================================================================
-- 11. STUDENT ANSWERS
-- Students can read their own answers; writes go through validated server APIs.
-- ============================================================================
CREATE POLICY "answers_student_own_read" ON public.student_answers
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.student_sessions ss
      WHERE ss.id = student_answers.session_id
        AND ss.student_id = public.current_student_id()
    )
  );

CREATE POLICY "answers_staff_read_grade" ON public.student_answers
  FOR SELECT USING (public.is_staff());

CREATE POLICY "answers_teacher_admin_grade" ON public.student_answers
  FOR UPDATE USING (
    public.is_admin() OR public.current_user_role() = 'teacher'
  ) WITH CHECK (
    public.is_admin() OR public.current_user_role() = 'teacher'
  );

-- ============================================================================
-- 12. VIOLATION LOGS
-- ============================================================================
CREATE POLICY "violations_student_own_read" ON public.violation_logs
  FOR SELECT USING (student_id = public.current_student_id());

CREATE POLICY "violations_proctor_admin_all" ON public.violation_logs
  FOR ALL USING (public.is_proctor_or_admin()) WITH CHECK (public.is_proctor_or_admin());

-- ============================================================================
-- 13. EXAM RESULTS
-- Students can ONLY read their own result if exam.show_result_immediately is TRUE
-- ============================================================================
CREATE POLICY "results_student_own_permitted_read" ON public.exam_results
  FOR SELECT USING (
    student_id = public.current_student_id()
    AND EXISTS (
      SELECT 1 FROM public.exams e
      WHERE e.id = exam_results.exam_id AND e.show_result_immediately = TRUE
    )
  );

CREATE POLICY "results_staff_read" ON public.exam_results
  FOR SELECT USING (public.is_staff());

CREATE POLICY "results_admin_manage" ON public.exam_results
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============================================================================
-- 14. APP SETTINGS
-- ============================================================================
CREATE POLICY "app_settings_public_read" ON public.app_settings
  FOR SELECT USING (TRUE);

CREATE POLICY "app_settings_admin_manage" ON public.app_settings
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
