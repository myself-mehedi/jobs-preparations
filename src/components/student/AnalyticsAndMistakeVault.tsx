import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  CheckCircle2,
  Flame,
  Play,
  RotateCcw,
  ShieldCheck,
  Target,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePortalData } from '../../context/PortalDataContext';
import { EXAM_SUBJECTS, ExamSubject, MistakeItem } from '../../types/portal';
import { classifyMeritZone, computeSubjectAnalytics } from '../../utils/examEngine';
import { RichMathText } from '../common/RichMathText';

const OPTION_LABELS = ['A', 'B', 'C', 'D'] as const;

export const AnalyticsAndMistakeVault: React.FC = () => {
  const { user } = useAuth();
  const { attempts, myProgress, onRecordMistakePractice } = usePortalData();

  const [vaultTab, setVaultTab] = useState<'active' | 'mastered'>('active');
  const [subjectFilter, setSubjectFilter] = useState<'ALL' | ExamSubject>('ALL');

  // Interactive Mistake Practice Mode state
  const [practiceQueue, setPracticeQueue] = useState<MistakeItem[] | null>(null);
  const [practiceIndex, setPracticeIndex] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [practiceFeedback, setPracticeFeedback] = useState<{
    isCorrect: boolean;
    consecutive: number;
    clearedNow: boolean;
  } | null>(null);

  const myAttempts = useMemo(
    () =>
      attempts
        .filter((a) => a.uid === user?.uid && (a.status === 'submitted' || a.status === 'graded'))
        .sort((a, b) => Date.parse(a.submittedAt || a.updatedAt) - Date.parse(b.submittedAt || b.updatedAt)),
    [attempts, user],
  );

  const { bySubject, weakestSubject } = useMemo(() => computeSubjectAnalytics(myAttempts), [myAttempts]);

  const trendData = useMemo(
    () =>
      myAttempts
        .filter((a) => a.format === 'mcq' || a.status === 'graded')
        .map((a, i) => ({
          name: `Mock ${i + 1}`,
          title: a.examTitle,
          scorePct: a.maxScore > 0 ? Math.round((a.score / a.maxScore) * 100) : 0,
          raw: `${a.score}/${a.maxScore}`,
        })),
    [myAttempts],
  );

  const allMistakes = useMemo(() => Object.values(myProgress.mistakes || {}), [myProgress.mistakes]);
  const activeMistakes = useMemo(() => allMistakes.filter((m) => !m.mastered), [allMistakes]);
  const masteredMistakes = useMemo(() => allMistakes.filter((m) => m.mastered), [allMistakes]);

  const visibleMistakes = useMemo(() => {
    const base = vaultTab === 'active' ? activeMistakes : masteredMistakes;
    if (subjectFilter === 'ALL') return base;
    return base.filter((m) => m.subject === subjectFilter);
  }, [vaultTab, activeMistakes, masteredMistakes, subjectFilter]);

  const startPracticeSession = (items: MistakeItem[]) => {
    if (items.length === 0) return;
    setPracticeQueue(items);
    setPracticeIndex(0);
    setSelectedChoice(null);
    setPracticeFeedback(null);
  };

  const handlePracticeAnswer = async (choiceIdx: number) => {
    if (!practiceQueue || selectedChoice !== null) return;
    const item = practiceQueue[practiceIndex];
    const isCorrect = choiceIdx === item.correctIndex;
    setSelectedChoice(choiceIdx);
    const res = await onRecordMistakePractice(item.questionId, isCorrect);
    setPracticeFeedback({
      isCorrect,
      consecutive: res.consecutiveCorrect,
      clearedNow: res.clearedNow,
    });
  };

  const handleNextPractice = () => {
    if (!practiceQueue) return;
    if (practiceIndex + 1 < practiceQueue.length) {
      setPracticeIndex((i) => i + 1);
      setSelectedChoice(null);
      setPracticeFeedback(null);
    } else {
      setPracticeQueue(null);
      setSelectedChoice(null);
      setPracticeFeedback(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            Performance Diagnostics &amp; Active Recall
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">Analytics &amp; Mistake Vault</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Every wrong MCQ is queued automatically. Answer a question correctly <strong>twice in a row</strong> in Practice Mode to clear it.
          </p>
        </div>

        {activeMistakes.length > 0 && (
          <button
            type="button"
            onClick={() => startPracticeSession(activeMistakes)}
            className="px-5 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer shrink-0"
          >
            <Play className="w-4 h-4" />
            Start Mistake Practice ({activeMistakes.length} Active)
          </button>
        )}
      </div>

      {/* Interactive Mistake Practice Modal / Runner */}
      {practiceQueue && practiceQueue[practiceIndex] && (
        <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-6 shadow-xl border border-indigo-500/30 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
            <div className="flex items-center gap-2">
              <Target className="w-5 h-5 text-amber-400" />
              <span className="text-sm font-extrabold">
                Mistake Practice Mode — Question {practiceIndex + 1} of {practiceQueue.length}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="px-2.5 py-1 rounded-full bg-white/10 text-xs font-mono font-bold text-amber-300">
                Clear Rule: 2× Consecutive Correct
              </span>
              <button
                type="button"
                onClick={() => setPracticeQueue(null)}
                className="text-xs text-slate-300 hover:text-white underline cursor-pointer"
              >
                Exit Practice
              </button>
            </div>
          </div>

          {(() => {
            const current = practiceQueue[practiceIndex];
            const liveStreak = myProgress.mistakes?.[current.questionId]?.consecutiveCorrect ?? current.consecutiveCorrect;
            return (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/30 text-indigo-200 font-bold">
                    {current.subject} • {current.topic}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-slate-200 font-mono">
                    Current Streak: {liveStreak}/2
                  </span>
                </div>

                <div className="text-base sm:text-lg font-bold text-white leading-relaxed">
                  <RichMathText text={current.prompt} className="text-white" />
                </div>

                <div className="grid sm:grid-cols-2 gap-2.5">
                  {current.options.map((opt, idx) => {
                    const isPicked = selectedChoice === idx;
                    const isCorrectOpt = idx === current.correctIndex;
                    let btnStyle = 'bg-white/10 hover:bg-white/20 border-white/15 text-white';
                    if (selectedChoice !== null) {
                      if (isCorrectOpt) {
                        btnStyle = 'bg-emerald-500/30 border-emerald-400 text-emerald-100 font-bold';
                      } else if (isPicked) {
                        btnStyle = 'bg-rose-500/30 border-rose-400 text-rose-100';
                      } else {
                        btnStyle = 'bg-white/5 border-white/10 text-slate-400';
                      }
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={selectedChoice !== null}
                        onClick={() => handlePracticeAnswer(idx)}
                        className={`text-left p-3.5 rounded-xl border transition flex items-center gap-3 cursor-pointer ${btnStyle}`}
                      >
                        <span className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center font-mono text-xs font-extrabold shrink-0">
                          {OPTION_LABELS[idx]}
                        </span>
                        <span className="text-sm">
                          <RichMathText text={opt} className="text-inherit" />
                        </span>
                      </button>
                    );
                  })}
                </div>

                {practiceFeedback && (
                  <div
                    className={`p-4 rounded-xl border space-y-2 ${
                      practiceFeedback.isCorrect
                        ? 'bg-emerald-500/15 border-emerald-400/40'
                        : 'bg-rose-500/15 border-rose-400/40'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-sm font-extrabold">
                        {practiceFeedback.clearedNow ? (
                          <>
                            <ShieldCheck className="w-5 h-5 text-emerald-300" />
                            <span className="text-emerald-200">MASTERED &amp; CLEARED! (2/2 Consecutive Correct)</span>
                          </>
                        ) : practiceFeedback.isCorrect ? (
                          <>
                            <CheckCircle2 className="w-5 h-5 text-emerald-300" />
                            <span className="text-emerald-200">
                              Correct! Streak is now {practiceFeedback.consecutive}/2 — answer right once more next drill to clear.
                            </span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-5 h-5 text-rose-300" />
                            <span className="text-rose-200">Incorrect — Consecutive streak reset to 0/2.</span>
                          </>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={handleNextPractice}
                        className="px-4 py-2 rounded-xl bg-white text-slate-900 text-xs font-extrabold hover:bg-indigo-100 cursor-pointer"
                      >
                        {practiceIndex + 1 < practiceQueue.length ? 'Next Question →' : 'Finish Session'}
                      </button>
                    </div>
                    <div className="text-xs text-slate-200 bg-slate-950/50 p-3 rounded-lg">
                      <strong className="text-amber-300">Explanation: </strong>
                      <RichMathText text={current.explanation} className="text-slate-100" />
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* Recharts Visual Analytics Row */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Subject-Wise Score &amp; Accuracy (%)</h2>
              <p className="text-xs text-slate-500">Dashed line marks 81% BBS Safe Merit Zone target</p>
            </div>
            {weakestSubject && (
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                Focus: {weakestSubject.subject}
              </span>
            )}
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={bySubject} margin={{ top: 10, right: 16, left: -12, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="subject" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#475569' }} unit="%" />
                <Tooltip />
                <ReferenceLine y={81} stroke="#059669" strokeDasharray="4 4" label={{ value: 'Merit 81%', fontSize: 10, fill: '#059669', position: 'insideTopLeft' }} />
                <ReferenceLine y={50} stroke="#f59e0b" strokeDasharray="4 4" />
                <Bar dataKey="avgScorePct" name="Score %" fill="#4f46e5" radius={[8, 8, 0, 0]} />
                <Bar dataKey="avgAccuracyPct" name="Accuracy %" fill="#10b981" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
          <div className="mb-4">
            <h2 className="text-sm font-extrabold text-slate-900">Mock Test Progression Trend</h2>
            <p className="text-xs text-slate-500">Percentage score trajectory across completed mock tests</p>
          </div>
          {trendData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              Complete at least 1 graded mock test to chart your score progression.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData} margin={{ top: 10, right: 16, left: -12, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#475569' }} unit="%" />
                  <Tooltip />
                  <ReferenceLine y={81} stroke="#059669" strokeDasharray="4 4" />
                  <ReferenceLine y={50} stroke="#ef4444" strokeDasharray="4 4" />
                  <Line type="monotone" dataKey="scorePct" name="Score %" stroke="#4f46e5" strokeWidth={3} dot={{ r: 5 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Automated Mistake Vault Queue */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setVaultTab('active')}
              className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                vaultTab === 'active' ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              Active Mistake Queue ({activeMistakes.length})
            </button>
            <button
              type="button"
              onClick={() => setVaultTab('mastered')}
              className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                vaultTab === 'mastered' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              Mastered Archive ({masteredMistakes.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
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

        {visibleMistakes.length === 0 ? (
          <div className="text-center py-10 bg-slate-50 rounded-xl border border-dashed border-slate-200 text-sm text-slate-500">
            {vaultTab === 'active'
              ? 'Zero active mistakes in this filter! Complete an MCQ mock test or switch subject tabs.'
              : 'No mastered questions yet. Answer active mistakes correctly twice in a row to graduate them here.'}
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-3.5">
            {visibleMistakes.map((item) => (
              <div
                key={item.questionId}
                className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                  item.mastered ? 'bg-emerald-50/40 border-emerald-200' : 'bg-white border-slate-200'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800">
                      {item.subject} • {item.topic}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-bold">
                        Missed {item.wrongCount}×
                      </span>
                      <span
                        className={`text-[11px] font-mono px-2 py-0.5 rounded-full font-bold inline-flex items-center gap-1 ${
                          item.mastered
                            ? 'bg-emerald-100 text-emerald-800'
                            : item.consecutiveCorrect === 1
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <Flame className="w-3 h-3" />
                        {item.consecutiveCorrect}/2
                      </span>
                    </div>
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    <RichMathText text={item.prompt} />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <span className="text-[11px] text-slate-400 truncate max-w-[180px]">{item.examTitle}</span>
                  <button
                    type="button"
                    onClick={() => startPracticeSession([item])}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-indigo-600 text-white text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer"
                  >
                    {item.mastered ? <RotateCcw className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    {item.mastered ? 'Re-test' : 'Practice Now'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Attempt History Table */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs">
        <h2 className="text-sm font-extrabold text-slate-900 mb-3 flex items-center gap-2">
          <Award className="w-4 h-4 text-indigo-600" />
          Attempt History
        </h2>
        {myAttempts.length === 0 ? (
          <p className="text-xs text-slate-500">No submitted exams yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                  <th className="py-2.5 pr-4">Exam</th>
                  <th className="py-2.5 px-3">Format</th>
                  <th className="py-2.5 px-3">Score</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {myAttempts.map((att) => {
                  const merit = classifyMeritZone(att.score, att.maxScore);
                  return (
                    <tr key={att.attemptId}>
                      <td className="py-3 pr-4 font-bold text-slate-900">{att.examTitle}</td>
                      <td className="py-3 px-3 uppercase font-semibold text-slate-600">{att.format}</td>
                      <td className="py-3 px-3 font-mono font-bold text-slate-900">
                        {att.format === 'written' && att.status === 'submitted'
                          ? 'Pending Grade'
                          : `${att.score}/${att.maxScore} (${merit.pct}%)`}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            att.status === 'graded'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-indigo-100 text-indigo-800'
                          }`}
                        >
                          {att.status}
                        </span>
                      </td>
                      <td className="py-3 pl-3 text-slate-500 font-mono">
                        {new Date(att.submittedAt || att.updatedAt).toLocaleDateString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
