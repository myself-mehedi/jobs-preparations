import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  Attempt,
  Batch,
  DiagnosticGuide,
  Exam,
  ExamAnswerKeyDoc,
  ExamPaperPublic,
  ExamSubject,
  StudyPlan,
  UserProfile,
  UserProgress,
} from '../types/portal';
import { useAuth } from './AuthContext';
import {
  deleteDiagnosticGuideByAdmin,
  deleteExamByAdmin,
  fetchPortalSnapshot,
  gradeWrittenAttemptByAdmin,
  resetAttemptByAdmin,
  saveBatchByAdmin,
  saveDiagnosticGuideByAdmin,
  saveExamWithPaperAndKey,
  seedOfficialBbsPack,
  submitMistakePracticeAnswer,
  toggleDiagnosticTask,
  toggleStudyTask,
  updateStudentBatchesByAdmin,
} from '../lib/portalService';

interface PortalDataContextValue {
  batches: Batch[];
  exams: Exam[];
  studyPlans: StudyPlan[];
  attempts: Attempt[];
  allUsers: UserProfile[];
  allProgress: Record<string, UserProgress>;
  myProgress: UserProgress;
  diagnostics: DiagnosticGuide[];
  loadingData: boolean;
  dataError: string | null;
  refreshData: () => Promise<void>;
  onToggleStudyTask: (taskId: string) => Promise<void>;
  onToggleDiagnosticTask: (itemId: string) => Promise<void>;
  onRecordMistakePractice: (questionId: string, isCorrect: boolean) => Promise<{ clearedNow: boolean; consecutiveCorrect: number }>;
  onSaveExam: (exam: Exam, paper: ExamPaperPublic, key: ExamAnswerKeyDoc) => Promise<void>;
  onDeleteExam: (examId: string) => Promise<void>;
  onSaveBatch: (batch: Batch) => Promise<void>;
  onUpdateStudentBatches: (uid: string, batchIds: string[]) => Promise<void>;
  onResetAttempt: (attemptId: string) => Promise<void>;
  onGradeWrittenAttempt: (attempt: Attempt, sectionScores: Partial<Record<ExamSubject, number>>, feedback: string) => Promise<void>;
  onSaveDiagnostic: (guide: DiagnosticGuide) => Promise<void>;
  onDeleteDiagnostic: (diagId: string) => Promise<void>;
  onSeedBbsPack: () => Promise<void>;
}

const PortalDataContext = createContext<PortalDataContextValue | null>(null);

const EMPTY_PROGRESS: UserProgress = {
  uid: '',
  completedTaskIds: [],
  mistakeQuestionIds: [],
  mistakes: {},
  completedDiagnosticTaskIds: [],
  streakDays: 0,
  lastStudyDate: '',
  updatedAt: '',
};

