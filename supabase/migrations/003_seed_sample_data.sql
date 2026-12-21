-- ============================================================================
-- ALMADINAH SECURE CBT - Migration 003: Sample Master Data & Demo Question Bank
-- Run after 001_initial_schema.sql and 002_rls_policies.sql
-- ============================================================================

-- Sample Classes (SD & SMP)
INSERT INTO public.classes (name, grade_level, academic_year) VALUES
  ('6A SD', 'SD Kelas 6', '2026/2027'),
  ('6B SD', 'SD Kelas 6', '2026/2027'),
  ('7A SMP', 'SMP Kelas 7', '2026/2027'),
  ('8A SMP', 'SMP Kelas 8', '2026/2027'),
  ('9A SMP', 'SMP Kelas 9', '2026/2027')
ON CONFLICT (name) DO NOTHING;

-- Sample Subjects
INSERT INTO public.subjects (code, name, grade_level, description) VALUES
  ('MTK-06', 'Matematika SD', 'SD Kelas 6', 'Tes Kemampuan Akademik Numerasi SD'),
  ('IPA-09', 'Ilmu Pengetahuan Alam', 'SMP Kelas 9', 'Tes Kemampuan Akademik Sains SMP'),
  ('BIN-09', 'Bahasa Indonesia', 'SMP Kelas 9', 'Literasi Membaca dan Pemahaman Teks'),
  ('BIG-09', 'Bahasa Inggris', 'SMP Kelas 9', 'Reading Comprehension & Structure'),
  ('PAI-09', 'Pendidikan Agama Islam', 'SMP Kelas 9', 'Akidah, Akhlak, dan Fikih Ibadah')
ON CONFLICT (code) DO NOTHING;

-- Sample Exam + All 6 Question Types for Immediate Verification
DO $$
DECLARE
  v_subject_id UUID;
  v_class_id UUID;
  v_exam_id UUID;
  v_q1 UUID;
  v_q2 UUID;
