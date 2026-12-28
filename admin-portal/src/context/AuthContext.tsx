import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  auth,
  GoogleAuthProvider,
  isFirebaseConfigured,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from '../lib/firebase';
import { adminApi } from '../lib/api';
import type { RoleName } from '../types/admin';

interface AdminIdentity {
  id: string;
  name: string;
  email: string;
  roles: RoleName[];
}

interface AuthContextValue {
  admin: AdminIdentity | null;
  loading: boolean;
  firebaseReady: boolean;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  hasRole: (...roles: RoleName[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function formatFirebaseAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    msg.includes('auth/invalid-credential') ||
    msg.includes('auth/wrong-password') ||
    msg.includes('auth/user-not-found')
  ) {
    return 'Incorrect email or password in Firebase Auth. If this Gmail account was created via Google Sign-In, click "Continue with Google" instead.';
  }
  if (msg.includes('auth/too-many-requests')) {
    return 'Too many failed attempts. Please wait a minute or try "Continue with Google".';
  }
  return msg || 'Sign-in failed';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [admin, setAdmin] = useState<AdminIdentity | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      localStorage.removeItem('laki_admin_trial_session');
    } catch {
      // ignore
    }

    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return;
    }

    const unsub = onAuthStateChanged(auth, async (fbUser: User | null) => {
      if (!fbUser) {
        setAdmin(null);
        setLoading(false);
        return;
      }
      try {
        const health = await adminApi.checkAdminHealth();
        setAdmin({
          id: health.adminId,
          name:
            fbUser.displayName ||
            fbUser.email?.split('@')[0] ||
            'Administrator',
          email: fbUser.email || '',
          roles: (health.roles as RoleName[]) || ['ADMIN'],
        });
      } catch {
        await signOut(auth!).catch(() => {});
        setAdmin(null);
      } finally {
        setLoading(false);
      }
    });

    return () => unsub();
  }, []);

  const loginWithEmail = async (email: string, password: string) => {
    if (!auth) {
      throw new Error('Firebase authentication is not configured');
    }

    let cred;
    try {
      cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err));
    }

    try {
      const health = await adminApi.checkAdminHealth();
      setAdmin({
        id: health.adminId,
        name: cred.user.displayName || email.split('@')[0] || 'Administrator',
        email: cred.user.email || email,
        roles: health.roles as RoleName[],
      });
    } catch (err) {
      await signOut(auth).catch(() => {});
      setAdmin(null);
      throw new Error(
        err instanceof Error
          ? err.message
          : 'Access denied: This account does not have Admin privileges.',
      );
    }
  };

  const loginWithGoogle = async () => {
    if (!auth) throw new Error('Google Sign-In is not configured');
    const provider = new GoogleAuthProvider();
    let cred;
    try {
      cred = await signInWithPopup(auth, provider);
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err));
    }

    try {
      const health = await adminApi.checkAdminHealth();
      setAdmin({
        id: health.adminId,
        name:
          cred.user.displayName ||
          cred.user.email?.split('@')[0] ||
          'Administrator',
        email: cred.user.email || '',
        roles: health.roles as RoleName[],
      });
    } catch (err) {
      await signOut(auth).catch(() => {});
      setAdmin(null);
      throw new Error(
        err instanceof Error
          ? err.message
          : 'Access denied: This account does not have Admin privileges.',
      );
    }
  };

  const logout = async () => {
    if (auth?.currentUser) {
      await signOut(auth).catch(() => {});
    }
    setAdmin(null);
  };

  const hasRole = (...roles: RoleName[]) => {
    if (!admin) return false;
    return roles.some((r) => admin.roles.includes(r));
  };

  return (
    <AuthContext.Provider
      value={{
        admin,
        loading,
        firebaseReady: isFirebaseConfigured,
        loginWithEmail,
        loginWithGoogle,
        logout,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
