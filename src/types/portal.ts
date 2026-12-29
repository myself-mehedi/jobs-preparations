export type UserRole = 'student' | 'admin';

export type ExamFormat = 'mcq' | 'written';

export type ExamStatus = 'draft' | 'published' | 'archived';

export type ExamSubject = 'Bangla' | 'English' | 'Mathematics' | 'GK & BBS';

export const EXAM_SUBJECTS: ExamSubject[] = [
  'Bangla',
  'English',
  'Mathematics',
  'GK & BBS',
];

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  photoURL?: string;
  role: UserRole;
  batchIds: string[];
  targetExamDate?: string;
  createdAt: string;
  lastActiveAt: string;
}

export interface Batch {
  batchId: string;
  name: string;
  code: string;
  examDate: string; // YYYY-MM-DD
  description: string;
  totalMarks: number;
  passMark: number;
  safeMeritMark: number;
  createdAt: string;
}

export interface Exam {
  examId: string;
  title: string;
  subtitle?: string;
  format: ExamFormat;
  durationMin: number;
  totalMarks: number;
  passMarks: number;
  negativeMark: number; // 0, 0.25, or 0.5
  batchIds: string[];
  status: ExamStatus;
  questionCount: number;
  sectionBudgets?: Partial<Record<ExamSubject, number>>;
  instructions?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

/** Public MCQ question sent to client during active exam (NO correctIndex, NO explanation) */
export interface McqQuestionPublic {
  questionId: string;
  examId: string;
  order: number;
  subject: ExamSubject;
  topic: string;
  prompt: string;
  options: [string, string, string, string];
  marks: number;
}

/** Secret MCQ answer key unlocked ONLY after submission or for Admin */
export interface McqAnswerEntry {
  questionId: string;
  correctIndex: number; // 0..3
  explanation: string;
}

/** Full MCQ question used inside Admin Builder & Import tools */
export interface McqQuestionFull extends McqQuestionPublic {
  correctIndex: number;
  explanation: string;
}

/** Public Written question shown on exam paper (NO modelAnswer leaked before submit) */
export interface WrittenQuestionPublic {
  questionId: string;
  examId: string;
  order: number;
  subject: ExamSubject;
  topic: string;
  partLabel: string;
  prompt: string;
  subItems?: string[];
  marks: number;
  recommendedMin?: number;
}

/** Secret Written official rubric unlocked after submission (for self-grading & admin grading) */
export interface WrittenRubricEntry {
  questionId: string;
  modelAnswer: string;
  markingCriteria: string[];
}

export interface WrittenQuestionFull extends WrittenQuestionPublic {
  modelAnswer: string;
  markingCriteria: string[];
}

export interface ExamPaperPublic {
  examId: string;
  format: ExamFormat;
  mcqQuestions?: McqQuestionPublic[];
  writtenQuestions?: WrittenQuestionPublic[];
  updatedAt: string;
}

export interface ExamAnswerKeyDoc {
  examId: string;
  format: ExamFormat;
  mcqAnswers?: Record<string, McqAnswerEntry>;
  writtenRubrics?: Record<string, WrittenRubricEntry>;
  updatedAt: string;
}

export interface SubjectScoreBreakdown {
  subject: ExamSubject;
  correct: number;
  wrong: number;
  skipped: number;
  total: number;
  rawScore: number;
  netScore: number;
  maxMarks: number;
  accuracyPct: number;
}

export interface WrittenAttachment {
  id: string;
  name: string;
  type: string;
  url: string;
  sizeBytes?: number;
  uploadedAt: string;
}

export type AttemptStatus = 'in_progress' | 'submitted' | 'graded';

export interface Attempt {
  attemptId: string; // Deterministic: `${examId}_${uid}`
  uid: string;
  studentName: string;
  studentEmail: string;
  examId: string;
  examTitle: string;
  format: ExamFormat;
  status: AttemptStatus;
  startedAt: string; // Server-recorded ISO timestamp
  submittedAt?: string;
  durationMin: number;
  negativeMark: number;
  totalMarks: number;
  answers: Record<string, number>; // questionId -> optionIndex (0..3)
  markedForReview?: string[];
  writtenResponses?: Record<string, string>;
  writtenAttachments?: WrittenAttachment[];
  score: number;
  maxScore: number;
  correctCount?: number;
  wrongCount?: number;
  skippedCount?: number;
  subjectScores: Partial<Record<ExamSubject, SubjectScoreBreakdown>>;
  selfScores?: Record<string, number>;
  adminScores?: Record<string, number>;
  adminSectionScores?: Partial<Record<ExamSubject, number>>;
  adminFeedback?: string;
  gradedBy?: string;
  gradedAt?: string;
  updatedAt: string;
}

export interface StudyTask {
  id: string;
  text: string;
  resourceTag?: string;
  linkedExamId?: string;
}

export interface StudyBlock {
  id: string;
  subject: ExamSubject;
  label: string;
  durationHours: number;
  tasks: StudyTask[];
}

export interface StudyDay {
  dayNumber: number;
  dateLabel: string;
  phase: string;
  phaseNumber: 1 | 2 | 3;
  milestone?: string;
  blocks: StudyBlock[];
  resourceLinks?: { label: string; tab?: string; url?: string }[];
}

export interface StudyPlan {
  planId: string;
  batchId: string;
  title: string;
  subtitle: string;
  dailyHours: number;
  days: StudyDay[];
  updatedAt: string;
}

export interface MistakeItem {
  questionId: string;
  examId: string;
  examTitle: string;
  subject: ExamSubject;
  topic: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  wrongCount: number;
  consecutiveCorrect: number; // Cleared when >= 2
  mastered: boolean;
  lastWrongAt: string;
  lastPracticedAt?: string;
}

export interface UserProgress {
  uid: string;
  completedTaskIds: string[];
  mistakeQuestionIds: string[]; // Active (unmastered) mistake questionIds
  mistakes: Record<string, MistakeItem>;
  completedDiagnosticTaskIds: string[];
  streakDays: number;
  lastStudyDate: string; // YYYY-MM-DD
  updatedAt: string;
}

export interface DiagnosticChecklistItem {
  id: string;
  text: string;
  subject?: ExamSubject;
}

export interface DiagnosticGuide {
  diagId: string;
  targetUid: string | null; // Specific student UID, or null for batch-wide
  batchId: string | null; // Target batchId, or null if specific student / all
  targetLabel: string;
  title: string;
  summary: string;
  format: 'html' | 'markdown';
  htmlContent: string;
  checklistItems: DiagnosticChecklistItem[];
  status: 'draft' | 'published';
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface MostMissedQuestionStat {
  questionId: string;
  examId: string;
  examTitle: string;
  subject: ExamSubject;
  topic: string;
  prompt: string;
  attemptsCount: number;
  wrongCount: number;
  missRatePct: number;
}
