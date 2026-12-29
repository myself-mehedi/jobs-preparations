import {
  Attempt,
  EXAM_SUBJECTS,
  ExamAnswerKeyDoc,
  ExamSubject,
  McqAnswerEntry,
  McqQuestionPublic,
  MistakeItem,
  SubjectScoreBreakdown,
  UserProgress,
} from '../types/portal';

export interface GradeMcqResult {
  score: number;
  maxScore: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  subjectScores: Partial<Record<ExamSubject, SubjectScoreBreakdown>>;
  wrongQuestionIds: string[];
  detailedResults: Record<
    string,
    {
      selectedIndex: number | null;
      correctIndex: number;
      isCorrect: boolean;
      isSkipped: boolean;
      explanation: string;
    }
  >;
}

/**
 * Pure server-or-engine MCQ grading function.
 * Never exposes answer keys before grading; applies configurable negative marking (-0.25 or -0.50).
 */
export function gradeMcqAttempt(
  questions: McqQuestionPublic[],
  answerKey: Record<string, McqAnswerEntry>,
  answers: Record<string, number>,
  negativeMark: number,
): GradeMcqResult {
  const safeNeg = Math.max(0, Number(negativeMark) || 0);
  const subjectMap: Partial<Record<ExamSubject, SubjectScoreBreakdown>> = {};
  const detailedResults: GradeMcqResult['detailedResults'] = {};
  const wrongQuestionIds: string[] = [];

  let totalScore = 0;
  let maxScore = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let skippedCount = 0;

  for (const q of questions) {
    const key = answerKey[q.questionId];
    const marks = q.marks || 1;
    maxScore += marks;

    if (!subjectMap[q.subject]) {
      subjectMap[q.subject] = {
        subject: q.subject,
        correct: 0,
        wrong: 0,
        skipped: 0,
        total: 0,
        rawScore: 0,
        netScore: 0,
        maxMarks: 0,
        accuracyPct: 0,
      };
    }

    const bucket = subjectMap[q.subject]!;
    bucket.total += 1;
    bucket.maxMarks += marks;

    const rawSelection = answers[q.questionId];
    const hasSelection =
      typeof rawSelection === 'number' && Number.isInteger(rawSelection) && rawSelection >= 0 && rawSelection <= 3;

    if (!key) {
      skippedCount += 1;
      bucket.skipped += 1;
      continue;
    }

    if (!hasSelection) {
      skippedCount += 1;
      bucket.skipped += 1;
      detailedResults[q.questionId] = {
        selectedIndex: null,
        correctIndex: key.correctIndex,
        isCorrect: false,
        isSkipped: true,
        explanation: key.explanation,
      };
      continue;
    }

    const isCorrect = rawSelection === key.correctIndex;
    if (isCorrect) {
      correctCount += 1;
      bucket.correct += 1;
      bucket.rawScore += marks;
      bucket.netScore += marks;
      totalScore += marks;
    } else {
      wrongCount += 1;
      bucket.wrong += 1;
      bucket.netScore -= safeNeg;
      totalScore -= safeNeg;
      wrongQuestionIds.push(q.questionId);
    }

    detailedResults[q.questionId] = {
      selectedIndex: rawSelection,
      correctIndex: key.correctIndex,
      isCorrect,
      isSkipped: false,
      explanation: key.explanation,
    };
  }

  for (const subj of Object.keys(subjectMap) as ExamSubject[]) {
    const bucket = subjectMap[subj]!;
    bucket.netScore = Number(bucket.netScore.toFixed(2));
    bucket.rawScore = Number(bucket.rawScore.toFixed(2));
    const attempted = bucket.correct + bucket.wrong;
    bucket.accuracyPct = attempted > 0 ? Math.round((bucket.correct / attempted) * 100) : 0;
  }

  return {
    score: Number(totalScore.toFixed(2)),
    maxScore: Number(maxScore.toFixed(2)),
    correctCount,
    wrongCount,
    skippedCount,
    subjectScores: subjectMap,
    wrongQuestionIds,
    detailedResults,
  };
}

/**
 * Computes remaining seconds from server-recorded `startedAt` so browser refresh cannot reset the timer.
 */
export function computeRemainingSeconds(startedAtIso: string, durationMin: number, nowMs = Date.now()): number {
  const startMs = Date.parse(startedAtIso);
  if (Number.isNaN(startMs)) {
    return Math.max(0, Math.round(durationMin * 60));
  }
  const deadlineMs = startMs + durationMin * 60 * 1000;
  return Math.max(0, Math.floor((deadlineMs - nowMs) / 1000));
}

