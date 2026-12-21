export type UserRole = "admin" | "proctor" | "teacher" | "student";

export type ExamStatus = "draft" | "scheduled" | "active" | "paused" | "completed";

export type QuestionType =
  | "multiple_choice"
  | "complex_multiple_choice"
  | "true_false"
  | "matching"
  | "short_answer"
  | "essay";

export type SessionStatus =
  | "not_started"
  | "in_progress"
  | "paused_by_proctor"
  | "flagged"
  | "submitted"
  | "timed_out";

export type ViolationType =
  | "fullscreen_exit"
  | "tab_switch"
  | "window_blur"
  | "visibility_hidden"
  | "copy_attempt"
  | "paste_attempt"
  | "context_menu"
  | "shortcut_blocked"
  | "duplicate_session"
  | "seb_mismatch";

export type ProctorHandlingStatus =
  | "pending"
  | "reviewed"
  | "cleared"
  | "flagged_for_action";

export interface UserProfile {
  id: string;
  username: string;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  created_at?: string;
}

export interface ClassRecord {
  id: string;
  name: string;
  grade_level: string;
  academic_year: string;
  created_at?: string;
}

export interface SubjectRecord {
  id: string;
  code: string;
  name: string;
  grade_level: string;
  description?: string | null;
}

export interface StudentRecord {
  id: string;
  user_id: string;
  nis: string;
  nisn?: string | null;
  participant_number: string;
  full_name: string;
  class_id: string | null;
  gender?: "L" | "P" | null;
  is_active: boolean;
  classes?: ClassRecord | null;
  users?: { username: string; email: string } | null;
}

export interface TeacherRecord {
  id: string;
  user_id: string;
  nip?: string | null;
  full_name: string;
  phone?: string | null;
  specialization?: string | null;
  is_proctor: boolean;
  is_active: boolean;
  users?: { username: string; email: string; role: UserRole } | null;
}

export interface AnswerOptionFull {
  id: string;
  question_id: string;
  option_label: string;
  option_text: string;
  image_url?: string | null;
  is_correct: boolean;
  sort_order: number;
}

/**
 * Sanitized option sent to student browser.
 * NEVER contains `is_correct`.
 */
export interface StudentAnswerOption {
  id: string;
  display_label: string;
  option_text: string;
  image_url?: string | null;
}

export interface TrueFalseStatementPublic {
  id: string;
  text: string;
}

export interface MatchingItemPublic {
  id: string;
  text: string;
}

export interface QuestionMetadata {
  statements?: TrueFalseStatementPublic[];
  left_items?: MatchingItemPublic[];
  right_items?: MatchingItemPublic[];
  placeholder?: string;
  max_words?: number;
}

export interface CorrectAnswerData {
  partial_credit?: boolean;
  statements?: { id: string; is_true: boolean }[];
  pairs?: { left_id: string; right_id: string }[];
  accepted_answers?: string[];
  case_sensitive?: boolean;
  rubric?: string;
  keywords?: string[];
}

export interface ExamQuestionFull {
  id: string;
  exam_id: string | null;
  subject_id: string;
  question_number: number;
  question_type: QuestionType;
  prompt: string;
  image_url?: string | null;
  points: number;
  correct_answer_data?: CorrectAnswerData | null;
  metadata?: QuestionMetadata | null;
  answer_options?: AnswerOptionFull[];
}

/**
 * Sanitized question sent to student browser.
 * NEVER contains `correct_answer_data` or option `is_correct`.
 */
export interface StudentExamQuestion {
  id: string;
  display_number: number;
  question_type: QuestionType;
  prompt: string;
  image_url?: string | null;
  points: number;
  metadata: QuestionMetadata;
  options: StudentAnswerOption[];
}

export interface AnswerPayload {
  selected_option_id?: string | null;
  selected_option_ids?: string[];
  answers?: Record<string, boolean>;
  pairs?: Record<string, string>;
  text?: string;
}

export interface StudentAnswerState {
  question_id: string;
  answer_payload: AnswerPayload;
  is_flagged_doubt: boolean;
  updated_at?: string;
}

export interface ExamRecord {
  id: string;
  title: string;
  subject_id: string;
  description?: string | null;
  instructions?: string | null;
  duration_minutes: number;
  start_time: string;
  end_time: string;
  status: ExamStatus;
  shuffle_questions: boolean;
  shuffle_options: boolean;
  show_result_immediately: boolean;
  require_fullscreen: boolean;
  require_seb: boolean;
  seb_config_key?: string | null;
  passing_grade: number;
  max_violations_flag: number;
  subjects?: SubjectRecord | null;
  exam_classes?: { class_id: string; classes?: ClassRecord | null }[];
}

export interface StudentSessionRecord {
  id: string;
  exam_id: string;
  student_id: string;
  session_token: string;
  status: SessionStatus;
  started_at: string | null;
  server_end_time: string | null;
  submitted_at: string | null;
  last_heartbeat_at: string | null;
  question_order: string[];
  option_orders: Record<string, string[]>;
  violation_count: number;
  is_locked: boolean;
  is_seb: boolean;
}

export interface ViolationLogRecord {
  id: string;
  session_id: string;
  exam_id: string;
  student_id: string;
  student_name: string;
  student_nis: string;
  class_name: string;
  violation_type: ViolationType;
  warning_number: number;
  details?: string | null;
  proctor_status: ProctorHandlingStatus;
  handled_by?: string | null;
  handled_at?: string | null;
  proctor_notes?: string | null;
  occurred_at: string;
}

export interface AppSettingsRecord {
  id: number;
  school_name: string;
  school_subtitle: string;
  school_logo_url?: string | null;
  academic_year: string;
  show_score_default: boolean;
  allow_kiosk_mode: boolean;
  seb_download_url?: string | null;
  warning_threshold: number;
}
