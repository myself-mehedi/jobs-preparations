import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  User as FirebaseUser,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { ADMIN_BOOTSTRAP_EMAIL, auth, db, googleProvider } from '../lib/firebase';
import { checkFirestoreAvailability, StorageBackendMode } from '../lib/portalService';
import { UserProfile, UserRole } from '../types/portal';

const LOCAL_SESSION_KEY = 'jobprep_pro_local_session_v1';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  backendMode: StorageBackendMode;
  cloudError: string | null;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  enterLocalPreview: (role: UserRole) => void;
  switchPreviewRole: (role: UserRole) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function resolveCloudUserProfile(fbUser: FirebaseUser): Promise<{
  profile: UserProfile;
  cloudOk: boolean;
  error?: string;
}> {
  const emailLower = (fbUser.email || '').toLowerCase();
  const isBootstrapAdmin = emailLower === ADMIN_BOOTSTRAP_EMAIL.toLowerCase() && fbUser.emailVerified;
  const nowIso = new Date().toISOString();

  const availability = await checkFirestoreAvailability();
  if (!availability.ok) {
    // Cloud Firestore API not enabled yet — keep Firebase Auth identity, run data layer locally
    return {
      profile: {
        uid: fbUser.uid,
        name: fbUser.displayName || emailLower.split('@')[0] || 'Candidate',
        email: fbUser.email || '',
        photoURL: fbUser.photoURL || undefined,
        role: isBootstrapAdmin ? 'admin' : 'student',
        batchIds: ['bbs-sa-jsa-2027'],
        targetExamDate: '2027-02-25',
        createdAt: nowIso,
        lastActiveAt: nowIso,
      },
      cloudOk: false,
      error: availability.error,
    };
  }

  let serverVerifiedAdmin = isBootstrapAdmin;
  try {
    const adminProbe = await getDoc(doc(db, 'adminConfig', 'access'));
    if (adminProbe.exists()) {
      serverVerifiedAdmin = true;
    }
  } catch {
    // Non-admin or probe doc absent -> rely on bootstrap admin / admins doc check
  }

  const userRef = doc(db, 'users', fbUser.uid);
  const existing = await getDoc(userRef);

  if (existing.exists()) {
    const data = existing.data();
    const effectiveRole: UserRole = serverVerifiedAdmin || data.role === 'admin' ? 'admin' : 'student';
    // Update lastActiveAt quietly
    setDoc(userRef, { lastActiveAt: serverTimestamp(), updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
    return {
      profile: {
        uid: fbUser.uid,
        name: String(data.name || fbUser.displayName || 'Student'),
        email: String(data.email || fbUser.email || ''),
        photoURL: fbUser.photoURL || (data.photoURL ? String(data.photoURL) : undefined),
        role: effectiveRole,
        batchIds: Array.isArray(data.batchIds) && data.batchIds.length > 0 ? data.batchIds : ['bbs-sa-jsa-2027'],
        targetExamDate: data.targetExamDate ? String(data.targetExamDate) : '2027-02-25',
        createdAt: nowIso,
        lastActiveAt: nowIso,
      },
      cloudOk: true,
    };
  }

  const newProfile: UserProfile = {
    uid: fbUser.uid,
    name: fbUser.displayName || emailLower.split('@')[0] || 'Student',
    email: fbUser.email || '',
    photoURL: fbUser.photoURL || undefined,
    role: serverVerifiedAdmin ? 'admin' : 'student',
    batchIds: ['bbs-sa-jsa-2027'],
    targetExamDate: '2027-02-25',
    createdAt: nowIso,
    lastActiveAt: nowIso,
  };

  await setDoc(userRef, {
    uid: newProfile.uid,
    name: newProfile.name,
    email: newProfile.email,
    ...(newProfile.photoURL ? { photoURL: newProfile.photoURL } : {}),
    role: newProfile.role,
    batchIds: newProfile.batchIds,
    targetExamDate: newProfile.targetExamDate,
    createdAt: serverTimestamp(),
    lastActiveAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return { profile: newProfile, cloudOk: true };
}

function buildLocalPreviewProfile(role: UserRole): UserProfile {
  const nowIso = new Date().toISOString();
  if (role === 'admin') {
    return {
      uid: 'admin-local',
      name: 'Mehedi Hasan (Admin)',
      email: ADMIN_BOOTSTRAP_EMAIL,
      role: 'admin',
      batchIds: ['bbs-sa-jsa-2027', 'govt-grade13-general'],
      targetExamDate: '2027-02-25',
      createdAt: nowIso,
      lastActiveAt: nowIso,
    };
  }
  return {
    uid: 'student-demo-1',
    name: 'Nusrat Jahan Mim',
    email: 'nusrat.stat.du@gmail.com',
    role: 'student',
    batchIds: ['bbs-sa-jsa-2027'],
    targetExamDate: '2027-02-25',
    createdAt: nowIso,
    lastActiveAt: nowIso,
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [backendMode, setBackendMode] = useState<StorageBackendMode>('local');
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          const { profile, cloudOk, error } = await resolveCloudUserProfile(fbUser);
          setUser(profile);
          setBackendMode(cloudOk ? 'cloud' : 'local');
          setCloudError(cloudOk ? null : error || 'Cloud Firestore API is not yet enabled on project job-preparations.');
          localStorage.removeItem(LOCAL_SESSION_KEY);
        } catch (err) {
          setCloudError(err instanceof Error ? err.message : String(err));
          setBackendMode('local');
        } finally {
          setLoading(false);
        }
        return;
      }

      // Restore local preview session if active
      try {
        const saved = localStorage.getItem(LOCAL_SESSION_KEY);
        if (saved === 'admin' || saved === 'student') {
          setUser(buildLocalPreviewProfile(saved));
          setBackendMode('local');
        } else {
          setUser(null);
        }
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    });

    return () => unsub();
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('operation-not-allowed') || msg.includes('configuration-not-found')) {
        setAuthError(
          'Google Sign-In is not enabled yet in Firebase Console (Authentication → Sign-in method). You can enable it there or launch Local Preview below to explore immediately.',
        );
      } else if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('operation-not-allowed') || msg.includes('configuration-not-found')) {
        setAuthError(
          'Email/Password sign-in is not enabled yet in Firebase Console. Enable it under Authentication → Sign-in method, or use Local Preview below.',
        );
      } else {
        setAuthError(msg);
      }
    }
  }, []);

  const registerWithEmail = useCallback(async (name: string, email: string, password: string) => {
    setAuthError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (name.trim()) {
        await updateProfile(cred.user, { displayName: name.trim() });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('operation-not-allowed') || msg.includes('configuration-not-found')) {
        setAuthError(
          'Email/Password registration is not enabled yet in Firebase Console. Enable it under Authentication → Sign-in method, or use Local Preview below.',
        );
      } else {
        setAuthError(msg);
      }
    }
  }, []);

  const enterLocalPreview = useCallback((role: UserRole) => {
    setAuthError(null);
    localStorage.setItem(LOCAL_SESSION_KEY, role);
    setBackendMode('local');
    setUser(buildLocalPreviewProfile(role));
    setCloudError('Running in Local Preview Workspace (all data saved in browser storage). Enable Firestore & Auth on Firebase project job-preparations to sync live.');
  }, []);

  const switchPreviewRole = useCallback(
    (role: UserRole) => {
      if (backendMode !== 'local') return;
      localStorage.setItem(LOCAL_SESSION_KEY, role);
      setUser(buildLocalPreviewProfile(role));
    },
    [backendMode],
  );

  const signOut = useCallback(async () => {
    localStorage.removeItem(LOCAL_SESSION_KEY);
    if (auth.currentUser) {
      await firebaseSignOut(auth);
    }
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        backendMode,
        cloudError,
        authError,
        clearAuthError: () => setAuthError(null),
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        enterLocalPreview,
        switchPreviewRole,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
