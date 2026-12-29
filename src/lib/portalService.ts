import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from './firebase';
import {
  Attempt,
  Batch,
  DiagnosticGuide,
  Exam,
  ExamAnswerKeyDoc,
  ExamPaperPublic,
  ExamSubject,
  MostMissedQuestionStat,
  StudyPlan,
  UserProfile,
  UserProgress,
  WrittenAttachment,
} from '../types/portal';
import { DEFAULT_BATCHES, INITIAL_DIAGNOSTIC_GUIDES } from '../data/bbsDossierData';
import { BBS_25_DAY_STUDY_PLAN } from '../data/bbsStudyPlan';
import { SEED_EXAM_ANSWER_KEYS, SEED_EXAM_PAPERS, SEED_EXAMS } from '../data/bbsMocks';
import {
  appendWrongQuestionsToVault,
  computeUpdatedStreak,
  gradeMcqAttempt,
  recordMistakePracticeOutcome,
} from '../utils/examEngine';

const DRAFT_PREFIX = 'jobprep_pro_draft_v1_';

function toIso(val: unknown, fallback = new Date().toISOString()): string {
  if (!val) return fallback;
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (
    typeof val === 'object' &&
    val !== null &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return fallback;
}

/** Recursively removes `undefined` keys so Firestore setDoc/updateDoc never rejects optional fields */
function stripUndefined<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  // Preserve Firestore FieldValue sentinels (e.g. serverTimestamp()) and Timestamps
  if (value instanceof Timestamp || (typeof (value as Record<string, unknown>)._methodName === 'string')) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v !== undefined) {
      clean[k] = stripUndefined(v);
    }
  }
  return clean as T;
}

// ============================================================================
// OFFLINE-RESILIENT ACTIVE EXAM AUTO-SAVE (Protects in-progress exams on drop)
// ============================================================================

export interface ExamDraftCache {
  examId: string;
  uid: string;
  answers?: Record<string, number>;
  markedForReview?: string[];
  writtenResponses?: Record<string, string>;
  writtenAttachments?: WrittenAttachment[];
  savedAt: string;
}

export function saveExamDraftLocal(draft: ExamDraftCache): void {
  try {
    localStorage.setItem(`${DRAFT_PREFIX}${draft.examId}_${draft.uid}`, JSON.stringify(draft));
  } catch {
    // ignore storage quota error
  }
}

export function loadExamDraftLocal(examId: string, uid: string): ExamDraftCache | null {
  try {
    const raw = localStorage.getItem(`${DRAFT_PREFIX}${examId}_${uid}`);
    return raw ? (JSON.parse(raw) as ExamDraftCache) : null;
  } catch {
    return null;
  }
}

export function clearExamDraftLocal(examId: string, uid: string): void {
  try {
    localStorage.removeItem(`${DRAFT_PREFIX}${examId}_${uid}`);
  } catch {
    // ignore
  }
}

// ============================================================================
// LIVE CLOUD FIRESTORE SNAPSHOT & READS
// ============================================================================

