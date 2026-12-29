import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Circle,
  Flame,
  Target,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePortalData } from '../../context/PortalDataContext';
import {
  classifyMeritZone,
  computeSubjectAnalytics,
  getDaysUntilDate,
} from '../../utils/examEngine';
import { RichMathText } from '../common/RichMathText';

interface StudentDashboardProps {
  onNavigate: (tab: 'dashboard' | 'roadmap' | 'arena' | 'analytics' | 'resources') => void;
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({ onNavigate }) => {
  const { user } = useAuth();
  const { batches, exams, studyPlans, attempts, myProgress, onToggleStudyTask } = usePortalData();

  const primaryBatch = useMemo(() => {
    if (!user) return batches[0];
    return batches.find((b) => user.batchIds.includes(b.batchId)) || batches[0];
  }, [batches, user]);

  const examDate = primaryBatch?.examDate || user?.targetExamDate || '2027-02-25';
  const daysRemaining = getDaysUntilDate(examDate);

  const activePlan = useMemo(() => {
    if (!primaryBatch) return studyPlans[0];
    return studyPlans.find((p) => p.batchId === primaryBatch.batchId) || studyPlans[0];
  }, [studyPlans, primaryBatch]);

  const myAttempts = useMemo(
    () =>
      attempts
        .filter((a) => a.uid === user?.uid)
        .sort((a, b) => Date.parse(b.submittedAt || b.updatedAt) - Date.parse(a.submittedAt || a.updatedAt)),
    [attempts, user],
  );

  const finalizedAttempts = useMemo(
    () => myAttempts.filter((a) => a.status === 'submitted' || a.status === 'graded'),
    [myAttempts],
  );

  const { bySubject, weakestSubject } = useMemo(() => computeSubjectAnalytics(myAttempts), [myAttempts]);

  // Calculate roadmap totals and today's focus day (first day with incomplete tasks)
  const { totalTasks, completedTasksCount, todayDay } = useMemo(() => {
    if (!activePlan) return { totalTasks: 0, completedTasksCount: 0, todayDay: null };
    const allTasks = activePlan.days.flatMap((d) => d.blocks.flatMap((b) => b.tasks));
    const completedSet = new Set(myProgress.completedTaskIds);
    const done = allTasks.filter((t) => completedSet.has(t.id)).length;
    const nextDay =
      activePlan.days.find((d) => d.blocks.some((b) => b.tasks.some((t) => !completedSet.has(t.id)))) ||
      activePlan.days[activePlan.days.length - 1] ||
      null;
    return { totalTasks: allTasks.length, completedTasksCount: done, todayDay: nextDay };
  }, [activePlan, myProgress.completedTaskIds]);

  const roadmapPct = totalTasks > 0 ? Math.round((completedTasksCount / totalTasks) * 100) : 0;
  const activeMistakesCount = myProgress.mistakeQuestionIds.length;

  const latestGraded = finalizedAttempts.find((a) => a.format === 'mcq' || a.status === 'graded');
  const latestMerit = latestGraded ? classifyMeritZone(latestGraded.score, latestGraded.maxScore) : null;

  return (
    <div className="space-y-6">
      {/* Hero Exam Countdown Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-indigo-900 via-indigo-800 to-slate-900 text-white p-6 sm:p-7 shadow-lg">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-indigo-100">
              <Calendar className="w-3.5 h-3.5 text-amber-300" />
              {primaryBatch?.name || 'BBS SA / JSA 2026–2027 Intensive'}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Welcome back, {user?.name?.split(' ')[0] || 'Candidate'}
            </h1>
            <p className="text-sm text-indigo-100/85 leading-relaxed">
              Target <strong className="text-white">65–72.5 / 80 (Safe Merit Zone)</strong> under BBS Schedule-2.
              Statutory pass floor is 40/80 (50%); Bangla &amp; English lock in 50% of total marks.
            </p>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="bg-white/10 backdrop-blur-xs border border-white/15 rounded-2xl px-5 py-3.5 text-center min-w-[132px]">
              <div className="text-3xl sm:text-4xl font-extrabold tabular-nums text-amber-300">{daysRemaining}</div>
              <div className="text-[11px] uppercase tracking-wider font-semibold text-indigo-200 mt-0.5">
                Days to Exam
              </div>
              <div className="text-[11px] text-indigo-300/90 font-mono mt-0.5">{examDate}</div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('arena')}
              className="px-4 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition flex items-center gap-2 shadow-md cursor-pointer"
            >
              Start Mock
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Study Streak</span>
            <Flame className="w-4 h-4 text-orange-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl sm:text-3xl font-extrabold tabular-nums text-slate-900">
              {myProgress.streakDays}
            </span>
            <span className="text-xs font-medium text-slate-500">days active</span>
          </div>
          <div className="mt-2 text-[11px] text-slate-500">
            Last check-in: <span className="font-mono">{myProgress.lastStudyDate || 'Today'}</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>25-Day Roadmap</span>
            <BookOpen className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl sm:text-3xl font-extrabold tabular-nums text-slate-900">{roadmapPct}%</span>
            <span className="text-xs font-medium text-slate-500">
              ({completedTasksCount}/{totalTasks})
            </span>
          </div>
          <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div className="h-full bg-indigo-600 rounded-full transition-all" style={{ width: `${roadmapPct}%` }} />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Latest Score</span>
            <Award className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl sm:text-3xl font-extrabold tabular-nums text-slate-900">
              {latestGraded ? latestGraded.score : '—'}
            </span>
            {latestGraded && <span className="text-xs font-medium text-slate-500">/ {latestGraded.maxScore}</span>}
          </div>
          <div className="mt-2">
            {latestMerit ? (
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                  latestMerit.tier === 'merit'
                    ? 'bg-emerald-50 text-emerald-700'
                    : latestMerit.tier === 'pass'
                      ? 'bg-amber-50 text-amber-700'
                      : 'bg-rose-50 text-rose-700'
                }`}
              >
                {latestMerit.label}
              </span>
            ) : (
              <span className="text-[11px] text-slate-400">No graded mock yet</span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('analytics')}
          className="text-left bg-white hover:border-rose-300 transition rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Mistake Vault</span>
            <Target className="w-4 h-4 text-rose-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl sm:text-3xl font-extrabold tabular-nums text-rose-600">
              {activeMistakesCount}
            </span>
            <span className="text-xs font-medium text-slate-500">pending re-drill</span>
          </div>
          <div className="mt-2 text-[11px] text-rose-600 font-semibold flex items-center gap-1">
            Clear with 2× streak <ArrowRight className="w-3 h-3" />
          </div>
        </button>
      </div>

      {/* Main 2-Column Content: Weakest Subject Alert + Today's Tasks */}
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left: Weakest Subject Alert + Subject Strength Bars */}
        <div className="lg:col-span-5 space-y-5">
          <div
            className={`rounded-2xl p-5 border shadow-xs ${
              weakestSubject
                ? 'bg-gradient-to-br from-rose-50 via-white to-amber-50/40 border-rose-200'
                : 'bg-white border-slate-200'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-rose-600">
                    Weakest Subject Alert
                  </div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    {weakestSubject ? weakestSubject.subject : 'Take Your First Mock Test'}
                  </h2>
                </div>
              </div>
              {weakestSubject && (
                <span className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold tabular-nums">
                  {weakestSubject.avgScorePct}%
                </span>
              )}
            </div>

            <p className="mt-3 text-sm text-slate-600 leading-relaxed">
              {weakestSubject
                ? weakestSubject.reason
                : 'Complete Mock Test 3 (70 MCQs) or Mock Test 1 (Written) to unlock automatic subject-wise weakness detection and Mistake Vault drills.'}
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate(activeMistakesCount > 0 ? 'analytics' : 'arena')}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer"
              >
                {activeMistakesCount > 0 ? 'Drill Mistake Vault Now' : 'Launch Diagnostic Mock'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('resources')}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold transition cursor-pointer"
              >
                Open BBS Study Sheets
              </button>
            </div>
          </div>

          {/* Subject-wise Mini Breakdown */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-indigo-600" />
                Subject Readiness Snapshot
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('analytics')}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
              >
                Full Analytics →
              </button>
            </div>
            <div className="space-y-3.5">
              {bySubject.map((item) => (
                <div key={item.subject}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-slate-700">{item.subject}</span>
                    <span className="font-mono font-bold text-slate-800">
                      {item.attemptsCount > 0 ? `${item.avgScorePct}%` : 'No data'}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        item.avgScorePct >= 81
                          ? 'bg-emerald-500'
                          : item.avgScorePct >= 50
                            ? 'bg-indigo-500'
                            : item.attemptsCount > 0
                              ? 'bg-rose-500'
                              : 'bg-slate-200'
                      }`}
                      style={{ width: `${Math.max(4, item.avgScorePct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Today's Assigned Study Tasks + Recent Mock Scores */}
        <div className="lg:col-span-7 space-y-5">
          {/* Today's Study Tasks */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                  Today&apos;s Sprint Assignment
                </div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {todayDay ? `Day ${todayDay.dayNumber} (${todayDay.dateLabel}) — ${todayDay.phase}` : '25-Day Roadmap Complete!'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('roadmap')}
                className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
              >
                View All 25 Days →
              </button>
            </div>

            {todayDay?.milestone && (
              <div className="mb-3 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
                Milestone: {todayDay.milestone}
              </div>
            )}

            <div className="space-y-2.5">
              {todayDay?.blocks.map((block) =>
                block.tasks.map((task) => {
                  const done = myProgress.completedTaskIds.includes(task.id);
                  return (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => onToggleStudyTask(task.id)}
                      className={`w-full text-left p-3.5 rounded-xl border transition flex items-start gap-3 cursor-pointer ${
                        done
                          ? 'bg-emerald-50/60 border-emerald-200 text-slate-500'
                          : 'bg-slate-50/70 hover:bg-indigo-50/40 border-slate-200 text-slate-800'
                      }`}
                    >
                      {done ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <Circle className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-0.5">
                          <span className="text-[11px] font-bold uppercase tracking-wide text-indigo-700">
                            {block.subject}
                          </span>
                          <span className="text-[11px] text-slate-400 font-mono">{block.durationHours}h</span>
                          {task.resourceTag && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600">
                              {task.resourceTag}
                            </span>
                          )}
                        </div>
                        <div className={`text-sm ${done ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                          <RichMathText text={task.text} />
                        </div>
                      </div>
                    </button>
                  );
                }),
              )}
            </div>
          </div>

          {/* Recent Mock Scores */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-900">Recent Mock Test Attempts</h3>
              <span className="text-xs text-slate-500">{exams.length} published mocks available</span>
            </div>

            {myAttempts.length === 0 ? (
              <div className="text-center py-7 px-4 bg-slate-50 rounded-xl border border-dashed border-slate-300">
                <p className="text-sm text-slate-600 font-medium">No mock test attempts recorded yet.</p>
                <button
                  type="button"
                  onClick={() => onNavigate('arena')}
                  className="mt-3 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 cursor-pointer"
                >
                  Open Mock Test Arena
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {myAttempts.slice(0, 4).map((att) => {
                  const merit = classifyMeritZone(att.score, att.maxScore);
                  return (
                    <div key={att.attemptId} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 truncate">{att.examTitle}</div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
                          <span className="uppercase font-bold text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                            {att.format}
                          </span>
                          <span>
                            {att.status === 'in_progress'
                              ? 'In Progress'
                              : att.status === 'submitted' && att.format === 'written'
                                ? 'Submitted (Awaiting Admin Grading)'
                                : `Completed ${new Date(att.submittedAt || att.updatedAt).toLocaleDateString()}`}
                          </span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        {att.status === 'in_progress' ? (
                          <button
                            type="button"
                            onClick={() => onNavigate('arena')}
                            className="px-3 py-1.5 rounded-lg bg-amber-100 text-amber-800 text-xs font-bold cursor-pointer"
                          >
                            Resume
                          </button>
                        ) : att.format === 'written' && att.status === 'submitted' ? (
                          <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold">
                            Self-Grade Ready
                          </span>
                        ) : (
                          <div>
                            <div className="text-sm font-extrabold font-mono text-slate-900">
                              {att.score} / {att.maxScore}
                            </div>
                            <div
                              className={`text-[11px] font-semibold ${
                                merit.tier === 'merit'
                                  ? 'text-emerald-600'
                                  : merit.tier === 'pass'
                                    ? 'text-amber-600'
                                    : 'text-rose-600'
                              }`}
                            >
                              {merit.pct}%
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