export function formatTimerClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

/**
 * Merges newly missed MCQ questions from a graded exam attempt into the student's Mistake Vault.
 * Resets `consecutiveCorrect` to 0 and `mastered` to false if previously mastered and missed again.
 */
export function appendWrongQuestionsToVault(
  currentProgress: UserProgress,
  examId: string,
  examTitle: string,
  questions: McqQuestionPublic[],
  answerKey: ExamAnswerKeyDoc['mcqAnswers'],
  wrongQuestionIds: string[],
  nowIso = new Date().toISOString(),
): UserProgress {
  if (!answerKey || wrongQuestionIds.length === 0) {
    return currentProgress;
  }

  const nextMistakes: Record<string, MistakeItem> = { ...(currentProgress.mistakes || {}) };
  const questionMap = new Map(questions.map((q) => [q.questionId, q]));

  for (const qId of wrongQuestionIds) {
    const q = questionMap.get(qId);
    const key = answerKey[qId];
    if (!q || !key) continue;

    const existing = nextMistakes[qId];
    nextMistakes[qId] = {
      questionId: qId,
      examId,
      examTitle,
      subject: q.subject,
      topic: q.topic,
      prompt: q.prompt,
      options: q.options,
      correctIndex: key.correctIndex,
      explanation: key.explanation,
      wrongCount: (existing?.wrongCount || 0) + 1,
      consecutiveCorrect: 0,
      mastered: false,
      lastWrongAt: nowIso,
      lastPracticedAt: existing?.lastPracticedAt,
    };
  }

  const activeIds = Object.values(nextMistakes)
    .filter((item) => !item.mastered)
    .map((item) => item.questionId);

  return {
    ...currentProgress,
    mistakes: nextMistakes,
    mistakeQuestionIds: activeIds,
    updatedAt: nowIso,
  };
}

/**
 * Mistake Practice Mode state transition:
 * A question is cleared (mastered = true) ONLY after the student answers it correctly TWICE IN A ROW.
 * Any wrong answer resets `consecutiveCorrect` back to 0.
 */
export function recordMistakePracticeOutcome(
  currentProgress: UserProgress,
  questionId: string,
  isCorrect: boolean,
  nowIso = new Date().toISOString(),
): { nextProgress: UserProgress; clearedNow: boolean; consecutiveCorrect: number } {
  const existing = currentProgress.mistakes?.[questionId];
  if (!existing) {
    return { nextProgress: currentProgress, clearedNow: false, consecutiveCorrect: 0 };
  }

  const nextConsecutive = isCorrect ? existing.consecutiveCorrect + 1 : 0;
  const nowMastered = nextConsecutive >= 2;

  const updatedItem: MistakeItem = {
    ...existing,
    consecutiveCorrect: nextConsecutive,
    wrongCount: isCorrect ? existing.wrongCount : existing.wrongCount + 1,
    mastered: nowMastered,
    lastPracticedAt: nowIso,
    lastWrongAt: isCorrect ? existing.lastWrongAt : nowIso,
  };

  const nextMistakes = {
    ...currentProgress.mistakes,
    [questionId]: updatedItem,
  };

  const activeIds = Object.values(nextMistakes)
    .filter((m) => !m.mastered)
    .map((m) => m.questionId);

  return {
    nextProgress: {
      ...currentProgress,
      mistakes: nextMistakes,
      mistakeQuestionIds: activeIds,
      updatedAt: nowIso,
    },
    clearedNow: !existing.mastered && nowMastered,
    consecutiveCorrect: nextConsecutive,
  };
}

/**
 * Computes aggregated subject-wise performance and detects the student's Weakest Subject.
 */
