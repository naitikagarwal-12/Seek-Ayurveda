import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

/**
 * Route guard protecting /admin/* views.
 * Never leaks admin UI or data to logged-out or non-admin users.
 */
export default function AdminRoute({ children }) {
  const { user, isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-surface text-on-surface-muted font-mono text-sm">
        Verifying administrator session...
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Navigate
        to="/admin/login"
        replace
        state={{ from: location.pathname, reason: 'Please sign in with an administrator account.' }}
      />
    );
  }

  if (user?.role !== 'admin') {
    return (
      <Navigate
        to="/admin/login"
        replace
        state={{
          from: location.pathname,
          reason: 'Access denied. Administrator privileges are required for this panel.',
        }}
      />
    );
  }

  return children;
}