export const PortalDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [studyPlans, setStudyPlans] = useState<StudyPlan[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allProgress, setAllProgress] = useState<Record<string, UserProgress>>({});
  const [myProgress, setMyProgress] = useState<UserProgress>(EMPTY_PROGRESS);
  const [diagnostics, setDiagnostics] = useState<DiagnosticGuide[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const refreshData = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    setDataError(null);
    try {
      const snap = await fetchPortalSnapshot(user);
      setBatches(snap.batches);
      setExams(snap.exams);
      setStudyPlans(snap.studyPlans);
      setAttempts(snap.attempts);
      setAllUsers(snap.allUsers);
      setAllProgress(snap.allProgress);
      setMyProgress(snap.myProgress);
      setDiagnostics(snap.diagnostics);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Failed to load portal snapshot:', err);
      setDataError(msg);
    } finally {
      setLoadingData(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      refreshData();
    } else {
      setBatches([]);
      setExams([]);
      setStudyPlans([]);
      setAttempts([]);
      setAllUsers([]);
      setAllProgress({});
      setMyProgress(EMPTY_PROGRESS);
      setDiagnostics([]);
      setDataError(null);
    }
  }, [user, refreshData]);

  const onToggleStudyTask = useCallback(
    async (taskId: string) => {
      if (!user) return;
      const next = await toggleStudyTask(myProgress, taskId);
      setMyProgress(next);
      setAllProgress((prev) => ({ ...prev, [user.uid]: next }));
    },
    [myProgress, user],
  );

  const onToggleDiagnosticTask = useCallback(
    async (itemId: string) => {
      if (!user) return;
      const next = await toggleDiagnosticTask(myProgress, itemId);
      setMyProgress(next);
      setAllProgress((prev) => ({ ...prev, [user.uid]: next }));
    },
    [myProgress, user],
  );

  const onRecordMistakePractice = useCallback(
    async (questionId: string, isCorrect: boolean) => {
      if (!user) return { clearedNow: false, consecutiveCorrect: 0 };
      const res = await submitMistakePracticeAnswer(myProgress, questionId, isCorrect);
      setMyProgress(res.nextProgress);
      setAllProgress((prev) => ({ ...prev, [user.uid]: res.nextProgress }));
      return { clearedNow: res.clearedNow, consecutiveCorrect: res.consecutiveCorrect };
    },
    [myProgress, user],
  );

  const onSaveExam = useCallback(
    async (exam: Exam, paper: ExamPaperPublic, key: ExamAnswerKeyDoc) => {
      await saveExamWithPaperAndKey(exam, paper, key);
      await refreshData();
    },
    [refreshData],
  );

  const onDeleteExam = useCallback(
    async (examId: string) => {
      await deleteExamByAdmin(examId);
      await refreshData();
    },
    [refreshData],
  );

  const onSaveBatch = useCallback(
    async (batch: Batch) => {
      await saveBatchByAdmin(batch);
      await refreshData();
    },
    [refreshData],
  );

  const onUpdateStudentBatches = useCallback(
    async (uid: string, batchIds: string[]) => {
      await updateStudentBatchesByAdmin(uid, batchIds);
      await refreshData();
    },
    [refreshData],
  );

  const onResetAttempt = useCallback(
    async (attemptId: string) => {
      await resetAttemptByAdmin(attemptId);
      await refreshData();
    },
    [refreshData],
  );

  const onGradeWrittenAttempt = useCallback(
    async (attempt: Attempt, sectionScores: Partial<Record<ExamSubject, number>>, feedback: string) => {
      if (!user) return;
      await gradeWrittenAttemptByAdmin(attempt, sectionScores, feedback, user.email);
      await refreshData();
    },
    [refreshData, user],
  );

  const onSaveDiagnostic = useCallback(
    async (guide: DiagnosticGuide) => {
      await saveDiagnosticGuideByAdmin(guide);
      await refreshData();
    },
    [refreshData],
  );

  const onDeleteDiagnostic = useCallback(
    async (diagId: string) => {
      await deleteDiagnosticGuideByAdmin(diagId);
      await refreshData();
    },
    [refreshData],
  );

  const onSeedBbsPack = useCallback(async () => {
    if (!user) return;
    await seedOfficialBbsPack(user.uid);
    await refreshData();
  }, [refreshData, user]);

  return (
    <PortalDataContext.Provider
      value={{
        batches,
        exams,
        studyPlans,
        attempts,
        allUsers,
        allProgress,
        myProgress,
        diagnostics,
        loadingData,
        dataError,
        refreshData,
        onToggleStudyTask,
        onToggleDiagnosticTask,
        onRecordMistakePractice,
        onSaveExam,
        onDeleteExam,
        onSaveBatch,
        onUpdateStudentBatches,
        onResetAttempt,
        onGradeWrittenAttempt,
        onSaveDiagnostic,
        onDeleteDiagnostic,
        onSeedBbsPack,
      }}
    >
      {children}
    </PortalDataContext.Provider>
  );
};

export function usePortalData(): PortalDataContextValue {
  const ctx = useContext(PortalDataContext);
  if (!ctx) throw new Error('usePortalData must be used inside PortalDataProvider');
  return ctx;
}
