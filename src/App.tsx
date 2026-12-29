import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  BookMarked,
  BookOpen,
  ClipboardCheck,
  CloudOff,
  FileCheck2,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
  X,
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
import { FIREBASE_PROJECT_ID } from './lib/firebase';

type StudentTab = 'dashboard' | 'roadmap' | 'arena' | 'analytics' | 'resources';
type AdminTab = 'analytics' | 'exams' | 'students' | 'grading';
type PortalSide = 'app' | 'admin';

function readSideFromPath(): PortalSide {
  return window.location.pathname.startsWith('/admin') ? 'admin' : 'app';
}

const AuthenticatedShell: React.FC = () => {
  const { user, backendMode, cloudError, switchPreviewRole, signOut } = useAuth();
  const { myProgress, attempts, onResetDemoWorkspace } = usePortalData();

  const [portalSide, setPortalSide] = useState<PortalSide>(() => {
    if (!user) return 'app';
    if (user.role === 'admin') {
      return window.location.pathname.startsWith('/app') ? 'app' : 'admin';
    }
    return 'app';
  });

  const [studentTab, setStudentTab] = useState<StudentTab>('dashboard');
  const [adminTab, setAdminTab] = useState<AdminTab>('analytics');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showCloudNotice, setShowCloudNotice] = useState(true);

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

  if (!user) return <LoginScreen />;

  const isAdmin = user.role === 'admin';
  const activeSide: PortalSide = isAdmin ? portalSide : 'app';

  const pendingGradingCount = attempts.filter((a) => a.format === 'written' && a.status === 'submitted').length;
  const activeMistakesCount = myProgress.mistakeQuestionIds.length;

  const studentNav: Array<{ id: StudentTab; label: string; icon: React.ElementType; badge?: number }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'roadmap', label: '25-Day Roadmap', icon: BookOpen },
    { id: 'arena', label: 'Mock Test Arena', icon: FileCheck2 },
    { id: 'analytics', label: 'Analytics & Vault', icon: Target, badge: activeMistakesCount },
    { id: 'resources', label: 'Diagnostic & BBS Hub', icon: BookMarked },
  ];

  const adminNav: Array<{ id: AdminTab; label: string; icon: React.ElementType; badge?: number }> = [
    { id: 'analytics', label: 'Cohort Analytics', icon: BarChart3 },
    { id: 'exams', label: 'Exam & Q Builder', icon: Sparkles },
    { id: 'grading', label: 'Grading & Diagnostics', icon: ClipboardCheck, badge: pendingGradingCount },
    { id: 'students', label: 'Students & Batches', icon: Users },
  ];

  const handleSwitchPortalSide = (side: PortalSide) => {
    if (side === 'admin' && !isAdmin) return;
    setPortalSide(side);
    window.history.pushState(null, '', side === 'admin' ? '/admin' : '/app');
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Brand */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label="Toggle Menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <div className="flex items-center gap-2.5">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-xs ${
                  activeSide === 'admin' ? 'bg-slate-900' : 'bg-indigo-600'
                }`}
              >
                {activeSide === 'admin' ? <ShieldCheck className="w-5 h-5 text-amber-400" /> : <GraduationCap className="w-5 h-5" />}
              </div>
              <div className="leading-tight">
                <div className="font-extrabold text-sm sm:text-base text-slate-900 flex items-center gap-2">
                  JobPrep Pro
                  <span
                    className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full uppercase ${
                      activeSide === 'admin' ? 'bg-slate-900 text-amber-300' : 'bg-indigo-100 text-indigo-800'
                    }`}
                  >
                    {activeSide === 'admin' ? '/admin' : '/app'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 hidden sm:block">
                  BBS SA/JSA 2026–2027 Preparation Portal
                </div>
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
                      onClick={() => setStudentTab(item.id)}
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
                      onClick={() => setAdminTab(item.id)}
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

          {/* Right Controls: Role/View Switch + User */}
          <div className="flex items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={() => handleSwitchPortalSide(activeSide === 'admin' ? 'app' : 'admin')}
                className="px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800 cursor-pointer"
              >
                {activeSide === 'admin' ? 'Student View (/app)' : 'Admin Console (/admin)'}
              </button>
            )}

            {backendMode === 'local' && !isAdmin && (
              <button
                type="button"
                onClick={() => {
                  switchPreviewRole('admin');
                  setPortalSide('admin');
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-900 text-amber-300 text-xs font-bold cursor-pointer hidden sm:inline-flex items-center gap-1"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Switch to Admin
              </button>
            )}

            <button
              type="button"
              onClick={signOut}
              className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition cursor-pointer"
              title={`Sign out (${user.email})`}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
            {(activeSide === 'app' ? studentNav : adminNav).map((item) => {
              const Icon = item.icon;
              const active = activeSide === 'app' ? studentTab === item.id : adminTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (activeSide === 'app') setStudentTab(item.id as StudentTab);
                    else setAdminTab(item.id as AdminTab);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between cursor-pointer ${
                    active ? 'bg-indigo-600 text-white' : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-mono">{item.badge}</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Optional Local Mode / Firebase Setup Banner */}
      {backendMode === 'local' && showCloudNotice && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
            <div className="flex items-center gap-2">
              <CloudOff className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                <strong>Local Preview Mode:</strong> {cloudError || 'Changes persist in browser storage.'} Enable
                Firestore &amp; Google Auth in{' '}
                <a
                  href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore`}
                  target="_blank"
                  rel="noreferrer"
                  className="underline font-bold text-indigo-800"
                >
                  Firebase Console ({FIREBASE_PROJECT_ID})
                </a>{' '}
                for live multi-user sync.
              </span>
            </div>
            <div className="flex items-center gap-2">
              {isAdmin && (
                <button
                  type="button"
                  onClick={onResetDemoWorkspace}
                  className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Reset Demo Data
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowCloudNotice(false)}
                className="text-amber-700 hover:text-amber-950 font-bold cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {activeSide === 'app' ? (
          <>
            {studentTab === 'dashboard' && <StudentDashboard onNavigate={(t) => setStudentTab(t)} />}
            {studentTab === 'roadmap' && <StudyRoadmapView onNavigate={(t) => setStudentTab(t)} />}
            {studentTab === 'arena' && <MockTestArena />}
            {studentTab === 'analytics' && <AnalyticsAndMistakeVault />}
            {studentTab === 'resources' && <DiagnosticAndResourceHub />}
          </>
        ) : (
          <>
            {adminTab === 'analytics' && <AdminCohortAnalytics />}
            {adminTab === 'exams' && <AdminExamBuilder />}
            {adminTab === 'grading' && <AdminWrittenGradingAndDiagnostics />}
            {adminTab === 'students' && <AdminStudentBatchManager />}
          </>
        )}
      </main>
    </div>
  );
};

const RootRouter: React.FC = () => {
  const { loading, user } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3">
        <div className="w-9 h-9 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-semibold text-slate-500">Verifying session &amp; role permissions...</p>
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
