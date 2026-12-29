import { describe, expect, it } from 'vitest';
import {
  appendWrongQuestionsToVault,
  classifyMeritZone,
  computeRemainingSeconds,
  computeSubjectAnalytics,
  computeUpdatedStreak,
  gradeMcqAttempt,
  recordMistakePracticeOutcome,
} from './examEngine';
import { Attempt, McqAnswerEntry, McqQuestionPublic, UserProgress } from '../types/portal';

const sampleQuestions: McqQuestionPublic[] = [
  {
    questionId: 'q1',
    examId: 'ex1',
    order: 1,
    subject: 'Bangla',
    topic: 'সন্ধি',
    prompt: 'হিতৈষী এর সন্ধি বিচ্ছেদ?',
    options: ['হিত + এষী', 'হিত + ঐষী', 'হিতৈ + ষী', 'হিঃ + ঐষী'],
    marks: 1,
  },
  {
    questionId: 'q2',
    examId: 'ex1',
    order: 2,
    subject: 'Mathematics',
    topic: 'Algebra',
    prompt: 'If $x + 1/x = 4$, find $x^2 + 1/x^2$.',
    options: ['12', '14', '16', '18'],
    marks: 1,
  },
  {
    questionId: 'q3',
    examId: 'ex1',
    order: 3,
    subject: 'English',
    topic: 'Preposition',
    prompt: 'Abstain ___ smoking.',
    options: ['of', 'with', 'from', 'to'],
    marks: 1,
  },
];

const sampleKey: Record<string, McqAnswerEntry> = {
  q1: { questionId: 'q1', correctIndex: 1, explanation: 'হিত + ঐষী' },
  q2: { questionId: 'q2', correctIndex: 1, explanation: '16 - 2 = 14' },
  q3: { questionId: 'q3', correctIndex: 2, explanation: 'abstain from' },
};

describe('Exam Engine — MCQ Grading & Negative Marking', () => {
  it('applies -0.25 negative marking and skips unanswered questions', () => {
    const result = gradeMcqAttempt(sampleQuestions, sampleKey, { q1: 1, q2: 0 }, 0.25);
    expect(result.correctCount).toBe(1);
    expect(result.wrongCount).toBe(1);
    expect(result.skippedCount).toBe(1);
    expect(result.score).toBe(0.75);
    expect(result.wrongQuestionIds).toEqual(['q2']);
  });

  it('applies -0.50 strict negative marking accurately', () => {
    const result = gradeMcqAttempt(sampleQuestions, sampleKey, { q1: 1, q2: 0, q3: 0 }, 0.5);
    expect(result.score).toBe(0);
    expect(result.wrongQuestionIds).toEqual(['q2', 'q3']);
  });
});

describe('Exam Engine — Refresh-Proof Server Timer', () => {
  it('calculates remaining seconds strictly from server startedAt', () => {
    const start = '2026-12-30T10:00:00.000Z';
    const nowAfter15Min = Date.parse('2026-12-30T10:15:00.000Z');
    expect(computeRemainingSeconds(start, 60, nowAfter15Min)).toBe(45 * 60);

    const nowExpired = Date.parse('2026-12-30T11:30:00.000Z');
    expect(computeRemainingSeconds(start, 60, nowExpired)).toBe(0);
  });
});

describe('Exam Engine — Mistake Vault 2-in-a-Row Mastery Rule', () => {
  it('clears a mistake ONLY after answering correctly twice in a row and resets on wrong', () => {
    const baseProgress: UserProgress = {
      uid: 'u1',
      completedTaskIds: [],
      mistakeQuestionIds: [],
      mistakes: {},
      completedDiagnosticTaskIds: [],
      streakDays: 1,
      lastStudyDate: '2026-12-29',
      updatedAt: '2026-12-29T00:00:00.000Z',
    };

    const withMistake = appendWrongQuestionsToVault(
      baseProgress,
      'ex1',
      'Mock 3',
      sampleQuestions,
      sampleKey,
      ['q2'],
    );
    expect(withMistake.mistakeQuestionIds).toEqual(['q2']);
    expect(withMistake.mistakes.q2.consecutiveCorrect).toBe(0);

    // 1st correct -> still active (1/2)
    const step1 = recordMistakePracticeOutcome(withMistake, 'q2', true);
    expect(step1.clearedNow).toBe(false);
    expect(step1.consecutiveCorrect).toBe(1);
    expect(step1.nextProgress.mistakeQuestionIds).toEqual(['q2']);

    // Wrong answer -> resets back to 0/2
    const stepWrong = recordMistakePracticeOutcome(step1.nextProgress, 'q2', false);
    expect(stepWrong.consecutiveCorrect).toBe(0);
    expect(stepWrong.nextProgress.mistakes.q2.wrongCount).toBe(2);

    // Two consecutive corrects -> mastered & cleared!
    const step2 = recordMistakePracticeOutcome(stepWrong.nextProgress, 'q2', true);
    const step3 = recordMistakePracticeOutcome(step2.nextProgress, 'q2', true);
    expect(step3.clearedNow).toBe(true);
    expect(step3.nextProgress.mistakes.q2.mastered).toBe(true);
    expect(step3.nextProgress.mistakeQuestionIds).toEqual([]);
  });
});

describe('Exam Engine — Analytics, Merit Zone & Streak', () => {
  it('identifies the weakest subject across completed attempts', () => {
    const attempt: Attempt = {
      attemptId: 'ex1_u1',
      uid: 'u1',
      studentName: 'Test',
      studentEmail: 'test@example.com',
      examId: 'ex1',
      examTitle: 'Mock 3',
      format: 'mcq',
      status: 'submitted',
      startedAt: '2026-12-29T10:00:00Z',
      submittedAt: '2026-12-29T10:45:00Z',
      durationMin: 60,
      negativeMark: 0.25,
      totalMarks: 70,
      answers: {},
      score: 50,
      maxScore: 70,
      subjectScores: {
        Bangla: { subject: 'Bangla', correct: 16, wrong: 2, skipped: 0, total: 18, rawScore: 16, netScore: 15.5, maxMarks: 18, accuracyPct: 89 },
        English: { subject: 'English', correct: 8, wrong: 8, skipped: 2, total: 18, rawScore: 8, netScore: 6, maxMarks: 18, accuracyPct: 50 },
        Mathematics: { subject: 'Mathematics', correct: 12, wrong: 1, skipped: 1, total: 14, rawScore: 12, netScore: 11.75, maxMarks: 14, accuracyPct: 92 },
        'GK & BBS': { subject: 'GK & BBS', correct: 17, wrong: 1, skipped: 2, total: 20, rawScore: 17, netScore: 16.75, maxMarks: 20, accuracyPct: 94 },
      },
      updatedAt: '2026-12-29T10:45:00Z',
    };

    const analytics = computeSubjectAnalytics([attempt]);
    expect(analytics.weakestSubject?.subject).toBe('English');
    expect(classifyMeritZone(66, 80).tier).toBe('merit');
    expect(classifyMeritZone(44, 80).tier).toBe('pass');
    expect(classifyMeritZone(35, 80).tier).toBe('risk');
  });

  it('increments streak on consecutive day and resets after gap', () => {
    expect(computeUpdatedStreak(3, '2026-12-28', '2026-12-29')).toEqual({
      streakDays: 4,
      lastStudyDate: '2026-12-29',
    });
    expect(computeUpdatedStreak(5, '2026-12-20', '2026-12-29')).toEqual({
      streakDays: 1,
      lastStudyDate: '2026-12-29',
    });
  });
});
