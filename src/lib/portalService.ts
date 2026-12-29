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

const LOCAL_STORE_KEY = 'jobprep_pro_local_db_v1';
const DRAFT_PREFIX = 'jobprep_pro_draft_v1_';

export type StorageBackendMode = 'cloud' | 'local';

interface LocalDatabase {
  users: Record<string, UserProfile>;
  batches: Record<string, Batch>;
  exams: Record<string, Exam>;
  papers: Record<string, ExamPaperPublic>;
  answerKeys: Record<string, ExamAnswerKeyDoc>;
  attempts: Record<string, Attempt>;
  studyPlans: Record<string, StudyPlan>;
  progress: Record<string, UserProgress>;
  diagnostics: Record<string, DiagnosticGuide>;
}

function toIso(val: unknown, fallback = new Date().toISOString()): string {
  if (!val) return fallback;
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return fallback;
}

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

function createInitialLocalDb(): LocalDatabase {
  const users: Record<string, UserProfile> = {
    'admin-local': {
      uid: 'admin-local',
      name: 'Mehedi Hasan (Admin)',
      email: 'mehedi.oarcreative@gmail.com',
      role: 'admin',
      batchIds: ['bbs-sa-jsa-2027', 'govt-grade13-general'],
      targetExamDate: '2027-02-25',
      createdAt: daysAgoIso(14),
      lastActiveAt: new Date().toISOString(),
    },
    'student-demo-1': {
      uid: 'student-demo-1',
      name: 'Nusrat Jahan Mim',
      email: 'nusrat.stat.du@gmail.com',
      role: 'student',
      batchIds: ['bbs-sa-jsa-2027'],
      targetExamDate: '2027-02-25',
      createdAt: daysAgoIso(12),
      lastActiveAt: daysAgoIso(0),
    },
    'student-demo-2': {
      uid: 'student-demo-2',
      name: 'Tanvir Ahmed',
      email: 'tanvir.econ.ru@gmail.com',
      role: 'student',
      batchIds: ['bbs-sa-jsa-2027'],
      targetExamDate: '2027-02-25',
      createdAt: daysAgoIso(10),
      lastActiveAt: daysAgoIso(1),
    },
    'student-demo-3': {
      uid: 'student-demo-3',
      name: 'Farhana Akter',
      email: 'farhana.math.ju@gmail.com',
      role: 'student',
      batchIds: ['bbs-sa-jsa-2027', 'govt-grade13-general'],
      targetExamDate: '2027-02-25',
      createdAt: daysAgoIso(9),
      lastActiveAt: daysAgoIso(6), // Flagged as inactive (>3 days)
    },
  };

  // Pre-build realistic sample attempts for cohort analytics & written grading demo
  const m3Questions = SEED_EXAM_PAPERS['bbs-mock-3-mcq'].mcqQuestions || [];
  const m3Key = SEED_EXAM_ANSWER_KEYS['bbs-mock-3-mcq'].mcqAnswers || {};

  const buildSampleMcqAnswers = (wrongOrders: number[], skipOrders: number[]) => {
    const ans: Record<string, number> = {};
    for (const q of m3Questions) {
      if (skipOrders.includes(q.order)) continue;
      const correct = m3Key[q.questionId]?.correctIndex ?? 0;
      if (wrongOrders.includes(q.order)) {
        ans[q.questionId] = (correct + 1) % 4;
      } else {
        ans[q.questionId] = correct;
      }
    }
    return ans;
  };

  const s1McqAnswers = buildSampleMcqAnswers([2, 16, 23, 24, 39, 43, 47, 50, 56, 61], [35, 48]);
  const s1Graded = gradeMcqAttempt(m3Questions, m3Key, s1McqAnswers, 0.25);

  const s2McqAnswers = buildSampleMcqAnswers([2, 5, 16, 21, 24, 28, 39, 43, 47, 49, 50, 55, 61, 63], [13, 33, 44, 62]);
  const s2Graded = gradeMcqAttempt(m3Questions, m3Key, s2McqAnswers, 0.25);

  const s3McqAnswers = buildSampleMcqAnswers([2, 3, 5, 16, 20, 23, 24, 28, 35, 39, 41, 43, 47, 50, 55, 56, 61, 63, 67], [14, 29, 48, 52, 69]);
  const s3Graded = gradeMcqAttempt(m3Questions, m3Key, s3McqAnswers, 0.25);

  const attempts: Record<string, Attempt> = {
    'bbs-mock-3-mcq_student-demo-1': {
      attemptId: 'bbs-mock-3-mcq_student-demo-1',
      uid: 'student-demo-1',
      studentName: 'Nusrat Jahan Mim',
      studentEmail: 'nusrat.stat.du@gmail.com',
      examId: 'bbs-mock-3-mcq',
      examTitle: SEED_EXAMS[0].title,
      format: 'mcq',
      status: 'submitted',
      startedAt: daysAgoIso(2),
      submittedAt: daysAgoIso(2),
      durationMin: 60,
      negativeMark: 0.25,
      totalMarks: 70,
      answers: s1McqAnswers,
      score: s1Graded.score,
      maxScore: s1Graded.maxScore,
      correctCount: s1Graded.correctCount,
      wrongCount: s1Graded.wrongCount,
      skippedCount: s1Graded.skippedCount,
      subjectScores: s1Graded.subjectScores,
      updatedAt: daysAgoIso(2),
    },
    'bbs-mock-3-mcq_student-demo-2': {
      attemptId: 'bbs-mock-3-mcq_student-demo-2',
      uid: 'student-demo-2',
      studentName: 'Tanvir Ahmed',
      studentEmail: 'tanvir.econ.ru@gmail.com',
      examId: 'bbs-mock-3-mcq',
      examTitle: SEED_EXAMS[0].title,
      format: 'mcq',
      status: 'submitted',
      startedAt: daysAgoIso(1),
      submittedAt: daysAgoIso(1),
      durationMin: 60,
      negativeMark: 0.25,
      totalMarks: 70,
      answers: s2McqAnswers,
      score: s2Graded.score,
      maxScore: s2Graded.maxScore,
      correctCount: s2Graded.correctCount,
      wrongCount: s2Graded.wrongCount,
      skippedCount: s2Graded.skippedCount,
      subjectScores: s2Graded.subjectScores,
      updatedAt: daysAgoIso(1),
    },
    'bbs-mock-3-mcq_student-demo-3': {
      attemptId: 'bbs-mock-3-mcq_student-demo-3',
      uid: 'student-demo-3',
      studentName: 'Farhana Akter',
      studentEmail: 'farhana.math.ju@gmail.com',
      examId: 'bbs-mock-3-mcq',
      examTitle: SEED_EXAMS[0].title,
      format: 'mcq',
      status: 'submitted',
      startedAt: daysAgoIso(6),
      submittedAt: daysAgoIso(6),
      durationMin: 60,
      negativeMark: 0.25,
      totalMarks: 70,
      answers: s3McqAnswers,
      score: s3Graded.score,
      maxScore: s3Graded.maxScore,
      correctCount: s3Graded.correctCount,
      wrongCount: s3Graded.wrongCount,
      skippedCount: s3Graded.skippedCount,
      subjectScores: s3Graded.subjectScores,
      updatedAt: daysAgoIso(6),
    },
    // Pending written script waiting for Admin Grading!
    'bbs-mock-1-written_student-demo-1': {
      attemptId: 'bbs-mock-1-written_student-demo-1',
      uid: 'student-demo-1',
      studentName: 'Nusrat Jahan Mim',
      studentEmail: 'nusrat.stat.du@gmail.com',
      examId: 'bbs-mock-1-written',
      examTitle: SEED_EXAMS[1].title,
      format: 'written',
      status: 'submitted',
      startedAt: daysAgoIso(1),
      submittedAt: daysAgoIso(1),
      durationMin: 90,
      negativeMark: 0,
      totalMarks: 80,
      answers: {},
      writtenResponses: {
        'm1-q1': '(ক) নিঃ + আময়  (খ) গৈ + অক  (গ) ততঃ + অধিক  (ঘ) ষষ্ + থ',
        'm1-q2': '(ক) হাট ও বাজার = দ্বন্দ্ব (খ) সিংহ চিহ্নিত আসন = মধ্যপদলোপী কর্মধারয় (গ) ভিক্ষার অভাব = অব্যয়ীভাব (ঘ) তিন ফলের সমাহার = দ্বিগু',
        'm1-q15': 'অর্ধেক কাজ = ৪০×১৮ = ৭২০ শ্রম-দিন। বাকি সময় = ৩০-১৮ = ১২ দিন। মোট শ্রমিক = ৭২০/১২ = ৬০ জন। অতিরিক্ত = ৬০-৪০ = ২০ জন।',
        'm1-q18': '(ক) (x+1/x)^2 - 2 = 16 - 2 = 14। (খ) (x+1/x)^3 - 3(x+1/x) = 64 - 12 = 52।',
        'm1-q19': 'f(1) = 1 - 6 + 11 - 6 = 0 => (x-1)(x^2-5x+6) = (x-1)(x-2)(x-3)',
        'm1-gk-1': '20. ২৭ ফেব্রুয়ারি ২০১৩ | 21. পরিকল্পনা মন্ত্রণালয়ের SID | 22. $3,020 | 23. ১.১৭ কোটি | 24. ১৮.৭%, বরিশাল',
      },
      writtenAttachments: [],
      score: 0,
      maxScore: 80,
      subjectScores: {},
      selfScores: { 'm1-q1': 2, 'm1-q2': 4, 'm1-q15': 4, 'm1-q18': 4, 'm1-q19': 4, 'm1-gk-1': 5 },
      updatedAt: daysAgoIso(1),
    },
    // Already graded written attempt for Tanvir
    'bbs-mock-1-written_student-demo-2': {
      attemptId: 'bbs-mock-1-written_student-demo-2',
      uid: 'student-demo-2',
      studentName: 'Tanvir Ahmed',
      studentEmail: 'tanvir.econ.ru@gmail.com',
      examId: 'bbs-mock-1-written',
      examTitle: SEED_EXAMS[1].title,
      format: 'written',
      status: 'graded',
      startedAt: daysAgoIso(3),
      submittedAt: daysAgoIso(3),
      durationMin: 90,
      negativeMark: 0,
      totalMarks: 80,
      answers: {},
      writtenResponses: {
        'm1-q1': '(ক) নিঃ + আময় (খ) গৈ + অক (গ) ততঃ + অধিক (ঘ) ষষ্ + থ',
        'm1-q15': 'অতিরিক্ত শ্রমিক = ২০ জন।',
      },
      score: 66.5,
      maxScore: 80,
      subjectScores: {
        Bangla: { subject: 'Bangla', correct: 0, wrong: 0, skipped: 0, total: 6, rawScore: 17, netScore: 17, maxMarks: 20, accuracyPct: 85 },
        English: { subject: 'English', correct: 0, wrong: 0, skipped: 0, total: 8, rawScore: 15.5, netScore: 15.5, maxMarks: 20, accuracyPct: 78 },
        Mathematics: { subject: 'Mathematics', correct: 0, wrong: 0, skipped: 0, total: 5, rawScore: 19, netScore: 19, maxMarks: 20, accuracyPct: 95 },
        'GK & BBS': { subject: 'GK & BBS', correct: 0, wrong: 0, skipped: 0, total: 4, rawScore: 15, netScore: 15, maxMarks: 20, accuracyPct: 75 },
      },
      adminSectionScores: { Bangla: 17, English: 15.5, Mathematics: 19, 'GK & BBS': 15 },
      adminFeedback: 'Strong quantitative clarity (19/20). Tighten English preposition accuracy & BBS 2026 Nobel recall to push above 70/80.',
      gradedBy: 'mehedi.oarcreative@gmail.com',
      gradedAt: daysAgoIso(2),
      updatedAt: daysAgoIso(2),
    },
  };

  let s1Progress: UserProgress = {
    uid: 'student-demo-1',
    completedTaskIds: ['task-d1-math', 'task-d1-bangla', 'task-d1-english', 'task-d1-gk', 'task-d2-math', 'task-d2-bangla'],
    mistakeQuestionIds: [],
    mistakes: {},
    completedDiagnosticTaskIds: ['diag-chk-1', 'diag-chk-2'],
    streakDays: 4,
    lastStudyDate: new Date().toISOString().slice(0, 10),
    updatedAt: new Date().toISOString(),
  };
  s1Progress = appendWrongQuestionsToVault(
    s1Progress,
    'bbs-mock-3-mcq',
    SEED_EXAMS[0].title,
    m3Questions,
    m3Key,
    s1Graded.wrongQuestionIds,
    daysAgoIso(2),
  );

  return {
    users,
    batches: Object.fromEntries(DEFAULT_BATCHES.map((b) => [b.batchId, b])),
    exams: Object.fromEntries(SEED_EXAMS.map((e) => [e.examId, e])),
    papers: { ...SEED_EXAM_PAPERS },
    answerKeys: { ...SEED_EXAM_ANSWER_KEYS },
    attempts,
    studyPlans: { [BBS_25_DAY_STUDY_PLAN.planId]: BBS_25_DAY_STUDY_PLAN },
    progress: {
      'student-demo-1': s1Progress,
      'student-demo-2': {
        uid: 'student-demo-2',
        completedTaskIds: ['task-d1-math', 'task-d1-bangla', 'task-d1-english'],
        mistakeQuestionIds: [],
        mistakes: {},
        completedDiagnosticTaskIds: ['diag-chk-1'],
        streakDays: 3,
        lastStudyDate: daysAgoIso(1).slice(0, 10),
        updatedAt: daysAgoIso(1),
      },
    },
    diagnostics: Object.fromEntries(INITIAL_DIAGNOSTIC_GUIDES.map((d) => [d.diagId, d])),
  };
}

