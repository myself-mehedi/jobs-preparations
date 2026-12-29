import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Eye,
  FileImage,
  FileText,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePortalData } from '../../context/PortalDataContext';
import { fetchExamAnswerKey, fetchPublicExamPaper } from '../../lib/portalService';
import {
  Attempt,
  DiagnosticGuide,
  EXAM_SUBJECTS,
  ExamAnswerKeyDoc,
  ExamPaperPublic,
  ExamSubject,
} from '../../types/portal';
import { classifyMeritZone } from '../../utils/examEngine';
import { RichMathText } from '../common/RichMathText';

export const AdminWrittenGradingAndDiagnostics: React.FC = () => {
  const { user } = useAuth();
  const {
    attempts,
    batches,
    allUsers,
    diagnostics,
    onGradeWrittenAttempt,
    onSaveDiagnostic,
    onDeleteDiagnostic,
  } = usePortalData();

  const [tab, setTab] = useState<'grading' | 'diagnostics'>('grading');
  const [toast, setToast] = useState<string | null>(null);

  // Written Grading state
  const writtenAttempts = useMemo(
    () =>
      attempts
        .filter((a) => a.format === 'written' && (a.status === 'submitted' || a.status === 'graded'))
        .sort((a, b) => (a.status === 'submitted' ? -1 : 1)),
    [attempts],
  );
  const [selectedAttemptId, setSelectedAttemptId] = useState<string | null>(null);
  const selectedAttempt: Attempt | null =
    writtenAttempts.find((a) => a.attemptId === selectedAttemptId) || writtenAttempts[0] || null;

  const [paper, setPaper] = useState<ExamPaperPublic | null>(null);
  const [rubric, setRubric] = useState<ExamAnswerKeyDoc | null>(null);
  const [sectionMarks, setSectionMarks] = useState<Record<ExamSubject, number>>({
    Bangla: 0,
    English: 0,
    Mathematics: 0,
    'GK & BBS': 0,
  });
  const [feedback, setFeedback] = useState('');
  const [publishingGrade, setPublishingGrade] = useState(false);

  // Diagnostic Publisher state
  const [diagTitle, setDiagTitle] = useState('');
  const [diagSummary, setDiagSummary] = useState('');
  const [diagFormat, setDiagFormat] = useState<'html' | 'markdown'>('html');
  const [diagTargetMode, setDiagTargetMode] = useState<'batch' | 'student'>('batch');
  const [diagBatchId, setDiagBatchId] = useState<string>(batches[0]?.batchId || 'bbs-sa-jsa-2027');
  const [diagStudentUid, setDiagStudentUid] = useState<string>('');
  const [diagContent, setDiagContent] = useState('');
  const [diagChecklistText, setDiagChecklistText] = useState('');
  const [showDiagPreview, setShowDiagPreview] = useState(false);
  const [savingDiag, setSavingDiag] = useState(false);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    if (!selectedAttempt) return;
    setSectionMarks({
      Bangla: selectedAttempt.adminSectionScores?.Bangla ?? 0,
      English: selectedAttempt.adminSectionScores?.English ?? 0,
      Mathematics: selectedAttempt.adminSectionScores?.Mathematics ?? 0,
      'GK & BBS': selectedAttempt.adminSectionScores?.['GK & BBS'] ?? 0,
    });
    setFeedback(selectedAttempt.adminFeedback || '');

    let cancelled = false;
    Promise.all([
      fetchPublicExamPaper(selectedAttempt.examId),
      fetchExamAnswerKey(selectedAttempt.examId),
    ]).then(([p, k]) => {
      if (!cancelled) {
        setPaper(p);
        setRubric(k);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedAttempt]);

  const totalSectionScore = Number(
    Object.values(sectionMarks)
      .reduce((acc, v) => acc + (Number(v) || 0), 0)
      .toFixed(2),
  );

  const handlePublishGrade = async () => {
    if (!selectedAttempt) return;
    setPublishingGrade(true);
    const keepId = selectedAttempt.attemptId;
    try {
      setSelectedAttemptId(keepId);
      await onGradeWrittenAttempt(selectedAttempt, sectionMarks, feedback);
      notify(`Published official score (${totalSectionScore}/80) for ${selectedAttempt.studentName}.`);
    } finally {
      setPublishingGrade(false);
    }
  };

  const handleUploadDiagFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isMd = file.name.toLowerCase().endsWith('.md');
    setDiagFormat(isMd ? 'markdown' : 'html');
    if (!diagTitle) setDiagTitle(file.name.replace(/\.(html?|md)$/i, ''));
    const reader = new FileReader();
    reader.onload = () => setDiagContent(String(reader.result || ''));
    reader.readAsText(file);
    e.target.value = '';
  };

  const handlePublishDiagnostic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!diagTitle.trim() || !diagContent.trim()) return;
    setSavingDiag(true);
    try {
      const nowIso = new Date().toISOString();
      const targetStudent = allUsers.find((u) => u.uid === diagStudentUid);
      const targetBatch = batches.find((b) => b.batchId === diagBatchId);

      const checklistItems = diagChecklistText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((text, idx) => ({ id: `chk_${Date.now()}_${idx}`, text }));

      const guide: DiagnosticGuide = {
        diagId: `diag-${Date.now().toString(36)}`,
        targetUid: diagTargetMode === 'student' && targetStudent ? targetStudent.uid : null,
        batchId: diagTargetMode === 'batch' ? diagBatchId : null,
        targetLabel:
          diagTargetMode === 'student' && targetStudent
            ? `Student: ${targetStudent.name}`
            : `Batch: ${targetBatch?.name || diagBatchId}`,
        title: diagTitle.trim(),
        summary: diagSummary.trim() || 'Admin-published personalized diagnostic improvement guide.',
        format: diagFormat,
        htmlContent: diagContent,
        checklistItems,
        status: 'published',
        createdBy: user?.uid || 'admin',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await onSaveDiagnostic(guide);
      setDiagTitle('');
      setDiagSummary('');
      setDiagContent('');
      setDiagChecklistText('');
      notify(`Published diagnostic guide "${guide.title}" to ${guide.targetLabel}.`);
    } finally {
      setSavingDiag(false);
    }
  };

  const studentUsers = allUsers.filter((u) => u.role === 'student');
  const pendingCount = writtenAttempts.filter((a) => a.status === 'submitted').length;

  return (
    <div className="space-y-6">
      {toast && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          {toast}
        </div>
      )}

      {/* Header & Tabs */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            Examiner Desk &amp; Student Recovery Guides
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">Written Grading &amp; Diagnostic Publisher</h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('grading')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer ${
              tab === 'grading' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            <ClipboardCheck className="w-4 h-4" />
            Written Script Queue ({pendingCount} Pending)
          </button>
          <button
            type="button"
            onClick={() => setTab('diagnostics')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer ${
              tab === 'diagnostics' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            Diagnostic Guide Publisher ({diagnostics.length})
          </button>
        </div>
      </div>

      {/* TAB A: WRITTEN GRADING DESK */}
      {tab === 'grading' && (
        <div className="grid lg:grid-cols-12 gap-4 sm:gap-6">
          {/* Script Queue (Horizontal strip on phones, vertical sidebar on desktop) */}
          <div className="lg:col-span-4 flex lg:flex-col gap-2.5 overflow-x-auto lg:overflow-visible no-scrollbar pb-1 lg:pb-0">
            {writtenAttempts.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center text-xs text-slate-500 w-full">
                No written scripts submitted yet.
              </div>
            ) : (
              writtenAttempts.map((att) => (
                <button
                  key={att.attemptId}
                  type="button"
                  onClick={() => setSelectedAttemptId(att.attemptId)}
                  className={`min-w-[240px] lg:min-w-0 lg:w-full text-left p-3.5 sm:p-4 rounded-2xl border transition shrink-0 cursor-pointer ${
                    selectedAttempt?.attemptId === att.attemptId
                      ? 'bg-indigo-50 border-indigo-400 shadow-xs'
                      : 'bg-white border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-slate-900">{att.studentName}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                        att.status === 'submitted' ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {att.status === 'submitted' ? 'Needs Grade' : `${att.score}/${att.maxScore}`}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 mt-1 truncate">{att.examTitle}</div>
                  <div className="text-[11px] font-mono text-slate-400 mt-1">
                    Submitted {new Date(att.submittedAt || att.updatedAt).toLocaleDateString()} •{' '}
                    {att.writtenAttachments?.length || 0} files
                  </div>
                </button>
              ))
            )}
          </div>

          {/* Examiner Evaluation Desk */}
          <div className="lg:col-span-8 space-y-5">
            {selectedAttempt ? (
              <>
                {/* Section-Wise Marks Form */}
                <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-extrabold text-slate-900">
                        Grading: {selectedAttempt.studentName}
                      </h2>
                      <p className="text-xs text-slate-500">{selectedAttempt.examTitle}</p>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-extrabold font-mono text-indigo-900">
                        {totalSectionScore} / {selectedAttempt.maxScore}
                      </div>
                      <span className="text-[11px] font-bold text-emerald-700">
                        {classifyMeritZone(totalSectionScore, selectedAttempt.maxScore).label}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {EXAM_SUBJECTS.map((subj) => (
                      <div key={subj} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">{subj} (/20)</label>
                        <input
                          type="number"
                          min={0}
                          max={20}
                          step={0.5}
                          value={sectionMarks[subj]}
                          onChange={(e) =>
                            setSectionMarks((prev) => ({
                              ...prev,
                              [subj]: Math.min(20, Math.max(0, Number(e.target.value) || 0)),
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-sm font-extrabold"
                        />
                      </div>
                    ))}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Examiner Feedback &amp; Improvement Notes
                    </label>
                    <textarea
                      rows={3}
                      value={feedback}
                      onChange={(e) => setFeedback(e.target.value)}
                      placeholder="Highlight strengths, spelling/grammar deductions, and next drill target..."
                      className="w-full p-3 rounded-xl border border-slate-300 text-sm font-bengali"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handlePublishGrade}
                    disabled={publishingGrade}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    {publishingGrade ? 'Saving Grade...' : 'Publish Official Section Marks'}
                  </button>
                </div>

                {/* Uploaded Handwritten Scripts */}
                {selectedAttempt.writtenAttachments && selectedAttempt.writtenAttachments.length > 0 && (
                  <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3">
                    <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                      <FileImage className="w-4 h-4 text-indigo-600" />
                      Uploaded Answer-Script Photos / PDFs ({selectedAttempt.writtenAttachments.length})
                    </h3>
                    <div className="grid sm:grid-cols-2 gap-3">
                      {selectedAttempt.writtenAttachments.map((file) => (
                        <a
                          key={file.id}
                          href={file.url}
                          target="_blank"
                          rel="noreferrer"
                          className="p-3 rounded-xl border border-slate-200 hover:border-indigo-400 flex items-center gap-3 bg-slate-50"
                        >
                          {file.type.startsWith('image/') ? (
                            <img src={file.url} alt={file.name} className="w-16 h-16 rounded-lg object-cover border" />
                          ) : (
                            <FileText className="w-8 h-8 text-rose-600" />
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-indigo-700 truncate">{file.name}</div>
                            <div className="text-[11px] text-slate-500">Click to inspect full script</div>
                          </div>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Student Typed Responses vs Official Rubric */}
                <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Typed Answers vs Official Marking Rubric
                  </h3>
                  {(paper?.writtenQuestions || []).map((q) => {
                    const studentAns = selectedAttempt.writtenResponses?.[q.questionId];
                    const selfScore = selectedAttempt.selfScores?.[q.questionId];
                    const rub = rubric?.writtenRubrics?.[q.questionId];
                    return (
                      <div key={q.questionId} className="p-4 rounded-xl border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-indigo-700">
                            {q.subject} • {q.topic}
                          </span>
                          <span className="font-mono text-slate-600">
                            Max {q.marks}m {typeof selfScore === 'number' ? `• Self: ${selfScore}` : ''}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-slate-900">
                          <RichMathText text={q.prompt} />
                        </div>
                        <div className="grid md:grid-cols-2 gap-3 pt-1">
                          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                            <div className="font-bold text-slate-500 uppercase text-[10px] mb-1">Student Response</div>
                            <p className="whitespace-pre-wrap font-bengali text-slate-800">
                              {studentAns || '(No typed text — check uploaded script photo)'}
                            </p>
                          </div>
                          <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs">
                            <div className="font-bold text-emerald-800 uppercase text-[10px] mb-1">Official Rubric</div>
                            <RichMathText text={rub?.modelAnswer || '—'} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="bg-white rounded-2xl p-10 border border-slate-200 text-center text-slate-500 text-sm">
                Select a submitted written script on the left to grade.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB B: DIAGNOSTIC GUIDE PUBLISHER */}
      {tab === 'diagnostics' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form onSubmit={handlePublishDiagnostic} className="lg:col-span-7 bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-slate-900">Publish New Diagnostic Guide</h2>
              <label className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Import .HTML / .MD File
                <input type="file" accept=".html,.htm,.md,.txt" onChange={handleUploadDiagFile} className="hidden" />
              </label>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Guide Title</label>
                <input
                  type="text"
                  required
                  value={diagTitle}
                  onChange={(e) => setDiagTitle(e.target.value)}
                  placeholder="e.g. Week 2 Weakness Repair Guide"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Content Format</label>
                <select
                  value={diagFormat}
                  onChange={(e) => setDiagFormat(e.target.value as 'html' | 'markdown')}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  <option value="html">Structured HTML Report</option>
                  <option value="markdown">Markdown + KaTeX Guide</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Short Summary</label>
              <input
                type="text"
                value={diagSummary}
                onChange={(e) => setDiagSummary(e.target.value)}
                placeholder="1-line overview shown in student hub..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Target Audience</label>
                <select
                  value={diagTargetMode}
                  onChange={(e) => setDiagTargetMode(e.target.value as 'batch' | 'student')}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  <option value="batch">Entire Exam Batch</option>
                  <option value="student">Specific Student</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {diagTargetMode === 'batch' ? 'Select Batch' : 'Select Student'}
                </label>
                {diagTargetMode === 'batch' ? (
                  <select
                    value={diagBatchId}
                    onChange={(e) => setDiagBatchId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    {batches.map((b) => (
                      <option key={b.batchId} value={b.batchId}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <select
                    value={diagStudentUid}
                    onChange={(e) => setDiagStudentUid(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    <option value="">Choose a student...</option>
                    {studentUsers.map((s) => (
                      <option key={s.uid} value={s.uid}>
                        {s.name} ({s.email})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-slate-700">
                  {diagFormat === 'html' ? 'HTML Content' : 'Markdown / KaTeX Content'}
                </label>
                <button
                  type="button"
                  onClick={() => setShowDiagPreview((v) => !v)}
                  className="text-xs font-bold text-indigo-700 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  {showDiagPreview ? 'Hide Preview' : 'Live Preview'}
                </button>
              </div>
              <textarea
                rows={7}
                required
                value={diagContent}
                onChange={(e) => setDiagContent(e.target.value)}
                placeholder={
                  diagFormat === 'html'
                    ? '<h2>Personalized Recovery Plan</h2><p>Focus on Appropriate Prepositions and Cubic Factorization...</p>'
                    : '### Recovery Plan\nSolve $x^3 - 6x^2 + 11x - 6 = 0$ and drill 40 Bangla Sondhi...'
                }
                className="w-full p-3 rounded-xl border border-slate-300 font-mono text-xs"
              />
            </div>

            {showDiagPreview && diagContent && (
              <div className="p-4 rounded-xl bg-slate-50 border border-indigo-200">
                <div className="text-[11px] font-bold uppercase text-indigo-600 mb-2">Rendered Preview</div>
                {diagFormat === 'html' ? (
                  <iframe
                    title="Preview"
                    sandbox=""
                    srcDoc={diagContent}
                    className="w-full h-56 bg-white rounded-lg border border-slate-200"
                  />
                ) : (
                  <div className="bg-white p-3 rounded-lg border border-slate-200 text-sm whitespace-pre-wrap">
                    <RichMathText text={diagContent} block />
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Student Action Checklist (1 task per line, optional)
              </label>
              <textarea
                rows={3}
                value={diagChecklistText}
                onChange={(e) => setDiagChecklistText(e.target.value)}
                placeholder={'Re-drill all missed English prepositions\nReview Economic Census 2024 1.17cr units\nTake Mock Test 2 under 90 min timer'}
                className="w-full p-3 rounded-xl border border-slate-300 text-xs font-bengali"
              />
            </div>

            <button
              type="submit"
              disabled={savingDiag}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {savingDiag ? 'Publishing...' : 'Publish Diagnostic Guide'}
            </button>
          </form>

          {/* Published Guides Directory */}
          <div className="lg:col-span-5 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900">Published Guides ({diagnostics.length})</h3>
            {diagnostics.map((g) => (
              <div key={g.diagId} className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-bold text-indigo-700">{g.targetLabel}</span>
                    <h4 className="text-sm font-extrabold text-slate-900">{g.title}</h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteDiagnostic(g.diagId)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                    title="Delete guide"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs text-slate-500">{g.summary}</p>
                <div className="text-[11px] font-mono text-slate-400">
                  {g.format.toUpperCase()} • {g.checklistItems.length} checklist items
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
