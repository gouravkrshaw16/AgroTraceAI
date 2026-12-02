import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiFetch, setAuthToken } from '../services/api';

export type UserRole = 'FARMER' | 'EXPORTER' | 'LABORATORY' | 'ADMIN';

export interface UserAccount {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  district: string | null;
  organization: string | null;
  phone?: string | null;
  languagePref: string;
}

interface AuthContextValue {
  user: UserAccount | null;
  loading: boolean;
  loginWithEmail: (email: string, password: string) => Promise<UserAccount>;
  registerWithEmail: (payload: {
    email: string;
    password: string;
    fullName: string;
    role: string;
    district: string;
    organization?: string;
    phone?: string;
    languagePref?: string;
  }) => Promise<UserAccount>;
  loginWithGoogle: () => Promise<UserAccount>;
  refreshProfile: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserAccount | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    let cookieSessionRestored = false;

    const restoreCookieSession = async () => {
      try {
        const data = await apiFetch<{ user: UserAccount }>('/api/auth/profile');
        if (active && data.user) {
          cookieSessionRestored = true;
          setUser(data.user);
          setLoading(false);
          return true;
        }
      } catch {
        // No valid HttpOnly cookie session
      }
      return false;
    };

    const cookiePromise = restoreCookieSession();

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      await cookiePromise;
      if (!active) return;

      if (cookieSessionRestored) {
        setLoading(false);
        return;
      }

      if (firebaseUser) {
        try {
          const idToken = await firebaseUser.getIdToken();
          setAuthToken(idToken);
          const data = await apiFetch<{ user: UserAccount }>('/api/auth/profile');
          if (active && data.user) {
            setUser(data.user);
          }
        } catch {
          setAuthToken(null);
          if (active) setUser(null);
        }
      }

      if (active) {
        setLoading(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    try {
      await signOut(auth);
    } catch {
      // Ignore if no Firebase session exists
    }
    setAuthToken(null);
    const data = await apiFetch<{ token: string; user: UserAccount }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setAuthToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const registerWithEmail = useCallback(
    async (payload: {
      email: string;
      password: string;
      fullName: string;
      role: string;
      district: string;
      organization?: string;
      phone?: string;
      languagePref?: string;
    }) => {
      try {
        await signOut(auth);
      } catch {
        // Ignore if no Firebase session exists
      }
      setAuthToken(null);
      const data = await apiFetch<{ token: string; user: UserAccount }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAuthToken(data.token);
      setUser(data.user);
      return data.user;
    },
    []
  );

  const loginWithGoogle = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore cookie clear failure before Firebase sign-in
    }
    const credential = await signInWithPopup(auth, googleAuthProvider);
    const idToken = await credential.user.getIdToken();
    setAuthToken(idToken);
    const data = await apiFetch<{ user: UserAccount }>('/api/auth/profile');
    setUser(data.user);
    return data.user;
  }, []);

  const refreshProfile = useCallback(async () => {
    const data = await apiFetch<{ user: UserAccount }>('/api/auth/profile');
    setUser(data.user);
  }, []);

  const logout = useCallback(async () => {
    setAuthToken(null);
    setUser(null);
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    }
    try {
      await signOut(auth);
    } catch {
      // Ignore if signed in via custom JWT
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        loginWithEmail,
        registerWithEmail,
        loginWithGoogle,
        refreshProfile,
        logout,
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
