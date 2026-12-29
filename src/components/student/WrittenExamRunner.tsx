import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  CloudCheck,
  FileImage,
  FileText,
  Save,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePortalData } from '../../context/PortalDataContext';
import {
  fetchExamAnswerKey,
  fetchPublicExamPaper,
  loadExamDraftLocal,
  saveExamDraftLocal,
  saveWrittenSelfScores,
  startOrResumeAttempt,
  submitWrittenAttempt,
  syncAttemptDraft,
  uploadWrittenScriptFile,
} from '../../lib/portalService';
import {
  Attempt,
  EXAM_SUBJECTS,
  Exam,
  ExamAnswerKeyDoc,
  ExamPaperPublic,
  ExamSubject,
  WrittenAttachment,
} from '../../types/portal';
import { computeRemainingSeconds, formatTimerClock } from '../../utils/examEngine';
import { RichMathText } from '../common/RichMathText';

interface WrittenExamRunnerProps {
  exam: Exam;
  onExit: () => void;
}

export const WrittenExamRunner: React.FC<WrittenExamRunnerProps> = ({ exam, onExit }) => {
  const { user } = useAuth();
  const { refreshData } = usePortalData();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [paper, setPaper] = useState<ExamPaperPublic | null>(null);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [rubricKey, setRubricKey] = useState<ExamAnswerKeyDoc | null>(null);

  const [responses, setResponses] = useState<Record<string, string>>({});
  const [attachments, setAttachments] = useState<WrittenAttachment[]>([]);
  const [selfScores, setSelfScores] = useState<Record<string, number>>({});
  const [activeSubject, setActiveSubject] = useState<'ALL' | ExamSubject>('ALL');
  const [remainingSec, setRemainingSec] = useState(exam.durationMin * 60);
  const [saveHint, setSaveHint] = useState('Auto-save on');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [savingSelf, setSavingSelf] = useState(false);

  const autoSubRef = useRef(false);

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
        if (!pubPaper?.writtenQuestions?.length) {
          setError('No written questions found for this exam.');
          setLoading(false);
          return;
        }
        setPaper(pubPaper);
        setAttempt(att);

        if (att.status === 'in_progress') {
          const local = loadExamDraftLocal(exam.examId, user.uid);
          setResponses({ ...(att.writtenResponses || {}), ...(local?.writtenResponses || {}) });
          setAttachments(local?.writtenAttachments || att.writtenAttachments || []);
          setRemainingSec(computeRemainingSeconds(att.startedAt, att.durationMin));
        } else {
          setResponses(att.writtenResponses || {});
          setAttachments(att.writtenAttachments || []);
          setSelfScores(att.selfScores || {});
          setRemainingSec(0);
          const key = await fetchExamAnswerKey(exam.examId);
          if (!cancelled) setRubricKey(key);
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

  const handleSubmitScript = useCallback(async () => {
    if (!attempt || submitting || attempt.status !== 'in_progress') return;
    setSubmitting(true);
    try {
      const res = await submitWrittenAttempt(attempt, responses, attachments);
      setAttempt(res.attempt);
      setRubricKey(res.rubricKey);
      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }, [attempt, submitting, responses, attachments, refreshData]);

  useEffect(() => {
    if (!attempt || attempt.status !== 'in_progress') return;
    const tick = () => {
      const left = computeRemainingSeconds(attempt.startedAt, attempt.durationMin);
      setRemainingSec(left);
      if (left <= 0 && !autoSubRef.current) {
        autoSubRef.current = true;
        handleSubmitScript();
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [attempt, handleSubmitScript]);

  useEffect(() => {
    if (!attempt || attempt.status !== 'in_progress') return;
    const id = window.setInterval(() => {
      syncAttemptDraft(attempt.attemptId, {
        writtenResponses: responses,
        writtenAttachments: attachments,
      })
        .then(() => setSaveHint(`Synced ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`))
        .catch(() => setSaveHint('Saved locally'));
    }, 25000);
    return () => window.clearInterval(id);
  }, [attempt, responses, attachments]);

  const handleResponseChange = (qId: string, val: string) => {
    if (!user || !attempt || attempt.status !== 'in_progress') return;
    setResponses((prev) => {
      const next = { ...prev, [qId]: val };
      saveExamDraftLocal({
        examId: exam.examId,
        uid: user.uid,
        writtenResponses: next,
        writtenAttachments: attachments,
        savedAt: new Date().toISOString(),
      });
      setSaveHint('Saved');
      return next;
    });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !user || !attempt) return;
    setUploading(true);
    setError(null);
    try {
      const uploaded: WrittenAttachment[] = [];
      for (const file of Array.from(files)) {
        const item = await uploadWrittenScriptFile(exam.examId, user.uid, file);
        uploaded.push(item);
      }
      setAttachments((prev) => {
        const next = [...prev, ...uploaded];
        saveExamDraftLocal({
          examId: exam.examId,
          uid: user.uid,
          writtenResponses: responses,
          writtenAttachments: next,
          savedAt: new Date().toISOString(),
        });
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSaveSelfGrade = async () => {
    if (!attempt) return;
    setSavingSelf(true);
    try {
      const updated = await saveWrittenSelfScores(attempt, selfScores);
      setAttempt(updated);
      await refreshData();
    } finally {
      setSavingSelf(false);
    }
  };

  const questions = paper?.writtenQuestions || [];
  const filtered = useMemo(
    () => (activeSubject === 'ALL' ? questions : questions.filter((q) => q.subject === activeSubject)),
    [questions, activeSubject],
  );

  const totalSelfScore = useMemo(
    () => Number(Object.values(selfScores).reduce((sum, v) => sum + (Number(v) || 0), 0).toFixed(2)),
    [selfScores],
  );

  if (loading) {
    return (
      <div className="bg-white rounded-2xl p-10 border border-slate-200 text-center">
        <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-sm font-semibold text-slate-600">Preparing full written question paper...</p>
      </div>
    );
  }

  if (!attempt || !paper) {
    return (
      <div className="bg-white rounded-2xl p-6 sm:p-8 border border-rose-200 text-center space-y-3">
        <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
        <p className="text-sm font-bold text-rose-700">{error || 'Unable to load written exam.'}</p>
        <button type="button" onClick={onExit} className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer">
          Back to Arena
        </button>
      </div>
    );
  }

  const isSubmitted = attempt.status === 'submitted' || attempt.status === 'graded';

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Compact Sticky Top Bar */}
      <div className="sticky top-0 z-20 -mx-3.5 sm:mx-0 px-3.5 sm:px-4 py-2.5 sm:py-3.5 bg-white/95 backdrop-blur-md sm:rounded-2xl border-b sm:border border-slate-200 shadow-sm flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 shrink-0 cursor-pointer"
            aria-label="Back to Arena"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-xs sm:text-base font-extrabold text-slate-900 truncate">{exam.title}</h1>
            <div className="flex items-center gap-2 text-[10px] sm:text-[11px] text-slate-500 mt-0.5">
              <span>{exam.totalMarks}m</span>
              {!isSubmitted && (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold truncate">
                  <CloudCheck className="w-3 h-3 shrink-0" />
                  {saveHint}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isSubmitted ? (
            <>
              <div
                className={`px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl font-mono font-extrabold text-sm sm:text-lg tabular-nums flex items-center gap-1.5 ${
                  remainingSec <= 600 ? 'bg-rose-100 text-rose-800 animate-pulse' : 'bg-slate-900 text-white'
                }`}
              >
                <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                {formatTimerClock(remainingSec)}
              </div>
              <button
                type="button"
                onClick={handleSubmitScript}
                disabled={submitting}
                className="min-h-[38px] sm:min-h-[42px] px-3 sm:px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span className="hidden sm:inline">{submitting ? 'Submitting...' : 'Submit Script'}</span>
                <span className="sm:hidden">{submitting ? '...' : 'Submit'}</span>
              </button>
            </>
          ) : (
            <span
              className={`px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold whitespace-nowrap ${
                attempt.status === 'graded' ? 'bg-emerald-100 text-emerald-800' : 'bg-indigo-100 text-indigo-800'
              }`}
            >
              {attempt.status === 'graded' ? `Score: ${attempt.score}/${attempt.maxScore}` : 'Rubric Unlocked'}
            </span>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
          {error}
        </div>
      )}

      {/* Examiner Graded Card */}
      {attempt.status === 'graded' && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-900 text-sm sm:text-base font-extrabold">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              Official Examiner Evaluation
            </div>
            <span className="text-lg font-extrabold font-mono text-emerald-900">
              {attempt.score} / {attempt.maxScore}
            </span>
          </div>
          {attempt.adminSectionScores && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {EXAM_SUBJECTS.map((s) => (
                <div key={s} className="bg-white rounded-xl p-2.5 sm:p-3 border border-emerald-200">
                  <div className="text-[11px] font-bold text-slate-500">{s}</div>
                  <div className="text-sm sm:text-base font-extrabold font-mono text-slate-900">
                    {attempt.adminSectionScores?.[s] ?? 0} / 20
                  </div>
                </div>
              ))}
            </div>
          )}
          {attempt.adminFeedback && (
            <p className="text-xs sm:text-sm text-emerald-950 bg-white/80 p-3 rounded-xl border border-emerald-200">
              <strong>Examiner Remarks:</strong> {attempt.adminFeedback}
            </p>
          )}
        </div>
      )}

      {/* Horizontal Pace Strip */}
      {exam.sectionBudgets && !isSubmitted && (
        <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-3 flex items-center gap-2 overflow-x-auto no-scrollbar text-xs">
          <span className="font-bold text-indigo-900 whitespace-nowrap shrink-0">Pace:</span>
          {EXAM_SUBJECTS.map((s) => (
            <span key={s} className="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-900 font-semibold whitespace-nowrap shrink-0">
              {s}: {exam.sectionBudgets?.[s] ?? 20}m
            </span>
          ))}
        </div>
      )}

      {/* Phone-First Handwritten Answer-Script Upload Panel (Direct Camera + Gallery/PDF!) */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <FileImage className="w-4 h-4 text-indigo-600 shrink-0" />
              Handwritten Script Photos / PDF
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Write on paper without a calculator, then snap photos with your phone camera (auto-compressed) or attach a PDF.
            </p>
          </div>
          {!isSubmitted && (
            <div className="grid grid-cols-2 sm:flex gap-2 shrink-0">
              <label className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white text-xs font-bold cursor-pointer">
                <Camera className="w-4 h-4 shrink-0" />
                {uploading ? 'Saving...' : 'Snap Photo'}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleFileUpload}
                  className="hidden"
                  disabled={uploading}
                />
              </label>
              <label className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.98] text-white text-xs font-bold cursor-pointer">
                <Upload className="w-4 h-4 shrink-0" />
                Gallery / PDF
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  multiple
                  onChange={handleFileUpload}
                  className="hidden"
                  disabled={uploading}
                />
              </label>
            </div>
          )}
        </div>

        {attachments.length > 0 && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
            {attachments.map((att) => (
              <div key={att.id} className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center gap-3">
                {att.type.startsWith('image/') ? (
                  <img src={att.url} alt={att.name} className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0" />
                ) : (
                  <div className="w-12 h-12 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <a
                    href={att.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-bold text-indigo-700 hover:underline truncate block"
                  >
                    {att.name}
                  </a>
                  <span className="text-[11px] text-slate-500">
                    {att.sizeBytes ? `${Math.round(att.sizeBytes / 1024)} KB` : 'Attached'}
                  </span>
                </div>
                {!isSubmitted && (
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                    className="p-2 text-slate-400 hover:text-rose-600 cursor-pointer"
                    aria-label="Remove attachment"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Horizontally Scrollable Section Filter Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
          {(['ALL', ...EXAM_SUBJECTS] as const).map((subj) => (
            <button
              key={subj}
              type="button"
              onClick={() => setActiveSubject(subj)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                activeSubject === subj ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              {subj}
            </button>
          ))}
        </div>

        {isSubmitted && (
          <div className="hidden sm:flex items-center gap-3">
            <span className="text-xs font-bold text-slate-700">
              Self-Graded:{' '}
              <span className="font-mono text-indigo-700 text-sm">
                {totalSelfScore} / {exam.totalMarks}
              </span>
            </span>
            <button
              type="button"
              onClick={handleSaveSelfGrade}
              disabled={savingSelf}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {savingSelf ? 'Saving...' : 'Save Self-Grade'}
            </button>
          </div>
        )}
      </div>

      {/* Full Written Question Paper */}
      <div className="space-y-3.5 sm:space-y-4">
        {filtered.map((q) => {
          const rubric = rubricKey?.writtenRubrics?.[q.questionId];
          return (
            <div key={q.questionId} className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200">
                  {q.subject} • {q.topic}
                </span>
                <span className="text-[11px] sm:text-xs font-mono font-bold text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded-lg">
                  {q.marks}m {q.recommendedMin ? `• ~${q.recommendedMin}m` : ''}
                </span>
              </div>

              <div className="text-sm sm:text-base font-bold text-slate-900 break-words leading-relaxed">
                <RichMathText text={q.prompt} />
              </div>

              {q.subItems && q.subItems.length > 0 && (
                <ul className="space-y-1.5 pl-3 text-xs sm:text-sm text-slate-700 bg-slate-50/70 p-3 rounded-xl border border-slate-100">
                  {q.subItems.map((sub, i) => (
                    <li key={i} className="break-words">
                      <RichMathText text={sub} />
                    </li>
                  ))}
                </ul>
              )}

              <div>
                <label className="block text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Your Answer {isSubmitted ? '(Locked)' : '(Optional if uploading script photos)'}
                </label>
                <textarea
                  rows={q.subject === 'Mathematics' ? 4 : 3}
                  disabled={isSubmitted}
                  value={responses[q.questionId] || ''}
                  onChange={(e) => handleResponseChange(q.questionId, e.target.value)}
                  placeholder="Write your step-by-step response..."
                  className="w-full p-3 rounded-xl border border-slate-300 bg-white disabled:bg-slate-50 text-base sm:text-sm font-bengali focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Official Marking Rubric (Unlocked after submit) */}
              {isSubmitted && rubric && (
                <div className="mt-2 p-3.5 sm:p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-emerald-800">
                      Official Solution &amp; Rubric
                    </span>
                    <div className="flex items-center gap-1.5">
                      <label className="text-xs font-bold text-slate-700">Self:</label>
                      <input
                        type="number"
                        min={0}
                        max={q.marks}
                        step={0.5}
                        value={selfScores[q.questionId] ?? ''}
                        onChange={(e) =>
                          setSelfScores((prev) => ({
                            ...prev,
                            [q.questionId]: Math.min(q.marks, Math.max(0, Number(e.target.value) || 0)),
                          }))
                        }
                        className="w-20 px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white text-sm font-mono font-bold text-slate-900"
                      />
                      <span className="text-xs text-slate-500 font-mono">/ {q.marks}</span>
                    </div>
                  </div>
                  <div className="text-xs sm:text-sm text-slate-800 bg-white p-3 rounded-lg border border-emerald-100 break-words">
                    <RichMathText text={rubric.modelAnswer} />
                  </div>
                  {rubric.markingCriteria.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {rubric.markingCriteria.map((c, idx) => (
                        <span key={idx} className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-medium">
                          ✓ {c}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Mobile Sticky Self-Grade Save Bar (after submission) */}
      {isSubmitted && (
        <div className="sm:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-4 pt-2.5 pb-safe flex items-center justify-between gap-3 shadow-[0_-4px_16px_rgba(15,23,42,0.08)]">
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-500">Self-Graded Total</div>
            <div className="text-base font-extrabold font-mono text-indigo-800">
              {totalSelfScore} / {exam.totalMarks}
            </div>
          </div>
          <button
            type="button"
            onClick={handleSaveSelfGrade}
            disabled={savingSelf}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5 active:scale-95 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {savingSelf ? 'Saving...' : 'Save Self-Grade'}
          </button>
        </div>
      )}
    </div>
  );
};