export function computeSubjectAnalytics(attempts: Attempt[]): {
  bySubject: Array<{
    subject: ExamSubject;
    avgScorePct: number;
    avgAccuracyPct: number;
    totalEarned: number;
    totalMax: number;
    attemptsCount: number;
  }>;
  weakestSubject: {
    subject: ExamSubject;
    avgScorePct: number;
    reason: string;
  } | null;
} {
  const finalized = attempts.filter((a) => a.status === 'submitted' || a.status === 'graded');
  const accum: Record<
    ExamSubject,
    { earned: number; max: number; accSum: number; accCount: number; attempts: number }
  > = {
    Bangla: { earned: 0, max: 0, accSum: 0, accCount: 0, attempts: 0 },
    English: { earned: 0, max: 0, accSum: 0, accCount: 0, attempts: 0 },
    Mathematics: { earned: 0, max: 0, accSum: 0, accCount: 0, attempts: 0 },
    'GK & BBS': { earned: 0, max: 0, accSum: 0, accCount: 0, attempts: 0 },
  };

  for (const att of finalized) {
    if (att.format === 'written' && att.adminSectionScores) {
      for (const subj of EXAM_SUBJECTS) {
        const val = att.adminSectionScores[subj];
        if (typeof val === 'number') {
          const maxForSection = att.subjectScores?.[subj]?.maxMarks || 20;
          accum[subj].earned += val;
          accum[subj].max += maxForSection;
          accum[subj].accSum += Math.round((val / maxForSection) * 100);
          accum[subj].accCount += 1;
          accum[subj].attempts += 1;
        }
      }
    } else if (att.subjectScores) {
      for (const subj of EXAM_SUBJECTS) {
        const entry = att.subjectScores[subj];
        if (entry && entry.maxMarks > 0) {
          accum[subj].earned += Math.max(0, entry.netScore);
          accum[subj].max += entry.maxMarks;
          accum[subj].accSum += entry.accuracyPct;
          accum[subj].accCount += 1;
          accum[subj].attempts += 1;
        }
      }
    }
  }

  const bySubject = EXAM_SUBJECTS.map((subject) => {
    const a = accum[subject];
    const avgScorePct = a.max > 0 ? Math.round((a.earned / a.max) * 100) : 0;
    const avgAccuracyPct = a.accCount > 0 ? Math.round(a.accSum / a.accCount) : 0;
    return {
      subject,
      avgScorePct,
      avgAccuracyPct,
      totalEarned: Number(a.earned.toFixed(2)),
      totalMax: Number(a.max.toFixed(2)),
      attemptsCount: a.attempts,
    };
  });

  const activeSubjects = bySubject.filter((s) => s.attemptsCount > 0);
  if (activeSubjects.length === 0) {
    return { bySubject, weakestSubject: null };
  }

  const sorted = [...activeSubjects].sort((a, b) => a.avgScorePct - b.avgScorePct);
  const lowest = sorted[0];
  let reason = `Lowest average score (${lowest.avgScorePct}%) across ${lowest.attemptsCount} completed attempt${lowest.attemptsCount > 1 ? 's' : ''}.`;
  if (lowest.avgScorePct < 50) {
    reason = `Below the 50% statutory pass floor (${lowest.avgScorePct}%). Immediate re-drilling recommended.`;
  } else if (lowest.avgScorePct < 75) {
    reason = `Currently ${lowest.avgScorePct}% — below the 81%+ Safe Merit Zone benchmark for BBS SA/JSA.`;
  }

  return {
    bySubject,
    weakestSubject: {
      subject: lowest.subject,
      avgScorePct: lowest.avgScorePct,
      reason,
    },
  };
}

export function classifyMeritZone(score: number, maxScore: number): {
  label: string;
  tier: 'merit' | 'pass' | 'risk';
  pct: number;
} {
  const pct = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
  if (pct >= 81) {
    return { label: 'Safe Merit Zone (≥81%)', tier: 'merit', pct };
  }
  if (pct >= 50) {
    return { label: 'Statutory Pass (50–80%)', tier: 'pass', pct };
  }
  return { label: 'Below Pass Floor (<50%)', tier: 'risk', pct };
}

export function getDaysUntilDate(targetIsoDate: string, today = new Date()): number {
  const target = new Date(`${targetIsoDate}T09:00:00`);
  if (Number.isNaN(target.getTime())) return 0;
  const diffMs = target.getTime() - today.getTime();
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

export function computeUpdatedStreak(
  prevStreak: number,
  lastStudyDate: string,
  todayYmd = new Date().toISOString().slice(0, 10),
): { streakDays: number; lastStudyDate: string } {
  if (!lastStudyDate) {
    return { streakDays: 1, lastStudyDate: todayYmd };
  }
  if (lastStudyDate === todayYmd) {
    return { streakDays: Math.max(1, prevStreak), lastStudyDate: todayYmd };
  }
  const prevMs = Date.parse(`${lastStudyDate}T00:00:00Z`);
  const todayMs = Date.parse(`${todayYmd}T00:00:00Z`);
  const diffDays = Math.round((todayMs - prevMs) / (1000 * 60 * 60 * 24));
  if (diffDays === 1) {
    return { streakDays: prevStreak + 1, lastStudyDate: todayYmd };
  }
  return { streakDays: 1, lastStudyDate: todayYmd };
}
