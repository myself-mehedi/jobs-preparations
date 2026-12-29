import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BookMarked,
  CheckCircle2,
  Circle,
  Database,
  Eye,
  EyeOff,
  FileText,
  Search,
  Sparkles,
} from 'lucide-react';
import { usePortalData } from '../../context/PortalDataContext';
import {
  BBS_CIRCULAR_HIGHLIGHTS,
  BBS_OFFICIAL_DATA_DOSSIER,
  DossierFact,
  HISTORICAL_WEIGHTAGE_DATA,
  NCTB_CHAPTER_MATRIX,
  VIVA_DOCUMENT_CHECKLIST,
} from '../../data/bbsDossierData';
import { RichMathText } from '../common/RichMathText';

const DOSSIER_CATEGORIES: Array<'ALL' | DossierFact['category']> = [
  'ALL',
  'BBS Institutional',
  'GDP & Inflation',
  'Censuses & Surveys',
  'National 2026',
  'International & Nobels',
];

export const DiagnosticAndResourceHub: React.FC = () => {
  const { diagnostics, myProgress, onToggleDiagnosticTask } = usePortalData();
  const [activeTab, setActiveTab] = useState<'diagnostics' | 'dossier' | 'blueprint'>('diagnostics');

  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<'ALL' | DossierFact['category']>('ALL');
  const [highPriorityOnly, setHighPriorityOnly] = useState(false);
  const [memorizeMode, setMemorizeMode] = useState(false);
  const [revealedIds, setRevealedIds] = useState<string[]>([]);
  const [vivaChecked, setVivaChecked] = useState<number[]>([]);

  const publishedGuides = useMemo(
    () => diagnostics.filter((d) => d.status === 'published'),
    [diagnostics],
  );
  const [selectedDiagId, setSelectedDiagId] = useState<string | null>(null);
  const activeGuide = publishedGuides.find((g) => g.diagId === selectedDiagId) || publishedGuides[0] || null;

  const filteredDossier = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return BBS_OFFICIAL_DATA_DOSSIER.filter((fact) => {
      if (category !== 'ALL' && fact.category !== category) return false;
      if (highPriorityOnly && !fact.highPriority) return false;
      if (!q) return true;
      return (
        fact.indicator.toLowerCase().includes(q) ||
        fact.value.toLowerCase().includes(q) ||
        fact.details.toLowerCase().includes(q) ||
        fact.category.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, category, highPriorityOnly]);

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header & Horizontally Scrollable Sub-Tabs */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs space-y-3.5">
        <div>
          <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-indigo-600">
            Admin Guides • 2025–2026 BBS Data • NCTB Blueprint
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-0.5">Diagnostic &amp; Resource Hub</h1>
        </div>

        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
          {[
            { id: 'diagnostics' as const, label: `Diagnostic Guides (${publishedGuides.length})`, icon: Sparkles },
            { id: 'dossier' as const, label: 'BBS 2025–26 Data Sheet', icon: Database },
            { id: 'blueprint' as const, label: 'NCTB Matrix & Viva', icon: BookMarked },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[42px] px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: Personalized Admin Diagnostic Guides */}
      {activeTab === 'diagnostics' && (
        <div className="grid lg:grid-cols-12 gap-4 sm:gap-6">
          <div className="lg:col-span-4 flex lg:flex-col gap-2.5 overflow-x-auto lg:overflow-visible no-scrollbar pb-1 lg:pb-0">
            {publishedGuides.length === 0 ? (
              <div className="bg-white rounded-2xl p-6 border border-slate-200 text-xs text-slate-500 w-full">
                No diagnostic guides published for your batch yet.
              </div>
            ) : (
              publishedGuides.map((g) => (
                <button
                  key={g.diagId}
                  type="button"
                  onClick={() => setSelectedDiagId(g.diagId)}
                  className={`${
                    publishedGuides.length === 1 ? 'w-full' : 'w-[82vw] max-w-[300px] lg:w-full lg:max-w-none'
                  } text-left p-3.5 sm:p-4 rounded-2xl border transition shrink-0 cursor-pointer ${
                    activeGuide?.diagId === g.diagId
                      ? 'bg-indigo-50 border-indigo-400 shadow-xs'
                      : 'bg-white border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] font-bold text-indigo-700">
                    <span className="truncate">{g.targetUid ? 'Personalized' : g.targetLabel}</span>
                    <span className="uppercase shrink-0">{g.format}</span>
                  </div>
                  <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 mt-1 line-clamp-2">{g.title}</h3>
                  <p className="text-[11px] sm:text-xs text-slate-500 mt-1 line-clamp-2 hidden sm:block">{g.summary}</p>
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-8 space-y-4 sm:space-y-5">
            {activeGuide ? (
              <>
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                  <div className="px-4 sm:px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-sm sm:text-base font-extrabold text-slate-900 leading-snug">
                        {activeGuide.title}
                      </h2>
                      <p className="text-[11px] sm:text-xs text-slate-500 truncate">{activeGuide.targetLabel}</p>
                    </div>
                    <FileText className="w-5 h-5 text-indigo-600 shrink-0" />
                  </div>
                  <div className="p-2.5 sm:p-5">
                    {activeGuide.format === 'html' ? (
                      <iframe
                        title={activeGuide.title}
                        sandbox=""
                        srcDoc={`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;600;700&display=swap" rel="stylesheet"><style>*{box-sizing:border-box}body{margin:0;padding:4px;background:#fff;max-width:100%;overflow-x:hidden}table{display:block;width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch}h2{font-size:18px!important}</style></head><body>${activeGuide.htmlContent}</body></html>`}
                        className="w-full min-h-[460px] sm:min-h-[520px] rounded-xl border border-slate-100"
                      />
                    ) : (
                      <div className="prose prose-sm max-w-none whitespace-pre-wrap text-slate-800 font-bengali p-2">
                        <RichMathText text={activeGuide.htmlContent} block />
                      </div>
                    )}
                  </div>
                </div>

                {activeGuide.checklistItems.length > 0 && (
                  <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs space-y-3">
                    <h3 className="text-sm font-extrabold text-slate-900">Action Recovery Checklist</h3>
                    <div className="space-y-2">
                      {activeGuide.checklistItems.map((item) => {
                        const checked = myProgress.completedDiagnosticTaskIds.includes(item.id);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onToggleDiagnosticTask(item.id)}
                            className={`w-full min-h-[48px] text-left p-3 rounded-xl border transition active:scale-[0.99] flex items-start gap-3 cursor-pointer ${
                              checked ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50/60 hover:bg-slate-50 border-slate-200'
                            }`}
                          >
                            {checked ? (
                              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                            ) : (
                              <Circle className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                            )}
                            <span className={`text-xs sm:text-sm font-bengali leading-relaxed ${checked ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                              {item.text}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center text-slate-500 text-sm">
                Select a diagnostic guide to view.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Searchable BBS 2025–2026 Official Data Dossier */}
      {activeTab === 'dossier' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search GDP, 3,020, CPI, Census, Nobels..."
                  className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 sm:flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHighPriorityOnly((v) => !v)}
                  className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                    highPriorityOnly
                      ? 'bg-amber-100 border-amber-300 text-amber-900'
                      : 'bg-white border-slate-300 text-slate-700'
                  }`}
                >
                  ★ High-Yield
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMemorizeMode((v) => !v);
                    setRevealedIds([]);
                  }}
                  className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    memorizeMode
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : 'bg-white border-slate-300 text-slate-700'
                  }`}
                >
                  {memorizeMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  Active Recall
                </button>
              </div>
            </div>

            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5 -mx-1 px-1">
              {DOSSIER_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                    category === cat ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-3.5 sm:gap-4">
            {filteredDossier.map((fact) => {
              const hidden = memorizeMode && !revealedIds.includes(fact.id);
              return (
                <div
                  key={fact.id}
                  onClick={() => memorizeMode && toggleReveal(fact.id)}
                  className={`bg-white rounded-2xl p-4 sm:p-5 border shadow-xs transition ${
                    fact.highPriority ? 'border-indigo-200' : 'border-slate-200'
                  } ${memorizeMode ? 'cursor-pointer active:scale-[0.99] hover:border-indigo-400' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] mb-1.5">
                    <span className="font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700">
                      {fact.category}
                    </span>
                    <span className="font-mono text-slate-400">{fact.vintage}</span>
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900 leading-snug">{fact.indicator}</h3>
                  <div
                    className={`mt-2 p-2.5 rounded-xl font-bold text-xs sm:text-sm transition ${
                      hidden
                        ? 'bg-slate-200 text-transparent select-none blur-xs'
                        : 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                    }`}
                  >
                    {fact.value}
                  </div>
                  <p className={`mt-2 text-xs text-slate-600 leading-relaxed ${hidden ? 'blur-xs select-none' : ''}`}>
                    {fact.details}
                  </p>
                  {hidden && (
                    <div className="mt-2 text-[11px] font-bold text-indigo-600">Tap card to reveal answer</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: Exam Blueprint, Weightage Chart & Viva Checklist */}
      {activeTab === 'blueprint' && (
        <div className="space-y-4 sm:space-y-6">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {BBS_CIRCULAR_HIGHLIGHTS.map((item) => (
              <div key={item.label} className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
                <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                  {item.label}
                </div>
                <div className="mt-1 text-xs sm:text-sm font-bold text-slate-900 font-bengali leading-relaxed">
                  {item.value}
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs">
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              Empirical Subject Weightage Audit (2016–2025)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 mb-4">
              Bangla + English averaged 53.3% in MCQs and hold 50% in Schedule-2 Written exams.
            </p>
            <div className="h-64 sm:h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={HISTORICAL_WEIGHTAGE_DATA} margin={{ top: 10, right: 8, left: -18, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="exam" tick={{ fontSize: 10, fill: '#475569' }} />
                  <YAxis unit="%" tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="Bangla" stackId="a" fill="#10b981" />
                  <Bar dataKey="English" stackId="a" fill="#0ea5e9" />
                  <Bar dataKey="Mathematics" stackId="a" fill="#4f46e5" />
                  <Bar dataKey="GK & BBS" stackId="a" fill="#f59e0b" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* NCTB Book & Chapter Matrix (Mobile Cards + Desktop Table!) */}
          <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs">
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 mb-3">
              Ranked NCTB Chapter &amp; Companion Book Matrix
            </h2>

            {/* Mobile Cards */}
            <div className="md:hidden space-y-3">
              {NCTB_CHAPTER_MATRIX.map((row, idx) => (
                <div key={idx} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-sm font-extrabold text-slate-900">{row.subject}</span>
                      <span className="ml-1.5 text-[11px] text-slate-500">({row.weight})</span>
                    </div>
                    <span
                      className={`inline-block whitespace-nowrap px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        row.tier === 'Tier 1' ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {row.tier}
                    </span>
                  </div>
                  <div className="text-xs text-slate-800 leading-relaxed">
                    <strong className="text-slate-600">Topics: </strong>
                    <RichMathText text={row.highYieldTopics} />
                  </div>
                  <div className="text-xs text-slate-600 font-bengali">
                    <strong>NCTB: </strong>
                    {row.nctbChapters}
                  </div>
                  <div className="text-[11px] text-indigo-700 font-semibold">Guide: {row.companionBook}</div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[680px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase text-[11px]">
                    <th className="p-3">Domain</th>
                    <th className="p-3">Tier</th>
                    <th className="p-3">Highest-Yield Topics</th>
                    <th className="p-3">Exact NCTB Chapters</th>
                    <th className="p-3">Companion Book</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {NCTB_CHAPTER_MATRIX.map((row, idx) => (
                    <tr key={idx} className="align-top">
                      <td className="p-3 font-bold text-slate-900 whitespace-nowrap">
                        {row.subject}
                        <div className="text-[11px] font-normal text-slate-500">{row.weight}</div>
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <span
                          className={`inline-block whitespace-nowrap px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            row.tier === 'Tier 1' ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {row.tier}
                        </span>
                      </td>
                      <td className="p-3 text-slate-700">
                        <RichMathText text={row.highYieldTopics} />
                      </td>
                      <td className="p-3 text-slate-600 font-bengali">{row.nctbChapters}</td>
                      <td className="p-3 text-slate-600">{row.companionBook}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mandatory Viva Voce Document Checklist */}
          <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-xs space-y-3">
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              Mandatory Viva Voce Document Checklist (Condition 14)
            </h2>
            <p className="text-xs text-slate-500">
              Bring originals + 1 attested copy set (Grade-9 or higher Gazetted Officer).
            </p>
            <div className="space-y-2">
              {VIVA_DOCUMENT_CHECKLIST.map((docItem, idx) => {
                const checked = vivaChecked.includes(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      setVivaChecked((prev) => (prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]))
                    }
                    className={`w-full min-h-[48px] text-left p-3 rounded-xl border transition active:scale-[0.99] flex items-start gap-3 cursor-pointer ${
                      checked ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50/70 border-slate-200'
                    }`}
                  >
                    {checked ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                    )}
                    <span className={`text-xs sm:text-sm leading-relaxed ${checked ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                      {idx + 1}. {docItem}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
