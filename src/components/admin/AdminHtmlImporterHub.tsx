import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Download,
  Eye,
  FileCode2,
  FileEdit,
  FileCheck2,
  Send,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePortalData } from '../../context/PortalDataContext';
import {
  DiagnosticGuide,
  Exam,
  ExamAnswerKeyDoc,
  ExamPaperPublic,
  ExamStatus,
} from '../../types/portal';
import {
  ParsedHtmlGuide,
  ParsedHtmlMcqMock,
  ParsedHtmlWrittenMock,
  parseHtmlGuide,
  parseHtmlMcqMock,
  parseHtmlWrittenMock,
  SAMPLE_GUIDE_HTML_TEMPLATE,
  SAMPLE_MCQ_HTML_TEMPLATE,
  SAMPLE_WRITTEN_HTML_TEMPLATE,
} from '../../utils/htmlImporters';
import { RichMathText } from '../common/RichMathText';

type ImporterMode = 'mcq' | 'written' | 'guide';

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const AdminHtmlImporterHub: React.FC = () => {
  const { user } = useAuth();
  const { batches, allUsers, onSaveExam, onSaveDiagnostic } = usePortalData();

  const [mode, setMode] = useState<ImporterMode>('mcq');
  const [rawHtml, setRawHtml] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);

  // Parsed outputs
  const [parsedMcq, setParsedMcq] = useState<ParsedHtmlMcqMock | null>(null);
  const [parsedWritten, setParsedWritten] = useState<ParsedHtmlWrittenMock | null>(null);
  const [parsedGuide, setParsedGuide] = useState<ParsedHtmlGuide | null>(null);

  // Shared publish overrides
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [durationMin, setDurationMin] = useState(60);
  const [negativeMark, setNegativeMark] = useState(0.25);
  const [passMarks, setPassMarks] = useState(35);
  const [status, setStatus] = useState<ExamStatus>('published');
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>(
    batches[0] ? [batches[0].batchId] : ['bbs-sa-jsa-2027'],
  );

  // Guide-specific targeting & checklist override
  const [guideTargetType, setGuideTargetType] = useState<'batch' | 'student'>('batch');
  const [guideBatchId, setGuideBatchId] = useState<string>(batches[0]?.batchId || 'bbs-sa-jsa-2027');
  const [guideStudentUid, setGuideStudentUid] = useState<string>('');
  const [guideChecklistText, setGuideChecklistText] = useState('');
  const [alsoPublishGuideMcqs, setAlsoPublishGuideMcqs] = useState(false);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 5000);
  };

  const resetParsed = () => {
    setParsedMcq(null);
    setParsedWritten(null);
    setParsedGuide(null);
    setParseError(null);
  };

  const handleModeChange = (nextMode: ImporterMode) => {
    setMode(nextMode);
    setRawHtml('');
    setFileName(null);
    resetParsed();
  };

  const runParse = (htmlText: string, activeMode: ImporterMode) => {
    resetParsed();
    if (!htmlText.trim()) {
      setParseError('Please upload an .html file or paste HTML code first.');
      return;
    }

    try {
      const generatedId = `imp-${activeMode}-${Date.now().toString(36)}`;
      if (activeMode === 'mcq') {
        const res = parseHtmlMcqMock(htmlText, generatedId);
        setParsedMcq(res);
        setTitle(res.title);
        setSubtitle(res.subtitle);
        setDurationMin(res.durationMin);
        setNegativeMark(res.negativeMark);
        setPassMarks(res.passMarks);
        setStatus('published');
      } else if (activeMode === 'written') {
        const res = parseHtmlWrittenMock(htmlText, generatedId);
        setParsedWritten(res);
        setTitle(res.title);
        setSubtitle(res.subtitle);
        setDurationMin(res.durationMin);
        setNegativeMark(0);
        setPassMarks(res.passMarks);
        setStatus('published');
      } else {
        const res = parseHtmlGuide(htmlText);
        setParsedGuide(res);
        setTitle(res.title);
        setSubtitle(res.summary);
        setGuideChecklistText(res.checklistItems.map((c) => c.text).join('\n'));
        setAlsoPublishGuideMcqs(res.extractedMcqs.length > 0);
      }
    } catch (err) {
      setParseError(err instanceof Error ? err.message : String(err));
    }
  };

  const readFileAndParse = (file: File) => {
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      setRawHtml(text);
      runParse(text, mode);
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) readFileAndParse(f);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) readFileAndParse(f);
  };

  const handleLoadSample = () => {
    const sample =
      mode === 'mcq'
        ? SAMPLE_MCQ_HTML_TEMPLATE
        : mode === 'written'
          ? SAMPLE_WRITTEN_HTML_TEMPLATE
          : SAMPLE_GUIDE_HTML_TEMPLATE;
    setFileName(`sample-${mode}.html`);
    setRawHtml(sample);
    runParse(sample, mode);
  };

  const handleDownloadTemplate = () => {
    if (mode === 'mcq') {
      downloadTextFile('jobprep-mcq-mock-template.html', SAMPLE_MCQ_HTML_TEMPLATE);
    } else if (mode === 'written') {
      downloadTextFile('jobprep-written-mock-template.html', SAMPLE_WRITTEN_HTML_TEMPLATE);
    } else {
      downloadTextFile('jobprep-diagnostic-study-guide-template.html', SAMPLE_GUIDE_HTML_TEMPLATE);
    }
  };

  const toggleBatch = (batchId: string) => {
    setSelectedBatchIds((prev) =>
      prev.includes(batchId) ? prev.filter((id) => id !== batchId) : [...prev, batchId],
    );
  };

  const handlePublish = async () => {
    if (!user) return;
    setPublishing(true);
    setParseError(null);
    const nowIso = new Date().toISOString();

    try {
      if (mode === 'mcq' && parsedMcq) {
        const examId = `mcq-${Date.now().toString(36)}`;
        const normalizedQuestions = parsedMcq.questions.map((q, idx) => ({
          ...q,
          examId,
          questionId: `${examId}_q${idx + 1}`,
          order: idx + 1,
        }));
        const totalMarks = normalizedQuestions.reduce((acc, q) => acc + q.marks, 0);

        const exam: Exam = {
          examId,
          title: title.trim() || parsedMcq.title,
          subtitle: subtitle.trim() || parsedMcq.subtitle,
          format: 'mcq',
          durationMin,
          totalMarks,
          passMarks: Math.min(totalMarks, Math.max(0, passMarks)),
          negativeMark,
          batchIds: selectedBatchIds.length > 0 ? selectedBatchIds : ['bbs-sa-jsa-2027'],
          status,
          questionCount: normalizedQuestions.length,
          instructions: `Imported from HTML (${parsedMcq.sourceFormat}). Negative marking: -${negativeMark}. Answer keys unlock strictly after submission.`,
          createdBy: user.uid,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        const paper: ExamPaperPublic = {
          examId,
          format: 'mcq',
          mcqQuestions: normalizedQuestions.map(({ correctIndex: _c, explanation: _e, ...pub }) => pub),
          updatedAt: nowIso,
        };

        const answerKey: ExamAnswerKeyDoc = {
          examId,
          format: 'mcq',
          mcqAnswers: Object.fromEntries(
            normalizedQuestions.map((q) => [
              q.questionId,
              { questionId: q.questionId, correctIndex: q.correctIndex, explanation: q.explanation },
            ]),
          ),
          updatedAt: nowIso,
        };

        await onSaveExam(exam, paper, answerKey);
        notify(`Published MCQ Exam "${exam.title}" (${exam.questionCount} Qs, answer key locked in Firestore)!`);
        setRawHtml('');
        setFileName(null);
        resetParsed();
      } else if (mode === 'written' && parsedWritten) {
        const examId = `written-${Date.now().toString(36)}`;
        const normalizedQuestions = parsedWritten.questions.map((q, idx) => ({
          ...q,
          examId,
          questionId: `${examId}_wq${idx + 1}`,
          order: idx + 1,
        }));
        const totalMarks = Number(normalizedQuestions.reduce((acc, q) => acc + q.marks, 0).toFixed(1));

        const exam: Exam = {
          examId,
          title: title.trim() || parsedWritten.title,
          subtitle: subtitle.trim() || parsedWritten.subtitle,
          format: 'written',
          durationMin,
          totalMarks,
          passMarks: Math.min(totalMarks, Math.max(0, passMarks)),
          negativeMark: 0,
          batchIds: selectedBatchIds.length > 0 ? selectedBatchIds : ['bbs-sa-jsa-2027'],
          status,
          questionCount: normalizedQuestions.length,
          sectionBudgets: { Bangla: 20, English: 24, Mathematics: 28, 'GK & BBS': 12 },
          instructions:
            'Written paper imported from HTML. Type responses or snap photos of handwritten scripts with your phone camera.',
          createdBy: user.uid,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        const paper: ExamPaperPublic = {
          examId,
          format: 'written',
          writtenQuestions: normalizedQuestions.map(({ modelAnswer: _m, markingCriteria: _c, ...pub }) => pub),
          updatedAt: nowIso,
        };

        const answerKey: ExamAnswerKeyDoc = {
          examId,
          format: 'written',
          writtenRubrics: Object.fromEntries(
            normalizedQuestions.map((q) => [
              q.questionId,
              { questionId: q.questionId, modelAnswer: q.modelAnswer, markingCriteria: q.markingCriteria },
            ]),
          ),
          updatedAt: nowIso,
        };

        await onSaveExam(exam, paper, answerKey);
        notify(`Published Written Exam "${exam.title}" (${exam.questionCount} Qs, rubrics locked until submit)!`);
        setRawHtml('');
        setFileName(null);
        resetParsed();
      } else if (mode === 'guide' && parsedGuide) {
        const targetStudent = allUsers.find((u) => u.uid === guideStudentUid);
        const targetBatch = batches.find((b) => b.batchId === guideBatchId);
        const checklistItems = guideChecklistText
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 100)
          .map((text, idx) => ({ id: `chk_${Date.now().toString(36)}_${idx + 1}`, text }));

        const guide: DiagnosticGuide = {
          diagId: `guide-${Date.now().toString(36)}`,
          targetUid: guideTargetType === 'student' && targetStudent ? targetStudent.uid : null,
          batchId: guideTargetType === 'batch' ? guideBatchId : null,
          targetLabel:
            guideTargetType === 'student' && targetStudent
              ? `Student: ${targetStudent.name}`
              : `Batch: ${targetBatch?.name || guideBatchId}`,
          title: title.trim() || parsedGuide.title,
          summary: subtitle.trim() || parsedGuide.summary,
          format: 'html',
          htmlContent: parsedGuide.sanitizedHtml,
          checklistItems,
          status: status === 'draft' ? 'draft' : 'published',
          createdBy: user.uid,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        await onSaveDiagnostic(guide);

        // Optional: also publish embedded MCQs found inside the HTML Study Guide as a practice mock!
        if (alsoPublishGuideMcqs && parsedGuide.extractedMcqs.length > 0) {
          const drillId = `drill-${Date.now().toString(36)}`;
          const drillQs = parsedGuide.extractedMcqs.map((q, idx) => ({
            ...q,
            examId: drillId,
            questionId: `${drillId}_q${idx + 1}`,
            order: idx + 1,
          }));
          const drillMarks = drillQs.reduce((s, q) => s + q.marks, 0);
          await onSaveExam(
            {
              examId: drillId,
              title: `${guide.title} — Practice MCQ Drill`,
              subtitle: `Auto-extracted from HTML Guide • ${drillQs.length} MCQs`,
              format: 'mcq',
              durationMin: Math.max(10, drillQs.length),
              totalMarks: drillMarks,
              passMarks: Math.round(drillMarks * 0.5),
              negativeMark: 0.25,
              batchIds: guide.batchId ? [guide.batchId] : ['bbs-sa-jsa-2027'],
              status: 'published',
              questionCount: drillQs.length,
              createdBy: user.uid,
              createdAt: nowIso,
              updatedAt: nowIso,
            },
            {
              examId: drillId,
              format: 'mcq',
              mcqQuestions: drillQs.map(({ correctIndex: _c, explanation: _e, ...pub }) => pub),
              updatedAt: nowIso,
            },
            {
              examId: drillId,
              format: 'mcq',
              mcqAnswers: Object.fromEntries(
                drillQs.map((q) => [
                  q.questionId,
                  { questionId: q.questionId, correctIndex: q.correctIndex, explanation: q.explanation },
                ]),
              ),
              updatedAt: nowIso,
            },
          );
        }

        notify(
          `Published HTML Guide "${guide.title}" to ${guide.targetLabel}${
            alsoPublishGuideMcqs && parsedGuide.extractedMcqs.length > 0
              ? ` + ${parsedGuide.extractedMcqs.length} Practice MCQs!`
              : '!'
          }`,
        );
        setRawHtml('');
        setFileName(null);
        resetParsed();
      }
    } catch (err) {
      setParseError(err instanceof Error ? err.message : String(err));
    } finally {
      setPublishing(false);
    }
  };

  const students = allUsers.filter((u) => u.role === 'student');
  const hasParsedResult = Boolean(
    (mode === 'mcq' && parsedMcq) || (mode === 'written' && parsedWritten) || (mode === 'guide' && parsedGuide),
  );

  return (
    <div className="space-y-5 sm:space-y-6">
      {toast && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs sm:text-sm font-bold flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header + 3 Importer Mode Tabs */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-indigo-600">
              One-Click HTML Pipeline
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-0.5 flex items-center gap-2">
              <FileCode2 className="w-6 h-6 text-indigo-600 shrink-0" />
              HTML Mock Test &amp; Guide Importer
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Drop or paste standalone <code>.html</code> files (same workflow as your DU <code>mocktest</code> portal)
              to auto-extract questions, split secret answer keys, or publish interactive study &amp; diagnostic guides.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4 text-indigo-600" />
            Download {mode.toUpperCase()} .html Template
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {[
            {
              id: 'mcq' as const,
              title: 'MCQ Mock HTML Importer',
              desc: 'const QUESTIONS = [...], JSON script, or .question-card',
              icon: FileCheck2,
            },
            {
              id: 'written' as const,
              title: 'Written Mock HTML Importer',
              desc: '<section> + .avoid-break + #rubricModal / .model-answer',
              icon: FileEdit,
            },
            {
              id: 'guide' as const,
              title: 'Diagnostic & Study Guide HTML',
              desc: 'Full styled HTML report + auto checklist & quiz extract',
              icon: BookOpen,
            },
          ].map((item) => {
            const Icon = item.icon;
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleModeChange(item.id)}
                className={`text-left p-3.5 rounded-xl border-2 transition cursor-pointer ${
                  active
                    ? 'border-indigo-600 bg-indigo-50/70 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-indigo-300'
                }`}
              >
                <div className="flex items-center gap-2 font-extrabold text-xs sm:text-sm text-slate-900">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-indigo-600' : 'text-slate-500'}`} />
                  {item.title}
                </div>
                <p className="text-[11px] text-slate-500 mt-1 leading-snug">{item.desc}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Upload Dropzone + Paste Area */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs space-y-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rounded-2xl border-2 border-dashed p-5 sm:p-7 text-center transition ${
            isDragging
              ? 'border-indigo-500 bg-indigo-50/60'
              : 'border-slate-300 bg-slate-50/60 hover:border-indigo-400'
          }`}
        >
          <Upload className="w-8 h-8 text-indigo-500 mx-auto mb-2" />
          <div className="text-sm font-extrabold text-slate-900">
            {fileName ? `Loaded: ${fileName}` : `Drop your ${mode.toUpperCase()} .html file here`}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Supports UTF-8 Bangla, KaTeX math ($...$), inline styles, and `mocktest` HTML structures
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <label className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-4 h-4" />
              Choose .HTML File
              <input type="file" accept=".html,.htm,.txt" onChange={handleFileInput} className="hidden" />
            </label>
            <button
              type="button"
              onClick={handleLoadSample}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-500" />
              Load Sample HTML
            </button>
            {rawHtml && (
              <button
                type="button"
                onClick={() => {
                  setRawHtml('');
                  setFileName(null);
                  resetParsed();
                }}
                className="min-h-[42px] px-3 py-2 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-4 h-4" /> Clear
              </button>
            )}
          </div>
        </div>

        {/* Or Paste HTML directly */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-700">Or Paste Standalone HTML Directly</label>
            <button
              type="button"
              onClick={() => runParse(rawHtml, mode)}
              className="px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
            >
              Parse &amp; Preview HTML
            </button>
          </div>
          <textarea
            rows={5}
            value={rawHtml}
            onChange={(e) => setRawHtml(e.target.value)}
            placeholder="Paste full <!doctype html>... source code here, then click Parse & Preview HTML"
            className="w-full p-3 rounded-xl border border-slate-300 font-mono text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        {parseError && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{parseError}</span>
          </div>
        )}
      </div>

      {/* PARSED PREVIEW & ONE-CLICK PUBLISH CARD */}
      {hasParsedResult && (
        <div className="bg-white rounded-2xl p-4 sm:p-6 border-2 border-indigo-200 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                HTML Parsed Successfully — Review Before Publishing
              </span>
              <h2 className="text-lg font-extrabold text-slate-900 mt-0.5">{title}</h2>
            </div>

            <button
              type="button"
              onClick={handlePublish}
              disabled={publishing}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
              {publishing
                ? 'Publishing to Firestore...'
                : mode === 'guide'
                  ? 'Publish HTML Guide to Hub'
                  : `Publish ${mode.toUpperCase()} Mock to Arena`}
            </button>
          </div>

          {/* Warnings */}
          {((mode === 'mcq' && parsedMcq?.warnings.length) ||
            (mode === 'written' && parsedWritten?.warnings.length) ||
            (mode === 'guide' && parsedGuide?.warnings.length)) ? (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
              {(mode === 'mcq'
                ? parsedMcq?.warnings
                : mode === 'written'
                  ? parsedWritten?.warnings
                  : parsedGuide?.warnings
              )?.map((w, idx) => (
                <div key={idx}>• {w}</div>
              ))}
            </div>
          ) : null}

          {/* Editable Metadata */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ExamStatus)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
              >
                <option value="published">Published (Live Now)</option>
                <option value="draft">Draft (Admin Only)</option>
              </select>
            </div>

            {mode !== 'guide' ? (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Duration (Min)</label>
                <input
                  type="number"
                  min={5}
                  max={240}
                  value={durationMin}
                  onChange={(e) => setDurationMin(Number(e.target.value) || 60)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-sm"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Target Audience</label>
                <select
                  value={guideTargetType}
                  onChange={(e) => setGuideTargetType(e.target.value as 'batch' | 'student')}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  <option value="batch">Entire Exam Batch</option>
                  <option value="student">Specific Student</option>
                </select>
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {mode === 'guide' ? 'Summary' : 'Subtitle'}
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            {mode === 'mcq' && (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Negative Marking</label>
                  <select
                    value={negativeMark}
                    onChange={(e) => setNegativeMark(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-sm"
                  >
                    <option value={0}>0 (None)</option>
                    <option value={0.25}>-0.25 (Standard)</option>
                    <option value={0.5}>-0.50 (Strict)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Pass Mark</label>
                  <input
                    type="number"
                    min={0}
                    value={passMarks}
                    onChange={(e) => setPassMarks(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-sm"
                  />
                </div>
              </>
            )}

            {mode === 'written' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Pass Mark</label>
                <input
                  type="number"
                  min={0}
                  value={passMarks}
                  onChange={(e) => setPassMarks(Number(e.target.value) || 40)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono text-sm"
                />
              </div>
            )}

            {mode === 'guide' && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {guideTargetType === 'batch' ? 'Select Target Batch' : 'Select Target Student'}
                </label>
                {guideTargetType === 'batch' ? (
                  <select
                    value={guideBatchId}
                    onChange={(e) => setGuideBatchId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    {batches.length > 0 ? (
                      batches.map((b) => (
                        <option key={b.batchId} value={b.batchId}>
                          {b.name}
                        </option>
                      ))
                    ) : (
                      <option value="bbs-sa-jsa-2027">BBS SA / JSA 2026–2027 Intensive</option>
                    )}
                  </select>
                ) : (
                  <select
                    value={guideStudentUid}
                    onChange={(e) => setGuideStudentUid(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    <option value="">Choose registered student...</option>
                    {students.map((s) => (
                      <option key={s.uid} value={s.uid}>
                        {s.name} ({s.email})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>

          {/* Batch Selection for MCQ & Written */}
          {mode !== 'guide' && batches.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Assign Exam to Batches</label>
              <div className="flex flex-wrap gap-2">
                {batches.map((b) => {
                  const active = selectedBatchIds.includes(b.batchId);
                  return (
                    <button
                      key={b.batchId}
                      type="button"
                      onClick={() => toggleBatch(b.batchId)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        active
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {b.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* MODE-SPECIFIC LIVE PREVIEW */}
          {mode === 'mcq' && parsedMcq && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200">
                  <div className="text-lg font-extrabold font-mono text-indigo-900">{parsedMcq.questions.length}</div>
                  <div className="text-[10px] font-bold uppercase text-indigo-700">Total MCQs</div>
                </div>
                {Object.entries(parsedMcq.counts).map(([subj, cnt]) => (
                  <div key={subj} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-lg font-extrabold font-mono text-slate-900">{cnt}</div>
                    <div className="text-[10px] font-bold uppercase text-slate-500">{subj}</div>
                  </div>
                ))}
              </div>

              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                <div className="text-xs font-bold uppercase text-slate-500 flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5" />
                  Live Bangla + KaTeX Question Preview (First {Math.min(10, parsedMcq.questions.length)} of{' '}
                  {parsedMcq.questions.length})
                </div>
                {parsedMcq.questions.slice(0, 10).map((q) => (
                  <div key={q.questionId} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-indigo-700">
                        Q{q.order} • {q.subject} • {q.topic}
                      </span>
                      <span className="font-mono text-emerald-700 font-bold">
                        Key: ({String.fromCharCode(65 + q.correctIndex)})
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      <RichMathText text={q.prompt} />
                    </div>
                    <div className="grid sm:grid-cols-2 gap-1.5 text-xs">
                      {q.options.map((opt, oi) => (
                        <div
                          key={oi}
                          className={`px-2.5 py-1.5 rounded-lg border ${
                            oi === q.correctIndex
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-bold'
                              : 'bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          ({String.fromCharCode(65 + oi)}) <RichMathText text={opt} />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {mode === 'written' && parsedWritten && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-lg font-extrabold font-mono text-emerald-900">
                    {parsedWritten.questions.length}
                  </div>
                  <div className="text-[10px] font-bold uppercase text-emerald-700">Questions</div>
                </div>
                <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200">
                  <div className="text-lg font-extrabold font-mono text-indigo-900">{parsedWritten.totalMarks}</div>
                  <div className="text-[10px] font-bold uppercase text-indigo-700">Total Marks</div>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                  <div className="text-lg font-extrabold font-mono text-amber-900">{parsedWritten.rubricsFound}</div>
                  <div className="text-[10px] font-bold uppercase text-amber-700">Rubrics Extracted</div>
                </div>
              </div>

              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                {parsedWritten.questions.map((q) => (
                  <div key={q.questionId} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-indigo-700">
                        W{q.order} • {q.subject} • {q.topic}
                      </span>
                      <span className="font-mono font-bold text-slate-700">{q.marks} Marks</span>
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      <RichMathText text={q.prompt} />
                    </div>
                    {q.subItems && q.subItems.length > 0 && (
                      <div className="text-xs text-slate-600 pl-3 space-y-0.5">
                        {q.subItems.map((s, i) => (
                          <div key={i}>• {s}</div>
                        ))}
                      </div>
                    )}
                    {q.modelAnswer && (
                      <div className="text-xs bg-emerald-50 border border-emerald-200 p-2 rounded-lg text-emerald-950">
                        <strong>Rubric: </strong>
                        <RichMathText text={q.modelAnswer} />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {mode === 'guide' && parsedGuide && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-800 font-bold uppercase">
                  {parsedGuide.guideCategory === 'diagnostic' ? 'Diagnostic Guide' : 'Study / Topic Guide'}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-mono">
                  ~{parsedGuide.estimatedReadMin} min read
                </span>
                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-mono">
                  {parsedGuide.sectionHeadings.length} sections
                </span>
                <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-mono font-bold">
                  {parsedGuide.checklistItems.length} checklist items
                </span>
              </div>

              {parsedGuide.extractedMcqs.length > 0 && (
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={alsoPublishGuideMcqs}
                    onChange={(e) => setAlsoPublishGuideMcqs(e.target.checked)}
                  />
                  Detected {parsedGuide.extractedMcqs.length} embedded practice MCQs inside this HTML guide — also
                  publish them as a playable Practice MCQ Mock!
                </label>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Interactive Student Action Checklist (1 item per line)
                </label>
                <textarea
                  rows={4}
                  value={guideChecklistText}
                  onChange={(e) => setGuideChecklistText(e.target.value)}
                  className="w-full p-3 rounded-xl border border-slate-300 text-xs font-bengali"
                />
              </div>

              <div>
                <div className="text-xs font-bold uppercase text-slate-500 mb-1.5 flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5" />
                  Sandboxed Mobile-Responsive Preview
                </div>
                <iframe
                  title="Guide HTML Preview"
                  sandbox=""
                  srcDoc={`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;600;700&display=swap" rel="stylesheet"><style>*{box-sizing:border-box}body{margin:0;padding:8px;background:#fff;font-family:'Hind Siliguri',sans-serif}table{display:block;width:100%;overflow-x:auto}</style></head><body>${parsedGuide.sanitizedHtml}</body></html>`}
                  className="w-full h-80 rounded-xl border border-slate-200 bg-white"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
