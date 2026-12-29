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

  // Data Dossier filters
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<'ALL' | DossierFact['category']>('ALL');
  const [highPriorityOnly, setHighPriorityOnly] = useState(false);
  const [memorizeMode, setMemorizeMode] = useState(false);
  const [revealedIds, setRevealedIds] = useState<string[]>([]);

  // Viva local checklist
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
    <div className="space-y-6">
      {/* Header & Sub-Tabs */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            Admin Guides • Verified 2025–2026 BBS Data • NCTB Blueprint
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">Diagnostic &amp; Resource Hub</h1>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'diagnostics' as const, label: `Admin Diagnostic Guides (${publishedGuides.length})`, icon: Sparkles },
            { id: 'dossier' as const, label: 'BBS 2025–26 Official Data Dossier', icon: Database },
            { id: 'blueprint' as const, label: 'NCTB Matrix, Weightage & Viva Checklist', icon: BookMarked },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: Personalized Admin Diagnostic Guides */}
      {activeTab === 'diagnostics' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-3">
            {publishedGuides.length === 0 ? (
              <div className="bg-white rounded-2xl p-6 border border-slate-200 text-xs text-slate-500">
                No diagnostic guides published for your batch yet.
              </div>
            ) : (
              publishedGuides.map((g) => (
                <button
                  key={g.diagId}
                  type="button"
                  onClick={() => setSelectedDiagId(g.diagId)}
                  className={`w-full text-left p-4 rounded-2xl border transition cursor-pointer ${
                    activeGuide?.diagId === g.diagId
                      ? 'bg-indigo-50 border-indigo-400 shadow-xs'
                      : 'bg-white border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-indigo-700">
                    <span>{g.targetUid ? 'Personalized for You' : g.targetLabel}</span>
                    <span className="uppercase">{g.format}</span>
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900 mt-1">{g.title}</h3>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-2">{g.summary}</p>
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-8 space-y-5">
            {activeGuide ? (
              <>
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                  <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-extrabold text-slate-900">{activeGuide.title}</h2>
                      <p className="text-xs text-slate-500">{activeGuide.targetLabel}</p>
                    </div>
                    <FileText className="w-5 h-5 text-indigo-600" />
                  </div>
                  <div className="p-4 sm:p-6">
                    {activeGuide.format === 'html' ? (
                      <iframe
                        title={activeGuide.title}
                        sandbox=""
                        srcDoc={`<!doctype html><html><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;600;700&display=swap" rel="stylesheet"></head><body style="margin:0;padding:0;background:#fff;">${activeGuide.htmlContent}</body></html>`}
                        className="w-full min-h-[520px] rounded-xl border border-slate-100"
                      />
                    ) : (
                      <div className="prose prose-sm max-w-none whitespace-pre-wrap text-slate-800 font-bengali">
                        <RichMathText text={activeGuide.htmlContent} block />
                      </div>
                    )}
                  </div>
                </div>

                {activeGuide.checklistItems.length > 0 && (
                  <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-3">
                    <h3 className="text-sm font-extrabold text-slate-900">Action Recovery Checklist</h3>
                    <div className="space-y-2">
                      {activeGuide.checklistItems.map((item) => {
                        const checked = myProgress.completedDiagnosticTaskIds.includes(item.id);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onToggleDiagnosticTask(item.id)}
                            className={`w-full text-left p-3 rounded-xl border transition flex items-start gap-3 cursor-pointer ${
                              checked ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50/60 hover:bg-slate-50 border-slate-200'
                            }`}
                          >
                            {checked ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            ) : (
                              <Circle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                            )}
                            <span className={`text-sm font-bengali ${checked ? 'line-through text-slate-400' : 'text-slate-800'}`}>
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
              <div className="bg-white rounded-2xl p-10 border border-slate-200 text-center text-slate-500">
                Select a diagnostic guide to view.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Searchable BBS 2025–2026 Official Data Dossier */}
      {activeTab === 'dossier' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3.5">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search GDP, CPI, Economic Census, HIES, Nobels, Catherine Pollard, Rooppur..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHighPriorityOnly((v) => !v)}
                  className={`px-3.5 py-2.5 rounded-xl text-xs font-bold border cursor-pointer ${
                    highPriorityOnly
                      ? 'bg-amber-100 border-amber-300 text-amber-900'
                      : 'bg-white border-slate-300 text-slate-700'
                  }`}
                >
                  ★ High-Yield Only
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMemorizeMode((v) => !v);
                    setRevealedIds([]);
                  }}
                  className={`px-3.5 py-2.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer ${
                    memorizeMode
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : 'bg-white border-slate-300 text-slate-700'
                  }`}
                >
                  {memorizeMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  Active Recall Mode
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {DOSSIER_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    category === cat ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {filteredDossier.map((fact) => {
              const hidden = memorizeMode && !revealedIds.includes(fact.id);
              return (
                <div
                  key={fact.id}
                  onClick={() => memorizeMode && toggleReveal(fact.id)}
                  className={`bg-white rounded-2xl p-5 border shadow-xs transition ${
                    fact.highPriority ? 'border-indigo-200' : 'border-slate-200'
                  } ${memorizeMode ? 'cursor-pointer hover:border-indigo-400' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] mb-1.5">
                    <span className="font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700">
                      {fact.category}
                    </span>
                    <span className="font-mono text-slate-400">{fact.vintage}</span>
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900">{fact.indicator}</h3>
                  <div
                    className={`mt-2 p-2.5 rounded-xl font-bold text-sm transition ${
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
                    <div className="mt-2 text-[11px] font-bold text-indigo-600">Click card to reveal answer</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: Exam Blueprint, Weightage Chart & Viva Checklist */}
      {activeTab === 'blueprint' && (
        <div className="space-y-6">
          {/* Circular Highlights */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {BBS_CIRCULAR_HIGHLIGHTS.map((item) => (
              <div key={item.label} className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs">
                <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">{item.label}</div>
                <div className="mt-1 text-sm font-bold text-slate-900 font-bengali">{item.value}</div>
              </div>
            ))}
          </div>

          {/* Historical Weightage Recharts Stacked Chart */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs">
            <h2 className="text-base font-extrabold text-slate-900">
              Empirical Subject Weightage Audit (2016–2025 BBS SA/JSA Papers)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 mb-4">
              Bangla + English averaged 53.3% across MCQ eras and hold exactly 50% in the 2025 Schedule-2 Written format.
            </p>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={HISTORICAL_WEIGHTAGE_DATA} margin={{ top: 10, right: 20, left: -10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="exam" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis unit="%" tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="Bangla" stackId="a" fill="#10b981" />
                  <Bar dataKey="English" stackId="a" fill="#0ea5e9" />
                  <Bar dataKey="Mathematics" stackId="a" fill="#4f46e5" />
                  <Bar dataKey="GK & BBS" stackId="a" fill="#f59e0b" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* NCTB Book & Chapter Matrix */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs overflow-x-auto">
            <h2 className="text-base font-extrabold text-slate-900 mb-3">Ranked NCTB Chapter &amp; Companion Book Matrix</h2>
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

          {/* Mandatory Viva Voce Document Checklist */}
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-xs space-y-3">
            <h2 className="text-base font-extrabold text-slate-900">
              Mandatory Viva Voce Document Checklist (Circular Condition 14)
            </h2>
            <p className="text-xs text-slate-500">
              Bring originals + 1 set of photocopies attested by a Grade-9 or higher Gazetted Officer.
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
                    className={`w-full text-left p-3 rounded-xl border transition flex items-start gap-3 cursor-pointer ${
                      checked ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-50/70 border-slate-200'
                    }`}
                  >
                    {checked ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    )}
                    <span className={`text-xs sm:text-sm ${checked ? 'line-through text-slate-400' : 'text-slate-800'}`}>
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
