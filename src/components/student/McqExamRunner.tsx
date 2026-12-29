import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  Clock,
  CloudCheck,
  Flag,
  Send,
  ShieldAlert,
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
  const { user, backendMode } = useAuth();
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
  const [lastSavedText, setLastSavedText] = useState<string>('Draft auto-save ready');
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [addedToVaultCount, setAddedToVaultCount] = useState<number | null>(null);

  const autoSubmittedRef = useRef(false);

  // Initialize: fetch public question paper (NO correctIndex!) + start/resume server-timestamped attempt
  useEffect(() => {
    let cancelled = false;
    async function init() {
      if (!user) return;
      setLoading(true);
      setError(null);
      try {
        const [pubPaper, att] = await Promise.all([
          fetchPublicExamPaper(backendMode, exam.examId),
          startOrResumeAttempt(backendMode, exam, user),
        ]);
        if (cancelled) return;
        if (!pubPaper?.mcqQuestions?.length) {
          setError('No MCQ questions found for this exam.');
          setLoading(false);
          return;
        }
        setPaper(pubPaper);
        setAttempt(att);

        // Merge localStorage autosave with cloud attempt draft if still in progress
        if (att.status === 'in_progress') {
          const localDraft = loadExamDraftLocal(exam.examId, user.uid);
          setAnswers({ ...(att.answers || {}), ...(localDraft?.answers || {}) });
          setMarkedIds(localDraft?.markedForReview || att.markedForReview || []);
          setRemainingSec(computeRemainingSeconds(att.startedAt, att.durationMin));
        } else {
          setAnswers(att.answers || {});
          setMarkedIds(att.markedForReview || []);
          setRemainingSec(0);
          const key = await fetchExamAnswerKey(backendMode, exam.examId);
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
  }, [exam, user, backendMode]);

  const handleFinalizeSubmit = useCallback(async () => {
    if (!attempt || !paper || submitting || attempt.status !== 'in_progress') return;
    setSubmitting(true);
    setConfirmSubmit(false);
    try {
      const res = await submitAndGradeMcqAttempt(
        backendMode,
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
  }, [attempt, paper, submitting, backendMode, answers, markedIds, myProgress, refreshData]);

  // Refresh-proof countdown anchored strictly to server `attempt.startedAt`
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

  // Periodic background cloud sync (every 20 seconds)
  useEffect(() => {
    if (!attempt || attempt.status !== 'in_progress') return;
    const interval = window.setInterval(() => {
      syncAttemptDraft(backendMode, attempt.attemptId, {
        answers,
        markedForReview: markedIds,
      })
        .then(() => setLastSavedText(`Synced ${new Date().toLocaleTimeString()}`))
        .catch(() => setLastSavedText('Saved locally (offline sync pending)'));
    }, 20000);
    return () => window.clearInterval(interval);
  }, [attempt, backendMode, answers, markedIds]);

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
        delete next[questionId]; // allow clearing selection to avoid negative mark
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
      setLastSavedText('Saved locally just now');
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
      <div className="bg-white rounded-2xl p-12 border border-slate-200 text-center">
        <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-sm font-semibold text-slate-600">Loading server-timed MCQ paper...</p>
      </div>
    );
  }

  if (error || !attempt || !paper) {
    return (
      <div className="bg-white rounded-2xl p-8 border border-rose-200 text-center space-y-3">
        <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
        <p className="text-sm font-bold text-rose-700">{error || 'Unable to load exam.'}</p>
        <button
          type="button"
          onClick={onExit}
          className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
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
  // POST-SUBMISSION SCORE BREAKDOWN & SOLUTION REVIEW
  // ============================================================================
  if (isFinished) {
    const merit = classifyMeritZone(attempt.score, attempt.maxScore);
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-2 text-sm font-bold text-slate-700 hover:text-indigo-700 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Mock Test Arena
          </button>
          <span className="text-xs font-mono text-slate-500">
            Submitted: {new Date(attempt.submittedAt || attempt.updatedAt).toLocaleString()}
          </span>
        </div>

        {/* Score Hero */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <span
                className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold ${
                  merit.tier === 'merit'
                    ? 'bg-emerald-100 text-emerald-800'
                    : merit.tier === 'pass'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-rose-100 text-rose-800'
                }`}
              >
                {merit.label}
              </span>
              <h1 className="text-2xl font-extrabold text-slate-900 mt-2">{exam.title}</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Graded securely with -{attempt.negativeMark} negative marking per wrong answer.
              </p>
            </div>
            <div className="flex items-center gap-4">
              <div className="px-5 py-3 rounded-2xl bg-indigo-50 border border-indigo-200 text-center">
                <div className="text-3xl font-extrabold font-mono text-indigo-900">
                  {attempt.score}
                  <span className="text-base font-semibold text-indigo-500">/{attempt.maxScore}</span>
                </div>
                <div className="text-[11px] font-bold uppercase text-indigo-700">Net Score ({merit.pct}%)</div>
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
              <div className="text-xl font-extrabold font-mono text-emerald-700">{attempt.correctCount ?? 0}</div>
              <div className="text-xs font-semibold text-emerald-800">Correct</div>
            </div>
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-center">
              <div className="text-xl font-extrabold font-mono text-rose-700">{attempt.wrongCount ?? 0}</div>
              <div className="text-xs font-semibold text-rose-800">
                Wrong (-{((attempt.wrongCount ?? 0) * attempt.negativeMark).toFixed(2)})
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200 text-center">
              <div className="text-xl font-extrabold font-mono text-slate-700">{attempt.skippedCount ?? 0}</div>
              <div className="text-xs font-semibold text-slate-600">Skipped</div>
            </div>
          </div>

          {addedToVaultCount !== null && addedToVaultCount > 0 && (
            <div className="mt-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
              {addedToVaultCount} incorrect question{addedToVaultCount > 1 ? 's were' : ' was'} automatically added to
              your Mistake Vault. Answer each correctly twice in a row in Practice Mode to clear them.
            </div>
          )}

          {/* Subject Breakdown */}
          <div className="mt-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {EXAM_SUBJECTS.map((subj) => {
              const s = attempt.subjectScores?.[subj];
              if (!s) return null;
              return (
                <div key={subj} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs font-bold text-slate-700">{subj}</div>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="text-lg font-extrabold font-mono text-slate-900">
                      {s.netScore}/{s.maxMarks}
                    </span>
                    <span className="text-xs font-semibold text-indigo-700">{s.accuracyPct}% acc</span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 font-mono">
                    ✓{s.correct} • ✗{s.wrong} • ○{s.skipped}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Full Solution Review */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold text-slate-900">Answer Key &amp; Official Explanations</h2>
            <div className="flex flex-wrap gap-1.5">
              {(['ALL', ...EXAM_SUBJECTS] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSubjectFilter(s)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    subjectFilter === s ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            {filteredQuestions.map((q) => {
              const keyEntry = answerKey?.mcqAnswers?.[q.questionId];
              const selected = answers[q.questionId];
              const isSkipped = typeof selected !== 'number';
              const isCorrect = !isSkipped && keyEntry && selected === keyEntry.correctIndex;

              return (
                <div
                  key={q.questionId}
                  className={`p-4 rounded-xl border ${
                    isCorrect
                      ? 'border-emerald-200 bg-emerald-50/30'
                      : isSkipped
                        ? 'border-slate-200 bg-slate-50/40'
                        : 'border-rose-200 bg-rose-50/30'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="text-sm font-bold text-slate-900">
                      <span className="font-mono text-indigo-700 mr-1.5">Q{q.order}.</span>
                      <RichMathText text={q.prompt} />
                    </div>
                    <span
                      className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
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
                        'Skipped'
                      ) : (
                        <>
                          <XCircle className="w-3 h-3" /> -{attempt.negativeMark}
                        </>
                      )}
                    </span>
                  </div>

                  <div className="mt-3 grid sm:grid-cols-2 gap-2">
                    {q.options.map((opt, idx) => {
                      const isCorrectOpt = keyEntry?.correctIndex === idx;
                      const isChosenWrong = selected === idx && !isCorrectOpt;
                      return (
                        <div
                          key={idx}
                          className={`px-3 py-2 rounded-lg border text-xs flex items-center gap-2 ${
                            isCorrectOpt
                              ? 'bg-emerald-100 border-emerald-400 text-emerald-950 font-bold'
                              : isChosenWrong
                                ? 'bg-rose-100 border-rose-400 text-rose-900 font-semibold'
                                : 'bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          <span className="font-mono font-bold">({OPTION_LABELS[idx]})</span>
                          <RichMathText text={opt} />
                        </div>
                      );
                    })}
                  </div>

                  {keyEntry?.explanation && (
                    <div className="mt-3 p-3 rounded-lg bg-white border border-slate-200 text-xs text-slate-700">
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
  // LIVE SERVER-TIMED MCQ EXAM RUNNER
  // ============================================================================
  return (
    <div className="space-y-4">
      {/* Sticky Top Exam Bar */}
      <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-xs rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
            title="Leave exam (timer keeps running on server)"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">{exam.title}</h1>
            <div className="flex flex-wrap items-center gap-2 text-[11px] mt-0.5">
              <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold">
                Negative Marking: -{attempt.negativeMark}
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                <CloudCheck className="w-3.5 h-3.5" />
                {lastSavedText}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div
            className={`px-4 py-2 rounded-xl font-mono font-extrabold text-lg tabular-nums flex items-center gap-2 border ${
              remainingSec <= 300
                ? 'bg-rose-50 border-rose-300 text-rose-700 animate-pulse'
                : 'bg-slate-900 border-slate-800 text-white'
            }`}
          >
            <Clock className="w-4 h-4" />
            {formatTimerClock(remainingSec)}
          </div>

          <button
            type="button"
            onClick={() => setConfirmSubmit(true)}
            disabled={submitting}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Send className="w-4 h-4" />
            Submit Exam
          </button>
        </div>
      </div>

      {/* Main Split: Question Area + Question Navigator Palette */}
      <div className="grid lg:grid-cols-12 gap-5">
        {/* Left: Active Question */}
        <div className="lg:col-span-8 space-y-4">
          {/* Subject Filter Bar */}
          <div className="bg-white rounded-2xl p-3 border border-slate-200 flex flex-wrap gap-1.5">
            {(['ALL', ...EXAM_SUBJECTS] as const).map((subj) => (
              <button
                key={subj}
                type="button"
                onClick={() => {
                  setSubjectFilter(subj);
                  setActiveIndex(0);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  subjectFilter === subj
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {subj}
              </button>
            ))}
          </div>

          {currentQuestion && (
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-100 text-indigo-800 font-mono text-xs font-bold">
                    Question {currentQuestion.order} / {questions.length}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    {currentQuestion.subject} • {currentQuestion.topic}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => toggleMarkForReview(currentQuestion.questionId)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                    markedIds.includes(currentQuestion.questionId)
                      ? 'bg-amber-100 border-amber-300 text-amber-900'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  {markedIds.includes(currentQuestion.questionId) ? 'Marked for Review' : 'Mark for Review'}
                </button>
              </div>

              <div className="text-base sm:text-lg font-bold text-slate-900 leading-relaxed">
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
                      className={`w-full text-left p-4 rounded-xl border-2 transition flex items-center gap-3 cursor-pointer ${
                        selected
                          ? 'border-indigo-600 bg-indigo-50/70 text-indigo-950 font-semibold shadow-xs'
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
                      <span className="text-sm sm:text-base">
                        <RichMathText text={opt} />
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                <button
                  type="button"
                  disabled={activeIndex <= 0}
                  onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  ← Previous
                </button>
                <span className="text-xs text-slate-400">Tip: Click selected option again to unselect</span>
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

        {/* Right: Question Navigator Palette */}
        <div className="lg:col-span-4">
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs sticky top-24 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900">Question Palette</h2>
              <span className="text-xs font-mono font-bold text-indigo-700">
                {answeredCount}/{questions.length} Answered
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-[11px] font-semibold">
              <div className="flex items-center gap-1.5 text-emerald-700">
                <span className="w-3 h-3 rounded bg-emerald-500 inline-block" />
                Answered ({answeredCount})
              </div>
              <div className="flex items-center gap-1.5 text-amber-700">
                <span className="w-3 h-3 rounded bg-amber-400 inline-block" />
                Review ({markedIds.length})
              </div>
              <div className="flex items-center gap-1.5 text-slate-500">
                <span className="w-3 h-3 rounded bg-slate-200 inline-block" />
                Skipped ({unansweredCount})
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5 max-h-[340px] overflow-y-auto pr-1">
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
                    onClick={() => setActiveIndex(idx)}
                    className={`h-9 rounded-lg text-xs font-mono transition cursor-pointer ${cellClass} ${
                      isCurrent ? 'ring-2 ring-indigo-600 ring-offset-1' : ''
                    }`}
                  >
                    {q.order}
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 leading-relaxed">
              <Flag className="w-3.5 h-3.5 inline mr-1 text-indigo-500" />
              Answer key is locked on the server until submission. Refreshing your browser preserves both your answers
              and remaining server time.
            </div>
          </div>
        </div>
      </div>

      {/* Confirm Submit Modal */}
      {confirmSubmit && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-lg font-extrabold text-slate-900">Finalize &amp; Submit MCQ Exam?</h3>
            <p className="text-sm text-slate-600">
              Once submitted, your answers lock permanently and are graded with{' '}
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
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmSubmit(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Keep Reviewing
              </button>
              <button
                type="button"
                onClick={handleFinalizeSubmit}
                disabled={submitting}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                {submitting ? 'Grading...' : 'Confirm & Grade Now'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
