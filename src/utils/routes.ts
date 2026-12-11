// ==============================================================================
// KAPLA Staff Portal — Clean SPA URL Routing Utilities
// Keeps browser address bar, document.title, and Back/Forward history in sync
// ==============================================================================

import { DashboardNavSection } from '../types';

export type AuthScreenRoute =
  | 'login'
  | 'register'
  | 'verify-email'
  | 'pending-approval'
  | 'forgot-password'
  | 'reset-password'
  | 'disabled';

export const SECTION_TO_PATH: Record<DashboardNavSection, string> = {
  overview: '/overview',
  students: '/students',
  care_tasks: '/care-tasks',
  assessments: '/assessments',
  interventions: '/interventions',
  feedback: '/feedback',
  supplementary: '/supplementary',
  renewal: '/renewal',
  automated_emails: '/automated-emails',
  logs: '/activity-logs',
  staff_roles: '/staff-roles',
  branches_classes: '/branches-classes',
};

export const SECTION_TO_TITLE: Record<DashboardNavSection, string> = {
  overview: 'Academic Overview • KAPLA Staff Portal',
  students: 'Student Records • KAPLA Staff Portal',
  care_tasks: 'HRT Care Tasks • KAPLA Staff Portal',
  assessments: 'Competency Assessments • KAPLA Staff Portal',
  interventions: 'Academic Interventions • KAPLA Staff Portal',
  feedback: 'Parent Feedback • KAPLA Staff Portal',
  supplementary: 'Supplementary Tutoring • KAPLA Staff Portal',
  renewal: 'Renewals & Tuition • KAPLA Staff Portal',
  automated_emails: 'Automated Emails • KAPLA Staff Portal',
  logs: 'Activity Logs • KAPLA Staff Portal',
  staff_roles: 'Staff & Permissions • KAPLA Staff Portal',
  branches_classes: 'Branches & Classes • KAPLA Staff Portal',
};

export const AUTH_SCREEN_TO_PATH: Record<AuthScreenRoute, string> = {
  login: '/login',
  register: '/register',
  'verify-email': '/verify-email',
  'pending-approval': '/pending-approval',
  'forgot-password': '/forgot-password',
  'reset-password': '/reset-password',
  disabled: '/account-disabled',
};

export const AUTH_SCREEN_TO_TITLE: Record<AuthScreenRoute, string> = {
  login: 'Sign In • KAPLA Staff Portal',
  register: 'Staff Registration • KAPLA Staff Portal',
  'verify-email': 'Verify Email • KAPLA Staff Portal',
  'pending-approval': 'Pending Approval • KAPLA Staff Portal',
  'forgot-password': 'Recover Password • KAPLA Staff Portal',
  'reset-password': 'Reset Password • KAPLA Staff Portal',
  disabled: 'Account Disabled • KAPLA Staff Portal',
};

const PATH_TO_SECTION = new Map<string, DashboardNavSection>(
  (Object.entries(SECTION_TO_PATH) as [DashboardNavSection, string][]).map(([sec, path]) => [path, sec])
);

const PATH_TO_AUTH_SCREEN = new Map<string, AuthScreenRoute>(
  (Object.entries(AUTH_SCREEN_TO_PATH) as [AuthScreenRoute, string][]).map(([scr, path]) => [path, scr])
);

export function normalizePathname(pathname: string): string {
  const cleaned = pathname.trim().replace(/\/+$/, '');
  return cleaned === '' ? '/' : cleaned.toLowerCase();
}

export function getSectionFromPath(pathname: string): DashboardNavSection | null {
  return PATH_TO_SECTION.get(normalizePathname(pathname)) || null;
}

export function getAuthScreenFromPath(pathname: string): AuthScreenRoute | null {
  return PATH_TO_AUTH_SCREEN.get(normalizePathname(pathname)) || null;
}

export function isAuthPath(pathname: string): boolean {
  const norm = normalizePathname(pathname);
  return norm === '/' || PATH_TO_AUTH_SCREEN.has(norm);
}

export function syncBrowserPath(targetPath: string, options?: { replace?: boolean; title?: string }) {
  if (typeof window === 'undefined') return;
  const currentNorm = normalizePathname(window.location.pathname);
  const targetNorm = normalizePathname(targetPath);

  if (options?.title && document.title !== options.title) {
    document.title = options.title;
  }

  if (currentNorm === targetNorm) return;

  // Preserve hash/query only on password reset / email verify links so Supabase auth tokens stay intact
  const preserveTokens = targetNorm === '/reset-password' || targetNorm === '/verify-email';
  const fullUrl = preserveTokens
    ? `${targetPath}${window.location.search}${window.location.hash}`
    : targetPath;

  try {
    if (options?.replace) {
      window.history.replaceState({ path: targetPath }, '', fullUrl);
    } else {
      window.history.pushState({ path: targetPath }, '', fullUrl);
    }
  } catch {
    // ignore History API restrictions in sandboxed iframes
  }
}
