import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { supabase, getSession, signOut as supabaseSignOut } from '../lib/supabase';
import { getApiBaseUrl } from '../lib/api';
import { isStaffRole, isEvaluatorRole } from '../lib/routeAccess';

const AuthContext = createContext({
  session: null,
  user: null,
  profile: null,
  appUser: null,
  role: 'USER',
  loading: true,
  profileLoading: true,
  isAuthenticated: false,
  isAdmin: false,
  isSuperAdmin: false,
  // Registration status resolved from the application's own registration record
  // (GET /api/v1/registration/me), never inferred from the Supabase account.
  // 'unknown'  - not yet resolved (still loading)
  // 'registered' - the backend confirmed a persisted registration record
  // 'unregistered' - no registration record exists (drafts may still exist)
  // 'not_required' - staff roles (ADMIN, SUPER_ADMIN) do not require candidate registration
  // 'error' - temporary API or network error preventing status resolution
  registrationStatus: 'unknown',
  registrationError: null,
  registration: null,
  isRegistered: false,
  registrationResolved: false,
  // True once the authoritative AppUser role is known. Route authorization must
  // not decide anything before this resolves.
  roleResolved: false,
  signOut: async () => {},
  getAccessToken: async () => null,
  refreshProfile: async () => null,
  refreshRegistration: async () => null,
  retryRegistrationCheck: async () => null,
  refreshAuth: async () => {},
});

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [appUser, setAppUser] = useState(null);
  const [role, setRole] = useState('USER');
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState(null);
  const [profileResolved, setProfileResolved] = useState(false);
  const [registration, setRegistration] = useState(null);
  const [registrationStatus, setRegistrationStatus] = useState('unknown');
  const [registrationError, setRegistrationError] = useState(null);

  const baseUrl = getApiBaseUrl();

  // Deduplication & component lifecycle tracking
  const inFlightAuthPromiseRef = useRef(null);
  const lastProcessedTokenRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  /**
   * Resolve whether the authenticated user has a persisted registration record.
   *
   * This is the single source of truth for "is this user registered", and it is
   * the same endpoint the registration wizard already uses
   * (GET /api/v1/registration/me). The backend answers with `data: null` or 404 when no
   * record exists. Temporary network or 500 errors set status to 'error'.
   */
  const fetchRegistration = useCallback(async (token) => {
    if (!token) {
      if (mountedRef.current) {
        setRegistration(null);
        setRegistrationStatus('unregistered');
        setRegistrationError(null);
      }
      return null;
    }

    try {
      const res = await fetch(`${baseUrl}/registration/me`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          if (json.data) {
            if (mountedRef.current) {
              setRegistration(json.data);
              setRegistrationStatus('registered');
              setRegistrationError(null);
            }
            return json.data;
          }
          if (mountedRef.current) {
            setRegistration(null);
            setRegistrationStatus('unregistered');
            setRegistrationError(null);
          }
          return null;
        }
      } else if (res.status === 404) {
        if (mountedRef.current) {
          setRegistration(null);
          setRegistrationStatus('unregistered');
          setRegistrationError(null);
        }
        return null;
      } else {
        if (mountedRef.current) {
          setRegistration(null);
          setRegistrationStatus('error');
          setRegistrationError(`Server error (${res.status}) checking registration status.`);
        }
        return null;
      }
    } catch (err) {
      console.warn('Could not fetch registration status due to network error:', err);
      if (mountedRef.current) {
        setRegistration(null);
        setRegistrationStatus('error');
        setRegistrationError('Network connection error while checking registration status.');
      }
      return null;
    }

    if (mountedRef.current) {
      setRegistration(null);
      setRegistrationStatus('unregistered');
      setRegistrationError(null);
    }
    return null;
  }, [baseUrl]);

  const fetchUserProfile = useCallback(async (token) => {
    if (!token) {
      if (mountedRef.current) {
        setProfile(null);
        setAppUser(null);
        setRole('USER');
        setProfileLoading(false);
        setProfileError(null);
        setProfileResolved(true);
      }
      return null;
    }

    if (mountedRef.current) {
      setProfileLoading(true);
      setProfileError(null);
      setProfileResolved(false);
    }

    try {
      const res = await fetch(`${baseUrl}/me`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          const u = json.data.user;
          const assignedRole = u?.role || 'USER';
          if (mountedRef.current) {
            setProfile(json.data);
            setAppUser(u);
            setRole(assignedRole);
            setProfileLoading(false);
            setProfileError(null);
            setProfileResolved(true);
          }
          return { ...u, role: assignedRole, profile: json.data };
        }
      }
      if (mountedRef.current) {
        setProfile(null);
        setAppUser(null);
        setProfileError(`Server error (${res.status}) retrieving profile`);
        setProfileResolved(false);
      }
    } catch (err) {
      console.warn('Could not fetch app user profile:', err);
      if (mountedRef.current) {
        setProfile(null);
        setAppUser(null);
        setProfileError('Network error retrieving profile');
        setProfileResolved(false);
      }
    } finally {
      if (mountedRef.current) {
        setProfileLoading(false);
      }
    }
    return null;
  }, [baseUrl]);

  /**
   * Concurrently fetch profile and registration data for the active token,
   * deduplicating repeated calls for the same token.
   */
  const handleUserSession = useCallback(async (token, { force = false } = {}) => {
    if (!token) {
      lastProcessedTokenRef.current = null;
      inFlightAuthPromiseRef.current = null;
      if (mountedRef.current) {
        setProfile(null);
        setAppUser(null);
        setRole('USER');
        setProfileLoading(false);
        setProfileResolved(true);
        setRegistration(null);
        setRegistrationStatus('unregistered');
      }
      return { profile: null, registration: null };
    }

    if (!force && lastProcessedTokenRef.current === token) {
      return { profile, registration };
    }

    if (!force && inFlightAuthPromiseRef.current) {
      return inFlightAuthPromiseRef.current;
    }

    const authPromise = (async () => {
      try {
        if (mountedRef.current) {
          setRegistrationStatus('unknown');
        }

        // Concurrent fetch: GET /me and GET /registration/me run in parallel
        const [userProf, regResult] = await Promise.all([
          fetchUserProfile(token),
          fetchRegistration(token)
        ]);

        const assignedRole = userProf?.role || 'USER';

        if (isStaffRole(assignedRole) || isEvaluatorRole(assignedRole)) {
          if (mountedRef.current) {
            setRegistration(null);
            setRegistrationStatus('not_required');
            setRegistrationError(null);
          }
          lastProcessedTokenRef.current = token;
          return { profile: userProf, registration: null };
        } else if (userProf) {
          lastProcessedTokenRef.current = token;
          return { profile: userProf, registration: regResult };
        } else {
          lastProcessedTokenRef.current = null;
          if (mountedRef.current) {
            setRegistration(null);
            setRegistrationStatus('unregistered');
          }
          return { profile: null, registration: null };
        }
      } finally {
        inFlightAuthPromiseRef.current = null;
      }
    })();

    inFlightAuthPromiseRef.current = authPromise;
    return authPromise;
  }, [fetchUserProfile, fetchRegistration, profile, registration]);

  useEffect(() => {
    async function initializeAuth() {
      try {
        const initialSession = await getSession();
        if (mountedRef.current) {
          setSession(initialSession);
          setUser(initialSession?.user || null);
          if (initialSession?.access_token) {
            await handleUserSession(initialSession.access_token);
          } else {
            setProfileLoading(false);
            setProfileResolved(true);
            setRegistrationStatus('unregistered');
          }
        }
      } catch (err) {
        console.warn('Could not retrieve active Supabase session:', err);
        if (mountedRef.current) {
          setProfileLoading(false);
          setProfileResolved(true);
          setRegistrationStatus('unregistered');
        }
      } finally {
        if (mountedRef.current) setLoading(false);
      }
    }

    initializeAuth();

    // Subscribe to auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, currentSession) => {
      if (mountedRef.current) {
        setSession(currentSession);
        setUser(currentSession?.user || null);
        if (currentSession?.access_token) {
          await handleUserSession(currentSession.access_token);
        } else {
          lastProcessedTokenRef.current = null;
          setProfile(null);
          setAppUser(null);
          setRole('USER');
          setProfileLoading(false);
          setProfileResolved(true);
          setRegistration(null);
          setRegistrationStatus('unregistered');
        }
        setLoading(false);
      }
    });

    return () => {
      subscription?.unsubscribe();
    };
  }, [fetchUserProfile, fetchRegistration, handleUserSession]);

  const handleSignOut = async () => {
    lastProcessedTokenRef.current = null;
    inFlightAuthPromiseRef.current = null;
    try {
      await supabaseSignOut();
    } catch (err) {
      console.error('Sign out error:', err);
    } finally {
      if (mountedRef.current) {
        setSession(null);
        setUser(null);
        setProfile(null);
        setAppUser(null);
        setRole('USER');
        setLoading(false);
        setProfileLoading(false);
        setProfileResolved(true);
        setRegistration(null);
        setRegistrationStatus('unregistered');
      }
    }
  };

  const getAccessToken = async () => {
    if (!session) {
      const refreshed = await getSession();
      return refreshed?.access_token || null;
    }
    return session.access_token;
  };

  const refreshProfile = async () => {
    const token = await getAccessToken();
    if (token) {
      return await fetchUserProfile(token);
    }
    return null;
  };

  // Re-read registration state after the wizard completes, so the dashboard
  // gate opens only once the backend has confirmed persistence.
  const refreshRegistration = async () => {
    const token = await getAccessToken();
    if (token) {
      return await fetchRegistration(token);
    }
    return null;
  };

  const refreshAuth = async () => {
    const token = await getAccessToken();
    if (token) {
      return await handleUserSession(token, { force: true });
    }
    return { profile: null, registration: null };
  };

  const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';
  const isSuperAdmin = role === 'SUPER_ADMIN';
  const isEvaluator = isEvaluatorRole(role);
  const isEvaluatorL1 = role === 'EVALUATOR_L1';
  const isEvaluatorL2 = role === 'EVALUATOR_L2';
  const value = {
    session,
    user,
    profile,
    appUser,
    role,
    loading,
    profileLoading,
    isAuthenticated: !!session && !!user,
    isAdmin,
    isSuperAdmin,
    isEvaluator,
    isEvaluatorL1,
    isEvaluatorL2,
    registration,
    registrationStatus,
    registrationError,
    profileError,
    profileResolved,
    isRegistered: registrationStatus === 'registered',
    registrationResolved: registrationStatus !== 'unknown',
    // roleResolved is true when auth loading has completed and either no user is signed in
    // or the profile lookup for the signed in user has successfully completed.
    roleResolved: !loading && (!user || profileResolved),
    signOut: handleSignOut,
    getAccessToken,
    refreshProfile,
    refreshRegistration,
    retryRegistrationCheck: refreshRegistration,
    refreshAuth
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
