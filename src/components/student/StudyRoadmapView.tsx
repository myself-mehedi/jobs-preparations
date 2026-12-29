import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Clock,
  ExternalLink,
  Flag,
  Flame,
} from 'lucide-react';
import { usePortalData } from '../../context/PortalDataContext';
import { ExamSubject } from '../../types/portal';
import { RichMathText } from '../common/RichMathText';

interface StudyRoadmapViewProps {
  onNavigate: (tab: 'dashboard' | 'roadmap' | 'arena' | 'analytics' | 'resources') => void;
}

const SUBJECT_STYLES: Record<ExamSubject, string> = {
  Mathematics: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Bangla: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  English: 'bg-sky-50 text-sky-700 border-sky-200',
  'GK & BBS': 'bg-amber-50 text-amber-800 border-amber-200',
};

export const StudyRoadmapView: React.FC<StudyRoadmapViewProps> = ({ onNavigate }) => {
  const { studyPlans, myProgress, onToggleStudyTask } = usePortalData();
  const [selectedPhase, setSelectedPhase] = useState<'all' | 1 | 2 | 3>('all');

  const plan = studyPlans[0];
  const completedSet = useMemo(() => new Set(myProgress.completedTaskIds), [myProgress.completedTaskIds]);

  const currentFocusDayNum = useMemo(() => {
    if (!plan) return 1;
    const found = plan.days.find((d) => d.blocks.some((b) => b.tasks.some((t) => !completedSet.has(t.id))));
    return found?.dayNumber || 1;
  }, [plan, completedSet]);

  // Mobile-friendly collapsible days: expand current day + next day by default so phone scroll stays fast
  const [expandedDays, setExpandedDays] = useState<number[]>(() => [currentFocusDayNum, currentFocusDayNum + 1]);

  const stats = useMemo(() => {
    if (!plan) return { total: 0, done: 0, pct: 0 };
    const allIds = plan.days.flatMap((d) => d.blocks.flatMap((b) => b.tasks.map((t) => t.id)));
    const done = allIds.filter((id) => completedSet.has(id)).length;
    return {
      total: allIds.length,
      done,
      pct: allIds.length > 0 ? Math.round((done / allIds.length) * 100) : 0,
    };
  }, [plan, completedSet]);

  if (!plan) {
    return (
      <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center text-slate-500 text-sm">
        No study plan published yet. Ask your Admin to seed the 25-Day BBS Sprint Plan.
      </div>
    );
  }

  const visibleDays = selectedPhase === 'all' ? plan.days : plan.days.filter((d) => d.phaseNumber === selectedPhase);

  const toggleDayOpen = (dayNumber: number) => {
    setExpandedDays((prev) =>
      prev.includes(dayNumber) ? prev.filter((n) => n !== dayNumber) : [...prev, dayNumber],
    );
  };

  const allExpanded = visibleDays.every((d) => expandedDays.includes(d.dayNumber));

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header & Progress Bar */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 sm:gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-indigo-600">
              <BookOpen className="w-3.5 h-3.5" />
              25-Day Intensive Sprint
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-0.5">{plan.title}</h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">{plan.subtitle}</p>
          </div>
          <div className="grid grid-cols-2 sm:flex items-center gap-2.5 sm:gap-4">
            <div className="px-3.5 py-2 rounded-xl bg-orange-50 border border-orange-200 flex items-center gap-2">
              <Flame className="w-5 h-5 text-orange-500 shrink-0" />
              <div>
                <div className="text-sm sm:text-base font-extrabold tabular-nums text-slate-900">{myProgress.streakDays}d</div>
                <div className="text-[10px] font-semibold uppercase text-orange-700">Streak</div>
              </div>
            </div>
            <div className="px-3.5 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-right">
              <div className="text-sm sm:text-base font-extrabold tabular-nums text-indigo-900">{stats.pct}%</div>
              <div className="text-[10px] font-semibold uppercase text-indigo-700">
                {stats.done}/{stats.total} Blocks
              </div>
            </div>
          </div>
        </div>

        <div className="mt-3.5 h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-indigo-600 to-emerald-500 rounded-full transition-all duration-300"
            style={{ width: `${stats.pct}%` }}
          />
        </div>

        {/* Horizontally Scrollable Phase Filters on Mobile */}
        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1 flex-1">
            {[
              { key: 'all' as const, label: 'All 25 Days' },
              { key: 1 as const, label: 'Phase 1 (D1–12)' },
              { key: 2 as const, label: 'Phase 2 (D13–20)' },
              { key: 3 as const, label: 'Phase 3 (D21–25)' },
            ].map((tab) => (
              <button
                key={String(tab.key)}
                type="button"
                onClick={() => setSelectedPhase(tab.key)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition shrink-0 cursor-pointer ${
                  selectedPhase === tab.key
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              setExpandedDays(allExpanded ? [currentFocusDayNum] : visibleDays.map((d) => d.dayNumber))
            }
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-[11px] font-bold text-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {allExpanded ? 'Collapse' : 'Expand All'}
          </button>
        </div>
      </div>

      {/* Collapsible Day Accordion Cards */}
      <div className="space-y-3">
        {visibleDays.map((day) => {
          const dayTasks = day.blocks.flatMap((b) => b.tasks);
          const dayDone = dayTasks.filter((t) => completedSet.has(t.id)).length;
          const allDayDone = dayTasks.length > 0 && dayDone === dayTasks.length;
          const isOpen = expandedDays.includes(day.dayNumber);
          const isCurrent = day.dayNumber === currentFocusDayNum;

          return (
            <div
              key={day.dayNumber}
              className={`bg-white rounded-2xl border shadow-xs overflow-hidden transition ${
                allDayDone
                  ? 'border-emerald-300'
                  : isCurrent
                    ? 'border-indigo-400 ring-1 ring-indigo-200'
                    : 'border-slate-200'
              }`}
            >
              <button
                type="button"
                onClick={() => toggleDayOpen(day.dayNumber)}
                className="w-full text-left px-4 sm:px-5 py-3.5 bg-slate-50/80 hover:bg-slate-100/70 transition flex items-center justify-between gap-2.5 cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center font-extrabold text-xs sm:text-sm tabular-nums shrink-0 ${
                      allDayDone ? 'bg-emerald-600 text-white' : 'bg-indigo-600 text-white'
                    }`}
                  >
                    D{day.dayNumber}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                        Day {day.dayNumber} <span className="font-semibold text-slate-500">• {day.dateLabel}</span>
                      </h3>
                      {isCurrent && (
                        <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-indigo-600 text-white">
                          TODAY
                        </span>
                      )}
                    </div>
                    {day.milestone && (
                      <div className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-amber-700 truncate">
                        <Flag className="w-3 h-3 shrink-0" />
                        <span className="truncate">{day.milestone}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-xs font-mono font-bold px-2 py-0.5 rounded-lg ${
                      allDayDone ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200/70 text-slate-700'
                    }`}
                  >
                    {dayDone}/{dayTasks.length}
                  </span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-slate-500" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-500" />
                  )}
                </div>
              </button>

              {isOpen && (
                <div className="p-3.5 sm:p-5 border-t border-slate-100 space-y-3">
                  <div className="grid md:grid-cols-2 gap-2.5 sm:gap-3">
                    {day.blocks.map((block) =>
                      block.tasks.map((task) => {
                        const checked = completedSet.has(task.id);
                        return (
                          <button
                            key={task.id}
                            type="button"
                            onClick={() => onToggleStudyTask(task.id)}
                            className={`min-h-[56px] text-left p-3.5 rounded-xl border transition active:scale-[0.99] flex items-start gap-3 cursor-pointer ${
                              checked
                                ? 'bg-emerald-50/50 border-emerald-200'
                                : 'bg-white hover:bg-slate-50 border-slate-200'
                            }`}
                          >
                            {checked ? (
                              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                            ) : (
                              <Circle className="w-5 h-5 text-slate-300 shrink-0 mt-0.5" />
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                                <span
                                  className={`text-[10px] sm:text-[11px] font-bold px-2 py-0.5 rounded-md border ${SUBJECT_STYLES[block.subject]}`}
                                >
                                  {block.subject}
                                </span>
                                <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400">
                                  <Clock className="w-3 h-3" />
                                  {block.durationHours}h
                                </span>
                              </div>
                              <div className={`text-xs sm:text-sm leading-relaxed ${checked ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                                <RichMathText text={task.text} />
                              </div>
                            </div>
                          </button>
                        );
                      }),
                    )}
                  </div>

                  {day.resourceLinks && day.resourceLinks.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {day.resourceLinks.map((link) => (
                        <button
                          key={link.label}
                          type="button"
                          onClick={() => onNavigate((link.tab as 'arena' | 'resources') || 'resources')}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-bold text-indigo-700 cursor-pointer"
                        >
                          {link.label}
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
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