function readLocalDb(): LocalDatabase {
  try {
    const raw = localStorage.getItem(LOCAL_STORE_KEY);
    if (!raw) {
      const initial = createInitialLocalDb();
      localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw) as LocalDatabase;
  } catch {
    const fallback = createInitialLocalDb();
    try {
      localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(fallback));
    } catch {
      // ignore storage quota errors
    }
    return fallback;
  }
}

function writeLocalDb(data: LocalDatabase): void {
  try {
    localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn('Local storage write failed:', err);
  }
}

export function resetLocalDemoDb(): void {
  const initial = createInitialLocalDb();
  writeLocalDb(initial);
}

// ============================================================================
// AUTO-SAVE DRAFT HELPERS (Survives browser refresh & sudden internet drops!)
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
    // ignore quota error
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
// UNIFIED PORTAL DATA SERVICE (Cloud Firestore + Seamless Local Fallback)
// ============================================================================

export async function checkFirestoreAvailability(): Promise<{ ok: boolean; error?: string }> {
  try {
    await getDocs(query(collection(db, 'batches')));
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: msg };
  }
}

export async function fetchPortalSnapshot(
  mode: StorageBackendMode,
  user: UserProfile,
): Promise<{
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

  if (mode === 'local') {
    const store = readLocalDb();
    if (!store.users[user.uid]) {
      store.users[user.uid] = user;
      writeLocalDb(store);
    }
    const batches = Object.values(store.batches);
    const exams = Object.values(store.exams).filter((e) => user.role === 'admin' || e.status === 'published');
    const studyPlans = Object.values(store.studyPlans);
    const attempts = Object.values(store.attempts).filter((a) => user.role === 'admin' || a.uid === user.uid);
    const allUsers = user.role === 'admin' ? Object.values(store.users) : [store.users[user.uid] || user];
    const myProgress = store.progress[user.uid] || defaultMyProgress;
    const allProgress = user.role === 'admin' ? store.progress : { [user.uid]: myProgress };
    const diagnostics = Object.values(store.diagnostics).filter(
      (d) =>
        user.role === 'admin' ||
        (d.status === 'published' &&
          (d.targetUid === user.uid ||
            (d.targetUid === null && (!d.batchId || user.batchIds.includes(d.batchId))))),
    );
    return { batches, exams, studyPlans, attempts, allUsers, allProgress, myProgress, diagnostics };
  }

  // Cloud Firestore mode
  const [batchSnap, examSnap, planSnap, progressSnap, diagSnap] = await Promise.all([
    getDocs(collection(db, 'batches')),
    user.role === 'admin'
      ? getDocs(collection(db, 'exams'))
      : getDocs(query(collection(db, 'exams'), where('status', '==', 'published'))),
    getDocs(collection(db, 'study_plans')),
    getDoc(doc(db, 'user_progress', user.uid)),
    user.role === 'admin'
      ? getDocs(collection(db, 'diagnostics'))
      : getDocs(query(collection(db, 'diagnostics'), where('status', '==', 'published'))),
  ]);

  const attemptsSnap =
    user.role === 'admin'
      ? await getDocs(collection(db, 'attempts'))
      : await getDocs(query(collection(db, 'attempts'), where('uid', '==', user.uid)));

  let allUsers: UserProfile[] = [user];
  let allProgress: Record<string, UserProgress> = {};

  if (user.role === 'admin') {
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
        batchIds: Array.isArray(data.batchIds) ? data.batchIds : ['bbs-sa-jsa-2027'],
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

  const diagnostics: DiagnosticGuide[] = diagSnap.docs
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
        user.role === 'admin' ||
        d.targetUid === user.uid ||
        (d.targetUid === null && (!d.batchId || user.batchIds.includes(d.batchId))),
    );

  return { batches, exams, studyPlans, attempts, allUsers, allProgress, myProgress, diagnostics };
}