export async function fetchPortalSnapshot(user: UserProfile): Promise<{
  batches: Batch[];
  exams: Exam[];
  studyPlans: StudyPlan[];
  attempts: Attempt[];
  allUsers: UserProfile[];
  allProgress: Record<string, UserProgress>;
  myProgress: UserProgress;
  diagnostics: DiagnosticGuide[];
}> {
  const defaultMyProgress: UserProgress = {
    uid: user.uid,
    completedTaskIds: [],
    mistakeQuestionIds: [],
    mistakes: {},
    completedDiagnosticTaskIds: [],
    streakDays: 0,
    lastStudyDate: '',
    updatedAt: new Date().toISOString(),
  };

  const isAdmin = user.role === 'admin';

  // Fetch collections with queries strictly aligned to firestore.rules
  const [batchSnap, examSnap, planSnap, progressSnap, attemptsSnap] = await Promise.all([
    getDocs(collection(db, 'batches')),
    isAdmin
      ? getDocs(collection(db, 'exams'))
      : getDocs(query(collection(db, 'exams'), where('status', '==', 'published'))),
    getDocs(collection(db, 'study_plans')),
    getDoc(doc(db, 'user_progress', user.uid)),
    isAdmin
      ? getDocs(collection(db, 'attempts'))
      : getDocs(query(collection(db, 'attempts'), where('uid', '==', user.uid))),
  ]);

  // Diagnostics: rules require students to query only published docs targeted to them OR targetUid == null
  let diagDocs: Array<{ id: string; data: () => Record<string, unknown> }> = [];
  if (isAdmin) {
    const snap = await getDocs(collection(db, 'diagnostics'));
    diagDocs = snap.docs;
  } else {
    const [personalSnap, batchWideSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'diagnostics'),
          where('status', '==', 'published'),
          where('targetUid', '==', user.uid),
        ),
      ),
      getDocs(
        query(
          collection(db, 'diagnostics'),
          where('status', '==', 'published'),
          where('targetUid', '==', null),
        ),
      ),
    ]);
    const mergedMap = new Map<string, { id: string; data: () => Record<string, unknown> }>();
    personalSnap.docs.forEach((d) => mergedMap.set(d.id, d));
    batchWideSnap.docs.forEach((d) => mergedMap.set(d.id, d));
    diagDocs = Array.from(mergedMap.values());
  }

  let allUsers: UserProfile[] = [user];
  const allProgress: Record<string, UserProgress> = {};

  if (isAdmin) {
    const [usersSnap, allProgSnap] = await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'user_progress')),
    ]);
    allUsers = usersSnap.docs.map((d) => {
      const data = d.data();
      return {
        uid: d.id,
        name: String(data.name || 'Student'),
        email: String(data.email || ''),
        photoURL: data.photoURL ? String(data.photoURL) : undefined,
        role: data.role === 'admin' ? 'admin' : 'student',
        batchIds: Array.isArray(data.batchIds) ? data.batchIds : [],
        targetExamDate: data.targetExamDate ? String(data.targetExamDate) : undefined,
        createdAt: toIso(data.createdAt),
        lastActiveAt: toIso(data.lastActiveAt),
      };
    });
    allProgSnap.docs.forEach((d) => {
      const data = d.data();
      allProgress[d.id] = {
        uid: d.id,
        completedTaskIds: Array.isArray(data.completedTaskIds) ? data.completedTaskIds : [],
        mistakeQuestionIds: Array.isArray(data.mistakeQuestionIds) ? data.mistakeQuestionIds : [],
        mistakes: (data.mistakes as UserProgress['mistakes']) || {},
        completedDiagnosticTaskIds: Array.isArray(data.completedDiagnosticTaskIds) ? data.completedDiagnosticTaskIds : [],
        streakDays: Number(data.streakDays || 0),
        lastStudyDate: String(data.lastStudyDate || ''),
        updatedAt: toIso(data.updatedAt),
      };
    });
  }

  const myProgress: UserProgress = progressSnap.exists()
    ? {
        uid: user.uid,
        completedTaskIds: Array.isArray(progressSnap.data().completedTaskIds) ? progressSnap.data().completedTaskIds : [],
        mistakeQuestionIds: Array.isArray(progressSnap.data().mistakeQuestionIds) ? progressSnap.data().mistakeQuestionIds : [],
        mistakes: (progressSnap.data().mistakes as UserProgress['mistakes']) || {},
        completedDiagnosticTaskIds: Array.isArray(progressSnap.data().completedDiagnosticTaskIds)
          ? progressSnap.data().completedDiagnosticTaskIds
          : [],
        streakDays: Number(progressSnap.data().streakDays || 0),
        lastStudyDate: String(progressSnap.data().lastStudyDate || ''),
        updatedAt: toIso(progressSnap.data().updatedAt),
      }
    : defaultMyProgress;
  allProgress[user.uid] = myProgress;

  const batches: Batch[] = batchSnap.docs.map((d) => {
    const data = d.data();
    return {
      batchId: d.id,
      name: String(data.name || d.id),
      code: String(data.code || ''),
      examDate: String(data.examDate || '2027-02-25'),
      description: String(data.description || ''),
      totalMarks: Number(data.totalMarks || 80),
      passMark: Number(data.passMark || 40),
      safeMeritMark: Number(data.safeMeritMark || 65),
      createdAt: toIso(data.createdAt),
    };
  });

  const exams: Exam[] = examSnap.docs.map((d) => {
    const data = d.data();
    return {
      examId: d.id,
      title: String(data.title || 'Untitled Exam'),
      subtitle: data.subtitle ? String(data.subtitle) : undefined,
      format: data.format === 'written' ? 'written' : 'mcq',
      durationMin: Number(data.durationMin || 60),
      totalMarks: Number(data.totalMarks || 70),
      passMarks: Number(data.passMarks || 35),
      negativeMark: Number(data.negativeMark ?? 0.25),
      batchIds: Array.isArray(data.batchIds) ? data.batchIds : [],
      status: data.status === 'published' || data.status === 'archived' ? data.status : 'draft',
      questionCount: Number(data.questionCount || 0),
      sectionBudgets: data.sectionBudgets || undefined,
      instructions: data.instructions ? String(data.instructions) : undefined,
      createdBy: String(data.createdBy || ''),
      createdAt: toIso(data.createdAt),
      updatedAt: toIso(data.updatedAt),
    };
  });

  const studyPlans: StudyPlan[] = planSnap.docs.map((d) => {
    const data = d.data();
    return {
      planId: d.id,
      batchId: String(data.batchId || 'bbs-sa-jsa-2027'),
      title: String(data.title || 'Study Plan'),
      subtitle: String(data.subtitle || ''),
      dailyHours: Number(data.dailyHours || 10),
      days: Array.isArray(data.days) ? data.days : [],
      updatedAt: toIso(data.updatedAt),
    };
  });

  const attempts: Attempt[] = attemptsSnap.docs.map((d) => {
    const data = d.data();
    return {
      attemptId: d.id,
      uid: String(data.uid || ''),
      studentName: String(data.studentName || 'Student'),
      studentEmail: String(data.studentEmail || ''),
      examId: String(data.examId || ''),
      examTitle: String(data.examTitle || ''),
      format: data.format === 'written' ? 'written' : 'mcq',
      status: data.status === 'graded' || data.status === 'submitted' ? data.status : 'in_progress',
      startedAt: toIso(data.startedAt),
      submittedAt: data.submittedAt ? toIso(data.submittedAt) : undefined,
      durationMin: Number(data.durationMin || 60),
      negativeMark: Number(data.negativeMark ?? 0),
      totalMarks: Number(data.totalMarks || 70),
      answers: (data.answers as Record<string, number>) || {},
      markedForReview: Array.isArray(data.markedForReview) ? data.markedForReview : [],
      writtenResponses: (data.writtenResponses as Record<string, string>) || {},
      writtenAttachments: Array.isArray(data.writtenAttachments) ? data.writtenAttachments : [],
      score: Number(data.score || 0),
      maxScore: Number(data.maxScore || data.totalMarks || 70),
      correctCount: typeof data.correctCount === 'number' ? data.correctCount : undefined,
      wrongCount: typeof data.wrongCount === 'number' ? data.wrongCount : undefined,
      skippedCount: typeof data.skippedCount === 'number' ? data.skippedCount : undefined,
      subjectScores: data.subjectScores || {},
      selfScores: data.selfScores || undefined,
      adminScores: data.adminScores || undefined,
      adminSectionScores: data.adminSectionScores || undefined,
      adminFeedback: data.adminFeedback ? String(data.adminFeedback) : undefined,
      gradedBy: data.gradedBy ? String(data.gradedBy) : undefined,
      gradedAt: data.gradedAt ? toIso(data.gradedAt) : undefined,
      updatedAt: toIso(data.updatedAt),
    };
  });

  const diagnostics: DiagnosticGuide[] = diagDocs
    .map((d) => {
      const data = d.data();
      return {
        diagId: d.id,
        targetUid: data.targetUid ? String(data.targetUid) : null,
        batchId: data.batchId ? String(data.batchId) : null,
        targetLabel: String(data.targetLabel || 'All Students'),
        title: String(data.title || 'Diagnostic Guide'),
        summary: String(data.summary || ''),
        format: data.format === 'markdown' ? 'markdown' : 'html',
        htmlContent: String(data.htmlContent || ''),
        checklistItems: Array.isArray(data.checklistItems) ? data.checklistItems : [],
        status: data.status === 'published' ? 'published' : 'draft',
        createdBy: String(data.createdBy || ''),
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
      } as DiagnosticGuide;
    })
    .filter(
      (d) =>
        isAdmin ||
        d.targetUid === user.uid ||
        (d.targetUid === null && (!d.batchId || user.batchIds.includes(d.batchId))),
    );

  return { batches, exams, studyPlans, attempts, allUsers, allProgress, myProgress, diagnostics };
}

