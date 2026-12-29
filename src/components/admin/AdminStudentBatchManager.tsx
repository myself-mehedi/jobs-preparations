import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  FolderPlus,
  RotateCcw,
  Search,
  Users,
} from 'lucide-react';
import { usePortalData } from '../../context/PortalDataContext';
import { Batch } from '../../types/portal';

function getDaysInactive(lastActiveIso: string): number {
  const ms = Date.parse(lastActiveIso);
  if (Number.isNaN(ms)) return 0;
  return Math.max(0, Math.floor((Date.now() - ms) / (1000 * 60 * 60 * 24)));
}

export const AdminStudentBatchManager: React.FC = () => {
  const {
    batches,
    allUsers,
    attempts,
    allProgress,
    onSaveBatch,
    onUpdateStudentBatches,
    onResetAttempt,
  } = usePortalData();

  const [search, setSearch] = useState('');
  const [batchFilter, setBatchFilter] = useState<string>('ALL');
  const [inactiveOnly, setInactiveOnly] = useState(false);
  const [expandedUid, setExpandedUid] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Create Batch modal / form
  const [showNewBatch, setShowNewBatch] = useState(false);
  const [batchName, setBatchName] = useState('');
  const [batchCode, setBatchCode] = useState('');
  const [batchDate, setBatchDate] = useState('2027-03-15');
  const [batchDesc, setBatchDesc] = useState('');

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  const students = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allUsers
      .filter((u) => u.role === 'student')
      .filter((u) => {
        if (batchFilter !== 'ALL' && !u.batchIds.includes(batchFilter)) return false;
        if (inactiveOnly && getDaysInactive(u.lastActiveAt) < 3) return false;
        if (!q) return true;
        return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
      });
  }, [allUsers, batchFilter, inactiveOnly, search]);

  const inactiveCount = useMemo(
    () => allUsers.filter((u) => u.role === 'student' && getDaysInactive(u.lastActiveAt) >= 3).length,
    [allUsers],
  );

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchName.trim()) return;
    const batch: Batch = {
      batchId: batchName.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Date.now().toString(36).slice(-3),
      name: batchName.trim(),
      code: batchCode.trim() || 'BATCH-27',
      examDate: batchDate,
      description: batchDesc.trim() || 'Custom exam preparation batch.',
      totalMarks: 80,
      passMark: 40,
      safeMeritMark: 65,
      createdAt: new Date().toISOString(),
    };
    await onSaveBatch(batch);
    setBatchName('');
    setBatchCode('');
    setBatchDesc('');
    setShowNewBatch(false);
    notify(`Created batch "${batch.name}".`);
  };

  const toggleStudentBatch = async (uid: string, currentBatches: string[], targetBatchId: string) => {
    const has = currentBatches.includes(targetBatchId);
    const next = has ? currentBatches.filter((b) => b !== targetBatchId) : [...currentBatches, targetBatchId];
    await onUpdateStudentBatches(uid, next);
    notify('Updated student batch assignment.');
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          {toast}
        </div>
      )}

      {/* Header */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            Access Control &amp; Cohort Operations
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">Student &amp; Batch Manager</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Assign students to exam batches, flag inactive learners (&ge;3 days), and reset locked exam attempts.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNewBatch((v) => !v)}
          className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer shrink-0"
        >
          <FolderPlus className="w-4 h-4" />
          Create Exam Batch
        </button>
      </div>

      {/* Create Batch Form */}
      {showNewBatch && (
        <form onSubmit={handleCreateBatch} className="bg-white rounded-2xl p-5 border border-indigo-200 shadow-xs grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <input
            type="text"
            required
            value={batchName}
            onChange={(e) => setBatchName(e.target.value)}
            placeholder="Batch Name (e.g. DU Admission / BCS 48th)"
            className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
          />
          <input
            type="text"
            value={batchCode}
            onChange={(e) => setBatchCode(e.target.value)}
            placeholder="Code (e.g. BBS-2027)"
            className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono"
          />
          <input
            type="date"
            value={batchDate}
            onChange={(e) => setBatchDate(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
          >
            Save Batch
          </button>
          <input
            type="text"
            value={batchDesc}
            onChange={(e) => setBatchDesc(e.target.value)}
            placeholder="Batch description / syllabus target..."
            className="sm:col-span-2 lg:col-span-4 px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </form>
      )}

      {/* Batch Cards */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {batches.map((b) => {
          const memberCount = allUsers.filter((u) => u.role === 'student' && u.batchIds.includes(b.batchId)).length;
          return (
            <div key={b.batchId} className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-mono text-[11px] font-bold">
                  {b.code}
                </span>
                <span className="text-xs font-bold text-slate-600 inline-flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-indigo-500" />
                  {memberCount} students
                </span>
              </div>
              <h3 className="text-sm font-extrabold text-slate-900">{b.name}</h3>
              <p className="text-xs text-slate-500 line-clamp-2">{b.description}</p>
              <div className="pt-1 flex items-center justify-between text-[11px] font-mono text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  Exam: {b.examDate}
                </span>
                <span>Merit: {b.safeMeritMark}/{b.totalMarks}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Student Roster & Attempt Reset Table */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student by name or email..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={batchFilter}
              onChange={(e) => setBatchFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold"
            >
              <option value="ALL">All Batches</option>
              {batches.map((b) => (
                <option key={b.batchId} value={b.batchId}>
                  {b.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setInactiveOnly((v) => !v)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer ${
                inactiveOnly
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-rose-50 text-rose-700 border-rose-200'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              Inactive Flagged ({inactiveCount})
            </button>
          </div>
        </div>

        {students.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-500">No students match this filter.</div>
        ) : (
          <div className="space-y-3">
            {students.map((st) => {
              const daysOff = getDaysInactive(st.lastActiveAt);
              const isInactive = daysOff >= 3;
              const stAttempts = attempts.filter((a) => a.uid === st.uid);
              const prog = allProgress[st.uid];
              const isOpen = expandedUid === st.uid;

              return (
                <div
                  key={st.uid}
                  className={`rounded-xl border transition ${
                    isInactive ? 'border-rose-200 bg-rose-50/20' : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900">{st.name}</span>
                        {isInactive ? (
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-extrabold uppercase">
                            Inactive {daysOff}d
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 font-mono">{st.email}</div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 pt-1">
                        <span>Streak: <strong>{prog?.streakDays || 0}d</strong></span>
                        <span>Roadmap Tasks: <strong>{prog?.completedTaskIds.length || 0}</strong></span>
                        <span>Active Mistakes: <strong className="text-rose-600">{prog?.mistakeQuestionIds.length || 0}</strong></span>
                        <span>Attempts: <strong>{stAttempts.length}</strong></span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {batches.map((b) => {
                        const assigned = st.batchIds.includes(b.batchId);
                        return (
                          <button
                            key={b.batchId}
                            type="button"
                            onClick={() => toggleStudentBatch(st.uid, st.batchIds, b.batchId)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                              assigned
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white text-slate-500 border-slate-200 hover:border-indigo-300'
                            }`}
                          >
                            {assigned ? '✓ ' : '+ '}
                            {b.code}
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        onClick={() => setExpandedUid(isOpen ? null : st.uid)}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
                      >
                        {isOpen ? 'Hide Attempts' : `Manage Attempts (${stAttempts.length})`}
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-2">
                      {stAttempts.length === 0 ? (
                        <p className="text-xs text-slate-400">No attempts recorded for this student.</p>
                      ) : (
                        stAttempts.map((att) => (
                          <div
                            key={att.attemptId}
                            className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <span className="font-bold text-slate-900">{att.examTitle}</span>
                              <span className="ml-2 uppercase text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                                {att.status}
                              </span>
                              <span className="ml-2 font-mono text-slate-600">
                                Score: {att.score}/{att.maxScore}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                await onResetAttempt(att.attemptId);
                                notify(`Reset locked attempt for ${st.name} on "${att.examTitle}".`);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Reset Attempt
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
