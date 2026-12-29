import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BookMarked,
  BookOpen,
  ClipboardCheck,
  FileCheck2,
  FileCode2,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PortalDataProvider, usePortalData } from './context/PortalDataContext';
import { LoginScreen } from './components/auth/LoginScreen';
import { StudentDashboard } from './components/student/StudentDashboard';
import { StudyRoadmapView } from './components/student/StudyRoadmapView';
import { MockTestArena } from './components/student/MockTestArena';
import { AnalyticsAndMistakeVault } from './components/student/AnalyticsAndMistakeVault';
import { DiagnosticAndResourceHub } from './components/student/DiagnosticAndResourceHub';
import { AdminExamBuilder } from './components/admin/AdminExamBuilder';
import { AdminStudentBatchManager } from './components/admin/AdminStudentBatchManager';
import { AdminWrittenGradingAndDiagnostics } from './components/admin/AdminWrittenGradingAndDiagnostics';
import { AdminCohortAnalytics } from './components/admin/AdminCohortAnalytics';
import { AdminHtmlImporterHub } from './components/admin/AdminHtmlImporterHub';

type StudentTab = 'dashboard' | 'roadmap' | 'arena' | 'analytics' | 'resources';
type AdminTab = 'analytics' | 'importer' | 'exams' | 'students' | 'grading';
type PortalSide = 'app' | 'admin';

function readSideFromPath(): PortalSide {
  return window.location.pathname.startsWith('/admin') ? 'admin' : 'app';
}

