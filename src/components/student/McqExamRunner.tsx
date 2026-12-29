import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudCheck,
  Flag,
  LayoutGrid,
  Send,
  ShieldAlert,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePortalData } from '../../context/PortalDataContext';
import {
  fetchExamAnswerKey,
  fetchPublicExamPaper,
  loadExamDraftLocal,
  saveExamDraftLocal,
  startOrResumeAttempt,
  submitAndGradeMcqAttempt,
  syncAttemptDraft,
} from '../../lib/portalService';
import {
  Attempt,
  EXAM_SUBJECTS,
  Exam,
  ExamAnswerKeyDoc,
  ExamPaperPublic,
  ExamSubject,
} from '../../types/portal';
import {
  classifyMeritZone,
  computeRemainingSeconds,
  formatTimerClock,
} from '../../utils/examEngine';
import { RichMathText } from '../common/RichMathText';

interface McqExamRunnerProps {
  exam: Exam;
  onExit: () => void;
}

const OPTION_LABELS = ['A', 'B', 'C', 'D'] as const;

export const McqExamRunner: React.FC<McqExamRunnerProps> = ({ exam, onExit }) => {
  const { user } = useAuth();
  const { myProgress, refreshData } = usePortalData();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [paper, setPaper] = useState<ExamPaperPublic | null>(null);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [answerKey, setAnswerKey] = useState<ExamAnswerKeyDoc | null>(null);

  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [markedIds, setMarkedIds] = useState<string[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [subjectFilter, setSubjectFilter] = useState<'ALL' | ExamSubject>('ALL');
  const [remainingSec, setRemainingSec] = useState<number>(exam.durationMin * 60);
  const [lastSavedText, setLastSavedText] = useState<string>('Auto-save on');
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [addedToVaultCount, setAddedToVaultCount] = useState<number | null>(null);

  const autoSubmittedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      if (!user) return;
      setLoading(true);
      setError(null);
      try {
        const [pubPaper, att] = await Promise.all([
          fetchPublicExamPaper(exam.examId),
          startOrResumeAttempt(exam, user),
        ]);
        if (cancelled) return;
        if (!pubPaper?.mcqQuestions?.length) {
          setError('No MCQ questions found for this exam.');
          setLoading(false);
          return;
        }
        setPaper(pubPaper);
        setAttempt(att);

        if (att.status === 'in_progress') {
          const localDraft = loadExamDraftLocal(exam.examId, user.uid);
          setAnswers({ ...(att.answers || {}), ...(localDraft?.answers || {}) });
          setMarkedIds(localDraft?.markedForReview || att.markedForReview || []);
          setRemainingSec(computeRemainingSeconds(att.startedAt, att.durationMin));
        } else {
          setAnswers(att.answers || {});
          setMarkedIds(att.markedForReview || []);
          setRemainingSec(0);
          const key = await fetchExamAnswerKey(exam.examId);
          if (!cancelled) setAnswerKey(key);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [exam, user]);

  const handleFinalizeSubmit = useCallback(async () => {
    if (!attempt || !paper || submitting || attempt.status !== 'in_progress') return;
    setSubmitting(true);
    setConfirmSubmit(false);
    setMobilePaletteOpen(false);
    try {
      const res = await submitAndGradeMcqAttempt(
        attempt,
        paper,
        answers,
        markedIds,
        myProgress,
      );
      setAttempt(res.attempt);
      setAnswerKey(res.answerKey);
      setAddedToVaultCount(res.attempt.wrongCount || 0);
      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }, [attempt, paper, submitting, answers, markedIds, myProgress, refreshData]);

  useEffect(() => {
    if (!attempt || attempt.status !== 'in_progress') return;
    const tick = () => {
      const left = computeRemainingSeconds(attempt.startedAt, attempt.durationMin);
      setRemainingSec(left);
      if (left <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        handleFinalizeSubmit();
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [attempt, handleFinalizeSubmit]);

  useEffect(() => {
    if (!attempt || attempt.status !== 'in_progress') return;
    const interval = window.setInterval(() => {
      syncAttemptDraft(attempt.attemptId, {
        answers,
        markedForReview: markedIds,
      })
        .then(() => setLastSavedText(`Synced ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`))
        .catch(() => setLastSavedText('Saved locally'));
    }, 20000);
    return () => window.clearInterval(interval);
  }, [attempt, answers, markedIds]);

  const questions = paper?.mcqQuestions || [];

  const filteredQuestions = useMemo(() => {
    if (subjectFilter === 'ALL') return questions;
    return questions.filter((q) => q.subject === subjectFilter);
  }, [questions, subjectFilter]);

  const currentQuestion = filteredQuestions[activeIndex] || filteredQuestions[0];

  const handleSelectOption = (questionId: string, optionIdx: number) => {
    if (!attempt || attempt.status !== 'in_progress' || !user) return;
    setAnswers((prev) => {
      const next = { ...prev };
      if (next[questionId] === optionIdx) {
        delete next[questionId];
      } else {
        next[questionId] = optionIdx;
      }
      saveExamDraftLocal({
        examId: exam.examId,
        uid: user.uid,
        answers: next,
        markedForReview: markedIds,
        savedAt: new Date().toISOString(),
      });
      setLastSavedText('Saved');
      return next;
    });
  };

  const toggleMarkForReview = (questionId: string) => {
    if (!attempt || attempt.status !== 'in_progress' || !user) return;
    setMarkedIds((prev) => {
      const next = prev.includes(questionId) ? prev.filter((id) => id !== questionId) : [...prev, questionId];
      saveExamDraftLocal({
        examId: exam.examId,
        uid: user.uid,
        answers,
        markedForReview: next,
        savedAt: new Date().toISOString(),
      });
      return next;
    });
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl p-10 border border-slate-200 text-center">
        <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-sm font-semibold text-slate-600">Loading server-timed MCQ paper...</p>
      </div>
    );
  }

  if (error || !attempt || !paper) {
    return (
      <div className="bg-white rounded-2xl p-6 sm:p-8 border border-rose-200 text-center space-y-3">
        <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
        <p className="text-sm font-bold text-rose-700">{error || 'Unable to load exam.'}</p>
        <button
          type="button"
          onClick={onExit}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
        >
          Back to Arena
        </button>
      </div>
    );
  }

  const answeredCount = Object.keys(answers).length;
  const unansweredCount = questions.length - answeredCount;
  const isFinished = attempt.status === 'submitted' || attempt.status === 'graded';

  // ============================================================================
  // POST-SUBMISSION SCORE BREAKDOWN & SOLUTION REVIEW (Mobile-Friendly)
  // ============================================================================
  if (isFinished) {
    const merit = classifyMeritZone(attempt.score, attempt.maxScore);
    return (
      <div className="space-y-4 sm:space-y-6">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onExit}
            className="min-h-[40px] inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-700 hover:text-indigo-700 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Arena
          </button>
          <span className="text-[11px] font-mono text-slate-500 truncate">
            {new Date(attempt.submittedAt || attempt.updatedAt).toLocaleDateString()}
          </span>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <span
                className={`inline-flex items-center px-3 py-1 rounded-full text-[11px] sm:text-xs font-bold ${
                  merit.tier === 'merit'
                    ? 'bg-emerald-100 text-emerald-800'
                    : merit.tier === 'pass'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-rose-100 text-rose-800'
                }`}
              >
                {merit.label}
              </span>
              <h1 className="text-lg sm:text-2xl font-extrabold text-slate-900 mt-2 leading-snug">{exam.title}</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Graded securely with -{attempt.negativeMark} negative marking per wrong answer.
              </p>
            </div>
            <div className="px-5 py-3 rounded-2xl bg-indigo-50 border border-indigo-200 text-center shrink-0">
              <div className="text-2xl sm:text-3xl font-extrabold font-mono text-indigo-900">
                {attempt.score}
                <span className="text-sm sm:text-base font-semibold text-indigo-500">/{attempt.maxScore}</span>
              </div>
              <div className="text-[11px] font-bold uppercase text-indigo-700">Net Score ({merit.pct}%)</div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
              <div className="text-lg sm:text-xl font-extrabold font-mono text-emerald-700">{attempt.correctCount ?? 0}</div>
              <div className="text-[11px] font-semibold text-emerald-800">Correct</div>
            </div>
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-center">
              <div className="text-lg sm:text-xl font-extrabold font-mono text-rose-700">{attempt.wrongCount ?? 0}</div>
              <div className="text-[11px] font-semibold text-rose-800">
                Wrong (-{((attempt.wrongCount ?? 0) * attempt.negativeMark).toFixed(2)})
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-center">
              <div className="text-lg sm:text-xl font-extrabold font-mono text-slate-700">{attempt.skippedCount ?? 0}</div>
              <div className="text-[11px] font-semibold text-slate-600">Skipped</div>
            </div>
          </div>

          {addedToVaultCount !== null && addedToVaultCount > 0 && (
            <div className="mt-3.5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                {addedToVaultCount} incorrect question{addedToVaultCount > 1 ? 's were' : ' was'} added to your
                Mistake Vault. Answer each correctly twice in a row in Practice Mode to clear.
              </span>
            </div>
          )}

          <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            {EXAM_SUBJECTS.map((subj) => {
              const s = attempt.subjectScores?.[subj];
              if (!s) return null;
              return (
                <div key={subj} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-bold text-slate-700 truncate">{subj}</div>
                  <div className="mt-1 flex items-baseline justify-between gap-1">
                    <span className="text-base sm:text-lg font-extrabold font-mono text-slate-900">
                      {s.netScore}/{s.maxMarks}
                    </span>
                    <span className="text-[11px] font-semibold text-indigo-700">{s.accuracyPct}%</span>
                  </div>
                  <div className="mt-0.5 text-[10px] sm:text-[11px] text-slate-500 font-mono">
                    ✓{s.correct} • ✗{s.wrong} • ○{s.skipped}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Full Solution Review */}
        <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs space-y-4">
          <div className="space-y-2.5">
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900">Answer Key &amp; Explanations</h2>
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
              {(['ALL', ...EXAM_SUBJECTS] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSubjectFilter(s)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                    subjectFilter === s ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3.5">
            {filteredQuestions.map((q) => {
              const keyEntry = answerKey?.mcqAnswers?.[q.questionId];
              const selected = answers[q.questionId];
              const isSkipped = typeof selected !== 'number';
              const isCorrect = !isSkipped && keyEntry && selected === keyEntry.correctIndex;

              return (
                <div
                  key={q.questionId}
                  className={`p-3.5 sm:p-4 rounded-xl border ${
                    isCorrect
                      ? 'border-emerald-200 bg-emerald-50/30'
                      : isSkipped
                        ? 'border-slate-200 bg-slate-50/40'
                        : 'border-rose-200 bg-rose-50/30'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="text-sm font-bold text-slate-900 leading-relaxed min-w-0 break-words">
                      <span className="font-mono text-indigo-700 mr-1.5">Q{q.order}.</span>
                      <RichMathText text={q.prompt} />
                    </div>
                    <span
                      className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold ${
                        isCorrect
                          ? 'bg-emerald-100 text-emerald-800'
                          : isSkipped
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {isCorrect ? (
                        <>
                          <CheckCircle2 className="w-3 h-3" /> +{q.marks}
                        </>
                      ) : isSkipped ? (
                        'Skip'
                      ) : (
                        <>
                          <XCircle className="w-3 h-3" /> -{attempt.negativeMark}
                        </>
                      )}
                    </span>
                  </div>

                  <div className="mt-2.5 grid sm:grid-cols-2 gap-2">
                    {q.options.map((opt, idx) => {
                      const isCorrectOpt = keyEntry?.correctIndex === idx;
                      const isChosenWrong = selected === idx && !isCorrectOpt;
                      return (
                        <div
                          key={idx}
                          className={`px-3 py-2 rounded-lg border text-xs flex items-start gap-2 ${
                            isCorrectOpt
                              ? 'bg-emerald-100 border-emerald-400 text-emerald-950 font-bold'
                              : isChosenWrong
                                ? 'bg-rose-100 border-rose-400 text-rose-900 font-semibold'
                                : 'bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          <span className="font-mono font-bold shrink-0">({OPTION_LABELS[idx]})</span>
                          <span className="min-w-0 break-words">
                            <RichMathText text={opt} />
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {keyEntry?.explanation && (
                    <div className="mt-2.5 p-3 rounded-lg bg-white border border-slate-200 text-xs text-slate-700 leading-relaxed">
                      <span className="font-bold text-indigo-700 mr-1">Explanation:</span>
                      <RichMathText text={keyEntry.explanation} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // LIVE SERVER-TIMED MCQ EXAM RUNNER (Mobile Thumb-First Design!)
  // ============================================================================
  const isCurrentMarked = currentQuestion ? markedIds.includes(currentQuestion.questionId) : false;

  const paletteGrid = (onPick: (idx: number) => void) => (
    <div className="space-y-3.5">
      <div className="grid grid-cols-3 gap-2 text-[11px] font-semibold">
        <div className="flex items-center gap-1.5 text-emerald-700">
          <span className="w-3 h-3 rounded bg-emerald-500 inline-block shrink-0" />
          Ans ({answeredCount})
        </div>
        <div className="flex items-center gap-1.5 text-amber-700">
          <span className="w-3 h-3 rounded bg-amber-400 inline-block shrink-0" />
          Rev ({markedIds.length})
        </div>
        <div className="flex items-center gap-1.5 text-slate-500">
          <span className="w-3 h-3 rounded bg-slate-200 inline-block shrink-0" />
          Skip ({unansweredCount})
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1.5 max-h-[320px] overflow-y-auto pr-1">
        {filteredQuestions.map((q, idx) => {
          const isAnswered = typeof answers[q.questionId] === 'number';
          const isMarked = markedIds.includes(q.questionId);
          const isCurrent = idx === activeIndex;

          let cellClass = 'bg-slate-100 text-slate-600 hover:bg-slate-200';
          if (isMarked) {
            cellClass = 'bg-amber-400 text-amber-950 font-extrabold';
          } else if (isAnswered) {
            cellClass = 'bg-emerald-500 text-white font-bold';
          }

          return (
            <button
              key={q.questionId}
              type="button"
              onClick={() => onPick(idx)}
              className={`h-10 sm:h-9 rounded-lg text-xs font-mono transition active:scale-95 cursor-pointer ${cellClass} ${
                isCurrent ? 'ring-2 ring-indigo-600 ring-offset-1' : ''
              }`}
            >
              {q.order}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Ultra-Compact Sticky Top Exam Bar */}
      <div className="sticky top-0 z-20 -mx-3.5 sm:mx-0 px-3.5 sm:px-4 py-2.5 sm:py-3.5 bg-white/95 backdrop-blur-md sm:rounded-2xl border-b sm:border border-slate-200 shadow-sm flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 shrink-0 cursor-pointer"
            aria-label="Leave exam"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-xs sm:text-base font-extrabold text-slate-900 truncate">{exam.title}</h1>
            <div className="flex items-center gap-2 text-[10px] sm:text-[11px] mt-0.5">
              <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-bold whitespace-nowrap">
                -{attempt.negativeMark}
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-700 font-medium truncate">
                <CloudCheck className="w-3 h-3 shrink-0" />
                {lastSavedText}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            className={`px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl font-mono font-extrabold text-sm sm:text-lg tabular-nums flex items-center gap-1.5 border ${
              remainingSec <= 300
                ? 'bg-rose-50 border-rose-300 text-rose-700 animate-pulse'
                : 'bg-slate-900 border-slate-800 text-white'
            }`}
          >
            <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            {formatTimerClock(remainingSec)}
          </div>

          <button
            type="button"
            onClick={() => setConfirmSubmit(true)}
            disabled={submitting}
            className="min-h-[38px] sm:min-h-[42px] px-3 sm:px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Send className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span className="hidden xs:inline">Submit</span>
          </button>
        </div>
      </div>

      {/* Horizontally Scrollable Subject Filter Chips */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5 -mx-1 px-1">
        {(['ALL', ...EXAM_SUBJECTS] as const).map((subj) => (
          <button
            key={subj}
            type="button"
            onClick={() => {
              setSubjectFilter(subj);
              setActiveIndex(0);
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
              subjectFilter === subj
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            {subj}
          </button>
        ))}
      </div>

      {/* Main Split: Question Area + Desktop Palette Sidebar */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8">
          {currentQuestion && (
            <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs space-y-4 sm:space-y-5">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-100 text-indigo-800 font-mono text-xs font-bold shrink-0">
                    Q{currentQuestion.order} / {questions.length}
                  </span>
                  <span className="text-[11px] sm:text-xs font-semibold text-slate-500 truncate">
                    {currentQuestion.subject} • {currentQuestion.topic}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => toggleMarkForReview(currentQuestion.questionId)}
                  className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer shrink-0 ${
                    isCurrentMarked
                      ? 'bg-amber-100 border-amber-300 text-amber-900'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  {isCurrentMarked ? 'Marked' : 'Mark Review'}
                </button>
              </div>

              <div className="text-base sm:text-lg font-bold text-slate-900 leading-relaxed break-words">
                <RichMathText text={currentQuestion.prompt} />
              </div>

              <div className="space-y-2.5">
                {currentQuestion.options.map((opt, idx) => {
                  const selected = answers[currentQuestion.questionId] === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSelectOption(currentQuestion.questionId, idx)}
                      className={`w-full min-h-[54px] text-left p-3.5 sm:p-4 rounded-xl border-2 transition active:scale-[0.99] flex items-center gap-3 cursor-pointer ${
                        selected
                          ? 'border-indigo-600 bg-indigo-50/75 text-indigo-950 font-semibold shadow-xs'
                          : 'border-slate-200 hover:border-indigo-300 hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-full flex items-center justify-center font-mono text-xs font-extrabold shrink-0 ${
                          selected ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {OPTION_LABELS[idx]}
                      </span>
                      <span className="text-sm sm:text-base min-w-0 break-words leading-snug">
                        <RichMathText text={opt} />
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Desktop Prev / Next */}
              <div className="hidden lg:flex pt-4 border-t border-slate-100 items-center justify-between">
                <button
                  type="button"
                  disabled={activeIndex <= 0}
                  onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  ← Previous
                </button>
                <span className="text-xs text-slate-400">Tap selected option again to clear</span>
                <button
                  type="button"
                  disabled={activeIndex >= filteredQuestions.length - 1}
                  onClick={() => setActiveIndex((i) => Math.min(filteredQuestions.length - 1, i + 1))}
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 disabled:opacity-40 cursor-pointer"
                >
                  Next →
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Desktop Sidebar Palette */}
        <div className="hidden lg:block lg:col-span-4">
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs sticky top-24 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900">Question Palette</h2>
              <span className="text-xs font-mono font-bold text-indigo-700">
                {answeredCount}/{questions.length} Answered
              </span>
            </div>

            {paletteGrid((idx) => setActiveIndex(idx))}

            <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 leading-relaxed">
              <Flag className="w-3.5 h-3.5 inline mr-1 text-indigo-500" />
              Answer key is locked on the server until submission. Refreshing your browser preserves answers &amp; server time.
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Fixed Thumb-Zone Bottom Exam Controls */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_16px_rgba(15,23,42,0.08)] px-3 pt-2.5 pb-safe">
        <div className="grid grid-cols-4 gap-2 max-w-lg mx-auto">
          <button
            type="button"
            disabled={activeIndex <= 0}
            onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
            className="min-h-[46px] rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-35 active:scale-95 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            Prev
          </button>

          <button
            type="button"
            onClick={() => currentQuestion && toggleMarkForReview(currentQuestion.questionId)}
            className={`min-h-[46px] rounded-xl border text-xs font-bold flex items-center justify-center gap-1 active:scale-95 cursor-pointer ${
              isCurrentMarked
                ? 'bg-amber-400 border-amber-500 text-amber-950'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <Bookmark className="w-4 h-4" />
            {isCurrentMarked ? 'Marked' : 'Mark'}
          </button>

          <button
            type="button"
            onClick={() => setMobilePaletteOpen(true)}
            className="min-h-[46px] rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-800 text-xs font-bold flex items-center justify-center gap-1 active:scale-95 cursor-pointer"
          >
            <LayoutGrid className="w-4 h-4" />
            <span className="font-mono">
              {answeredCount}/{questions.length}
            </span>
          </button>

          <button
            type="button"
            disabled={activeIndex >= filteredQuestions.length - 1}
            onClick={() => setActiveIndex((i) => Math.min(filteredQuestions.length - 1, i + 1))}
            className="min-h-[46px] rounded-xl bg-indigo-600 text-white text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-35 active:scale-95 cursor-pointer"
          >
            Next
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Mobile Slide-Up Question Palette Drawer */}
      {mobilePaletteOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end"
          onClick={() => setMobilePaletteOpen(false)}
        >
          <div
            className="w-full bg-white rounded-t-3xl p-5 pb-safe max-h-[82vh] overflow-y-auto space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto" />
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Question Palette</h3>
                <p className="text-xs text-slate-500">Tap any question number to jump directly</p>
              </div>
              <button
                type="button"
                onClick={() => setMobilePaletteOpen(false)}
                className="p-2 rounded-xl bg-slate-100 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {paletteGrid((idx) => {
              setActiveIndex(idx);
              setMobilePaletteOpen(false);
            })}

            <button
              type="button"
              onClick={() => {
                setMobilePaletteOpen(false);
                setConfirmSubmit(true);
              }}
              className="w-full min-h-[46px] rounded-xl bg-emerald-600 text-white text-sm font-bold cursor-pointer"
            >
              Review &amp; Submit Exam ({answeredCount}/{questions.length} Answered)
            </button>
          </div>
        </div>
      )}

      {/* Confirm Submit Modal */}
      {confirmSubmit && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl max-w-md w-full p-5 sm:p-6 pb-safe shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-lg font-extrabold text-slate-900">Finalize &amp; Submit MCQ Exam?</h3>
            <p className="text-sm text-slate-600">
              Once submitted, answers lock permanently and are graded with{' '}
              <strong className="text-rose-700">-{attempt.negativeMark}</strong> negative marking per wrong item.
            </p>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-emerald-50">
                <div className="text-lg font-extrabold font-mono text-emerald-700">{answeredCount}</div>
                <div className="text-[11px] text-emerald-800 font-semibold">Answered</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-100">
                <div className="text-lg font-extrabold font-mono text-slate-700">{unansweredCount}</div>
                <div className="text-[11px] text-slate-600 font-semibold">Skipped</div>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50">
                <div className="text-lg font-extrabold font-mono text-amber-700">{markedIds.length}</div>
                <div className="text-[11px] text-amber-800 font-semibold">Marked</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmSubmit(false)}
                className="min-h-[46px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Keep Reviewing
              </button>
              <button
                type="button"
                onClick={handleFinalizeSubmit}
                disabled={submitting}
                className="min-h-[46px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                {submitting ? 'Grading...' : 'Confirm & Grade'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