/** Public question paper fetch — NEVER contains correctIndex or modelAnswer */
export async function fetchPublicExamPaper(examId: string): Promise<ExamPaperPublic | null> {
  const snap = await getDoc(doc(db, 'exams', examId, 'paper', 'questions'));
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    examId,
    format: data.format === 'written' ? 'written' : 'mcq',
    mcqQuestions: data.mcqQuestions,
    writtenQuestions: data.writtenQuestions,
    updatedAt: toIso(data.updatedAt),
  };
}

/** Secret answer key / written rubric fetch — strictly gated in firestore.rules until submitted/graded or Admin */
export async function fetchExamAnswerKey(examId: string): Promise<ExamAnswerKeyDoc | null> {
  const snap = await getDoc(doc(db, 'exams', examId, 'paper', 'answerKey'));
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    examId,
    format: data.format === 'written' ? 'written' : 'mcq',
    mcqAnswers: data.mcqAnswers,
    writtenRubrics: data.writtenRubrics,
    updatedAt: toIso(data.updatedAt),
  };
}

/** Server-recorded `startedAt` creation (idempotent: resumes existing in-progress attempt) */
export async function startOrResumeAttempt(exam: Exam, user: UserProfile): Promise<Attempt> {
  const attemptId = `${exam.examId}_${user.uid}`;
  const nowIso = new Date().toISOString();
  const refDoc = doc(db, 'attempts', attemptId);
  const existingSnap = await getDoc(refDoc);

  if (existingSnap.exists()) {
    const data = existingSnap.data();
    return {
      attemptId,
      uid: String(data.uid),
      studentName: String(data.studentName || user.name),
      studentEmail: String(data.studentEmail || user.email),
      examId: String(data.examId),
      examTitle: String(data.examTitle || exam.title),
      format: data.format === 'written' ? 'written' : 'mcq',
      status: data.status === 'graded' || data.status === 'submitted' ? data.status : 'in_progress',
      startedAt: toIso(data.startedAt),
      submittedAt: data.submittedAt ? toIso(data.submittedAt) : undefined,
      durationMin: Number(data.durationMin || exam.durationMin),
      negativeMark: Number(data.negativeMark ?? exam.negativeMark),
      totalMarks: Number(data.totalMarks || exam.totalMarks),
      answers: (data.answers as Record<string, number>) || {},
      markedForReview: Array.isArray(data.markedForReview) ? data.markedForReview : [],
      writtenResponses: (data.writtenResponses as Record<string, string>) || {},
      writtenAttachments: Array.isArray(data.writtenAttachments) ? data.writtenAttachments : [],
      score: Number(data.score || 0),
      maxScore: Number(data.maxScore || exam.totalMarks),
      correctCount: data.correctCount,
      wrongCount: data.wrongCount,
      skippedCount: data.skippedCount,
      subjectScores: data.subjectScores || {},
      selfScores: data.selfScores,
      adminScores: data.adminScores,
      adminSectionScores: data.adminSectionScores,
      adminFeedback: data.adminFeedback,
      gradedBy: data.gradedBy,
      gradedAt: data.gradedAt ? toIso(data.gradedAt) : undefined,
      updatedAt: toIso(data.updatedAt),
    };
  }

  await setDoc(refDoc, {
    attemptId,
    uid: user.uid,
    studentName: user.name || 'Student',
    studentEmail: user.email,
    examId: exam.examId,
    examTitle: exam.title,
    format: exam.format,
    status: 'in_progress',
    startedAt: serverTimestamp(),
    durationMin: exam.durationMin,
    negativeMark: exam.negativeMark,
    totalMarks: exam.totalMarks,
    answers: {},
    markedForReview: [],
    writtenResponses: {},
    writtenAttachments: [],
    score: 0,
    maxScore: exam.totalMarks,
    subjectScores: {},
    updatedAt: serverTimestamp(),
  });

  const createdSnap = await getDoc(refDoc);
  const createdData = createdSnap.data();
  return {
    attemptId,
    uid: user.uid,
    studentName: user.name || 'Student',
    studentEmail: user.email,
    examId: exam.examId,
    examTitle: exam.title,
    format: exam.format,
    status: 'in_progress',
    startedAt: toIso(createdData?.startedAt, nowIso),
    durationMin: exam.durationMin,
    negativeMark: exam.negativeMark,
    totalMarks: exam.totalMarks,
    answers: {},
    markedForReview: [],
    writtenResponses: {},
    writtenAttachments: [],
    score: 0,
    maxScore: exam.totalMarks,
    subjectScores: {},
    updatedAt: toIso(createdData?.updatedAt, nowIso),
  };
}