const AuthenticatedShell: React.FC = () => {
  const { user, signOut } = useAuth();
  const { myProgress, attempts, exams, loadingData, dataError, refreshData, onSeedBbsPack } = usePortalData();

  const [portalSide, setPortalSide] = useState<PortalSide>(() => {
    if (!user) return 'app';
    if (user.role === 'admin') {
      return window.location.pathname.startsWith('/app') ? 'app' : 'admin';
    }
    return 'app';
  });

  const [studentTab, setStudentTab] = useState<StudentTab>('dashboard');
  const [adminTab, setAdminTab] = useState<AdminTab>('analytics');
  const [inLiveExamSession, setInLiveExamSession] = useState(false);
  const [initializingPack, setInitializingPack] = useState(false);

  // Sync URL with role-gated `/app` vs `/admin`
  useEffect(() => {
    if (!user) return;
    const enforcedSide: PortalSide = user.role === 'admin' ? portalSide : 'app';
    if (enforcedSide !== portalSide) {
      setPortalSide(enforcedSide);
    }
    const targetPath = enforcedSide === 'admin' ? '/admin' : '/app';
    if (window.location.pathname !== targetPath) {
      window.history.replaceState(null, '', targetPath);
    }
  }, [user, portalSide]);

  useEffect(() => {
    const onPop = () => {
      const next = readSideFromPath();
      if (next === 'admin' && user?.role !== 'admin') {
        setPortalSide('app');
      } else {
        setPortalSide(next);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [user]);

  useEffect(() => {
    if (studentTab !== 'arena' || portalSide !== 'app') {
      setInLiveExamSession(false);
    }
  }, [studentTab, portalSide]);

  if (!user) return <LoginScreen />;

  const isAdmin = user.role === 'admin';
  const activeSide: PortalSide = isAdmin ? portalSide : 'app';

  const pendingGradingCount = attempts.filter((a) => a.format === 'written' && a.status === 'submitted').length;
  const activeMistakesCount = myProgress.mistakeQuestionIds.length;

  const studentNav: Array<{ id: StudentTab; label: string; shortLabel: string; icon: React.ElementType; badge?: number }> = [
    { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
    { id: 'roadmap', label: '25-Day Roadmap', shortLabel: 'Plan', icon: BookOpen },
    { id: 'arena', label: 'Mock Test Arena', shortLabel: 'Mocks', icon: FileCheck2 },
    { id: 'analytics', label: 'Analytics & Vault', shortLabel: 'Vault', icon: Target, badge: activeMistakesCount },
    { id: 'resources', label: 'Diagnostic & BBS Hub', shortLabel: 'Hub', icon: BookMarked },
  ];

  const adminNav: Array<{ id: AdminTab; label: string; shortLabel: string; icon: React.ElementType; badge?: number }> = [
    { id: 'analytics', label: 'Cohort Analytics', shortLabel: 'Cohort', icon: BarChart3 },
    { id: 'importer', label: 'HTML Importer', shortLabel: 'Import', icon: FileCode2 },
    { id: 'exams', label: 'Exam Builder', shortLabel: 'Exams', icon: Sparkles },
    { id: 'grading', label: 'Grading & Guides', shortLabel: 'Grade', icon: ClipboardCheck, badge: pendingGradingCount },
    { id: 'students', label: 'Students', shortLabel: 'Users', icon: Users },
  ];

  const handleSwitchPortalSide = (side: PortalSide) => {
    if (side === 'admin' && !isAdmin) return;
    setPortalSide(side);
    window.history.pushState(null, '', side === 'admin' ? '/admin' : '/app');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectStudentTab = (tab: StudentTab) => {
    setStudentTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectAdminTab = (tab: AdminTab) => {
    setAdminTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleInitializeCurriculum = async () => {
    setInitializingPack(true);
    try {
      await onSeedBbsPack();
    } finally {
      setInitializingPack(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Compact Sticky Top Navbar (hidden on phones during live exam for maximum space) */}
      <header
        className={`sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200 ${
          inLiveExamSession ? 'hidden lg:block' : ''
        }`}
      >
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center text-white shadow-xs shrink-0 ${
                activeSide === 'admin' ? 'bg-slate-900' : 'bg-indigo-600'
              }`}
            >
              {activeSide === 'admin' ? (
                <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400" />
              ) : (
                <GraduationCap className="w-4 h-4 sm:w-5 sm:h-5" />
              )}
            </div>
            <div className="leading-tight min-w-0">
              <div className="font-extrabold text-sm sm:text-base text-slate-900 flex items-center gap-1.5 truncate">
                <span>JobPrep Pro</span>
                <span
                  className={`text-[10px] font-mono font-bold px-1.5 sm:px-2 py-0.5 rounded-full uppercase shrink-0 ${
                    activeSide === 'admin' ? 'bg-slate-900 text-amber-300' : 'bg-indigo-100 text-indigo-800'
                  }`}
                >
                  {activeSide === 'admin' ? '/admin' : '/app'}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 hidden sm:block truncate">
                BBS SA/JSA 2026–2027 Preparation Portal
              </div>
            </div>
          </div>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-1">
            {activeSide === 'app'
              ? studentNav.map((item) => {
                  const Icon = item.icon;
                  const active = studentTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectStudentTab(item.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                        active ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {item.label}
                      {typeof item.badge === 'number' && item.badge > 0 && (
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                            active ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })
              : adminNav.map((item) => {
                  const Icon = item.icon;
                  const active = adminTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectAdminTab(item.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                        active ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {item.label}
                      {typeof item.badge === 'number' && item.badge > 0 && (
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                            active ? 'bg-amber-400 text-slate-950' : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => handleSwitchPortalSide(activeSide === 'admin' ? 'app' : 'admin')}
                className="px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[11px] sm:text-xs font-bold text-slate-800 cursor-pointer whitespace-nowrap"
              >
                <span className="sm:hidden">{activeSide === 'admin' ? 'Student' : 'Admin'}</span>
                <span className="hidden sm:inline">
                  {activeSide === 'admin' ? 'Student View (/app)' : 'Admin Console (/admin)'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={signOut}
              className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition cursor-pointer"
              title={`Sign out (${user.email})`}
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-6 py-4 sm:py-8 pb-24 lg:pb-8 space-y-4">
        {dataError && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-semibold">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              Firestore Sync Notice: {dataError}
            </span>
            <button
              type="button"
              onClick={refreshData}
              className="px-3 py-1.5 rounded-lg bg-white border border-rose-300 text-rose-800 font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          </div>
        )}

        {/* First-Run Admin Curriculum Initializer (shown ONLY when Firestore has 0 exams!) */}
        {isAdmin && activeSide === 'admin' && !loadingData && exams.length === 0 && (
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-indigo-900 to-slate-900 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                Clean Live Firestore Database Connected
              </div>
              <h2 className="text-base sm:text-lg font-extrabold">
                Initialize Official BBS SA/JSA 2026–2027 Curriculum
              </h2>
              <p className="text-xs text-indigo-100/85">
                Publishes the 2 exam batches, 25-Day Sprint Plan, Mock Tests 1–3 (with locked answer keys), and
                Strategic Blueprint Guide — with zero fake students or demo attempts.
              </p>
            </div>
            <button
              type="button"
              onClick={handleInitializeCurriculum}
              disabled={initializingPack}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              {initializingPack ? 'Publishing to Firestore...' : 'Publish BBS 2026–27 Pack'}
            </button>
          </div>
        )}

        {activeSide === 'app' ? (
          <>
            {studentTab === 'dashboard' && <StudentDashboard onNavigate={handleSelectStudentTab} />}
            {studentTab === 'roadmap' && <StudyRoadmapView onNavigate={handleSelectStudentTab} />}
            {studentTab === 'arena' && <MockTestArena onExamSessionChange={setInLiveExamSession} />}
            {studentTab === 'analytics' && <AnalyticsAndMistakeVault />}
            {studentTab === 'resources' && <DiagnosticAndResourceHub />}
          </>
        ) : (
          <>
            {adminTab === 'analytics' && <AdminCohortAnalytics />}
            {adminTab === 'importer' && <AdminHtmlImporterHub />}
            {adminTab === 'exams' && <AdminExamBuilder onOpenHtmlImporter={() => handleSelectAdminTab('importer')} />}
            {adminTab === 'grading' && <AdminWrittenGradingAndDiagnostics />}
            {adminTab === 'students' && <AdminStudentBatchManager />}
          </>
        )}
      </main>

      {/* Mobile Persistent Bottom Navigation Bar */}
      {!inLiveExamSession && (
        <nav
          aria-label="Mobile Navigation"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] pb-safe"
        >
          <div className="grid grid-cols-5 max-w-lg mx-auto px-1 pt-1.5">
            {activeSide === 'app'
              ? studentNav.map((item) => {
                  const Icon = item.icon;
                  const active = studentTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectStudentTab(item.id)}
                      className={`relative flex flex-col items-center justify-center py-1.5 rounded-xl transition active:scale-95 cursor-pointer ${
                        active ? 'text-indigo-600' : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <div
                        className={`relative p-1.5 rounded-xl transition ${
                          active ? 'bg-indigo-50 text-indigo-600' : ''
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                        {typeof item.badge === 'number' && item.badge > 0 && (
                          <span className="absolute -top-0.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-mono font-extrabold flex items-center justify-center">
                            {item.badge > 99 ? '99+' : item.badge}
                          </span>
                        )}
                      </div>
                      <span className={`text-[10px] mt-0.5 leading-none ${active ? 'font-extrabold' : 'font-semibold'}`}>
                        {item.shortLabel}
                      </span>
                    </button>
                  );
                })
              : adminNav.map((item) => {
                  const Icon = item.icon;
                  const active = adminTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectAdminTab(item.id)}
                      className={`relative flex flex-col items-center justify-center py-1.5 rounded-xl transition active:scale-95 cursor-pointer ${
                        active ? 'text-slate-900' : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <div
                        className={`relative p-1.5 rounded-xl transition ${
                          active ? 'bg-slate-900 text-amber-300' : ''
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                        {typeof item.badge === 'number' && item.badge > 0 && (
                          <span className="absolute -top-0.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-slate-950 text-[9px] font-mono font-extrabold flex items-center justify-center">
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <span className={`text-[10px] mt-0.5 leading-none ${active ? 'font-extrabold' : 'font-semibold'}`}>
                        {item.shortLabel}
                      </span>
                    </button>
                  );
                })}
          </div>
        </nav>
      )}
    </div>
  );
};

const RootRouter: React.FC = () => {
  const { loading, user } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3">
        <div className="w-9 h-9 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-semibold text-slate-500">Connecting to Firebase Auth &amp; Firestore...</p>
      </div>
    );
  }
  if (!user) return <LoginScreen />;
  return <AuthenticatedShell />;
};

export default function App() {
  return (
    <AuthProvider>
      <PortalDataProvider>
        <RootRouter />
      </PortalDataProvider>
    </AuthProvider>
  );
}
