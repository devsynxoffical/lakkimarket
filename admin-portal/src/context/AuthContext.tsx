import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  auth,
  EmailAuthProvider,
  GoogleAuthProvider,
  isFirebaseConfigured,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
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
  sendResetEmail: (email: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  updateDisplayName: (name: string) => Promise<void>;
  logout: () => Promise<void>;
  hasRole: (...roles: RoleName[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const FORBIDDEN_MESSAGE =
  'Access Forbidden — This account is not registered as an authorized administrator.';

function formatFirebaseAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    msg.includes('auth/invalid-credential') ||
    msg.includes('auth/wrong-password') ||
    msg.includes('auth/user-not-found')
  ) {
    return 'Access Forbidden — Invalid credentials or unregistered administrator account.';
  }
  if (msg.includes('auth/too-many-requests')) {
    return 'Too many failed attempts. Please wait a minute and try again.';
  }
  if (msg.includes('auth/popup-closed-by-user')) {
    return 'Google sign-in window was closed.';
  }
  return 'Authentication failed. Please verify your credentials.';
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
      throw new Error('Authentication service is unavailable.');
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
    } catch {
      await signOut(auth).catch(() => {});
      setAdmin(null);
      throw new Error(FORBIDDEN_MESSAGE);
    }
  };

  const loginWithGoogle = async () => {
    if (!auth) throw new Error('Google Sign-In is unavailable.');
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
    } catch {
      await signOut(auth).catch(() => {});
      setAdmin(null);
      throw new Error(FORBIDDEN_MESSAGE);
    }
  };

  const sendResetEmail = async (email: string) => {
    if (!auth) throw new Error('Authentication service is unavailable.');
    const trimmed = email.trim();
    if (!trimmed) throw new Error('Please enter your registered email address.');
    try {
      await sendPasswordResetEmail(auth, trimmed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('auth/invalid-email')) {
        throw new Error('Please enter a valid email address.');
      }
      throw new Error('Could not send password reset email. Please try again.');
    }
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    if (!auth?.currentUser || !auth.currentUser.email) {
      throw new Error('No active session found. Please sign in again.');
    }
    if (newPassword.length < 6) {
      throw new Error('New password must be at least 6 characters.');
    }
    try {
      const credential = EmailAuthProvider.credential(
        auth.currentUser.email,
        currentPassword,
      );
      await reauthenticateWithCredential(auth.currentUser, credential);
    } catch {
      throw new Error(
        'Current password is incorrect. If you signed in with Google and have not set a password yet, use "Send Password Reset Email" below.',
      );
    }

    try {
      await updatePassword(auth.currentUser, newPassword);
    } catch {
      throw new Error('Failed to update password. Please try again.');
    }
  };

  const updateDisplayName = async (name: string) => {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      throw new Error('Display name must be at least 2 characters.');
    }
    if (auth?.currentUser) {
      await updateProfile(auth.currentUser, { displayName: trimmed }).catch(() => {});
    }
    await adminApi.updateMyProfile({ name: trimmed }).catch(() => {});
    setAdmin((prev) => (prev ? { ...prev, name: trimmed } : prev));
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
        sendResetEmail,
        changePassword,
        updateDisplayName,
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