/** Public question paper fetch — NEVER contains correctIndex or modelAnswer */
export async function fetchPublicExamPaper(
  mode: StorageBackendMode,
  examId: string,
): Promise<ExamPaperPublic | null> {
  if (mode === 'local') {
    const store = readLocalDb();
    return store.papers[examId] || SEED_EXAM_PAPERS[examId] || null;
  }

  const snap = await getDoc(doc(db, 'exams', examId, 'paper', 'questions'));
  if (!snap.exists()) {
    return SEED_EXAM_PAPERS[examId] || null;
  }
  const data = snap.data();
  return {
    examId,
    format: data.format === 'written' ? 'written' : 'mcq',
    mcqQuestions: data.mcqQuestions,
    writtenQuestions: data.writtenQuestions,
    updatedAt: toIso(data.updatedAt),
  };
}

/** Secret answer key / written rubric fetch — ONLY permitted after submission or by Admin! */
export async function fetchExamAnswerKey(
  mode: StorageBackendMode,
  examId: string,
): Promise<ExamAnswerKeyDoc | null> {
  if (mode === 'local') {
    const store = readLocalDb();
    return store.answerKeys[examId] || SEED_EXAM_ANSWER_KEYS[examId] || null;
  }

  const snap = await getDoc(doc(db, 'exams', examId, 'paper', 'answerKey'));
  if (!snap.exists()) {
    return SEED_EXAM_ANSWER_KEYS[examId] || null;
  }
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
export async function startOrResumeAttempt(
  mode: StorageBackendMode,
  exam: Exam,
  user: UserProfile,
): Promise<Attempt> {
  const attemptId = `${exam.examId}_${user.uid}`;
  const nowIso = new Date().toISOString();

  if (mode === 'local') {
    const store = readLocalDb();
    const existing = store.attempts[attemptId];
    if (existing) return existing;

    const fresh: Attempt = {
      attemptId,
      uid: user.uid,
      studentName: user.name,
      studentEmail: user.email,
      examId: exam.examId,
      examTitle: exam.title,
      format: exam.format,
      status: 'in_progress',
      startedAt: nowIso,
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
      updatedAt: nowIso,
    };
    store.attempts[attemptId] = fresh;
    writeLocalDb(store);
    return fresh;
  }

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

  // Write server-recorded `startedAt: serverTimestamp()`
  await setDoc(refDoc, {
    attemptId,
    uid: user.uid,
    studentName: user.name,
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

  // Read back authoritative serverTimestamp
  const createdSnap = await getDoc(refDoc);
  const createdData = createdSnap.data();
  return {
    attemptId,
    uid: user.uid,
    studentName: user.name,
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

/** Periodic background sync of in-progress exam answers */
export async function syncAttemptDraft(
  mode: StorageBackendMode,
  attemptId: string,
  patch: Partial<Pick<Attempt, 'answers' | 'markedForReview' | 'writtenResponses' | 'writtenAttachments'>>,
): Promise<void> {
  const nowIso = new Date().toISOString();
  if (mode === 'local') {
    const store = readLocalDb();
    if (store.attempts[attemptId] && store.attempts[attemptId].status === 'in_progress') {
      store.attempts[attemptId] = {
        ...store.attempts[attemptId],
        ...patch,
        updatedAt: nowIso,
      };
      writeLocalDb(store);
    }
    return;
  }

  await updateDoc(doc(db, 'attempts', attemptId), {
    ...patch,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Finalizes an MCQ attempt:
 * 1. Marks attempt as `submitted` with server `submittedAt` (unlocking answerKey in Firestore rules)
 * 2. Grades via backend `/api/grade-attempt` (never grading with client-side key before submit!)
 * 3. Saves score + subject breakdown & appends wrong questionIds to the student's Mistake Vault
 */
export async function submitAndGradeMcqAttempt(
  mode: StorageBackendMode,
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

  // Step 1: Lock attempt as submitted FIRST (so Firestore rules unlock answerKey)
  if (mode === 'cloud') {
    await updateDoc(doc(db, 'attempts', attempt.attemptId), {
      answers,
      markedForReview,
      status: 'submitted',
      submittedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // Step 2: Fetch unlocked answerKey (or grade directly via backend API for seeded exams)
  let answerKeyDoc: ExamAnswerKeyDoc | null = null;
  try {
    answerKeyDoc = await fetchExamAnswerKey(mode, attempt.examId);
  } catch {
    answerKeyDoc = null;
  }

  // Call backend `/api/grade-attempt` endpoint for authoritative grading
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
  } catch {
    // Offline fallback after submission
  }

  if (!graded && answerKeyDoc?.mcqAnswers) {
    graded = gradeMcqAttempt(questions, answerKeyDoc.mcqAnswers, answers, attempt.negativeMark);
  }

  const finalScore = graded?.score ?? 0;
  const finalMax = graded?.maxScore ?? attempt.totalMarks;
  const finalSubjectScores = graded?.subjectScores ?? {};
  const wrongIds: string[] = graded?.wrongQuestionIds ?? [];

  const finalizedAttempt: Attempt = {
    ...attempt,
    answers,
    markedForReview,
    status: 'submitted',
    submittedAt: nowIso,
    score: finalScore,
    maxScore: finalMax,
    correctCount: graded?.correctCount ?? 0,
    wrongCount: graded?.wrongCount ?? 0,
    skippedCount: graded?.skippedCount ?? 0,
    subjectScores: finalSubjectScores,
    updatedAt: nowIso,
  };

  // Persist graded metrics
  if (mode === 'local') {
    const store = readLocalDb();
    store.attempts[attempt.attemptId] = finalizedAttempt;
    writeLocalDb(store);
  } else {
    await updateDoc(doc(db, 'attempts', attempt.attemptId), {
      score: finalizedAttempt.score,
      maxScore: finalizedAttempt.maxScore,
      correctCount: finalizedAttempt.correctCount,
      wrongCount: finalizedAttempt.wrongCount,
      skippedCount: finalizedAttempt.skippedCount,
      subjectScores: finalizedAttempt.subjectScores,
      updatedAt: serverTimestamp(),
    });
  }

  // Step 3: Automatically append wrong MCQs to the student's Mistake Vault
  const updatedProgress = appendWrongQuestionsToVault(
    currentProgress,
    attempt.examId,
    attempt.examTitle,
    questions,
    answerKeyDoc?.mcqAnswers,
    wrongIds,
    nowIso,
  );
  await saveUserProgress(mode, updatedProgress);

  clearExamDraftLocal(attempt.examId, attempt.uid);

  return {
    attempt: finalizedAttempt,
    answerKey: answerKeyDoc || { examId: attempt.examId, format: 'mcq', mcqAnswers: {}, updatedAt: nowIso },
    updatedProgress,
  };
}

/** Submits a Written exam script (typed answers + uploaded photo/PDF scripts) */
export async function submitWrittenAttempt(
  mode: StorageBackendMode,
  attempt: Attempt,
  writtenResponses: Record<string, string>,
  writtenAttachments: WrittenAttachment[],
): Promise<{ attempt: Attempt; rubricKey: ExamAnswerKeyDoc | null }> {
  const nowIso = new Date().toISOString();
  const updated: Attempt = {
    ...attempt,
    writtenResponses,
    writtenAttachments,
    status: 'submitted',
    submittedAt: nowIso,
    updatedAt: nowIso,
  };

  if (mode === 'local') {
    const store = readLocalDb();
    store.attempts[attempt.attemptId] = updated;
    writeLocalDb(store);
  } else {
    await updateDoc(doc(db, 'attempts', attempt.attemptId), {
      writtenResponses,
      writtenAttachments,
      status: 'submitted',
      submittedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  clearExamDraftLocal(attempt.examId, attempt.uid);
  const rubricKey = await fetchExamAnswerKey(mode, attempt.examId);
  return { attempt: updated, rubricKey };
}

/** Student self-grading against official rubric after written submission */
export async function saveWrittenSelfScores(
  mode: StorageBackendMode,
  attempt: Attempt,
  selfScores: Record<string, number>,
): Promise<Attempt> {
  const nowIso = new Date().toISOString();
  const updated: Attempt = {
    ...attempt,
    selfScores,
    updatedAt: nowIso,
  };

  if (mode === 'local') {
    const store = readLocalDb();
    store.attempts[attempt.attemptId] = updated;
    writeLocalDb(store);
    return updated;
  }

  await updateDoc(doc(db, 'attempts', attempt.attemptId), {
    selfScores,
    updatedAt: serverTimestamp(),
  });
  return updated;
}

/** Admin examiner grading of a submitted written script */
export async function gradeWrittenAttemptByAdmin(
  mode: StorageBackendMode,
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

  const gradedAttempt: Attempt = {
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

  if (mode === 'local') {
    const store = readLocalDb();
    store.attempts[attempt.attemptId] = gradedAttempt;
    writeLocalDb(store);
    return gradedAttempt;
  }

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
  return gradedAttempt;
}

/** Uploads a student written answer script photo/PDF to Firebase Storage with local DataURL fallback */
export async function uploadWrittenScriptFile(
  mode: StorageBackendMode,
  examId: string,
  uid: string,
  file: File,
): Promise<WrittenAttachment> {
  const nowIso = new Date().toISOString();
  const id = `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const toDataUrl = (f: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(f);
    });

  if (mode === 'cloud') {
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const storageRef = ref(storage, `written_scripts/${examId}/${uid}/${Date.now()}_${safeName}`);
      await uploadBytes(storageRef, file);
      const url = await getDownloadURL(storageRef);
      return { id, name: file.name, type: file.type, url, sizeBytes: file.size, uploadedAt: nowIso };
    } catch (err) {
      console.warn('Storage upload unavailable, falling back to compressed inline preview:', err);
    }
  }

  if (file.size > 1_500_000) {
    throw new Error('File exceeds 1.5 MB inline limit. Please compress the image/PDF or enable Firebase Storage.');
  }
  const dataUrl = await toDataUrl(file);
  return { id, name: file.name, type: file.type, url: dataUrl, sizeBytes: file.size, uploadedAt: nowIso };
}

/** Persists UserProgress (Study Roadmap tasks, Streak, Mistake Vault, Diagnostic Checklist) */
export async function saveUserProgress(mode: StorageBackendMode, progress: UserProgress): Promise<void> {
  const nowIso = new Date().toISOString();
  const normalized: UserProgress = { ...progress, updatedAt: nowIso };

  if (mode === 'local') {
    const store = readLocalDb();
    store.progress[progress.uid] = normalized;
    writeLocalDb(store);
    return;
  }

  await setDoc(
    doc(db, 'user_progress', progress.uid),
    {
      ...normalized,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

export async function toggleStudyTask(
  mode: StorageBackendMode,
  progress: UserProgress,
  taskId: string,
): Promise<UserProgress> {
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
  await saveUserProgress(mode, next);
  return next;
}

export async function toggleDiagnosticTask(
  mode: StorageBackendMode,
  progress: UserProgress,
  itemId: string,
): Promise<UserProgress> {
  const exists = progress.completedDiagnosticTaskIds.includes(itemId);
  const next: UserProgress = {
    ...progress,
    completedDiagnosticTaskIds: exists
      ? progress.completedDiagnosticTaskIds.filter((id) => id !== itemId)
      : [...progress.completedDiagnosticTaskIds, itemId],
    updatedAt: new Date().toISOString(),
  };
  await saveUserProgress(mode, next);
  return next;
}

export async function submitMistakePracticeAnswer(
  mode: StorageBackendMode,
  progress: UserProgress,
  questionId: string,
  isCorrect: boolean,
): Promise<{ nextProgress: UserProgress; clearedNow: boolean; consecutiveCorrect: number }> {
  const result = recordMistakePracticeOutcome(progress, questionId, isCorrect);
  await saveUserProgress(mode, result.nextProgress);
  return result;
}

// ============================================================================
// ADMIN CRUD OPERATIONS (Exams, Batches, Students, Attempts Reset, Diagnostics)
// ============================================================================

export async function saveExamWithPaperAndKey(
  mode: StorageBackendMode,
  exam: Exam,
  paper: ExamPaperPublic,
  answerKey: ExamAnswerKeyDoc,
): Promise<void> {
  const nowIso = new Date().toISOString();
  const nextExam: Exam = { ...exam, updatedAt: nowIso };
  const nextPaper: ExamPaperPublic = { ...paper, updatedAt: nowIso };
  const nextKey: ExamAnswerKeyDoc = { ...answerKey, updatedAt: nowIso };

  if (mode === 'local') {
    const store = readLocalDb();
    store.exams[exam.examId] = nextExam;
    store.papers[exam.examId] = nextPaper;
    store.answerKeys[exam.examId] = nextKey;
    writeLocalDb(store);
    return;
  }

  await setDoc(doc(db, 'exams', exam.examId), {
    ...nextExam,
    createdAt: exam.createdAt ? exam.createdAt : serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await setDoc(doc(db, 'exams', exam.examId, 'paper', 'questions'), {
    ...nextPaper,
    updatedAt: serverTimestamp(),
  });
  await setDoc(doc(db, 'exams', exam.examId, 'paper', 'answerKey'), {
    ...nextKey,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteExamByAdmin(mode: StorageBackendMode, examId: string): Promise<void> {
  if (mode === 'local') {
    const store = readLocalDb();
    delete store.exams[examId];
    delete store.papers[examId];
    delete store.answerKeys[examId];
    writeLocalDb(store);
    return;
  }
  await Promise.allSettled([
    deleteDoc(doc(db, 'exams', examId, 'paper', 'questions')),
    deleteDoc(doc(db, 'exams', examId, 'paper', 'answerKey')),
    deleteDoc(doc(db, 'exams', examId)),
  ]);
}

export async function saveBatchByAdmin(mode: StorageBackendMode, batch: Batch): Promise<void> {
  if (mode === 'local') {
    const store = readLocalDb();
    store.batches[batch.batchId] = batch;
    writeLocalDb(store);
    return;
  }
  await setDoc(doc(db, 'batches', batch.batchId), {
    ...batch,
    createdAt: serverTimestamp(),
  });
}

export async function updateStudentBatchesByAdmin(
  mode: StorageBackendMode,
  uid: string,
  batchIds: string[],
): Promise<void> {
  if (mode === 'local') {
    const store = readLocalDb();
    if (store.users[uid]) {
      store.users[uid] = { ...store.users[uid], batchIds };
      writeLocalDb(store);
    }
    return;
  }
  await updateDoc(doc(db, 'users', uid), {
    batchIds,
    updatedAt: serverTimestamp(),
  });
}

export async function resetAttemptByAdmin(mode: StorageBackendMode, attemptId: string): Promise<void> {
  if (mode === 'local') {
    const store = readLocalDb();
    delete store.attempts[attemptId];
    writeLocalDb(store);
    return;
  }
  await deleteDoc(doc(db, 'attempts', attemptId));
}

export async function saveDiagnosticGuideByAdmin(
  mode: StorageBackendMode,
  guide: DiagnosticGuide,
): Promise<void> {
  const nowIso = new Date().toISOString();
  const next: DiagnosticGuide = { ...guide, updatedAt: nowIso };
  if (mode === 'local') {
    const store = readLocalDb();
    store.diagnostics[guide.diagId] = next;
    writeLocalDb(store);
    return;
  }
  await setDoc(doc(db, 'diagnostics', guide.diagId), {
    ...next,
    createdAt: guide.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function deleteDiagnosticGuideByAdmin(mode: StorageBackendMode, diagId: string): Promise<void> {
  if (mode === 'local') {
    const store = readLocalDb();
    delete store.diagnostics[diagId];
    writeLocalDb(store);
    return;
  }
  await deleteDoc(doc(db, 'diagnostics', diagId));
}

/** 1-Click Seed of Official BBS 2026–2027 Pack (Batches, 25-Day Study Plan, 3 Full Mocks, Diagnostic Guide) */
export async function seedOfficialBbsPack(mode: StorageBackendMode, adminUid: string): Promise<void> {
  for (const batch of DEFAULT_BATCHES) {
    await saveBatchByAdmin(mode, batch);
  }

  if (mode === 'local') {
    const store = readLocalDb();
    store.studyPlans[BBS_25_DAY_STUDY_PLAN.planId] = BBS_25_DAY_STUDY_PLAN;
    writeLocalDb(store);
  } else {
    await setDoc(doc(db, 'study_plans', BBS_25_DAY_STUDY_PLAN.planId), {
      ...BBS_25_DAY_STUDY_PLAN,
      updatedAt: serverTimestamp(),
    });
  }

  for (const exam of SEED_EXAMS) {
    const paper = SEED_EXAM_PAPERS[exam.examId];
    const key = SEED_EXAM_ANSWER_KEYS[exam.examId];
    if (paper && key) {
      await saveExamWithPaperAndKey(mode, { ...exam, createdBy: adminUid }, paper, key);
    }
  }

  for (const guide of INITIAL_DIAGNOSTIC_GUIDES) {
    await saveDiagnosticGuideByAdmin(mode, { ...guide, createdBy: adminUid });
  }
}

/** Computes "Most Missed Questions" across all MCQ attempts for Admin Cohort Analytics */
export async function computeMostMissedQuestions(
  mode: StorageBackendMode,
  attempts: Attempt[],
  exams: Exam[],
): Promise<MostMissedQuestionStat[]> {
  const mcqAttempts = attempts.filter((a) => a.format === 'mcq' && (a.status === 'submitted' || a.status === 'graded'));
  const examIds = Array.from(new Set(mcqAttempts.map((a) => a.examId)));

  const statsMap = new Map<string, MostMissedQuestionStat>();

  for (const examId of examIds) {
    const paper = await fetchPublicExamPaper(mode, examId);
    const key = await fetchExamAnswerKey(mode, examId);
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