BEGIN
  SELECT id INTO v_subject_id FROM public.subjects WHERE code = 'IPA-09' LIMIT 1;
  SELECT id INTO v_class_id FROM public.classes WHERE name = '9A SMP' LIMIT 1;

  IF v_subject_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.exams WHERE title = 'Tryout TKA IPA Semester Genap 2026') THEN
    INSERT INTO public.exams (
      title, subject_id, description, duration_minutes, start_time, end_time,
      status, shuffle_questions, shuffle_options, show_result_immediately,
      require_fullscreen, require_seb, passing_grade
    ) VALUES (
      'Tryout TKA IPA Semester Genap 2026',
      v_subject_id,
      'Simulasi Tes Kemampuan Akademik berbasis CBT mencakup seluruh 6 tipe soal.',
      60,
      NOW() - INTERVAL '1 hour',
      NOW() + INTERVAL '30 days',
      'active',
      TRUE,
      TRUE,
      TRUE,
      TRUE,
      FALSE,
      75.00
    ) RETURNING id INTO v_exam_id;

    IF v_class_id IS NOT NULL THEN
      INSERT INTO public.exam_classes (exam_id, class_id) VALUES (v_exam_id, v_class_id) ON CONFLICT DO NOTHING;
    END IF;

    -- Active Token for Demo Exam
    INSERT INTO public.exam_tokens (exam_id, token_code, is_active, expires_at)
    VALUES (v_exam_id, 'ALM202', TRUE, NOW() + INTERVAL '30 days')
    ON CONFLICT (token_code) DO NOTHING;

    -- 1. Pilihan Ganda
    INSERT INTO public.exam_questions (exam_id, subject_id, question_number, question_type, prompt, points)
    VALUES (
      v_exam_id, v_subject_id, 1, 'multiple_choice',
      'Organel sel tumbuhan yang berfungsi sebagai tempat berlangsungnya proses fotosintesis adalah ....',
      10
    ) RETURNING id INTO v_q1;

    INSERT INTO public.answer_options (question_id, option_label, option_text, is_correct, sort_order) VALUES
      (v_q1, 'A', 'Mitokondria', FALSE, 1),
      (v_q1, 'B', 'Kloroplas', TRUE, 2),
      (v_q1, 'C', 'Ribosom', FALSE, 3),
      (v_q1, 'D', 'Lisosom', FALSE, 4),
      (v_q1, 'E', 'Badan Golgi', FALSE, 5);

    -- 2. Pilihan Ganda Kompleks
    INSERT INTO public.exam_questions (exam_id, subject_id, question_number, question_type, prompt, points, correct_answer_data)
    VALUES (
      v_exam_id, v_subject_id, 2, 'complex_multiple_choice',
      'Pilih DUA besaran pokok dalam Sistem Internasional (SI) di bawah ini!',
      15,
      '{"partial_credit": true}'::JSONB
    ) RETURNING id INTO v_q2;

    INSERT INTO public.answer_options (question_id, option_label, option_text, is_correct, sort_order) VALUES
      (v_q2, 'A', 'Panjang (meter)', TRUE, 1),
      (v_q2, 'B', 'Kecepatan (m/s)', FALSE, 2),
      (v_q2, 'C', 'Massa (kilogram)', TRUE, 3),
      (v_q2, 'D', 'Gaya (newton)', FALSE, 4);

    -- 3. Benar dan Salah
    INSERT INTO public.exam_questions (exam_id, subject_id, question_number, question_type, prompt, points, metadata, correct_answer_data)
    VALUES (
      v_exam_id, v_subject_id, 3, 'true_false',
      'Tentukan apakah pernyataan berikut Benar atau Salah terkait sistem tata surya:',
      15,
      '{"statements": [{"id": "s1", "text": "Merkurius adalah planet terdekat dengan Matahari."}, {"id": "s2", "text": "Bulan menghasilkan cahaya sendiri seperti bintang."}, {"id": "s3", "text": "Bumi melakukan rotasi pada porosnya sekitar 24 jam."}]}'::JSONB,
      '{"statements": [{"id": "s1", "is_true": true}, {"id": "s2", "is_true": false}, {"id": "s3", "is_true": true}]}'::JSONB
    );

    -- 4. Menjodohkan
    INSERT INTO public.exam_questions (exam_id, subject_id, question_number, question_type, prompt, points, metadata, correct_answer_data)
    VALUES (
      v_exam_id, v_subject_id, 4, 'matching',
      'Pasangkan organ pernapasan di sebelah kiri dengan fungsinya di sebelah kanan!',
      20,
      '{"left_items": [{"id": "l1", "text": "Alveolus"}, {"id": "l2", "text": "Trakea"}, {"id": "l3", "text": "Hidung"}], "right_items": [{"id": "r1", "text": "Menyaring debu dan menghangatkan udara"}, {"id": "r2", "text": "Tempat pertukaran oksigen dan karbon dioksida"}, {"id": "r3", "text": "Saluran penghubung laring menuju bronkus"}]}'::JSONB,
      '{"pairs": [{"left_id": "l1", "right_id": "r2"}, {"left_id": "l2", "right_id": "r3"}, {"left_id": "l3", "right_id": "r1"}]}'::JSONB
    );

    -- 5. Isian Singkat
    INSERT INTO public.exam_questions (exam_id, subject_id, question_number, question_type, prompt, points, metadata, correct_answer_data)
    VALUES (
      v_exam_id, v_subject_id, 5, 'short_answer',
      'Tuliskan simbol kimia untuk unsur Oksigen (satu huruf kapital):',
      15,
      '{"placeholder": "Ketik simbol kimia..."}'::JSONB,
      '{"accepted_answers": ["O", "O2"], "case_sensitive": false}'::JSONB
    );

    -- 6. Esai
    INSERT INTO public.exam_questions (exam_id, subject_id, question_number, question_type, prompt, points, metadata, correct_answer_data)
    VALUES (
      v_exam_id, v_subject_id, 6, 'essay',
      'Jelaskan secara singkat mengapa penghijauan di lingkungan sekolah penting untuk menjaga kualitas udara!',
      25,
      '{"max_words": 200}'::JSONB,
      '{"rubric": "Siswa menyebutkan penyerapan karbon dioksida dan produksi oksigen oleh tumbuhan melalui fotosintesis.", "keywords": ["oksigen", "karbon dioksida", "fotosintesis", "udara"]}'::JSONB
    );
  END IF;
END $$;
