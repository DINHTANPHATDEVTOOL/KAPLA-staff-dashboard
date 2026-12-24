// ==============================================================================
// KAPLA Staff Dashboard — AuthContext & Permission Management
// ==============================================================================

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  AuthScreen,
  Branch,
  BranchMembership,
  StaffRole,
  UserProfile,
} from '../types';
import { EmailNotificationService, isDevMockMode, MockStorageService, realSupabase } from '../lib/supabase';

interface AuthUser {
  id: string;
  email: string;
  emailConfirmed: boolean;
}

interface AuthContextType {
  user: AuthUser | null;
  profile: UserProfile | null;
  memberships: BranchMembership[];
  currentBranch: Branch | null;
  availableBranches: Branch[];
  activeRole: StaffRole | 'System Administrator' | null;
  authScreen: AuthScreen;
  loading: boolean;
  error: string | null;
  isDevMock: boolean;
  // Auth methods
  signIn: (email: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  signUp: (
    fullName: string,
    email: string,
    pass: string,
    phone?: string,
    preferredBranchId?: string
  ) => Promise<{ success: boolean; error?: string }>;
  signOut: () => Promise<void>;
  verifyEmailConfirm: (email?: string) => Promise<{ success: boolean; error?: string }>;
  requestPasswordReset: (email: string) => Promise<{ success: boolean; error?: string }>;
  resetPassword: (newPass: string) => Promise<{ success: boolean; error?: string }>;
  setAuthScreen: (screen: AuthScreen) => void;
  switchBranch: (branchId: string) => void;
  refreshProfile: () => Promise<void>;
  // Quick switch for local demo & verification
  quickLoginAs: (email: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const getInitialAuthScreen = (): AuthScreen => {
  if (typeof window !== 'undefined') {
    const path = window.location.pathname.toLowerCase();
    const search = new URLSearchParams(window.location.search);
    const screenParam = search.get('screen') as AuthScreen;
    if (screenParam) return screenParam;
    if (path.includes('register')) return 'register';
    if (path.includes('forgot')) return 'forgot-password';
    if (path.includes('reset')) return 'reset-password';
  }
  return 'login';
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [memberships, setMemberships] = useState<BranchMembership[]>([]);
  const [availableBranches, setAvailableBranches] = useState<Branch[]>([]);
  const [currentBranch, setCurrentBranch] = useState<Branch | null>(null);
  const [authScreen, setAuthScreenState] = useState<AuthScreen>(getInitialAuthScreen());
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const setAuthScreen = useCallback((screen: AuthScreen) => {
    setAuthScreenState(screen);
  }, []);

  // Load branches
  const loadBranches = useCallback(async () => {
    if (realSupabase) {
      try {
        const { data, error: err } = await realSupabase
          .from('branches')
          .select('*')
          .eq('status', 'active')
          .order('name');
        if (!err && data && data.length > 0) {
          setAvailableBranches(data);
          return data;
        }
      } catch (e) {
        console.warn('[KAPLA Branches] Unable to load branches from Supabase Cloud:', e);
      }
    }
    try {
      const mock = MockStorageService.getBranches();
      setAvailableBranches(mock);
      return mock;
    } catch {
      setAvailableBranches([]);
      return [];
    }
  }, []);

  // Sync profile, memberships & branches in parallel, then commit user + profile atomically
  // so the UI NEVER flashes "Account Pending Approval" while profile data is still loading.
  const syncUserData = useCallback(async (uid: string, userEmail: string, emailConfirmed: boolean) => {
    setError(null);
    let userProfile: UserProfile | null = null;
    let userMemberships: BranchMembership[] = [];

    const [profileAndMemberships, branches] = await Promise.all([
      (async () => {
        if (realSupabase) {
          try {
            const [pRes, mRes] = await Promise.all([
              realSupabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
              realSupabase
                .from('branch_memberships')
                .select('*, branch:branches(*)')
                .eq('user_id', uid)
                .eq('status', 'active'),
            ]);
            return {
              profile: (pRes.data as UserProfile | null) || null,
              memberships: (mRes.data as BranchMembership[] | null) || [],
            };
          } catch (e) {
            console.warn('[KAPLA Sync] Supabase Cloud profile sync error:', e);
          }
        }
        return { profile: null, memberships: [] as BranchMembership[] };
      })(),
      loadBranches(),
    ]);

    userProfile = profileAndMemberships.profile;
    userMemberships = profileAndMemberships.memberships;

    if (!userProfile && !realSupabase) {
      // Mock Storage Fallback (dev/offline mode only)
      try {
        const profiles = MockStorageService.getProfiles();
        userProfile = profiles.find((p) => p.id === uid || p.email.toLowerCase() === userEmail.toLowerCase()) || null;

        const allMemberships = MockStorageService.getMemberships();
        const allBranches = MockStorageService.getBranches();
        if (userProfile) {
          userMemberships = allMemberships
            .filter((m) => m.user_id === userProfile!.id && m.status === 'active')
            .map((m) => ({
              ...m,
              branch: allBranches.find((b) => b.id === m.branch_id),
            }));
        }
      } catch (e) {
        console.warn('[KAPLA Sync] Mock profile load error:', e);
      }
    }

    // Commit user, profile, memberships & active branch together in one React render batch
    setUser({ id: uid, email: userEmail, emailConfirmed });
    setProfile(userProfile);
    setMemberships(userMemberships);

    // Compute active branch with strict branch isolation:
    // Non-admin accounts ONLY have access to branches they actively belong to
    if (userProfile?.system_role === 'system_admin') {
      // Admin has full system visibility across all branches
      setAvailableBranches(branches);
      const def = branches.find((b) => b.id === userProfile?.preferred_branch_id) || branches[0] || null;
      setCurrentBranch(def);
    } else if (userMemberships.length > 0) {
      // Non-admin staff: ONLY branches where user has active membership are available
      const authorizedBranches = branches.filter((b) =>
        userMemberships.some((m) => m.branch_id === b.id && m.status === 'active')
      );
      setAvailableBranches(authorizedBranches);
      const primary = userMemberships.find((m) => m.is_primary) || userMemberships[0];
      const b = authorizedBranches.find((br) => br.id === primary.branch_id) || authorizedBranches[0] || null;
      setCurrentBranch(b);
    } else {
      setAvailableBranches([]);
      setCurrentBranch(null);
    }

    // Determine target AuthScreen / View (never overwrite active password recovery screen)
    const isRecoveryUrl =
      typeof window !== 'undefined' &&
      (window.location.pathname === '/reset-password' ||
        window.location.hash.includes('type=recovery') ||
        window.location.hash.includes('reset-password'));
    if (isRecoveryUrl) {
      setAuthScreen('reset-password');
    } else if (!emailConfirmed) {
      setAuthScreen('verify-email');
    } else if (!userProfile || userProfile.status === 'pending') {
      setAuthScreen('pending-approval');
    } else if (userProfile.status === 'inactive') {
      setAuthScreen('disabled');
    } else {
      // User is active and authorized
      setAuthScreen('login'); // When authenticated & active, parent will render Dashboard
    }
  }, [loadBranches]);

  // Initial session check
  useEffect(() => {
    let mounted = true;
    let unsubAuth: (() => void) | undefined;

    const checkStoredMockSession = async () => {
      const stored = localStorage.getItem('kapla_mock_auth_user');
      if (stored) {
        try {
        const authUser: AuthUser = JSON.parse(stored);
        await syncUserData(authUser.id, authUser.email, authUser.emailConfirmed);
        } catch {
          localStorage.removeItem('kapla_mock_auth_user');
        }
      }
    };

    const initAuth = async () => {
      try {
        setLoading(true);
        setError(null);
        await loadBranches();

        if (realSupabase) {
          try {
            const { data: { session } } = await realSupabase.auth.getSession();
            if (session?.user && mounted) {
              await syncUserData(
                session.user.id,
                session.user.email || '',
                Boolean(session.user.email_confirmed_at)
              );
            } else if (mounted) {
              setUser(null);
              setProfile(null);
              setMemberships([]);
              setAuthScreenState((prev) => (prev === 'register' || prev === 'forgot-password' ? prev : getInitialAuthScreen()));
            }

            // Listen for auth changes (including PASSWORD_RECOVERY from Forgot Password email link)
            const { data: { subscription } } = realSupabase.auth.onAuthStateChange(
              async (event, newSession) => {
                if (!mounted) return;
                if (event === 'PASSWORD_RECOVERY') {
                  if (newSession?.user) {
                    setUser({
                      id: newSession.user.id,
                      email: newSession.user.email || '',
                      emailConfirmed: true,
                    });
                  }
                  setAuthScreen('reset-password');
                  return;
                }
                if (newSession?.user) {
                  await syncUserData(
                    newSession.user.id,
                    newSession.user.email || '',
                    Boolean(newSession.user.email_confirmed_at)
                  );
                } else {
                  setUser(null);
                  setProfile(null);
                  setMemberships([]);
                  if (event === 'SIGNED_OUT') {
                    setAuthScreen('login');
                  } else {
                    // On INITIAL_SESSION with no active session, preserve intentional auth routes
                    // (/register, /forgot-password, /reset-password)
                    setAuthScreenState((prev) =>
                      prev === 'register' || prev === 'forgot-password' || prev === 'reset-password'
                        ? prev
                        : getInitialAuthScreen()
                    );
                  }
                }
              }
            );

            unsubAuth = () => subscription.unsubscribe();
          } catch (supaErr) {
            console.warn('[KAPLA Auth] Could not connect session from Supabase Cloud, checking local session:', supaErr);
            await checkStoredMockSession();
          }
        } else {
          // Mock session check
          await checkStoredMockSession();
        }
      } catch (err) {
        console.error('[KAPLA Init] Error during initialization:', err);
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    initAuth();
    return () => {
      mounted = false;
      if (unsubAuth) unsubAuth();
    };
  }, [loadBranches, syncUserData]);

  // Sign In (do NOT toggle global auth `loading`, which would unmount LoginForm and wipe formError!)
  const signIn = async (email: string, pass: string) => {
    setError(null);
    try {
      if (realSupabase) {
        const { data, error: sError } = await realSupabase.auth.signInWithPassword({
          email: email.trim(),
          password: pass,
        });
        if (sError) throw sError;
        if (data.user) {
          await syncUserData(
            data.user.id,
            data.user.email || '',
            Boolean(data.user.email_confirmed_at)
          );
          return { success: true };
        }
      } else {
        // Mock Sign-in
        const profiles = MockStorageService.getProfiles();
        const found = profiles.find((p) => p.email.toLowerCase() === email.trim().toLowerCase());
        if (!found) {
          throw new Error('Incorrect email or password.');
        }

        const authUser: AuthUser = {
          id: found.id,
          email: found.email,
          emailConfirmed: true, // Default existing seeded accounts are email-confirmed
        };
        localStorage.setItem('kapla_mock_auth_user', JSON.stringify(authUser));
        await syncUserData(authUser.id, authUser.email, authUser.emailConfirmed);
        return { success: true };
      }
      return { success: false, error: 'Sign in failed.' };
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : 'System error during sign in.';
      const msg = /invalid login credentials/i.test(rawMsg)
        ? 'Incorrect email or password. Please check your credentials and try again.'
        : rawMsg;
      setError(msg);
      return { success: false, error: msg };
    }
  };

  // Sign Up (do NOT toggle global auth `loading`, which would unmount RegisterForm and wipe error messages!)
  const signUp = async (
    fullName: string,
    email: string,
    pass: string,
    phone?: string,
    preferredBranchId?: string
  ) => {
    setError(null);
    try {
      if (realSupabase) {
        const { data, error: sError } = await realSupabase.auth.signUp({
          email: email.trim(),
          password: pass,
          options: {
            data: {
              full_name: fullName.trim(),
              phone: phone?.trim(),
              preferred_branch_id: preferredBranchId,
            },
          },
        });
        if (sError) throw sError;
        if (data.user) {
          const authUser: AuthUser = {
            id: data.user.id,
            email: data.user.email || '',
            emailConfirmed: Boolean(data.user.email_confirmed_at),
          };
          setUser(authUser);
          await syncUserData(authUser.id, authUser.email, authUser.emailConfirmed);
          setAuthScreen(authUser.emailConfirmed ? 'pending-approval' : 'verify-email');

          // Trigger automated onboarding notification to CM & System Admin
          EmailNotificationService.notifyCmAndAdminNewStaffRegistration({
            fullName: fullName.trim(),
            email: email.trim(),
            phone: phone?.trim(),
            preferredBranchId,
            applicantId: data.user.id,
          });

          return { success: true };
        }
      } else {
        // Mock Sign-up
        const profiles = MockStorageService.getProfiles();
        if (profiles.some((p) => p.email.toLowerCase() === email.trim().toLowerCase())) {
          throw new Error('This email is already registered in the system.');
        }

        const newId = 'u-' + Math.random().toString(36).substring(2, 10);
        const newProfile: UserProfile = {
          id: newId,
          email: email.trim(),
          full_name: fullName.trim(),
          phone: phone?.trim(),
          preferred_branch_id: preferredBranchId,
          system_role: 'staff',
          status: 'pending',
          created_at: new Date().toISOString(),
        };

        profiles.push(newProfile);
        MockStorageService.saveProfiles(profiles);

        // Record audit
        MockStorageService.appendAuditLog({
          actor_email: email.trim(),
          action: 'REGISTER_PENDING',
          target_user_email: email.trim(),
          branch_id: preferredBranchId,
          details: { full_name: fullName.trim(), phone },
        });

        // Trigger automated onboarding notification to CM & System Admin
        EmailNotificationService.notifyCmAndAdminNewStaffRegistration({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone?.trim(),
          preferredBranchId,
          applicantId: newId,
        });

        const authUser: AuthUser = {
          id: newId,
          email: email.trim(),
          emailConfirmed: true, // Note: Since the applicant already successfully verified 6-digit OTP in RegisterForm, email is confirmed!
        };
        localStorage.setItem('kapla_mock_auth_user', JSON.stringify(authUser));
        setUser(authUser);
        await syncUserData(authUser.id, authUser.email, authUser.emailConfirmed);
        setAuthScreen('pending-approval');
        return { success: true };
      }
      return { success: false, error: 'Registration failed.' };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'System error during registration.';
      setError(msg);
      return { success: false, error: msg };
    } finally {
      setLoading(false);
    }
  };

  // Email confirmation helper (simulate verify email click or confirm token)
  const verifyEmailConfirm = async (targetEmail?: string) => {
    setLoading(true);
    try {
      const activeEmail = targetEmail || user?.email;
      if (!activeEmail) throw new Error('Could not identify email address.');

      if (realSupabase) {
        // In real Supabase, user clicks email link with token.
        // We trigger refreshSession
        await realSupabase.auth.refreshSession();
        const { data: { user: updatedUser } } = await realSupabase.auth.getUser();
        if (updatedUser) {
          const u: AuthUser = {
            id: updatedUser.id,
            email: updatedUser.email || '',
            emailConfirmed: Boolean(updatedUser.email_confirmed_at),
          };
          setUser(u);
          await syncUserData(u.id, u.email, u.emailConfirmed);
        }
      } else {
        // Mock verification
        if (user) {
          const updated: AuthUser = {
            ...user,
            emailConfirmed: true,
          };
          localStorage.setItem('kapla_mock_auth_user', JSON.stringify(updated));
          setUser(updated);
          await syncUserData(updated.id, updated.email, true);
        }
      }
      return { success: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Email verification failed.';
      setError(msg);
      return { success: false, error: msg };
    } finally {
      setLoading(false);
    }
  };

  // Sign Out (guaranteed clean local token wipe so switching accounts never bounces back)
  const signOut = async () => {
    setLoading(true);
    try {
      if (realSupabase) {
        try {
          await realSupabase.auth.signOut({ scope: 'local' });
        } catch {
          // ignore network errors during local sign-out
        }
      }
      if (typeof window !== 'undefined') {
        localStorage.removeItem('kapla_mock_auth_user');
        Object.keys(localStorage).forEach((key) => {
          if (key.startsWith('sb-') && key.endsWith('-auth-token')) {
            localStorage.removeItem(key);
          }
        });
        Object.keys(sessionStorage).forEach((key) => {
          if (key.startsWith('sb-') && key.endsWith('-auth-token')) {
            sessionStorage.removeItem(key);
          }
        });
      }
      setUser(null);
      setProfile(null);
      setMemberships([]);
      setCurrentBranch(null);
      setAuthScreen('login');
    } finally {
      setLoading(false);
    }
  };

  // Password reset request
  const requestPasswordReset = async (email: string) => {
    try {
      if (realSupabase) {
        const { error: err } = await realSupabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (err) throw err;
      }
      return { success: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to send password reset email.';
      return { success: false, error: msg };
    }
  };

  // Password update
  const resetPassword = async (newPass: string) => {
    try {
      if (realSupabase) {
        const { error: err } = await realSupabase.auth.updateUser({ password: newPass });
        if (err) throw err;
      }
      return { success: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Password update failed.';
      return { success: false, error: msg };
    }
  };

  // Switch current branch (with strict RBAC enforcement)
  const switchBranch = (branchId: string) => {
    // If not system admin, reject any attempt to switch to an unauthorized branch
    if (profile?.system_role !== 'system_admin') {
      const isAuthorized = memberships.some((m) => m.branch_id === branchId && m.status === 'active');
      if (!isAuthorized) {
        console.warn(`[KAPLA RBAC SECURITY] User ${profile?.id} denied switching to unauthorized branch ${branchId}`);
        return;
      }
    }
    const found = availableBranches.find((b) => b.id === branchId);
    if (found) {
      setCurrentBranch(found);
    }
  };

  // Refresh profile & memberships
  const refreshProfile = async () => {
    if (user) {
      await syncUserData(user.id, user.email, user.emailConfirmed);
    }
  };

  // Quick Login helper for testing demo roles
  const quickLoginAs = async (email: string) => {
    await signIn(email, 'test-password');
  };

  // Determine active role label
  const activeRole: StaffRole | 'System Administrator' | null =
    profile?.system_role === 'system_admin'
      ? 'System Administrator'
      : currentBranch && memberships.find((m) => m.branch_id === currentBranch.id)?.role
      ? (memberships.find((m) => m.branch_id === currentBranch.id)!.role as StaffRole)
      : null;

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        memberships,
        currentBranch,
        availableBranches,
        activeRole,
        authScreen,
        loading,
        error,
        isDevMock: isDevMockMode,
        signIn,
        signUp,
        signOut,
        verifyEmailConfirm,
        requestPasswordReset,
        resetPassword,
        setAuthScreen,
        switchBranch,
        refreshProfile,
        quickLoginAs,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
};
