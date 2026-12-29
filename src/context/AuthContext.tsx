import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  User as FirebaseUser,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { ADMIN_BOOTSTRAP_EMAIL, auth, db, googleProvider } from '../lib/firebase';
import { UserProfile, UserRole } from '../types/portal';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  authError: string | null;
  authNotice: string | null;
  clearAuthMessages: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function friendlyAuthMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('operation-not-allowed') || msg.includes('configuration-not-found')) {
    return 'This sign-in provider is not yet enabled in Firebase Console (Authentication → Sign-in method for project job-preparations).';
  }
  if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password') || msg.includes('auth/user-not-found')) {
    return 'Invalid email or password. Please check your credentials and try again.';
  }
  if (msg.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists. Switch to Sign In instead.';
  }
  if (msg.includes('auth/weak-password')) {
    return 'Password should be at least 6 characters long.';
  }
  if (msg.includes('auth/unauthorized-domain')) {
    return 'This domain is not authorized yet in Firebase Auth (Authentication → Settings → Authorized domains).';
  }
  return msg;
}

async function resolveCloudUserProfile(fbUser: FirebaseUser): Promise<UserProfile> {
  const emailLower = (fbUser.email || '').toLowerCase();
  const isBootstrapAdmin = emailLower === ADMIN_BOOTSTRAP_EMAIL.toLowerCase() && fbUser.emailVerified;
  const nowIso = new Date().toISOString();

  let serverVerifiedAdmin = isBootstrapAdmin;
  if (!serverVerifiedAdmin && fbUser.emailVerified) {
    try {
      const adminDoc = await getDoc(doc(db, 'admins', fbUser.uid));
      if (adminDoc.exists()) {
        serverVerifiedAdmin = true;
      }
    } catch {
      // Non-admin user
    }
  }

  const userRef = doc(db, 'users', fbUser.uid);
  const existing = await getDoc(userRef);

  if (existing.exists()) {
    const data = existing.data();
    const effectiveRole: UserRole = serverVerifiedAdmin || data.role === 'admin' ? 'admin' : 'student';

    // Update lastActiveAt safely (respects immutable fields in firestore.rules)
    updateDoc(userRef, {
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      ...(serverVerifiedAdmin && data.role !== 'admin' ? { role: 'admin' } : {}),
    }).catch(() => {});

    return {
      uid: fbUser.uid,
      name: String(data.name || fbUser.displayName || 'Student'),
      email: String(data.email || fbUser.email || ''),
      photoURL: fbUser.photoURL || (data.photoURL ? String(data.photoURL) : undefined),
      role: effectiveRole,
      batchIds: Array.isArray(data.batchIds) && data.batchIds.length > 0 ? data.batchIds : ['bbs-sa-jsa-2027'],
      targetExamDate: data.targetExamDate ? String(data.targetExamDate) : '2027-02-25',
      createdAt: nowIso,
      lastActiveAt: nowIso,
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

  return newProfile;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setLoading(false);
        return;
      }

      try {
        const profile = await resolveCloudUserProfile(fbUser);
        setUser(profile);
        setAuthError(null);
      } catch (err) {
        setAuthError(friendlyAuthMessage(err));
        setUser(null);
      } finally {
        setLoading(false);
      }
    });

    return () => unsub();
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setAuthNotice(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(friendlyAuthMessage(err));
      }
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    setAuthNotice(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setAuthError(friendlyAuthMessage(err));
    }
  }, []);

  const registerWithEmail = useCallback(async (name: string, email: string, password: string) => {
    setAuthError(null);
    setAuthNotice(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (name.trim()) {
        await updateProfile(cred.user, { displayName: name.trim() });
      }
    } catch (err) {
      setAuthError(friendlyAuthMessage(err));
    }
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    setAuthError(null);
    setAuthNotice(null);
    if (!email.trim()) {
      setAuthError('Enter your email address first, then tap Forgot Password.');
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setAuthNotice(`Password reset link sent to ${email.trim()}. Check your inbox.`);
    } catch (err) {
      setAuthError(friendlyAuthMessage(err));
    }
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authError,
        authNotice,
        clearAuthMessages: () => {
          setAuthError(null);
          setAuthNotice(null);
        },
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        resetPassword,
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