/** Periodic cloud sync of in-progress exam answers (matches Case A of firestore.rules) */
export async function syncAttemptDraft(
  attemptId: string,
  patch: Partial<Pick<Attempt, 'answers' | 'markedForReview' | 'writtenResponses' | 'writtenAttachments'>>,
): Promise<void> {
  await updateDoc(doc(db, 'attempts', attemptId), {
    ...stripUndefined(patch),
    updatedAt: serverTimestamp(),
  });
}

/**
 * Finalizes an MCQ attempt:
 * 1. Transitions `in_progress -> submitted` with server `submittedAt` (Case B — unlocks `paper/answerKey`)
 * 2. Grades via `/api/grade-attempt` when available, or directly against the newly rules-unlocked Firestore answerKey
 * 3. Persists computed score breakdown (Case C — strictly locked to allowed fields) & updates Mistake Vault
 */
export async function submitAndGradeMcqAttempt(
  attempt: Attempt,
  paper: ExamPaperPublic,
  answers: Record<string, number>,
  markedForReview: string[],
  currentProgress: UserProgress,
): Promise<{
  attempt: Attempt;
  answerKey: ExamAnswerKeyDoc;
  updatedProgress: UserProgress;
}> {
  const nowIso = new Date().toISOString();
  const questions = paper.mcqQuestions || [];

  // Step 1: Lock attempt as submitted FIRST so Firestore security rules unlock `paper/answerKey`
  await updateDoc(doc(db, 'attempts', attempt.attemptId), {
    answers,
    markedForReview,
    status: 'submitted',
    submittedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Step 2: Fetch unlocked answerKey from Firestore
  let answerKeyDoc = await fetchExamAnswerKey(attempt.examId);

  // Attempt server grading endpoint (available on Vercel / Express server)
  let graded = null;
  try {
    const resp = await fetch('/api/grade-attempt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        examId: attempt.examId,
        answers,
        negativeMark: attempt.negativeMark,
        questions,
        answerKey: answerKeyDoc?.mcqAnswers,
      }),
    });
    if (resp.ok) {
      const contentType = resp.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await resp.json();
        if (data.ok) {
          graded = data;
          if (!answerKeyDoc && data.answerKey) {
            answerKeyDoc = {
              examId: attempt.examId,
              format: 'mcq',
              mcqAnswers: data.answerKey,
              updatedAt: nowIso,
            };
          }
        }
      }
    }
  } catch {
    // Static Firebase Hosting falls through cleanly to unlocked Firestore answerKey grading below
  }

  if (!graded && answerKeyDoc?.mcqAnswers) {
    graded = gradeMcqAttempt(questions, answerKeyDoc.mcqAnswers, answers, attempt.negativeMark);
  }

  const finalScore = graded?.score ?? 0;
  const finalSubjectScores = graded?.subjectScores ?? {};
  const wrongIds: string[] = graded?.wrongQuestionIds ?? [];

  const finalizedAttempt: Attempt = {
    ...attempt,
    answers,
    markedForReview,
    status: 'submitted',
    submittedAt: nowIso,
    score: finalScore,
    maxScore: attempt.maxScore,
    correctCount: graded?.correctCount ?? 0,
    wrongCount: graded?.wrongCount ?? 0,
    skippedCount: graded?.skippedCount ?? 0,
    subjectScores: finalSubjectScores,
    updatedAt: nowIso,
  };

  // Step 3: Persist score fields ONLY (matches Case C in firestore.rules!)
  await updateDoc(doc(db, 'attempts', attempt.attemptId), {
    score: finalizedAttempt.score,
    correctCount: finalizedAttempt.correctCount,
    wrongCount: finalizedAttempt.wrongCount,
    skippedCount: finalizedAttempt.skippedCount,
    subjectScores: stripUndefined(finalizedAttempt.subjectScores),
    updatedAt: serverTimestamp(),
  });

  // Step 4: Automatically append wrong MCQs to the student's Mistake Vault
  const updatedProgress = appendWrongQuestionsToVault(
    currentProgress,
    attempt.examId,
    attempt.examTitle,
    questions,
    answerKeyDoc?.mcqAnswers,
    wrongIds,
    nowIso,
  );
  await saveUserProgress(updatedProgress);

  clearExamDraftLocal(attempt.examId, attempt.uid);

  return {
    attempt: finalizedAttempt,
    answerKey: answerKeyDoc || { examId: attempt.examId, format: 'mcq', mcqAnswers: {}, updatedAt: nowIso },
    updatedProgress,
  };
}

