import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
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
  const { user, backendMode } = useAuth();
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
  const [saveHint, setSaveHint] = useState('Auto-save enabled');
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
          fetchPublicExamPaper(backendMode, exam.examId),
          startOrResumeAttempt(backendMode, exam, user),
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
          const key = await fetchExamAnswerKey(backendMode, exam.examId);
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
  }, [exam, user, backendMode]);

  const handleSubmitScript = useCallback(async () => {
    if (!attempt || submitting || attempt.status !== 'in_progress') return;
    setSubmitting(true);
    try {
      const res = await submitWrittenAttempt(backendMode, attempt, responses, attachments);
      setAttempt(res.attempt);
      setRubricKey(res.rubricKey);
      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }, [attempt, submitting, backendMode, responses, attachments, refreshData]);

  // Strict server-anchored 90-min timer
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

  // Periodic background cloud sync
  useEffect(() => {
    if (!attempt || attempt.status !== 'in_progress') return;
    const id = window.setInterval(() => {
      syncAttemptDraft(backendMode, attempt.attemptId, {
        writtenResponses: responses,
        writtenAttachments: attachments,
      })
        .then(() => setSaveHint(`Synced ${new Date().toLocaleTimeString()}`))
        .catch(() => setSaveHint('Saved locally'));
    }, 25000);
    return () => window.clearInterval(id);
  }, [attempt, backendMode, responses, attachments]);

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
      setSaveHint('Saved locally');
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
        const item = await uploadWrittenScriptFile(backendMode, exam.examId, user.uid, file);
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
      const updated = await saveWrittenSelfScores(backendMode, attempt, selfScores);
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
      <div className="bg-white rounded-2xl p-12 border border-slate-200 text-center">
        <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-sm font-semibold text-slate-600">Preparing full written question paper...</p>
      </div>
    );
  }

  if (!attempt || !paper) {
    return (
      <div className="bg-white rounded-2xl p-8 border border-rose-200 text-center space-y-3">
        <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
        <p className="text-sm font-bold text-rose-700">{error || 'Unable to load written exam.'}</p>
        <button type="button" onClick={onExit} className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer">
          Back to Arena
        </button>
      </div>
    );
  }

  const isSubmitted = attempt.status === 'submitted' || attempt.status === 'graded';

  return (
    <div className="space-y-5">
      {/* Top Sticky Header */}
      <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-xs rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">{exam.title}</h1>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-0.5">
              <span>Full Marks: {exam.totalMarks} • Pass: {exam.passMarks}</span>
              {!isSubmitted && (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                  <CloudCheck className="w-3.5 h-3.5" />
                  {saveHint}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {!isSubmitted ? (
            <>
              <div
                className={`px-4 py-2 rounded-xl font-mono font-extrabold text-lg tabular-nums flex items-center gap-2 ${
                  remainingSec <= 600 ? 'bg-rose-100 text-rose-800 animate-pulse' : 'bg-slate-900 text-white'
                }`}
              >
                <Clock className="w-4 h-4" />
                {formatTimerClock(remainingSec)}
              </div>
              <button
                type="button"
                onClick={handleSubmitScript}
                disabled={submitting}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Submitting...' : 'Submit Written Script'}
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <span
                className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                  attempt.status === 'graded' ? 'bg-emerald-100 text-emerald-800' : 'bg-indigo-100 text-indigo-800'
                }`}
              >
                {attempt.status === 'graded'
                  ? `Official Score: ${attempt.score}/${attempt.maxScore}`
                  : 'Submitted • Self-Grade Against Official Rubric'}
              </span>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
          {error}
        </div>
      )}

      {/* Examiner Graded Card (if graded by Admin) */}
      {attempt.status === 'graded' && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-900 font-extrabold">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              Official Examiner Evaluation
            </div>
            <span className="text-lg font-extrabold font-mono text-emerald-900">
              {attempt.score} / {attempt.maxScore}
            </span>
          </div>
          {attempt.adminSectionScores && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {EXAM_SUBJECTS.map((s) => (
                <div key={s} className="bg-white rounded-xl p-3 border border-emerald-200">
                  <div className="text-[11px] font-bold text-slate-500">{s}</div>
                  <div className="text-base font-extrabold font-mono text-slate-900">
                    {attempt.adminSectionScores?.[s] ?? 0} / 20
                  </div>
                </div>
              ))}
            </div>
          )}
          {attempt.adminFeedback && (
            <p className="text-sm text-emerald-950 bg-white/80 p-3.5 rounded-xl border border-emerald-200">
              <strong>Examiner Remarks:</strong> {attempt.adminFeedback}
            </p>
          )}
        </div>
      )}

      {/* Recommended Time Budget Strip */}
      {exam.sectionBudgets && !isSubmitted && (
        <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-indigo-900">Exam-Hall Pace Targets:</span>
          <div className="flex flex-wrap gap-2">
            {EXAM_SUBJECTS.map((s) => (
              <span key={s} className="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-900 font-semibold">
                {s}: {exam.sectionBudgets?.[s] ?? 20}m
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Answer-Script Photo / PDF Upload Panel */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <FileImage className="w-4 h-4 text-indigo-600" />
              Handwritten Answer-Script Upload (Photos / PDF)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Solve math &amp; Bangla on paper without a calculator, then attach photos or a PDF for Admin examiner grading.
            </p>
          </div>
          {!isSubmitted && (
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer">
              <Upload className="w-4 h-4" />
              {uploading ? 'Uploading...' : 'Attach Script Photo / PDF'}
              <input
                type="file"
                accept="image/*,application/pdf"
                multiple
                onChange={handleFileUpload}
                className="hidden"
                disabled={uploading}
              />
            </label>
          )}
        </div>

        {attachments.length > 0 && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
            {attachments.map((att) => (
              <div key={att.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center gap-3">
                {att.type.startsWith('image/') ? (
                  <img src={att.url} alt={att.name} className="w-12 h-12 rounded-lg object-cover border border-slate-200" />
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
                    className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Section Filter Tabs + Self-Grade Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(['ALL', ...EXAM_SUBJECTS] as const).map((subj) => (
            <button
              key={subj}
              type="button"
              onClick={() => setActiveSubject(subj)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                activeSubject === subj ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              {subj}
            </button>
          ))}
        </div>

        {isSubmitted && (
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-slate-700">
              Self-Graded Total:{' '}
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
      <div className="space-y-4">
        {filtered.map((q) => {
          const rubric = rubricKey?.writtenRubrics?.[q.questionId];
          return (
            <div key={q.questionId} className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200">
                    {q.partLabel}
                  </span>
                  <span className="text-xs text-slate-500 font-medium">{q.topic}</span>
                </div>
                <span className="text-xs font-mono font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg">
                  {q.marks} Marks {q.recommendedMin ? `• ~${q.recommendedMin} min` : ''}
                </span>
              </div>

              <div className="text-sm sm:text-base font-bold text-slate-900">
                <RichMathText text={q.prompt} />
              </div>

              {q.subItems && q.subItems.length > 0 && (
                <ul className="space-y-1.5 pl-4 text-sm text-slate-700 bg-slate-50/70 p-3.5 rounded-xl border border-slate-100">
                  {q.subItems.map((sub, i) => (
                    <li key={i}>
                      <RichMathText text={sub} />
                    </li>
                  ))}
                </ul>
              )}

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Your Answer {isSubmitted ? '(Locked)' : '(Typed draft — optional if uploading handwritten photos)'}
                </label>
                <textarea
                  rows={q.subject === 'Mathematics' ? 4 : 3}
                  disabled={isSubmitted}
                  value={responses[q.questionId] || ''}
                  onChange={(e) => handleResponseChange(q.questionId, e.target.value)}
                  placeholder="Write your step-by-step response in Bangla or English..."
                  className="w-full p-3.5 rounded-xl border border-slate-300 bg-white disabled:bg-slate-50 text-sm font-bengali focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Official Marking Rubric (Unlocked ONLY after Submit!) */}
              {isSubmitted && rubric && (
                <div className="mt-3 p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">
                      Official Solution &amp; Marking Rubric
                    </span>
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-bold text-slate-700">Self-Score:</label>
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
                        className="w-20 px-2.5 py-1 rounded-lg border border-emerald-300 bg-white text-xs font-mono font-bold text-slate-900"
                      />
                      <span className="text-xs text-slate-500 font-mono">/ {q.marks}</span>
                    </div>
                  </div>
                  <div className="text-sm text-slate-800 bg-white p-3 rounded-lg border border-emerald-100">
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
    </div>
  );
};
