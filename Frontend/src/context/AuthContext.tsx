import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { registerUnauthorizedHandler, setAuthToken } from '../services/api';
import { authService } from '../services/authService';
import type { AuthUser, UserRole } from '../types/api';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  sessionExpiredNotice: string | null;
  clearSessionNotice: () => void;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: (reason?: string) => void;
  hasRole: (roles: UserRole[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function parseJwtExpiryMs(token: string): number | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (typeof payload.exp === 'number') {
      return payload.exp * 1000;
    }
    return null;
  } catch {
    return null;
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<string | null>(null);
  const navigate = useNavigate();

  const logout = useCallback(
    (reason?: string) => {
      setAuthToken(null);
      setToken(null);
      setUser(null);
      setSessionExpiredNotice(reason ?? null);
      navigate('/login', { replace: true });
    },
    [navigate]
  );

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      logout('Your 8-hour session has expired. Please sign in again.');
    });
  }, [logout]);

  useEffect(() => {
    if (!token) return;
    const expMs = parseJwtExpiryMs(token);
    if (!expMs) return;
    const remaining = expMs - Date.now();
    if (remaining <= 0) {
      logout('Your session has expired. Please sign in again.');
      return;
    }
    const timer = window.setTimeout(() => {
      logout('Your 8-hour session has expired. Please sign in again.');
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [token, logout]);

  const login = useCallback(async (email: string, password: string): Promise<AuthUser> => {
    const res = await authService.login({ email: email.trim(), password });
    if (!res.success || !res.token || !res.user) {
      throw new Error(res.message || 'Invalid authentication response from server.');
    }
    setAuthToken(res.token);
    setToken(res.token);
    setUser(res.user);
    setSessionExpiredNotice(null);
    return res.user;
  }, []);

  const hasRole = useCallback(
    (roles: UserRole[]) => {
      if (!user) return false;
      return roles.includes(user.role);
    },
    [user]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(user && token),
      sessionExpiredNotice,
      clearSessionNotice: () => setSessionExpiredNotice(null),
      login,
      logout,
      hasRole,
    }),
    [user, token, sessionExpiredNotice, login, logout, hasRole]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