/** Submits a Written exam script (typed answers + uploaded photo/PDF scripts) */
export async function submitWrittenAttempt(
  attempt: Attempt,
  writtenResponses: Record<string, string>,
  writtenAttachments: WrittenAttachment[],
): Promise<{ attempt: Attempt; rubricKey: ExamAnswerKeyDoc | null }> {
  const nowIso = new Date().toISOString();

  await updateDoc(doc(db, 'attempts', attempt.attemptId), {
    writtenResponses: stripUndefined(writtenResponses),
    writtenAttachments: stripUndefined(writtenAttachments),
    status: 'submitted',
    submittedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  clearExamDraftLocal(attempt.examId, attempt.uid);
  const rubricKey = await fetchExamAnswerKey(attempt.examId);

  return {
    attempt: {
      ...attempt,
      writtenResponses,
      writtenAttachments,
      status: 'submitted',
      submittedAt: nowIso,
      updatedAt: nowIso,
    },
    rubricKey,
  };
}

/** Student self-grading against official rubric after written submission (Case C) */
export async function saveWrittenSelfScores(
  attempt: Attempt,
  selfScores: Record<string, number>,
): Promise<Attempt> {
  const nowIso = new Date().toISOString();
  await updateDoc(doc(db, 'attempts', attempt.attemptId), {
    selfScores,
    updatedAt: serverTimestamp(),
  });
  return { ...attempt, selfScores, updatedAt: nowIso };
}

/** Admin examiner grading of a submitted written script */
export async function gradeWrittenAttemptByAdmin(
  attempt: Attempt,
  adminSectionScores: Partial<Record<ExamSubject, number>>,
  adminFeedback: string,
  adminEmail: string,
): Promise<Attempt> {
  const nowIso = new Date().toISOString();
  const totalScore = Number(
    Object.values(adminSectionScores)
      .reduce((acc, v) => acc + (Number(v) || 0), 0)
      .toFixed(2),
  );

  const subjectScores: Attempt['subjectScores'] = {};
  (Object.keys(adminSectionScores) as ExamSubject[]).forEach((subj) => {
    const val = Number(adminSectionScores[subj] || 0);
    subjectScores[subj] = {
      subject: subj,
      correct: 0,
      wrong: 0,
      skipped: 0,
      total: 1,
      rawScore: val,
      netScore: val,
      maxMarks: 20,
      accuracyPct: Math.min(100, Math.round((val / 20) * 100)),
    };
  });

  await updateDoc(doc(db, 'attempts', attempt.attemptId), {
    status: 'graded',
    score: totalScore,
    subjectScores,
    adminSectionScores,
    adminFeedback,
    gradedBy: adminEmail,
    gradedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return {
    ...attempt,
    status: 'graded',
    score: totalScore,
    subjectScores,
    adminSectionScores,
    adminFeedback,
    gradedBy: adminEmail,
    gradedAt: nowIso,
    updatedAt: nowIso,
  };
}

/** Compresses large phone camera photos smoothly on-device before Firebase Storage upload */
async function compressImageFile(file: File, maxWidth = 1400, quality = 0.78): Promise<{ blob: Blob; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        URL.revokeObjectURL(objectUrl);
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Image compression failed'));
              return;
            }
            resolve({ blob, dataUrl });
          },
          'image/jpeg',
          quality,
        );
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode image file'));
    };
    img.src = objectUrl;
  });
}

