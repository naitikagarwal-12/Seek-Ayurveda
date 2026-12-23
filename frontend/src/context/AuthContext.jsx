import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi } from '../api/endpoints';
import { clearAuthTokens, getAccessToken, setAuthTokens } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(getAccessToken()));

  const refreshUser = useCallback(async () => {
    const token = getAccessToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const res = await authApi.me();
      setUser(res.data);
      return res.data;
    } catch {
      clearAuthTokens();
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    const handleExpired = () => {
      setUser(null);
    };
    window.addEventListener('seekayurveda:auth-expired', handleExpired);
    return () => window.removeEventListener('seekayurveda:auth-expired', handleExpired);
  }, []);

  const login = useCallback(async (email, password) => {
    const res = await authApi.login({ email, password });
    const payload = res.data || {};
    if (payload.access_token) {
      setAuthTokens(payload.access_token, payload.refresh_token);
    }
    if (payload.user) {
      setUser(payload.user);
      return payload.user;
    }
    return await refreshUser();
  }, [refreshUser]);

  const register = useCallback(
    async ({ full_name, email, password }) => {
      const res = await authApi.register({ full_name, email, password });
      const payload = res.data || {};
      if (payload.access_token) {
        setAuthTokens(payload.access_token, payload.refresh_token);
        if (payload.user) {
          setUser(payload.user);
          return payload.user;
        }
        return await refreshUser();
      }
      // If register endpoint returns created user without tokens, auto-login cleanly
      try {
        return await login(email, password);
      } catch {
        return payload.user || payload;
      }
    },
    [login, refreshUser]
  );

  const googleLogin = useCallback(
    async (credential) => {
      const res = await authApi.googleLogin(credential);
      const payload = res.data || {};
      if (payload.access_token) {
        setAuthTokens(payload.access_token, payload.refresh_token);
      }
      if (payload.user) {
        setUser(payload.user);
        return payload.user;
      }
      return await refreshUser();
    },
    [refreshUser]
  );

  const logout = useCallback(() => {
    clearAuthTokens();
    setUser(null);
  }, []);

  const doshaLabel = user?.dosha_profile?.primary
    ? user.dosha_profile.secondary
      ? `${user.dosha_profile.primary}-${user.dosha_profile.secondary}`
      : user.dosha_profile.primary
    : null;

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        loading,
        doshaLabel,
        setUser,
        refreshUser,
        login,
        googleLogin,
        register,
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
