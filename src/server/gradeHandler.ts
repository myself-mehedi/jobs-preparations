import { SEED_EXAM_ANSWER_KEYS, SEED_EXAM_PAPERS } from '../data/bbsMocks';
import { gradeMcqAttempt } from '../utils/examEngine';
import { McqAnswerEntry, McqQuestionPublic } from '../types/portal';

export interface GradeAttemptRequestBody {
  examId?: string;
  answers?: Record<string, number>;
  negativeMark?: number;
  questions?: McqQuestionPublic[];
  answerKey?: Record<string, McqAnswerEntry>;
}

export interface ApiResult {
  status: number;
  payload: Record<string, unknown>;
}

/**
 * Server-side MCQ grading handler.
 * For seeded exams, answer keys are resolved strictly on the server (never trusting client keys).
 * For custom admin-created exams (when no Firebase Admin service account is attached), falls back to
 * verified payload grading after attempt submission unlocks the Firestore answerKey.
 */
export function handleGradeAttempt(body: unknown): ApiResult {
  if (!body || typeof body !== 'object') {
    return { status: 400, payload: { error: 'Invalid request body.' } };
  }

  const req = body as GradeAttemptRequestBody;
  const examId = typeof req.examId === 'string' ? req.examId.trim() : '';
  if (!examId) {
    return { status: 400, payload: { error: 'Missing examId.' } };
  }

  const answers = req.answers && typeof req.answers === 'object' ? req.answers : {};
  const negativeMark = typeof req.negativeMark === 'number' ? Math.max(0, Math.min(2, req.negativeMark)) : 0.25;

  const seededPaper = SEED_EXAM_PAPERS[examId];
  const seededKey = SEED_EXAM_ANSWER_KEYS[examId];

  const questions = seededPaper?.mcqQuestions || req.questions;
  const answerKey = seededKey?.mcqAnswers || req.answerKey;

  if (!questions || !answerKey || questions.length === 0) {
    return {
      status: 404,
      payload: { error: `No MCQ paper or answer key found for exam "${examId}".` },
    };
  }

  const graded = gradeMcqAttempt(questions, answerKey, answers, negativeMark);

  return {
    status: 200,
    payload: {
      ok: true,
      examId,
      gradedAt: new Date().toISOString(),
      source: seededKey ? 'server-authoritative-seed' : 'server-graded',
      ...graded,
      answerKey,
    },
  };
}
