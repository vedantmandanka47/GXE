import BackToTop from './components/layout/BackToTop';
import { EventFooter } from './components/layout/EventFooter';
import './components/common/portal-actions.css';
import React, { useState, useEffect, lazy, Suspense } from 'react';
import { Analytics } from '@vercel/analytics/react';

import { AuthProvider, useAuth } from './context/AuthContext';
import { GlobalPageBackground } from './components/common';
import { resolveRouteAccess, getPostLoginDestination } from './lib/routeAccess';

const HeroDashboard = lazy(() => import('./pages/HeroDashboard'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const UserDashboard = lazy(() => import('./pages/UserDashboard'));
const TeamDashboard = lazy(() => import('./pages/TeamDashboard'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const SuperAdminDashboard = lazy(() => import('./pages/SuperAdminDashboard'));
const EvaluatorDashboard = lazy(() => import('./pages/EvaluatorDashboard'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const OrganizingTeamPage = lazy(() => import('./pages/OrganizingTeamPage'));

const PageLoadingFallback = () => (
  <div className="min-h-screen bg-bg-base text-text-primary flex items-center justify-center relative overflow-hidden">
    <GlobalPageBackground />
    <div className="relative z-10 flex flex-col items-center space-y-4">
      <div className="w-12 h-12 rounded-2xl border-2 border-accent-secondary/30 border-t-accent-secondary animate-spin" />
      <span className="font-mono text-xs uppercase tracking-widest text-neutral-400">
        Loading...
      </span>
    </div>
  </div>
);

function AppRoutes() {
  const {
    user,
    role,
    loading: authLoading,
    roleResolved,
    registrationStatus,
    registrationError,
    isRegistered,
    registrationResolved,
    retryRegistrationCheck,
    refreshRegistration
  } = useAuth();

  const [currentPath, setCurrentPath] = useState(() => {
    return window.location.pathname.toLowerCase();
  });

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(window.location.pathname.toLowerCase());
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const normalizedPath = currentPath.replace(/\/+$/, '') || '/';

  // Redirect helper. Uses replaceState so the forbidden path is not left in the
  // history stack - otherwise the browser Back button would return the user to
  // the page we just blocked.
  const redirectTo = (destination) => {
    if (window.location.pathname.toLowerCase() !== destination) {
      window.history.replaceState(null, '', destination);
    }
    setCurrentPath(destination);
  };

  // Single deterministic authorization decision evaluated in ordered concerns:
  // 1. Authentication
  // 2. Role resolution
  // 3. Candidate registration (only for candidate-facing routes)
  const access = resolveRouteAccess({
    path: normalizedPath,
    isAuthenticated: !!user,
    authPending: authLoading,
    role,
    profileResolved: roleResolved,
    isRegistered,
    registrationStatus,
    registrationResolved
  });

  // Synchronize URL and state when authorization dictates a redirect
  useEffect(() => {
    if (!access.waitForAuth && !access.hasError && !access.allow && access.redirectTo) {
      redirectTo(access.redirectTo);
    }
  }, [access.waitForAuth, access.hasError, access.allow, access.redirectTo]);

  // Loading Screen while resolving auth, profile, or registration status
  if (access.waitForAuth) {
    return (
      <div className="min-h-screen bg-bg-base text-text-primary flex items-center justify-center relative overflow-hidden">
        <GlobalPageBackground />
        <div className="relative z-10 flex flex-col items-center space-y-4">
          <div className="w-12 h-12 rounded-2xl border-2 border-accent-secondary/30 border-t-accent-secondary animate-spin" />
          <span className="font-mono text-xs uppercase tracking-widest text-neutral-400">
            Verifying session and registration status...
          </span>
        </div>
      </div>
    );
  }

  // Error Screen on API / network failure during registration check
  if (access.hasError) {
    return (
      <div className="min-h-screen bg-bg-base text-text-primary flex items-center justify-center relative overflow-hidden">
        <GlobalPageBackground />
        <div className="relative z-10 flex flex-col items-center space-y-4 max-w-md text-center p-6 bg-surface-1 border border-neutral-800 rounded-xl">
          <div className="text-red-500 text-lg font-semibold mb-2">Registration Check Failed</div>
          <p className="text-sm text-neutral-400 mb-4">
            {registrationError || 'Could not verify your registration status due to a server or network error.'}
          </p>
          <button
            onClick={() => (retryRegistrationCheck ? retryRegistrationCheck() : refreshRegistration())}
            className="px-4 py-2 portal-primary text-white text-sm rounded-lg font-medium transition-colors"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  // If disallowed and redirecting, return null while replaceState runs
  if (!access.allow && access.redirectTo) {
    return null;
  }

  // Route matching for allowed paths
  const renderContent = () => {
    if (normalizedPath === '/') {
      return <HeroDashboard />;
    }

    if (normalizedPath === '/reset-password') {
      return <ResetPasswordPage />;
    }

    if (normalizedPath === '/register') {
      return <RegisterPage />;
    }

    if (normalizedPath === '/login') {
      return <LoginPage />;
    }

    if (normalizedPath === '/signup') {
      redirectTo('/register');
      return null;
    }

    if (normalizedPath === '/dashboard') {
      return <UserDashboard />;
    }

    if (normalizedPath === '/team') {
      return <TeamDashboard />;
    }

    if (normalizedPath === '/admin') {
      return <AdminDashboard />;
    }

    if (normalizedPath === '/superadmin') {
      return <SuperAdminDashboard />;
    }

    if (normalizedPath === '/evaluator') {
      return <EvaluatorDashboard />;
    }

    if (normalizedPath === '/organizing-team') {
      return <OrganizingTeamPage />;
    }

    return <NotFoundPage />;
  };

  return (
    <Suspense fallback={<PageLoadingFallback />}>
      {renderContent()}
      {['/login', '/register', '/dashboard', '/admin', '/superadmin', '/evaluator'].includes(normalizedPath) && (
        <EventFooter />
      )}
      <BackToTop key={normalizedPath} />
    </Suspense>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <main className="w-full min-h-screen bg-bg-base text-text-primary antialiased selection:bg-accent-primary/30 selection:text-white">
        <AppRoutes />
      </main>
      {import.meta.env.VITE_VERCEL_ANALYTICS === 'true' && <Analytics />}
    </AuthProvider>
  );
}
