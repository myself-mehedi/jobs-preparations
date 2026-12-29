import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileCheck2,
  FileEdit,
  Play,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePortalData } from '../../context/PortalDataContext';
import { Exam } from '../../types/portal';
import { classifyMeritZone } from '../../utils/examEngine';
import { McqExamRunner } from './McqExamRunner';
import { WrittenExamRunner } from './WrittenExamRunner';

export const MockTestArena: React.FC = () => {
  const { user } = useAuth();
  const { exams, attempts } = usePortalData();
  const [formatFilter, setFormatFilter] = useState<'all' | 'mcq' | 'written'>('all');
  const [activeExam, setActiveExam] = useState<Exam | null>(null);

  const visibleExams = useMemo(() => {
    return exams
      .filter((e) => e.status === 'published')
      .filter((e) => formatFilter === 'all' || e.format === formatFilter);
  }, [exams, formatFilter]);

  const attemptByExam = useMemo(() => {
    const map = new Map(
      attempts.filter((a) => a.uid === user?.uid).map((a) => [a.examId, a]),
    );
    return map;
  }, [attempts, user]);

  if (activeExam) {
    if (activeExam.format === 'mcq') {
      return <McqExamRunner exam={activeExam} onExit={() => setActiveExam(null)} />;
    }
    return <WrittenExamRunner exam={activeExam} onExit={() => setActiveExam(null)} />;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            Server-Timed Examination Engine
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">Mock Test Arena</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Dual-format BBS readiness: Clause-13 MCQ Screening (-0.25/-0.50 negative marking) &amp; Schedule-2 Written (80 Marks / 90 Min).
          </p>
        </div>

        <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-bold shrink-0">
          {(['all', 'mcq', 'written'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFormatFilter(f)}
              className={`px-4 py-2 rounded-lg uppercase tracking-wide transition cursor-pointer ${
                formatFilter === f ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              {f === 'all' ? 'All Mocks' : f}
            </button>
          ))}
        </div>
      </div>

      {/* Exam Cards Grid */}
      {visibleExams.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 border border-slate-200 text-center text-slate-500">
          No published mock exams match this filter yet.
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {visibleExams.map((exam) => {
            const att = attemptByExam.get(exam.examId);
            const isMcq = exam.format === 'mcq';
            const merit = att && (att.status === 'graded' || (att.status === 'submitted' && isMcq))
              ? classifyMeritZone(att.score, att.maxScore)
              : null;

            return (
              <div
                key={exam.examId}
                className="bg-white rounded-2xl border border-slate-200 shadow-xs hover:shadow-md hover:border-indigo-300 transition flex flex-col justify-between overflow-hidden"
              >
                <div className="p-5 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-extrabold uppercase tracking-wide ${
                        isMcq ? 'bg-indigo-100 text-indigo-800' : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {isMcq ? <FileCheck2 className="w-3.5 h-3.5" /> : <FileEdit className="w-3.5 h-3.5" />}
                      {isMcq ? 'MCQ Screening' : 'Written Paper'}
                    </span>

                    {att ? (
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                          att.status === 'in_progress'
                            ? 'bg-amber-100 text-amber-800'
                            : att.status === 'graded'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-sky-100 text-sky-800'
                        }`}
                      >
                        {att.status === 'in_progress'
                          ? 'In Progress'
                          : att.status === 'graded'
                            ? 'Graded'
                            : 'Submitted'}
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold text-slate-400">Not Attempted</span>
                    )}
                  </div>

                  <div>
                    <h2 className="text-base font-extrabold text-slate-900 leading-snug">{exam.title}</h2>
                    {exam.subtitle && <p className="text-xs text-slate-500 mt-1 leading-relaxed">{exam.subtitle}</p>}
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                      <div className="text-xs font-extrabold font-mono text-slate-900">{exam.durationMin}m</div>
                      <div className="text-[10px] text-slate-500 font-semibold">Duration</div>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                      <div className="text-xs font-extrabold font-mono text-slate-900">{exam.totalMarks}</div>
                      <div className="text-[10px] text-slate-500 font-semibold">Marks</div>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                      <div className="text-xs font-extrabold font-mono text-rose-700">
                        {exam.negativeMark > 0 ? `-${exam.negativeMark}` : 'None'}
                      </div>
                      <div className="text-[10px] text-slate-500 font-semibold">Neg. Mark</div>
                    </div>
                  </div>

                  {merit && att && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-600">Your Score</span>
                      <span className="font-mono font-extrabold text-slate-900">
                        {att.score}/{att.maxScore} ({merit.pct}%)
                      </span>
                    </div>
                  )}
                </div>

                <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500 flex items-center gap-1">
                    {isMcq ? (
                      <>
                        <ShieldAlert className="w-3.5 h-3.5 text-indigo-500" />
                        Server-locked key
                      </>
                    ) : (
                      <>
                        <Clock className="w-3.5 h-3.5 text-emerald-600" />
                        Rubric + Upload
                      </>
                    )}
                  </span>

                  <button
                    type="button"
                    onClick={() => setActiveExam(exam)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                      att?.status === 'in_progress'
                        ? 'bg-amber-500 hover:bg-amber-600 text-white'
                        : att
                          ? 'bg-slate-900 hover:bg-slate-800 text-white'
                          : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                    }`}
                  >
                    {att?.status === 'in_progress' ? (
                      <>
                        <RotateCcw className="w-3.5 h-3.5" /> Resume Exam
                      </>
                    ) : att ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" /> View Solution / Rubric
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" /> Start Exam
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
