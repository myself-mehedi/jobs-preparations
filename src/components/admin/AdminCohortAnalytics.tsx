import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertOctagon, Award, BarChart3, Trophy, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePortalData } from '../../context/PortalDataContext';
import { computeMostMissedQuestions } from '../../lib/portalService';
import { MostMissedQuestionStat } from '../../types/portal';
import { classifyMeritZone } from '../../utils/examEngine';
import { RichMathText } from '../common/RichMathText';

export const AdminCohortAnalytics: React.FC = () => {
  const { backendMode } = useAuth();
  const { allUsers, exams, attempts, allProgress } = usePortalData();
  const [mostMissed, setMostMissed] = useState<MostMissedQuestionStat[]>([]);
  const [loadingMissed, setLoadingMissed] = useState(false);

  const students = useMemo(() => allUsers.filter((u) => u.role === 'student'), [allUsers]);
  const scoredAttempts = useMemo(
    () =>
      attempts.filter(
        (a) => (a.format === 'mcq' && a.status === 'submitted') || a.status === 'graded',
      ),
    [attempts],
  );

  // Average score % per mock exam
  const mockAverageData = useMemo(() => {
    return exams.map((exam) => {
      const relevant = scoredAttempts.filter((a) => a.examId === exam.examId);
      const avgPct =
        relevant.length > 0
          ? Math.round(
              relevant.reduce((sum, a) => sum + (a.maxScore > 0 ? (a.score / a.maxScore) * 100 : 0), 0) /
                relevant.length,
            )
          : 0;
      const avgScore =
        relevant.length > 0
          ? Number((relevant.reduce((sum, a) => sum + a.score, 0) / relevant.length).toFixed(1))
          : 0;
      return {
        name: exam.title.length > 26 ? `${exam.title.slice(0, 26)}…` : exam.title,
        fullTitle: exam.title,
        avgPct,
        avgScore,
        attempts: relevant.length,
      };
    });
  }, [exams, scoredAttempts]);

  // Cohort Leaderboard Rankings
  const leaderboard = useMemo(() => {
    return students
      .map((st) => {
        const myScored = scoredAttempts.filter((a) => a.uid === st.uid);
        const avgPct =
          myScored.length > 0
            ? Math.round(
                myScored.reduce((sum, a) => sum + (a.maxScore > 0 ? (a.score / a.maxScore) * 100 : 0), 0) /
                  myScored.length,
              )
            : 0;
        const bestScorePct =
          myScored.length > 0
            ? Math.max(...myScored.map((a) => (a.maxScore > 0 ? Math.round((a.score / a.maxScore) * 100) : 0)))
            : 0;
        const streak = allProgress[st.uid]?.streakDays || 0;
        const activeMistakes = allProgress[st.uid]?.mistakeQuestionIds.length || 0;
        return {
          uid: st.uid,
          name: st.name,
          email: st.email,
          attemptsCount: myScored.length,
          avgPct,
          bestScorePct,
          streak,
          activeMistakes,
        };
      })
      .sort((a, b) => b.avgPct - a.avgPct || b.attemptsCount - a.attemptsCount);
  }, [students, scoredAttempts, allProgress]);

  useEffect(() => {
    let cancelled = false;
    setLoadingMissed(true);
    computeMostMissedQuestions(backendMode, attempts, exams)
      .then((res) => {
        if (!cancelled) setMostMissed(res);
      })
      .finally(() => {
        if (!cancelled) setLoadingMissed(false);
      });
    return () => {
      cancelled = true;
    };
  }, [backendMode, attempts, exams]);

  const meritZoneCount = leaderboard.filter((r) => r.avgPct >= 81).length;
  const cohortAvgPct =
    scoredAttempts.length > 0
      ? Math.round(
          scoredAttempts.reduce((sum, a) => sum + (a.maxScore > 0 ? (a.score / a.maxScore) * 100 : 0), 0) /
            scoredAttempts.length,
        )
      : 0;
  const pendingWrittenCount = attempts.filter((a) => a.format === 'written' && a.status === 'submitted').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs">
        <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
          Teaching Gaps &amp; Cohort Intelligence
        </span>
        <h1 className="text-2xl font-extrabold text-slate-900 mt-1">Cohort Analytics</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Monitor average mock scores, live student leaderboard rankings, and the Most Missed Questions across all batches.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Registered Students</span>
            <Users className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-3xl font-extrabold font-mono text-slate-900">{students.length}</div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Cohort Average</span>
            <BarChart3 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-3xl font-extrabold font-mono text-slate-900">{cohortAvgPct}%</div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Safe Merit (&ge;81%)</span>
            <Trophy className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 text-3xl font-extrabold font-mono text-emerald-700">
            {meritZoneCount}/{students.length}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Pending Written Scripts</span>
            <Award className="w-4 h-4 text-rose-500" />
          </div>
          <div className="mt-2 text-3xl font-extrabold font-mono text-rose-600">{pendingWrittenCount}</div>
        </div>
      </div>

      {/* Charts + Leaderboard */}
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Average Scores per Mock */}
        <div className="lg:col-span-6 bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
          <h2 className="text-sm font-extrabold text-slate-900">Average Score (%) per Mock Test</h2>
          <p className="text-xs text-slate-500 mb-4">Benchmarked against 50% Statutory Pass &amp; 81% Safe Merit</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={mockAverageData} margin={{ top: 10, right: 16, left: -12, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <ReferenceLine y={81} stroke="#059669" strokeDasharray="4 4" />
                <ReferenceLine y={50} stroke="#f59e0b" strokeDasharray="4 4" />
                <Bar dataKey="avgPct" name="Avg Score %" fill="#4f46e5" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Leaderboard Rankings */}
        <div className="lg:col-span-6 bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
          <h2 className="text-sm font-extrabold text-slate-900 mb-3 flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-500" />
            Cohort Leaderboard Rankings
          </h2>
          {leaderboard.length === 0 ? (
            <p className="text-xs text-slate-500">No students registered yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                    <th className="py-2 pr-2">#</th>
                    <th className="py-2 px-2">Student</th>
                    <th className="py-2 px-2">Avg %</th>
                    <th className="py-2 px-2">Mocks</th>
                    <th className="py-2 pl-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {leaderboard.map((row, idx) => {
                    const merit = classifyMeritZone(row.avgPct, 100);
                    return (
                      <tr key={row.uid}>
                        <td className="py-2.5 pr-2 font-mono font-extrabold text-slate-500">#{idx + 1}</td>
                        <td className="py-2.5 px-2">
                          <div className="font-bold text-slate-900">{row.name}</div>
                          <div className="text-[10px] text-slate-400">
                            Streak {row.streak}d • {row.activeMistakes} mistakes
                          </div>
                        </td>
                        <td className="py-2.5 px-2 font-mono font-extrabold text-slate-900">{row.avgPct}%</td>
                        <td className="py-2.5 px-2 font-mono text-slate-600">{row.attemptsCount}</td>
                        <td className="py-2.5 pl-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              merit.tier === 'merit'
                                ? 'bg-emerald-100 text-emerald-800'
                                : merit.tier === 'pass'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {merit.tier === 'merit' ? 'Merit Zone' : merit.tier === 'pass' ? 'Pass' : 'Needs Support'}
                          </span>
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

      {/* Most Missed Questions Table */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <AlertOctagon className="w-4 h-4 text-rose-600" />
              Most Missed Questions Across Cohort (Teaching Gaps)
            </h2>
            <p className="text-xs text-slate-500">
              Ranked by miss frequency across submitted MCQ exams — push targeted Diagnostic Guides to patch these topics.
            </p>
          </div>
        </div>

        {loadingMissed ? (
          <p className="text-xs text-slate-400">Computing cohort miss matrix...</p>
        ) : mostMissed.length === 0 ? (
          <p className="text-xs text-slate-500">No missed MCQ statistics recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {mostMissed.map((item) => (
              <div key={item.questionId} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 text-[11px] font-bold">
                      {item.subject}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">{item.topic}</span>
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    <RichMathText text={item.prompt} />
                  </div>
                </div>
                <div className="shrink-0 flex items-center gap-3">
                  <div className="text-right">
                    <div className="text-sm font-extrabold font-mono text-rose-600">{item.missRatePct}% missed</div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {item.wrongCount} / {item.attemptsCount} wrong
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
