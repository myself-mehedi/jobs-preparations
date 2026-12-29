import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  GraduationCap,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { FIREBASE_PROJECT_ID } from '../../lib/firebase';

export const LoginScreen: React.FC = () => {
  const {
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resetPassword,
    authError,
    authNotice,
    clearAuthMessages,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) return;
    setSubmitting(true);
    try {
      if (mode === 'register') {
        await registerWithEmail(name, email, password);
      } else {
        await signInWithEmail(email, password);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 text-white flex flex-col items-center justify-center p-3 sm:p-6">
      {/* Compact Mobile Header (Above the fold on phones) */}
      <div className="lg:hidden w-full max-w-md mb-3 px-1 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-500 text-white flex items-center justify-center shadow-md">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <div className="font-extrabold text-base leading-tight">JobPrep Pro</div>
            <div className="text-[11px] text-indigo-200 font-bengali">বিবিএস SA/JSA ২০২৬–২৭ পোর্টাল</div>
          </div>
        </div>
        <span className="text-[10px] px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 font-bold">
          Live Cloud
        </span>
      </div>

      <div className="w-full max-w-md lg:max-w-5xl grid lg:grid-cols-12 bg-white text-slate-900 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden border border-white/10">
        {/* Left Editorial Panel (Below form on phones) */}
        <div className="order-2 lg:order-1 lg:col-span-6 bg-gradient-to-br from-indigo-900 via-indigo-950 to-slate-900 text-white p-6 sm:p-10 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-xs font-semibold tracking-wide mb-4 sm:mb-6">
              <Sparkles className="w-3.5 h-3.5" />
              BBS SA / JSA 2026–2027 &amp; Govt Job Prep
            </div>

            <h1 className="hidden lg:block text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
              JobPrep Pro
              <span className="block text-indigo-300 text-xl sm:text-2xl font-bengali font-semibold mt-1.5">
                পরিসংখ্যান সহকারী ও সরকারি চাকরি প্রস্তুতি পোর্টাল
              </span>
            </h1>

            <p className="mt-2 lg:mt-4 text-xs sm:text-sm text-indigo-100/80 leading-relaxed">
              Secure role-gated Student (<code className="text-indigo-200">/app</code>) and Admin (
              <code className="text-indigo-200">/admin</code>) exam preparation portal aligned with BBS Schedule-2
              Written (80 marks / 90 min) &amp; Clause-13 MCQ Screening standards.
            </p>

            <div className="mt-5 sm:mt-7 space-y-2.5 sm:space-y-3">
              {[
                'Server-timed MCQ & Written Mock Arena (Bangla + KaTeX math)',
                '25-Day Intensive Sprint Roadmap with streak & NCTB tracking',
                'Automated Mistake Vault (clears only after 2 consecutive corrects)',
                'Phone camera script upload, Admin Grader & Cohort Diagnostics',
              ].map((feat) => (
                <div key={feat} className="flex items-start gap-2.5 text-xs sm:text-sm text-indigo-100">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{feat}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 sm:mt-8 pt-4 sm:pt-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-200/75">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Firebase Auth &amp; Firestore • <strong className="text-white">{FIREBASE_PROJECT_ID}</strong>
            </span>
            <span className="font-mono">Grade-13 • 9th Pay Scale</span>
          </div>
        </div>

        {/* Right Production Sign-In Panel (First above the fold on phones) */}
        <div className="order-1 lg:order-2 lg:col-span-6 p-5 sm:p-10 flex flex-col justify-center bg-white">
          <div className="flex items-center gap-2.5 mb-1">
            <div className="hidden lg:flex w-10 h-10 rounded-xl bg-indigo-600 text-white items-center justify-center shadow-sm">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">Sign in to JobPrep Pro</h2>
              <p className="text-xs text-slate-500">Admin &amp; registered students route automatically by role</p>
            </div>
          </div>

          {authError && (
            <div className="mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-medium leading-relaxed">{authError}</p>
                <button
                  type="button"
                  onClick={clearAuthMessages}
                  className="mt-1 underline font-semibold text-rose-800 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {authNotice && (
            <div className="mt-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <p className="font-medium leading-relaxed flex-1">{authNotice}</p>
            </div>
          )}

          {/* Google Sign-In */}
          <button
            type="button"
            onClick={signInWithGoogle}
            className="mt-4 sm:mt-6 w-full min-h-[48px] flex items-center justify-center gap-3 px-4 py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 active:scale-[0.99] transition font-semibold text-sm text-slate-800 shadow-xs cursor-pointer"
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
              />
              <path
                fill="#34A853"
                d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
              />
              <path
                fill="#EA4335"
                d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
              />
            </svg>
            Continue with Google
          </button>

          <div className="my-4 flex items-center gap-3 text-xs text-slate-400">
            <div className="flex-1 h-px bg-slate-200" />
            <span>or email &amp; password</span>
            <div className="flex-1 h-px bg-slate-200" />
          </div>

          <div className="flex rounded-xl bg-slate-100 p-1 mb-3.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                clearAuthMessages();
              }}
              className={`flex-1 py-2.5 rounded-lg transition cursor-pointer ${
                mode === 'login' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                clearAuthMessages();
              }}
              className={`flex-1 py-2.5 rounded-lg transition cursor-pointer ${
                mode === 'register' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              New Student Sign-Up
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === 'register' && (
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  name="name"
                  autoComplete="name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            )}
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="email"
                name="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="password"
                name="password"
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 6 characters)"
                className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {mode === 'login' && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => resetPassword(email)}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] disabled:opacity-60 text-white font-semibold text-sm shadow-sm transition cursor-pointer"
            >
              {submitting ? 'Authenticating...' : mode === 'register' ? 'Create Student Account' : 'Sign In'}
            </button>
          </form>

          <p className="mt-5 text-[11px] text-center text-slate-500 leading-relaxed">
            Admin access is automatically granted to verified administrator accounts via Google Sign-In.
          </p>
        </div>
      </div>
    </div>
  );
};