/** Uploads a student written answer script photo/PDF to Firebase Storage (with inline fallback if Storage bucket not enabled yet) */
export async function uploadWrittenScriptFile(
  examId: string,
  uid: string,
  file: File,
): Promise<WrittenAttachment> {
  const nowIso = new Date().toISOString();
  const id = `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  let uploadPayload: Blob = file;
  let finalType = file.type;
  let compressedDataUrl: string | null = null;

  if (file.type.startsWith('image/')) {
    try {
      const compressed = await compressImageFile(file);
      uploadPayload = compressed.blob;
      finalType = 'image/jpeg';
      compressedDataUrl = compressed.dataUrl;
    } catch {
      // Keep original file if browser cannot compress
    }
  }

  try {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storageRef = ref(storage, `written_scripts/${examId}/${uid}/${Date.now()}_${safeName}`);
    await uploadBytes(storageRef, uploadPayload);
    const url = await getDownloadURL(storageRef);
    return { id, name: file.name, type: finalType, url, sizeBytes: uploadPayload.size, uploadedAt: nowIso };
  } catch (err) {
    console.warn('Firebase Storage unavailable; using compressed inline attachment:', err);
  }

  if (uploadPayload.size > 400_000) {
    throw new Error(
      'Image/PDF is too large without Firebase Storage enabled. Enable Storage in Firebase Console or attach a smaller photo.',
    );
  }

  const dataUrl =
    compressedDataUrl ||
    (await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(uploadPayload);
    }));

  return { id, name: file.name, type: finalType, url: dataUrl, sizeBytes: uploadPayload.size, uploadedAt: nowIso };
}

/** Persists UserProgress (Study Roadmap tasks, Streak, Mistake Vault, Diagnostic Checklist) */
export async function saveUserProgress(progress: UserProgress): Promise<void> {
  const payload = stripUndefined({
    uid: progress.uid,
    completedTaskIds: progress.completedTaskIds,
    mistakeQuestionIds: progress.mistakeQuestionIds,
    mistakes: progress.mistakes,
    completedDiagnosticTaskIds: progress.completedDiagnosticTaskIds,
    streakDays: Math.max(0, Math.floor(progress.streakDays)),
    lastStudyDate: progress.lastStudyDate || '',
    updatedAt: serverTimestamp(),
  });
  await setDoc(doc(db, 'user_progress', progress.uid), payload);
}

export async function toggleStudyTask(progress: UserProgress, taskId: string): Promise<UserProgress> {
  const exists = progress.completedTaskIds.includes(taskId);
  const completedTaskIds = exists
    ? progress.completedTaskIds.filter((id) => id !== taskId)
    : [...progress.completedTaskIds, taskId];

  const streakUpdate = exists
    ? { streakDays: progress.streakDays, lastStudyDate: progress.lastStudyDate }
    : computeUpdatedStreak(progress.streakDays, progress.lastStudyDate);

  const next: UserProgress = {
    ...progress,
    completedTaskIds,
    streakDays: streakUpdate.streakDays,
    lastStudyDate: streakUpdate.lastStudyDate,
    updatedAt: new Date().toISOString(),
  };
  await saveUserProgress(next);
  return next;
}

export async function toggleDiagnosticTask(progress: UserProgress, itemId: string): Promise<UserProgress> {
  const exists = progress.completedDiagnosticTaskIds.includes(itemId);
  const next: UserProgress = {
    ...progress,
    completedDiagnosticTaskIds: exists
      ? progress.completedDiagnosticTaskIds.filter((id) => id !== itemId)
      : [...progress.completedDiagnosticTaskIds, itemId],
    updatedAt: new Date().toISOString(),
  };
  await saveUserProgress(next);
  return next;
}

export async function submitMistakePracticeAnswer(
  progress: UserProgress,
  questionId: string,
  isCorrect: boolean,
): Promise<{ nextProgress: UserProgress; clearedNow: boolean; consecutiveCorrect: number }> {
  const result = recordMistakePracticeOutcome(progress, questionId, isCorrect);
  await saveUserProgress(result.nextProgress);
  return result;
}

// ============================================================================
// ADMIN CRUD OPERATIONS (Strict Firestore Rules Alignment)
// ============================================================================

export async function saveExamWithPaperAndKey(
  exam: Exam,
  paper: ExamPaperPublic,
  answerKey: ExamAnswerKeyDoc,
): Promise<void> {
  const examRef = doc(db, 'exams', exam.examId);
  const existing = await getDoc(examRef);

  const examPayload = stripUndefined({
    examId: exam.examId,
    title: exam.title,
    subtitle: exam.subtitle || null,
    format: exam.format,
    durationMin: exam.durationMin,
    totalMarks: exam.totalMarks,
    passMarks: exam.passMarks,
    negativeMark: exam.negativeMark,
    batchIds: exam.batchIds,
    status: exam.status,
    questionCount: exam.questionCount,
    sectionBudgets: exam.sectionBudgets || null,
    instructions: exam.instructions || null,
    createdBy: existing.exists() ? existing.data().createdBy : exam.createdBy,
    createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const paperPayload = stripUndefined({
    examId: exam.examId,
    format: paper.format,
    ...(paper.mcqQuestions ? { mcqQuestions: paper.mcqQuestions } : {}),
    ...(paper.writtenQuestions ? { writtenQuestions: paper.writtenQuestions } : {}),
    updatedAt: serverTimestamp(),
  });

  const keyPayload = stripUndefined({
    examId: exam.examId,
    format: answerKey.format,
    ...(answerKey.mcqAnswers ? { mcqAnswers: answerKey.mcqAnswers } : {}),
    ...(answerKey.writtenRubrics ? { writtenRubrics: answerKey.writtenRubrics } : {}),
    updatedAt: serverTimestamp(),
  });

  // Atomic batch write ensures exam doc and split paper/answerKey commit together (satisfies existsAfter!)
  const batch = writeBatch(db);
  batch.set(examRef, examPayload);
  batch.set(doc(db, 'exams', exam.examId, 'paper', 'questions'), paperPayload);
  batch.set(doc(db, 'exams', exam.examId, 'paper', 'answerKey'), keyPayload);
  await batch.commit();
}

export async function deleteExamByAdmin(examId: string): Promise<void> {
  await Promise.allSettled([
    deleteDoc(doc(db, 'exams', examId, 'paper', 'questions')),
    deleteDoc(doc(db, 'exams', examId, 'paper', 'answerKey')),
    deleteDoc(doc(db, 'exams', examId)),
  ]);
}

export async function saveBatchByAdmin(batchData: Batch): Promise<void> {
  const refDoc = doc(db, 'batches', batchData.batchId);
  const existing = await getDoc(refDoc);
  await setDoc(
    refDoc,
    stripUndefined({
      batchId: batchData.batchId,
      name: batchData.name,
      code: batchData.code,
      examDate: batchData.examDate,
      description: batchData.description,
      totalMarks: batchData.totalMarks,
      passMark: batchData.passMark,
      safeMeritMark: batchData.safeMeritMark,
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );
}

export async function updateStudentBatchesByAdmin(uid: string, batchIds: string[]): Promise<void> {
  await updateDoc(doc(db, 'users', uid), {
    batchIds,
    updatedAt: serverTimestamp(),
  });
}

export async function resetAttemptByAdmin(attemptId: string): Promise<void> {
  await deleteDoc(doc(db, 'attempts', attemptId));
}

export async function saveDiagnosticGuideByAdmin(guide: DiagnosticGuide): Promise<void> {
  const refDoc = doc(db, 'diagnostics', guide.diagId);
  const existing = await getDoc(refDoc);
  await setDoc(
    refDoc,
    stripUndefined({
      diagId: guide.diagId,
      targetUid: guide.targetUid,
      batchId: guide.batchId,
      targetLabel: guide.targetLabel,
      title: guide.title,
      summary: guide.summary,
      format: guide.format,
      htmlContent: guide.htmlContent,
      checklistItems: guide.checklistItems,
      status: guide.status,
      createdBy: existing.exists() ? existing.data().createdBy : guide.createdBy,
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );
}

export async function deleteDiagnosticGuideByAdmin(diagId: string): Promise<void> {
  await deleteDoc(doc(db, 'diagnostics', diagId));
}

/**
 * 1-Click Production Curriculum Initializer for Admin:
 * Writes ONLY authentic BBS 2026–2027 curriculum (Batches, 25-Day Plan, 3 Official Mocks, Strategic Guide).
 * Creates ZERO fake/demo students and ZERO fake attempts.
 */
export async function seedOfficialBbsPack(adminUid: string): Promise<void> {
  for (const batch of DEFAULT_BATCHES) {
    await saveBatchByAdmin(batch);
  }

  await setDoc(
    doc(db, 'study_plans', BBS_25_DAY_STUDY_PLAN.planId),
    stripUndefined({
      ...BBS_25_DAY_STUDY_PLAN,
      updatedAt: serverTimestamp(),
    }),
  );

  for (const exam of SEED_EXAMS) {
    const paper = SEED_EXAM_PAPERS[exam.examId];
    const key = SEED_EXAM_ANSWER_KEYS[exam.examId];
    if (paper && key) {
      await saveExamWithPaperAndKey({ ...exam, createdBy: adminUid }, paper, key);
    }
  }

  for (const guide of INITIAL_DIAGNOSTIC_GUIDES) {
    await saveDiagnosticGuideByAdmin({ ...guide, createdBy: adminUid });
  }
}

/** Computes "Most Missed Questions" across real student MCQ attempts for Admin Cohort Analytics */
export async function computeMostMissedQuestions(
  attempts: Attempt[],
  exams: Exam[],
): Promise<MostMissedQuestionStat[]> {
  const mcqAttempts = attempts.filter((a) => a.format === 'mcq' && (a.status === 'submitted' || a.status === 'graded'));
  const examIds = Array.from(new Set(mcqAttempts.map((a) => a.examId)));

  const statsMap = new Map<string, MostMissedQuestionStat>();

  for (const examId of examIds) {
    const [paper, key] = await Promise.all([fetchPublicExamPaper(examId), fetchExamAnswerKey(examId)]);
    const examTitle = exams.find((e) => e.examId === examId)?.title || examId;
    if (!paper?.mcqQuestions || !key?.mcqAnswers) continue;

    const relevantAttempts = mcqAttempts.filter((a) => a.examId === examId);

    for (const q of paper.mcqQuestions) {
      const correctIdx = key.mcqAnswers[q.questionId]?.correctIndex;
      if (typeof correctIdx !== 'number') continue;

      let attemptsCount = 0;
      let wrongCount = 0;

      for (const att of relevantAttempts) {
        const ans = att.answers?.[q.questionId];
        if (typeof ans === 'number') {
          attemptsCount += 1;
          if (ans !== correctIdx) {
            wrongCount += 1;
          }
        }
      }

      if (wrongCount > 0 && attemptsCount > 0) {
        statsMap.set(q.questionId, {
          questionId: q.questionId,
          examId,
          examTitle,
          subject: q.subject,
          topic: q.topic,
          prompt: q.prompt,
          attemptsCount,
          wrongCount,
          missRatePct: Math.round((wrongCount / attemptsCount) * 100),
        });
      }
    }
  }

  return Array.from(statsMap.values())
    .sort((a, b) => b.wrongCount - a.wrongCount || b.missRatePct - a.missRatePct)
    .slice(0, 12);
}
