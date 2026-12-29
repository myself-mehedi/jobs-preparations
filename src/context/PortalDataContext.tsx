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
  resetLocalDemoDb,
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
  onResetDemoWorkspace: () => Promise<void>;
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
  const { user, backendMode } = useAuth();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [studyPlans, setStudyPlans] = useState<StudyPlan[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allProgress, setAllProgress] = useState<Record<string, UserProgress>>({});
  const [myProgress, setMyProgress] = useState<UserProgress>(EMPTY_PROGRESS);
  const [diagnostics, setDiagnostics] = useState<DiagnosticGuide[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const refreshData = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    try {
      const snap = await fetchPortalSnapshot(backendMode, user);
      setBatches(snap.batches);
      setExams(snap.exams);
      setStudyPlans(snap.studyPlans);
      setAttempts(snap.attempts);
      setAllUsers(snap.allUsers);
      setAllProgress(snap.allProgress);
      setMyProgress(snap.myProgress);
      setDiagnostics(snap.diagnostics);
    } catch (err) {
      console.error('Failed to load portal snapshot:', err);
    } finally {
      setLoadingData(false);
    }
  }, [user, backendMode]);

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
    }
  }, [user, backendMode, refreshData]);

  const onToggleStudyTask = useCallback(
    async (taskId: string) => {
      if (!user) return;
      const next = await toggleStudyTask(backendMode, myProgress, taskId);
      setMyProgress(next);
      setAllProgress((prev) => ({ ...prev, [user.uid]: next }));
    },
    [backendMode, myProgress, user],
  );

  const onToggleDiagnosticTask = useCallback(
    async (itemId: string) => {
      if (!user) return;
      const next = await toggleDiagnosticTask(backendMode, myProgress, itemId);
      setMyProgress(next);
      setAllProgress((prev) => ({ ...prev, [user.uid]: next }));
    },
    [backendMode, myProgress, user],
  );

  const onRecordMistakePractice = useCallback(
    async (questionId: string, isCorrect: boolean) => {
      if (!user) return { clearedNow: false, consecutiveCorrect: 0 };
      const res = await submitMistakePracticeAnswer(backendMode, myProgress, questionId, isCorrect);
      setMyProgress(res.nextProgress);
      setAllProgress((prev) => ({ ...prev, [user.uid]: res.nextProgress }));
      return { clearedNow: res.clearedNow, consecutiveCorrect: res.consecutiveCorrect };
    },
    [backendMode, myProgress, user],
  );

  const onSaveExam = useCallback(
    async (exam: Exam, paper: ExamPaperPublic, key: ExamAnswerKeyDoc) => {
      await saveExamWithPaperAndKey(backendMode, exam, paper, key);
      await refreshData();
    },
    [backendMode, refreshData],
  );

  const onDeleteExam = useCallback(
    async (examId: string) => {
      await deleteExamByAdmin(backendMode, examId);
      await refreshData();
    },
    [backendMode, refreshData],
  );

  const onSaveBatch = useCallback(
    async (batch: Batch) => {
      await saveBatchByAdmin(backendMode, batch);
      await refreshData();
    },
    [backendMode, refreshData],
  );

  const onUpdateStudentBatches = useCallback(
    async (uid: string, batchIds: string[]) => {
      await updateStudentBatchesByAdmin(backendMode, uid, batchIds);
      await refreshData();
    },
    [backendMode, refreshData],
  );

  const onResetAttempt = useCallback(
    async (attemptId: string) => {
      await resetAttemptByAdmin(backendMode, attemptId);
      await refreshData();
    },
    [backendMode, refreshData],
  );

  const onGradeWrittenAttempt = useCallback(
    async (attempt: Attempt, sectionScores: Partial<Record<ExamSubject, number>>, feedback: string) => {
      if (!user) return;
      await gradeWrittenAttemptByAdmin(backendMode, attempt, sectionScores, feedback, user.email);
      await refreshData();
    },
    [backendMode, refreshData, user],
  );

  const onSaveDiagnostic = useCallback(
    async (guide: DiagnosticGuide) => {
      await saveDiagnosticGuideByAdmin(backendMode, guide);
      await refreshData();
    },
    [backendMode, refreshData],
  );

  const onDeleteDiagnostic = useCallback(
    async (diagId: string) => {
      await deleteDiagnosticGuideByAdmin(backendMode, diagId);
      await refreshData();
    },
    [backendMode, refreshData],
  );

  const onSeedBbsPack = useCallback(async () => {
    if (!user) return;
    await seedOfficialBbsPack(backendMode, user.uid);
    await refreshData();
  }, [backendMode, refreshData, user]);

  const onResetDemoWorkspace = useCallback(async () => {
    resetLocalDemoDb();
    await refreshData();
  }, [refreshData]);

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
        onResetDemoWorkspace,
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
