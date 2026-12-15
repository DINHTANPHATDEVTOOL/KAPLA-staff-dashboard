// ==============================================================================
// KAPLA Staff Dashboard — Root Application & Authentication State Machine
// ==============================================================================

import React, { useEffect } from 'react';
import { useAuth } from './context/AuthContext';
import { LoginForm } from './components/auth/LoginForm';
import { RegisterForm } from './components/auth/RegisterForm';
import { VerifyEmailScreen } from './components/auth/VerifyEmailScreen';
import { PendingApprovalScreen } from './components/auth/PendingApprovalScreen';
import { ForgotPasswordForm } from './components/auth/ForgotPasswordForm';
import { ResetPasswordForm } from './components/auth/ResetPasswordForm';
import { DisabledAccountScreen } from './components/auth/DisabledAccountScreen';
import { AppLayout } from './components/dashboard/AppLayout';
import { Loader2 } from 'lucide-react';
import {
  AUTH_SCREEN_TO_PATH,
  AUTH_SCREEN_TO_TITLE,
  AuthScreenRoute,
  getAuthScreenFromPath,
  syncBrowserPath,
} from './utils/routes';

export function AppContent() {
  const { user, profile, authScreen, setAuthScreen, loading } = useAuth();

  // Initialize authScreen from URL when visiting /register or /forgot-password directly
  useEffect(() => {
    if (loading || user) return;
    const fromUrl = getAuthScreenFromPath(window.location.pathname);
    if (fromUrl && fromUrl !== authScreen && (fromUrl === 'register' || fromUrl === 'forgot-password' || fromUrl === 'login')) {
      setAuthScreen(fromUrl);
    }
  }, [loading, user]);

  // Keep browser URL & document.title synced for all non-dashboard auth states
  useEffect(() => {
    if (loading) return;

    let activeAuthRoute: AuthScreenRoute | null = null;
    if (authScreen === 'reset-password') {
      activeAuthRoute = 'reset-password';
    } else if (!user) {
      activeAuthRoute = (authScreen as AuthScreenRoute) || 'login';
    } else if (!user.emailConfirmed) {
      activeAuthRoute = 'verify-email';
    } else if (!profile || profile.status === 'pending') {
      activeAuthRoute = 'pending-approval';
    } else if (profile.status === 'inactive') {
      activeAuthRoute = 'disabled';
    }

    if (activeAuthRoute) {
      const targetPath = AUTH_SCREEN_TO_PATH[activeAuthRoute] || '/login';
      const replace = window.location.pathname === '/' || !getAuthScreenFromPath(window.location.pathname);
      syncBrowserPath(targetPath, {
        replace,
        title: AUTH_SCREEN_TO_TITLE[activeAuthRoute],
      });
    }
  }, [loading, user, profile, authScreen]);

  // Support browser Back/Forward while on auth pages
  useEffect(() => {
    if (user) return;
    const onPopState = () => {
      const fromUrl = getAuthScreenFromPath(window.location.pathname);
      if (fromUrl) setAuthScreen(fromUrl);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [user, setAuthScreen]);

  // Loading state
  if (loading) {
    return (
      <div className="min-h-screen bg-[#012147] flex flex-col items-center justify-center p-4 text-white">
        <img
          src="/assets/kapla-logo-color.png"
          alt="KAPLA Logo"
          className="h-12 w-auto object-contain mb-4 animate-pulse drop-shadow-xl"
        />
        <div className="flex items-center gap-2 text-sky-200 text-sm font-medium">
          <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
          <span>Connecting to KAPLA authorization system...</span>
        </div>
      </div>
    );
  }

  // 0. Password Recovery flow from Forgot Password email link (session is active in recovery mode)
  if (authScreen === 'reset-password') {
    return <ResetPasswordForm />;
  }

  // 1. If not logged in, render requested Auth screen
  if (!user) {
    switch (authScreen) {
      case 'register':
        return <RegisterForm />;
      case 'verify-email':
        return <VerifyEmailScreen />;
      case 'pending-approval':
        return <PendingApprovalScreen />;
      case 'forgot-password':
        return <ForgotPasswordForm />;
      case 'disabled':
        return <DisabledAccountScreen />;
      case 'login':
      default:
        return <LoginForm />;
    }
  }

  // 2. User is signed in — Check Email Verification state
  if (!user.emailConfirmed) {
    return <VerifyEmailScreen />;
  }

  // 3. User is signed in and email confirmed — Check Approval Status
  if (!profile || profile.status === 'pending') {
    return <PendingApprovalScreen />;
  }

  // 4. User is signed in but disabled
  if (profile.status === 'inactive') {
    return <DisabledAccountScreen />;
  }

  // 5. User is active and authorized — Render Main Dashboard
  return <AppLayout />;
}

export default function App() {
  return <AppContent />;
}
