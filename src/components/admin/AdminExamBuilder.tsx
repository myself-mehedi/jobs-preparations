import React, { useState } from 'react';
import {
  CheckCircle2,
  Database,
  Edit3,
  Eye,
  FileCode2,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePortalData } from '../../context/PortalDataContext';
import { fetchExamAnswerKey, fetchPublicExamPaper } from '../../lib/portalService';
import {
  EXAM_SUBJECTS,
  Exam,
  ExamAnswerKeyDoc,
  ExamFormat,
  ExamPaperPublic,
  ExamStatus,
  ExamSubject,
  McqQuestionFull,
  WrittenQuestionFull,
} from '../../types/portal';
import {
  parseBulkMcqQuestions,
  parseBulkWrittenQuestions,
  SAMPLE_MCQ_CSV_TEMPLATE,
  SAMPLE_WRITTEN_JSON_TEMPLATE,
} from '../../utils/importParsers';
import { RichMathText } from '../common/RichMathText';

interface AdminExamBuilderProps {
  onOpenHtmlImporter?: () => void;
}

export const AdminExamBuilder: React.FC<AdminExamBuilderProps> = ({ onOpenHtmlImporter }) => {
  const { user } = useAuth();
  const { batches, exams, onSaveExam, onDeleteExam, onSeedBbsPack } = usePortalData();

  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Active editor state (null = list view)
  const [editingExam, setEditingExam] = useState<Exam | null>(null);
  const [mcqList, setMcqList] = useState<McqQuestionFull[]>([]);
  const [writtenList, setWrittenList] = useState<WrittenQuestionFull[]>([]);
  const [saving, setSaving] = useState(false);

  // Bulk import panel
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [importErrors, setImportErrors] = useState<string[]>([]);

  // Live preview toggle
  const [previewIdx, setPreviewIdx] = useState<number | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  };

  const handleSeedPack = async () => {
    setSeeding(true);
    try {
      await onSeedBbsPack();
      notify('Official BBS 2026–2027 Pack (Batches, 25-Day Plan, 3 Full Mocks & Diagnostic Guide) seeded!');
    } finally {
      setSeeding(false);
    }
  };

  const startCreateExam = (format: ExamFormat) => {
    const nowIso = new Date().toISOString();
    const examId = `exam-${format}-${Date.now().toString(36)}`;
    setEditingExam({
      examId,
      title: format === 'mcq' ? 'New BBS MCQ Screening Mock' : 'New BBS Written Mock Exam',
      subtitle: format === 'mcq' ? '60 Minutes • -0.25 Negative Marking' : '80 Marks • 90 Minutes • Schedule-2 Format',
      format,
      durationMin: format === 'mcq' ? 60 : 90,
      totalMarks: format === 'mcq' ? 70 : 80,
      passMarks: format === 'mcq' ? 35 : 40,
      negativeMark: format === 'mcq' ? 0.25 : 0,
      batchIds: batches.length > 0 ? [batches[0].batchId] : ['bbs-sa-jsa-2027'],
      status: 'draft',
      questionCount: 0,
      instructions: '',
      createdBy: user?.uid || 'admin',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    setMcqList([]);
    setWrittenList([]);
    setShowImport(false);
    setImportText('');
    setImportErrors([]);
  };

  const startEditExam = async (exam: Exam) => {
    const [paper, key] = await Promise.all([
      fetchPublicExamPaper(exam.examId),
      fetchExamAnswerKey(exam.examId),
    ]);
    setEditingExam({ ...exam });
    if (exam.format === 'mcq') {
      const merged: McqQuestionFull[] = (paper?.mcqQuestions || []).map((q) => ({
        ...q,
        correctIndex: key?.mcqAnswers?.[q.questionId]?.correctIndex ?? 0,
        explanation: key?.mcqAnswers?.[q.questionId]?.explanation ?? '',
      }));
      setMcqList(merged);
      setWrittenList([]);
    } else {
      const merged: WrittenQuestionFull[] = (paper?.writtenQuestions || []).map((q) => ({
        ...q,
        modelAnswer: key?.writtenRubrics?.[q.questionId]?.modelAnswer ?? '',
        markingCriteria: key?.writtenRubrics?.[q.questionId]?.markingCriteria ?? ['Accurate steps & final answer'],
      }));
      setWrittenList(merged);
      setMcqList([]);
    }
    setShowImport(false);
    setImportErrors([]);
  };

  const addBlankQuestion = () => {
    if (!editingExam) return;
    if (editingExam.format === 'mcq') {
      const order = mcqList.length + 1;
      setMcqList((prev) => [
        ...prev,
        {
          questionId: `${editingExam.examId}_q${Date.now()}_${order}`,
          examId: editingExam.examId,
          order,
          subject: 'Mathematics',
          topic: 'Algebra',
          prompt: 'উৎপাদকে বিশ্লেষণ বা মান নির্ণয়: যদি $x + \\frac{1}{x} = 4$ হয়, তবে $x^2 + \\frac{1}{x^2} = ?$',
          options: ['12', '14', '16', '18'],
          correctIndex: 1,
          explanation: '$(x + 1/x)^2 - 2 = 16 - 2 = 14$',
          marks: 1,
        },
      ]);
      setPreviewIdx(order - 1);
    } else {
      const order = writtenList.length + 1;
      setWrittenList((prev) => [
        ...prev,
        {
          questionId: `${editingExam.examId}_wq${Date.now()}_${order}`,
          examId: editingExam.examId,
          order,
          subject: 'Mathematics',
          topic: 'Cubic Factorization',
          partLabel: 'Part C: Mathematics',
          prompt: 'উৎপাদকে বিশ্লেষণ করুন: $x^3 - 6x^2 + 11x - 6$',
          marks: 4,
          recommendedMin: 5,
          modelAnswer: '$(x - 1)(x - 2)(x - 3)$',
          markingCriteria: ['Root via Remainder Theorem (1m)', 'Quadratic factoring (2m)', 'Final result (1m)'],
        },
      ]);
      setPreviewIdx(order - 1);
    }
  };

  const handleBulkImport = (replaceExisting: boolean) => {
    if (!editingExam) return;
    if (editingExam.format === 'mcq') {
      const res = parseBulkMcqQuestions(importText, editingExam.examId);
      setImportErrors(res.errors);
      if (res.items.length > 0) {
        setMcqList((prev) => {
          const combined = replaceExisting ? res.items : [...prev, ...res.items];
          return combined.map((item, i) => ({ ...item, order: i + 1 }));
        });
        notify(`Imported ${res.items.length} MCQ question${res.items.length > 1 ? 's' : ''}!`);
        if (res.errors.length === 0) setShowImport(false);
      }
    } else {
      const res = parseBulkWrittenQuestions(importText, editingExam.examId);
      setImportErrors(res.errors);
      if (res.items.length > 0) {
        setWrittenList((prev) => {
          const combined = replaceExisting ? res.items : [...prev, ...res.items];
          return combined.map((item, i) => ({ ...item, order: i + 1 }));
        });
        notify(`Imported ${res.items.length} Written question${res.items.length > 1 ? 's' : ''}!`);
        if (res.errors.length === 0) setShowImport(false);
      }
    }
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setImportText(String(reader.result || ''));
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSaveExam = async () => {
    if (!editingExam) return;
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const qCount = editingExam.format === 'mcq' ? mcqList.length : writtenList.length;
      const computedMarks =
        editingExam.format === 'mcq'
          ? mcqList.reduce((acc, q) => acc + (q.marks || 1), 0) || editingExam.totalMarks
          : writtenList.reduce((acc, q) => acc + (q.marks || 4), 0) || editingExam.totalMarks;

      const finalExam: Exam = {
        ...editingExam,
        questionCount: qCount,
        totalMarks: computedMarks,
        updatedAt: nowIso,
      };

      // Strictly split public questions from secret answer keys!
      let paper: ExamPaperPublic;
      let answerKey: ExamAnswerKeyDoc;

      if (editingExam.format === 'mcq') {
        paper = {
          examId: editingExam.examId,
          format: 'mcq',
          mcqQuestions: mcqList.map(({ correctIndex: _c, explanation: _e, ...pub }, i) => ({
            ...pub,
            order: i + 1,
          })),
          updatedAt: nowIso,
        };
        answerKey = {
          examId: editingExam.examId,
          format: 'mcq',
          mcqAnswers: Object.fromEntries(
            mcqList.map((q) => [
              q.questionId,
              { questionId: q.questionId, correctIndex: q.correctIndex, explanation: q.explanation },
            ]),
          ),
          updatedAt: nowIso,
        };
      } else {
        paper = {
          examId: editingExam.examId,
          format: 'written',
          writtenQuestions: writtenList.map(({ modelAnswer: _m, markingCriteria: _c, ...pub }, i) => ({
            ...pub,
            order: i + 1,
          })),
          updatedAt: nowIso,
        };
        answerKey = {
          examId: editingExam.examId,
          format: 'written',
          writtenRubrics: Object.fromEntries(
            writtenList.map((q) => [
              q.questionId,
              { questionId: q.questionId, modelAnswer: q.modelAnswer, markingCriteria: q.markingCriteria },
            ]),
          ),
          updatedAt: nowIso,
        };
      }

      await onSaveExam(finalExam, paper, answerKey);
      notify(`Saved "${finalExam.title}" (${qCount} questions, answer key stored securely).`);
      setEditingExam(null);
    } finally {
      setSaving(false);
    }
  };

  // ============================================================================
  // EXAM BUILDER EDITOR VIEW
  // ============================================================================
  if (editingExam) {
    return (
      <div className="space-y-6">
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
              {editingExam.format === 'mcq' ? 'MCQ Exam & Secret Key Builder' : 'Written Paper & Rubric Builder'}
            </span>
            <h1 className="text-xl font-extrabold text-slate-900">{editingExam.title || 'Untitled Exam'}</h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEditingExam(null)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveExam}
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Publishing...' : 'Save Exam & Split Answer Key'}
            </button>
          </div>
        </div>

        {/* Metadata Settings Card */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs grid md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-slate-700 mb-1">Exam Title</label>
            <input
              type="text"
              value={editingExam.title}
              onChange={(e) => setEditingExam({ ...editingExam, title: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Publish Status</label>
            <select
              value={editingExam.status}
              onChange={(e) => setEditingExam({ ...editingExam, status: e.target.value as ExamStatus })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option value="draft">Draft (Admin Only)</option>
              <option value="published">Published (Live for Students)</option>
              <option value="archived">Archived</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Duration (Minutes)</label>
            <input
              type="number"
              min={5}
              max={240}
              value={editingExam.durationMin}
              onChange={(e) => setEditingExam({ ...editingExam, durationMin: Number(e.target.value) || 60 })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-slate-700 mb-1">Subtitle / Blueprint Note</label>
            <input
              type="text"
              value={editingExam.subtitle || ''}
              onChange={(e) => setEditingExam({ ...editingExam, subtitle: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Negative Marking (per wrong)</label>
            <select
              value={editingExam.negativeMark}
              onChange={(e) => setEditingExam({ ...editingExam, negativeMark: Number(e.target.value) })}
              disabled={editingExam.format === 'written'}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white disabled:bg-slate-100 font-mono"
            >
              <option value={0}>0 (No Negative Marking)</option>
              <option value={0.25}>-0.25 (Standard BBS/PSC)</option>
              <option value={0.5}>-0.50 (Strict Screening)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Pass Mark</label>
            <input
              type="number"
              min={1}
              value={editingExam.passMarks}
              onChange={(e) => setEditingExam({ ...editingExam, passMarks: Number(e.target.value) || 40 })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
            />
          </div>

          <div className="md:col-span-2 lg:col-span-4">
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Assigned Exam Batches</label>
            <div className="flex flex-wrap gap-2">
              {batches.map((b) => {
                const active = editingExam.batchIds.includes(b.batchId);
                return (
                  <button
                    key={b.batchId}
                    type="button"
                    onClick={() =>
                      setEditingExam({
                        ...editingExam,
                        batchIds: active
                          ? editingExam.batchIds.filter((id) => id !== b.batchId)
                          : [...editingExam.batchIds, b.batchId],
                      })
                    }
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      active
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    {b.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Question Toolbar + Bulk Import Drawer */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Questions ({editingExam.format === 'mcq' ? mcqList.length : writtenList.length})
              </h2>
              <p className="text-xs text-slate-500">
                Supports UTF-8 Bangla + inline/display KaTeX equations (e.g. <code>$x^3 - 6x^2 + 11x - 6$</code>).
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowImport((v) => !v)}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Bulk Import JSON / CSV
              </button>
              <button
                type="button"
                onClick={addBlankQuestion}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Question
              </button>
            </div>
          </div>

          {showImport && (
            <div className="p-4 rounded-xl bg-slate-50 border border-indigo-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-indigo-900">
                  Bulk Question Importer ({editingExam.format === 'mcq' ? 'JSON or CSV' : 'JSON'})
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setImportText(
                        editingExam.format === 'mcq' ? SAMPLE_MCQ_CSV_TEMPLATE : SAMPLE_WRITTEN_JSON_TEMPLATE,
                      )
                    }
                    className="text-xs font-bold text-indigo-700 hover:underline cursor-pointer"
                  >
                    Load Sample Template
                  </button>
                  <label className="text-xs font-bold text-slate-700 bg-white px-2.5 py-1 rounded-lg border border-slate-300 cursor-pointer">
                    Upload File
                    <input type="file" accept=".csv,.json,.txt" onChange={handleImportFile} className="hidden" />
                  </label>
                  <button type="button" onClick={() => setShowImport(false)} className="text-slate-400 hover:text-slate-700">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <textarea
                rows={6}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder={
                  editingExam.format === 'mcq'
                    ? 'Paste CSV rows or JSON array of MCQ questions...'
                    : 'Paste JSON array of Written questions with modelAnswer & markingCriteria...'
                }
                className="w-full p-3 rounded-xl border border-slate-300 bg-white font-mono text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              />

              {importErrors.length > 0 && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1">
                  {importErrors.map((err, i) => (
                    <div key={i}>• {err}</div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleBulkImport(false)}
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 cursor-pointer"
                >
                  Append to Exam
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkImport(true)}
                  className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 cursor-pointer"
                >
                  Replace All Questions
                </button>
              </div>
            </div>
          )}

          {/* Question Editor Cards */}
          {editingExam.format === 'mcq' ? (
            <div className="space-y-4">
              {mcqList.map((q, idx) => (
                <div key={q.questionId} className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-indigo-600 text-white font-mono text-xs font-bold">
                        Q{idx + 1}
                      </span>
                      <select
                        value={q.subject}
                        onChange={(e) =>
                          setMcqList((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, subject: e.target.value as ExamSubject } : x)),
                          )
                        }
                        className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-bold"
                      >
                        {EXAM_SUBJECTS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={q.topic}
                        onChange={(e) =>
                          setMcqList((prev) => prev.map((x, i) => (i === idx ? { ...x, topic: e.target.value } : x)))
                        }
                        placeholder="Topic tag"
                        className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs w-40"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewIdx(previewIdx === idx ? null : idx)}
                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs font-bold text-indigo-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        {previewIdx === idx ? 'Hide Preview' : 'Preview Bangla+Math'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setMcqList((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={2}
                    value={q.prompt}
                    onChange={(e) =>
                      setMcqList((prev) => prev.map((x, i) => (i === idx ? { ...x, prompt: e.target.value } : x)))
                    }
                    placeholder="Question prompt (Bangla + LaTeX $...$)"
                    className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bengali"
                  />

                  <div className="grid sm:grid-cols-2 gap-2">
                    {q.options.map((opt, oIdx) => (
                      <div key={oIdx} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name={`correct-${q.questionId}`}
                          checked={q.correctIndex === oIdx}
                          onChange={() =>
                            setMcqList((prev) => prev.map((x, i) => (i === idx ? { ...x, correctIndex: oIdx } : x)))
                          }
                          title="Mark as correct answer"
                        />
                        <input
                          type="text"
                          value={opt}
                          onChange={(e) =>
                            setMcqList((prev) =>
                              prev.map((x, i) => {
                                if (i !== idx) return x;
                                const nextOpts = [...x.options] as [string, string, string, string];
                                nextOpts[oIdx] = e.target.value;
                                return { ...x, options: nextOpts };
                              }),
                            )
                          }
                          placeholder={`Option ${String.fromCharCode(65 + oIdx)}`}
                          className={`flex-1 px-3 py-1.5 rounded-lg border text-xs bg-white ${
                            q.correctIndex === oIdx ? 'border-emerald-400 ring-1 ring-emerald-300' : 'border-slate-300'
                          }`}
                        />
                      </div>
                    ))}
                  </div>

                  <input
                    type="text"
                    value={q.explanation}
                    onChange={(e) =>
                      setMcqList((prev) => prev.map((x, i) => (i === idx ? { ...x, explanation: e.target.value } : x)))
                    }
                    placeholder="Official explanation (unlocked only after student submits)"
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />

                  {previewIdx === idx && (
                    <div className="p-4 rounded-xl bg-white border border-indigo-200 space-y-2">
                      <div className="text-[11px] font-bold uppercase text-indigo-600">Live Bangla + KaTeX Preview</div>
                      <div className="text-sm font-bold text-slate-900">
                        <RichMathText text={q.prompt} />
                      </div>
                      <div className="grid sm:grid-cols-2 gap-1.5 text-xs">
                        {q.options.map((opt, oi) => (
                          <div
                            key={oi}
                            className={`px-2.5 py-1.5 rounded-lg border ${
                              oi === q.correctIndex ? 'bg-emerald-50 border-emerald-300 font-bold' : 'border-slate-200'
                            }`}
                          >
                            ({String.fromCharCode(65 + oi)}) <RichMathText text={opt} />
                          </div>
                        ))}
                      </div>
                      <div className="text-xs text-slate-600">
                        <strong>Explanation:</strong> <RichMathText text={q.explanation} />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {writtenList.map((q, idx) => (
                <div key={q.questionId} className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-mono text-xs font-bold">
                        W{idx + 1}
                      </span>
                      <select
                        value={q.subject}
                        onChange={(e) =>
                          setWrittenList((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, subject: e.target.value as ExamSubject } : x)),
                          )
                        }
                        className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-bold"
                      >
                        {EXAM_SUBJECTS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={q.marks}
                        onChange={(e) =>
                          setWrittenList((prev) =>
                            prev.map((x, i) => (i === idx ? { ...x, marks: Number(e.target.value) || 4 } : x)),
                          )
                        }
                        className="w-20 px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                        title="Marks"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewIdx(previewIdx === idx ? null : idx)}
                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs font-bold text-indigo-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => setWrittenList((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={2}
                    value={q.prompt}
                    onChange={(e) =>
                      setWrittenList((prev) => prev.map((x, i) => (i === idx ? { ...x, prompt: e.target.value } : x)))
                    }
                    placeholder="Written question prompt (Bangla + LaTeX)"
                    className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bengali"
                  />
                  <textarea
                    rows={2}
                    value={q.modelAnswer}
                    onChange={(e) =>
                      setWrittenList((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, modelAnswer: e.target.value } : x)),
                      )
                    }
                    placeholder="Official Model Answer / Solution Rubric (unlocked after submit)"
                    className="w-full p-2.5 rounded-xl border border-emerald-300 bg-white text-xs font-bengali"
                  />

                  {previewIdx === idx && (
                    <div className="p-4 rounded-xl bg-white border border-indigo-200 space-y-2">
                      <div className="text-[11px] font-bold uppercase text-indigo-600">Live Bangla + KaTeX Preview</div>
                      <div className="text-sm font-bold text-slate-900">
                        <RichMathText text={q.prompt} />
                      </div>
                      <div className="text-xs text-emerald-900 bg-emerald-50 p-2.5 rounded-lg">
                        <strong>Rubric Solution:</strong> <RichMathText text={q.modelAnswer} />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // EXAM DIRECTORY & 1-CLICK SEED PACK VIEW
  // ============================================================================
  return (
    <div className="space-y-6">
      {toast && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          {toast}
        </div>
      )}

      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            Admin Content Pipeline
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">Exam &amp; Question Builder</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Build MCQ &amp; Written exams with split secret answer keys, CSV/JSON bulk import, and live Bangla + KaTeX preview.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {onOpenHtmlImporter && (
            <button
              type="button"
              onClick={onOpenHtmlImporter}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <FileCode2 className="w-4 h-4 text-amber-400" />
              Import HTML Mock
            </button>
          )}
          <button
            type="button"
            onClick={handleSeedPack}
            disabled={seeding}
            className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            {seeding ? 'Seeding...' : 'Seed Official BBS 2026–27 Pack'}
          </button>
          <button
            type="button"
            onClick={() => startCreateExam('mcq')}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New MCQ Exam
          </button>
          <button
            type="button"
            onClick={() => startCreateExam('written')}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Written Exam
          </button>
        </div>
      </div>

      {/* Exam Cards */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {exams.map((exam) => (
          <div key={exam.examId} className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`px-2.5 py-0.5 rounded-md text-[11px] font-extrabold uppercase ${
                    exam.format === 'mcq' ? 'bg-indigo-100 text-indigo-800' : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {exam.format}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                    exam.status === 'published'
                      ? 'bg-emerald-100 text-emerald-800'
                      : exam.status === 'draft'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {exam.status}
                </span>
              </div>

              <h3 className="text-base font-extrabold text-slate-900">{exam.title}</h3>
              <p className="text-xs text-slate-500">{exam.subtitle}</p>

              <div className="flex flex-wrap gap-2 text-[11px] font-mono text-slate-600">
                <span className="px-2 py-0.5 rounded bg-slate-100">{exam.questionCount} Qs</span>
                <span className="px-2 py-0.5 rounded bg-slate-100">{exam.totalMarks} Marks</span>
                <span className="px-2 py-0.5 rounded bg-slate-100">{exam.durationMin}m</span>
                {exam.negativeMark > 0 && (
                  <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-bold">-{exam.negativeMark}</span>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                <Database className="w-3.5 h-3.5" />
                Split Key Protected
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => startEditExam(exam)}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-indigo-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteExam(exam.examId)}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 cursor-pointer"
                  title="Delete exam"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
