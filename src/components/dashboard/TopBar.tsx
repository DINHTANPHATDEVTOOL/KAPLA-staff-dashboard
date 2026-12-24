// ==============================================================================
// KAPLA Staff Dashboard — Clean Enterprise TopBar
// Unified Slate & Oxford Navy Header with Bespoke Vector Controls
// ==============================================================================

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  BespokeBellIcon,
  BespokeRefreshIcon,
  BespokeChevronDown,
  BespokeSearchIcon,
  BespokeCloseIcon,
} from '../common/CustomIcons';
import { DashboardNavSection, Student, ClassRoom, StaffDirectoryItem } from '../../types';
import { PasswordOtpService, InAppNotification } from '../../lib/supabase';

export interface OperationalAlertSummary {
  pendingApprovals: number;
  openFeedbacks: number;
  activeInterventions: number;
  pendingCareTasks: number;
  expiringTuition: number;
}

interface TopBarProps {
  activeSection: DashboardNavSection;
  onOpenMobileMenu: () => void;
  onRefreshData?: () => void;
  refreshing?: boolean;
  onNavigate?: (section: DashboardNavSection) => void;
  alertSummary?: OperationalAlertSummary;
  inAppNotifications?: InAppNotification[];
  onDismissNotification?: (id: string) => void;
  onMarkAllNotificationsRead?: () => void;
  canViewStaffApprovals?: boolean;
  searchStudents?: Student[];
  searchClasses?: ClassRoom[];
  searchStaff?: StaffDirectoryItem[];
  onQuickOpenStudent?: (student: Student) => void;
  onQuickOpenClass?: (classId: string) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeSection,
  onOpenMobileMenu,
  onRefreshData,
  refreshing = false,
  onNavigate,
  alertSummary,
  inAppNotifications = [],
  onDismissNotification,
  onMarkAllNotificationsRead,
  canViewStaffApprovals = false,
  searchStudents = [],
  searchClasses = [],
  searchStaff = [],
  onQuickOpenStudent,
  onQuickOpenClass,
}) => {
  const {
    profile,
    currentBranch,
    availableBranches,
    activeRole,
    switchBranch,
    refreshProfile,
    signOut,
  } = useAuth();
  const { t, tDb } = useLanguage();

  const [branchDropdownOpen, setBranchDropdownOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [alertsTab, setAlertsTab] = useState<'notifications' | 'worklist'>('notifications');
  const [desktopNotifPerm, setDesktopNotifPerm] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [globalQuery, setGlobalQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [passwordStep, setPasswordStep] = useState<'request' | 'verify'>('request');
  const [otpCode, setOtpCode] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleRequestPasswordOtp = async () => {
    if (!profile?.id || !profile?.email) {
      setPasswordFeedback({ type: 'error', text: 'Could not detect your account email.' });
      return;
    }
    setSendingOtp(true);
    setPasswordFeedback(null);
    try {
      const res = await PasswordOtpService.requestPasswordChangeOtp({
        userId: profile.id,
        email: profile.email,
        fullName: profile.full_name,
        branchId: currentBranch?.id,
      });
      if (!res.success) {
        setPasswordFeedback({ type: 'error', text: res.error || 'Failed to send verification code.' });
        return;
      }
      setPasswordStep('verify');
      setResendCooldown(60);
      setPasswordFeedback({
        type: 'success',
        text: `A 6-digit verification code has been sent to ${profile.email}. Valid for ${res.expiresInMinutes} minutes.`,
      });
    } catch (err: any) {
      setPasswordFeedback({ type: 'error', text: err?.message || 'Could not send verification email.' });
    } finally {
      setSendingOtp(false);
    }
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);
    if (!profile?.id || !profile?.email) {
      setPasswordFeedback({ type: 'error', text: 'Session email unavailable.' });
      return;
    }
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setPasswordFeedback({ type: 'error', text: 'Please enter the 6-digit OTP code from your email.' });
      return;
    }
    if (newPassword.length < 6) {
      setPasswordFeedback({ type: 'error', text: 'New password must be at least 6 characters.' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordFeedback({ type: 'error', text: 'Passwords do not match.' });
      return;
    }
    setChangingPassword(true);
    try {
      const res = await PasswordOtpService.verifyOtpAndChangePassword({
        userId: profile.id,
        email: profile.email,
        otpCode: otpCode.trim(),
        newPassword,
      });
      if (!res.success) {
        setPasswordFeedback({ type: 'error', text: res.error || 'OTP verification failed.' });
        return;
      }
      setPasswordFeedback({ type: 'success', text: 'OTP verified! Password updated successfully.' });
      setOtpCode('');
      setNewPassword('');
      setConfirmNewPassword('');
      setTimeout(() => {
        setShowChangePasswordModal(false);
        setPasswordStep('request');
        setPasswordFeedback(null);
      }, 1400);
    } catch (err: any) {
      setPasswordFeedback({ type: 'error', text: err?.message || 'Could not update password.' });
    } finally {
      setChangingPassword(false);
    }
  };

  // Optional keyboard shortcut (Ctrl+K / Cmd+K) focuses the visible search box
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape' && searchFocused) {
        setSearchFocused(false);
        searchInputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [searchFocused]);

  const globalResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return { students: [], classes: [], staff: [], total: 0 };
    const matchedStudents = searchStudents
      .filter(
        (s) =>
          s.full_name.toLowerCase().includes(q) ||
          (s.nickname && s.nickname.toLowerCase().includes(q)) ||
          (s.student_code && s.student_code.toLowerCase().includes(q)) ||
          (s.current_class?.name && s.current_class.name.toLowerCase().includes(q))
      )
      .slice(0, 5);

    const matchedClasses = searchClasses
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.level && c.level.toLowerCase().includes(q)) ||
          (c.main_teacher_name && c.main_teacher_name.toLowerCase().includes(q))
      )
      .slice(0, 4);

    const matchedStaff = searchStaff
      .filter(
        (st) =>
          st.full_name.toLowerCase().includes(q) ||
          (st.email && st.email.toLowerCase().includes(q)) ||
          (st.role && st.role.toLowerCase().includes(q))
      )
      .slice(0, 4);

    return {
      students: matchedStudents,
      classes: matchedClasses,
      staff: matchedStaff,
      total: matchedStudents.length + matchedClasses.length + matchedStaff.length,
    };
  }, [globalQuery, searchStudents, searchClasses, searchStaff]);

  const alertItems = useMemo(() => {
    if (!alertSummary) return [];
    const list: { id: DashboardNavSection; label: string; count: number; dotClass: string }[] = [];
    if (canViewStaffApprovals && alertSummary.pendingApprovals > 0) {
      list.push({
        id: 'staff_roles',
        label: 'Pending Staff Approvals',
        count: alertSummary.pendingApprovals,
        dotClass: 'bg-amber-500',
      });
    }
    if (alertSummary.openFeedbacks > 0) {
      list.push({
        id: 'feedback',
        label: 'Open Parent Feedback',
        count: alertSummary.openFeedbacks,
        dotClass: 'bg-[#043264]',
      });
    }
    if (alertSummary.activeInterventions > 0) {
      list.push({
        id: 'interventions',
        label: 'Active Academic Interventions',
        count: alertSummary.activeInterventions,
        dotClass: 'bg-amber-500',
      });
    }
    if (alertSummary.pendingCareTasks > 0) {
      list.push({
        id: 'care_tasks',
        label: 'Pending HRT Care Tasks',
        count: alertSummary.pendingCareTasks,
        dotClass: 'bg-[#043264]',
      });
    }
    if (alertSummary.expiringTuition > 0) {
      list.push({
        id: 'renewal',
        label: 'Expiring Tuition (≤30d)',
        count: alertSummary.expiringTuition,
        dotClass: 'bg-rose-500',
      });
    }
    return list;
  }, [alertSummary, canViewStaffApprovals]);

  const totalAlertsCount = useMemo(
    () => alertItems.reduce((sum, item) => sum + item.count, 0),
    [alertItems]
  );

  const sectionMeta = useMemo(() => {
    switch (activeSection) {
      case 'overview':
        return {
          title: t('topbar.overviewTitle', 'Academic Overview'),
          subtitle: t('topbar.overviewSub', 'Live campus enrollment, evaluation coverage, and care stream.'),
        };
      case 'students':
        return {
          title: t('topbar.studentsTitle', 'Student Records'),
          subtitle: t('topbar.studentsSub', 'Manage student rosters, teacher & HRT assignments, and tuition dates.'),
        };
      case 'care_tasks':
        return {
          title: t('topbar.careTasksTitle', 'HRT Care Tasks'),
          subtitle: t('topbar.careTasksSub', 'Scheduled parent calls, meetings, and follow-up worklist.'),
        };
      case 'assessments':
        return {
          title: t('topbar.assessmentsTitle', 'Skill Assessments'),
          subtitle: t('topbar.assessmentsSub', 'Listening, Speaking, Reading, and Writing evaluations.'),
        };
      case 'interventions':
        return {
          title: t('topbar.interventionsTitle', 'Academic Interventions'),
          subtitle: t('topbar.interventionsSub', 'Remediation plans, deadlines, and verification sign-offs.'),
        };
      case 'feedback':
        return {
          title: t('topbar.feedbackTitle', 'Parent Feedback'),
          subtitle: t('topbar.feedbackSub', 'Log, assign, and resolve parent inquiries within 48h SLA.'),
        };
      case 'supplementary':
        return {
          title: t('topbar.supplementaryTitle', 'Supplementary Sessions'),
          subtitle: t('topbar.supplementarySub', 'Schedule tutoring cohorts and track completion.'),
        };
      case 'renewal':
        return {
          title: t('topbar.renewalTitle', 'Renewals & Tuition'),
          subtitle: t('topbar.renewalSub', 'Upcoming expirations, warning thresholds, and parent outreach.'),
        };
      case 'staff_roles':
        return {
          title: t('topbar.staffRolesTitle', 'Staff & Permissions'),
          subtitle: t('topbar.staffRolesSub', 'Approve accounts and manage campus access permissions.'),
        };
      case 'branches_classes':
        return {
          title: t('topbar.branchesClassesTitle', 'Staff & Classes'),
          subtitle: t('topbar.branchesClassesSub', 'Faculty directory, cohort assignments, and class level updates.'),
        };
      case 'automated_emails':
        return {
          title: 'Automated Emails',
          subtitle: 'Cloud-synchronized notification logs and transactional dispatch settings.',
        };
      case 'logs':
        return {
          title: t('topbar.logsTitle', 'Activity Logs'),
          subtitle: t('topbar.logsSub', 'Immutable audit history with collaborative operational notes.'),
        };
      default:
        return {
          title: 'KAPLA Staff Portal',
          subtitle: 'Academic Administration & Operations',
        };
    }
  }, [activeSection, t]);

  const isSystemAdmin = profile?.system_role === 'system_admin';

  return (
    <header className="h-15 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-20">
      {/* Left: Mobile Menu Trigger & Page Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
          aria-label="Open menu"
        >
          Menu
        </button>

        <div className="min-w-0">
          <h1 className="font-display text-[15px] font-bold text-slate-900 leading-tight truncate">
            {sectionMeta.title}
          </h1>
          <p className="text-[11px] text-slate-500 hidden md:block truncate">
            {sectionMeta.subtitle}
          </p>
        </div>
      </div>

      {/* Right: Unified Controls */}
      <div className="flex items-center gap-2">
        {/* Mobile Search Toggle (< md) */}
        <button
          type="button"
          onClick={() => setMobileSearchOpen((v) => !v)}
          title="Search students, classes, or staff"
          className="md:hidden h-8 w-8 flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
        >
          <BespokeSearchIcon className="w-4 h-4" />
        </button>

        {/* Visible Global Quick Search Box (No shortcut required) */}
        <div className="relative hidden md:block w-52 lg:w-64 xl:w-72">
          <BespokeSearchIcon className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={globalQuery}
            onFocus={() => setSearchFocused(true)}
            onChange={(e) => {
              setGlobalQuery(e.target.value);
              setSearchFocused(true);
            }}
            placeholder="Search student, class, or staff..."
            className="w-full h-8 pl-8 pr-7 text-xs bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 focus:border-[#043264] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#043264]/10 transition-all text-slate-800 placeholder:text-slate-400"
          />
          {globalQuery && (
            <button
              type="button"
              onClick={() => {
                setGlobalQuery('');
                searchInputRef.current?.focus();
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <BespokeCloseIcon className="w-3.5 h-3.5" />
            </button>
          )}

          {searchFocused && globalQuery.trim().length > 0 && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setSearchFocused(false)} />
              <div className="absolute right-0 mt-1.5 w-80 sm:w-96 bg-white border border-slate-200 rounded-xl shadow-xl z-40 overflow-hidden max-h-[420px] overflow-y-auto">
                {globalResults.total === 0 ? (
                  <div className="px-4 py-6 text-center text-xs text-slate-500">
                    No matching students, classes, or staff found for &ldquo;{globalQuery}&rdquo;.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {globalResults.students.length > 0 && (
                      <div className="py-1.5">
                        <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Students ({globalResults.students.length})
                        </div>
                        {globalResults.students.map((stu) => (
                          <button
                            key={stu.id}
                            type="button"
                            onClick={() => {
                              setSearchFocused(false);
                              setGlobalQuery('');
                              onQuickOpenStudent?.(stu);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 truncate">
                                {stu.full_name}
                                {stu.nickname && (
                                  <span className="ml-1.5 text-[11px] font-normal text-slate-500">
                                    ({stu.nickname})
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] font-mono text-slate-500">
                                {stu.student_code} • {stu.current_class?.name || 'Unassigned'}
                              </div>
                            </div>
                            <span className="text-[10px] font-semibold text-[#043264] shrink-0">Profile →</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {globalResults.classes.length > 0 && (
                      <div className="py-1.5">
                        <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Classes ({globalResults.classes.length})
                        </div>
                        {globalResults.classes.map((cls) => (
                          <button
                            key={cls.id}
                            type="button"
                            onClick={() => {
                              setSearchFocused(false);
                              setGlobalQuery('');
                              onQuickOpenClass?.(cls.id);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 font-mono truncate">{cls.name}</div>
                              <div className="text-[10px] text-slate-500 truncate">
                                {cls.level || 'Cohort'} • {cls.main_teacher_name || 'Unassigned Teacher'}
                              </div>
                            </div>
                            <span className="text-[10px] font-semibold text-[#043264] shrink-0">Roster →</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {globalResults.staff.length > 0 && (
                      <div className="py-1.5">
                        <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Staff ({globalResults.staff.length})
                        </div>
                        {globalResults.staff.map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => {
                              setSearchFocused(false);
                              setGlobalQuery('');
                              onNavigate?.('branches_classes');
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 truncate">{st.full_name}</div>
                              <div className="text-[10px] text-slate-500 truncate">
                                {st.role} • {st.email}
                              </div>
                            </div>
                            <span className="text-[10px] font-semibold text-[#043264] shrink-0">Directory →</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Campus Selector / Fixed Campus Pill */}
        {isSystemAdmin || availableBranches.length > 1 ? (
          <div className="relative">
            <button
              type="button"
              id="branch-selector-btn"
              onClick={() => setBranchDropdownOpen(!branchDropdownOpen)}
              className="h-8 flex items-center gap-2 px-3 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              <span className="max-w-[130px] sm:max-w-[180px] truncate">
                {currentBranch ? tDb(currentBranch.name) : t('topbar.selectBranch', 'Select Campus')}
              </span>
              <BespokeChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {branchDropdownOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setBranchDropdownOpen(false)} />
                <div className="absolute right-0 mt-1.5 w-60 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-40">
                  <div className="px-3 py-1.5 border-b border-slate-100 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    {isSystemAdmin ? 'System Campuses' : 'Assigned Campus'}
                  </div>
                  {availableBranches.map((branch) => {
                    const isSelected = currentBranch?.id === branch.id;
                    return (
                      <button
                        key={branch.id}
                        type="button"
                        onClick={() => {
                          switchBranch(branch.id);
                          setBranchDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3.5 py-2 text-xs flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer ${isSelected ? 'font-semibold text-[#043264] bg-slate-50' : 'text-slate-700'
                          }`}
                      >
                        <div className="truncate">
                          <span className="block">{tDb(branch.name)}</span>
                          <span className="text-[10px] text-slate-400 font-mono">{branch.code}</span>
                        </div>
                        {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-[#043264] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        ) : (
          <div
            id="branch-fixed-badge"
            className="h-8 hidden sm:flex items-center gap-2 px-3 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
            <span className="max-w-[160px] truncate">
              {currentBranch ? tDb(currentBranch.name) : 'Campus'}
            </span>
          </div>
        )}

        {/* Clean Role Pill */}
        <div className="h-8 hidden md:flex items-center px-2.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold">
          {isSystemAdmin ? 'System Admin' : activeRole || 'Staff'}
        </div>

        {/* Live In-App Notification Center & Operational Alerts Bell */}
        {onNavigate && (
          <div className="relative">
            {(() => {
              const unreadNotifCount = inAppNotifications.filter((n) => !n.read).length;
              const badgeCount = unreadNotifCount > 0 ? unreadNotifCount : totalAlertsCount;
              const formatRelativeTime = (iso: string) => {
                const diffMs = Date.now() - new Date(iso).getTime();
                const mins = Math.max(0, Math.floor(diffMs / 60000));
                if (mins < 1) return 'Just now';
                if (mins < 60) return `${mins}m ago`;
                const hrs = Math.floor(mins / 60);
                if (hrs < 24) return `${hrs}h ago`;
                return `${Math.floor(hrs / 24)}d ago`;
              };
              const categoryDot = (cat: InAppNotification['category']) => {
                switch (cat) {
                  case 'staff_approval': return 'bg-blue-600';
                  case 'renewal': return 'bg-rose-600';
                  case 'feedback': return 'bg-amber-500';
                  case 'intervention': return 'bg-red-600';
                  case 'reminder': return 'bg-emerald-600';
                  default: return 'bg-slate-500';
                }
              };
              const handleEnableDesktopNotif = async () => {
                if (typeof window === 'undefined' || !('Notification' in window)) return;
                try {
                  const res = await Notification.requestPermission();
                  setDesktopNotifPerm(res);
                } catch {
                  // ignore
                }
              };

              return (
                <>
                  <button
                    type="button"
                    onClick={() => setAlertsOpen(!alertsOpen)}
                    title="Notifications & Operational Worklist"
                    className="relative h-8 w-8 flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                  >
                    <BespokeBellIcon className="w-4 h-4" />
                    {badgeCount > 0 && (
                      <span
                        className={`absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full text-white text-[10px] font-bold flex items-center justify-center ${unreadNotifCount > 0 ? 'bg-rose-600' : 'bg-[#043264]'
                          }`}
                      >
                        {badgeCount > 99 ? '99+' : badgeCount}
                      </span>
                    )}
                  </button>

                  {alertsOpen && (
                    <>
                      <div className="fixed inset-0 z-30" onClick={() => setAlertsOpen(false)} />
                      <div className="absolute right-0 mt-1.5 w-80 sm:w-96 bg-white border border-slate-200 rounded-xl shadow-xl z-40 overflow-hidden">
                        {/* Header & Tabs */}
                        <div className="px-3.5 pt-2.5 pb-2 border-b border-slate-100 bg-slate-50/70">
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="text-xs font-bold text-slate-900">Notification Center</span>
                            <div className="flex items-center gap-2">
                              {desktopNotifPerm === 'default' && (
                                <button
                                  type="button"
                                  onClick={handleEnableDesktopNotif}
                                  className="text-[11px] font-semibold text-[#026fd7] hover:underline cursor-pointer"
                                >
                                  Enable Desktop
                                </button>
                              )}
                              {inAppNotifications.length > 0 && onMarkAllNotificationsRead && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onMarkAllNotificationsRead();
                                  }}
                                  className="px-2 py-0.5 rounded-md bg-slate-200/80 hover:bg-[#043264] text-slate-700 hover:text-white text-[11px] font-semibold transition-colors cursor-pointer"
                                >
                                  Mark All Read
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setAlertsTab('notifications')}
                              className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${alertsTab === 'notifications'
                                ? 'bg-[#043264] text-white'
                                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                                }`}
                            >
                              Notifications {unreadNotifCount > 0 ? `(${unreadNotifCount})` : `(${inAppNotifications.length})`}
                            </button>
                            <button
                              type="button"
                              onClick={() => setAlertsTab('worklist')}
                              className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${alertsTab === 'worklist'
                                ? 'bg-[#043264] text-white'
                                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                                }`}
                            >
                              Worklist ({totalAlertsCount})
                            </button>
                          </div>
                        </div>

                        {/* Tab 1: Live Web Notifications Feed */}
                        {alertsTab === 'notifications' && (
                          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                            {inAppNotifications.length === 0 ? (
                              <div className="px-4 py-8 text-center text-xs text-slate-500">
                                All caught up! No active notifications.
                              </div>
                            ) : (
                              inAppNotifications.map((notif) => (
                                <div
                                  key={notif.id}
                                  className={`w-full px-3.5 py-2.5 hover:bg-slate-50 transition-colors flex items-start gap-2.5 ${!notif.read ? 'bg-blue-50/40' : 'bg-white'
                                    }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onDismissNotification?.(notif.id);
                                      const target =
                                        (notif.targetSection === 'automated_emails' || notif.targetSection === 'logs') && !isSystemAdmin
                                          ? 'overview'
                                          : notif.targetSection;
                                      onNavigate(target);
                                      setAlertsOpen(false);
                                    }}
                                    className="flex-1 min-w-0 text-left flex items-start gap-2.5 cursor-pointer"
                                  >
                                    <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${categoryDot(notif.category)}`} />
                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-center justify-between gap-2">
                                        <span className={`text-xs truncate ${!notif.read ? 'font-bold text-slate-900' : 'font-medium text-slate-700'}`}>
                                          {notif.title}
                                        </span>
                                        <span className="text-[10px] text-slate-400 shrink-0">
                                          {formatRelativeTime(notif.createdAt)}
                                        </span>
                                      </div>
                                      <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5 leading-snug">
                                        {notif.message}
                                      </p>
                                    </div>
                                  </button>
                                  <button
                                    type="button"
                                    title="Mark as read & close"
                                    aria-label="Mark as read and close notification"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onDismissNotification?.(notif.id);
                                    }}
                                    className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-md transition-colors shrink-0 cursor-pointer"
                                  >
                                    <BespokeCloseIcon className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))
                            )}
                          </div>
                        )}

                        {/* Tab 2: Operational Worklist Counts */}
                        {alertsTab === 'worklist' && (
                          alertItems.length === 0 ? (
                            <div className="px-4 py-6 text-center text-xs text-slate-500">
                              All campus queues are clear.
                            </div>
                          ) : (
                            <div className="py-1 divide-y divide-slate-100">
                              {alertItems.map((item) => (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => {
                                    onNavigate(item.id);
                                    setAlertsOpen(false);
                                  }}
                                  className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-slate-50 flex items-center justify-between transition-colors cursor-pointer"
                                >
                                  <span className="flex items-center gap-2 text-slate-700 font-medium">
                                    <span className={`w-1.5 h-1.5 rounded-full ${item.dotClass}`} />
                                    {item.label}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-[11px] font-semibold">
                                    {item.count}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )
                        )}
                      </div>
                    </>
                  )}
                </>
              );
            })()}
          </div>
        )}

        {/* Refresh Button */}
        {onRefreshData && (
          <button
            type="button"
            onClick={onRefreshData}
            disabled={refreshing}
            title={t('topbar.refreshData', 'Refresh Data')}
            className="h-8 w-8 flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
          >
            <BespokeRefreshIcon className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        )}

        {/* User Account Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setUserMenuOpen(!userMenuOpen)}
            className="h-8 flex items-center gap-1.5 pl-1 pr-2 text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <div className="w-6 h-6 rounded-md bg-[#043264] text-white flex items-center justify-center text-xs font-bold">
              {profile?.full_name?.charAt(0)?.toUpperCase() || 'U'}
            </div>
            <BespokeChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {userMenuOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setUserMenuOpen(false)} />
              <div className="absolute right-0 mt-1.5 w-56 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-40">
                <div className="px-3.5 py-2 border-b border-slate-100">
                  <p className="text-xs font-semibold text-slate-900 truncate">{profile?.full_name}</p>
                  <p className="text-[11px] font-mono text-slate-500 truncate mt-0.5">{profile?.email}</p>
                </div>

                <div className="py-1">
                  <button
                    type="button"
                    onClick={() => {
                      refreshProfile();
                      setUserMenuOpen(false);
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Refresh Session
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      setPasswordFeedback(null);
                      setPasswordStep('request');
                      setOtpCode('');
                      setNewPassword('');
                      setConfirmNewPassword('');
                      setShowChangePasswordModal(true);
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Change Password
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      signOut();
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs text-rose-600 hover:bg-rose-50 font-medium cursor-pointer"
                  >
                    {t('auth.logout', 'Sign Out')}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Mobile Global Search Drawer (< md) */}
      {mobileSearchOpen && (
        <div className="md:hidden absolute left-0 right-0 top-14 bg-white border-b border-slate-200 p-3 shadow-lg z-40">
          <div className="relative">
            <BespokeSearchIcon className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              autoFocus
              value={globalQuery}
              onChange={(e) => setGlobalQuery(e.target.value)}
              placeholder="Search student, class, or staff..."
              className="w-full h-9 pl-9 pr-8 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#043264]"
            />
            <button
              type="button"
              onClick={() => {
                setGlobalQuery('');
                setMobileSearchOpen(false);
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <BespokeCloseIcon className="w-3.5 h-3.5" />
            </button>
          </div>
          {globalQuery.trim().length > 0 && (
            <div className="mt-2 max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {globalResults.total === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-slate-500">
                  No matches for &ldquo;{globalQuery}&rdquo;.
                </div>
              ) : (
                <>
                  {globalResults.students.map((stu) => (
                    <button
                      key={stu.id}
                      type="button"
                      onClick={() => {
                        setMobileSearchOpen(false);
                        setGlobalQuery('');
                        onQuickOpenStudent?.(stu);
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center justify-between text-xs"
                    >
                      <span className="font-semibold text-slate-900 truncate">{stu.full_name}</span>
                      <span className="text-[10px] font-mono text-slate-500">{stu.student_code}</span>
                    </button>
                  ))}
                  {globalResults.classes.map((cls) => (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => {
                        setMobileSearchOpen(false);
                        setGlobalQuery('');
                        onQuickOpenClass?.(cls.id);
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center justify-between text-xs"
                    >
                      <span className="font-mono font-semibold text-slate-900">{cls.name}</span>
                      <span className="text-[10px] text-[#043264]">Class →</span>
                    </button>
                  ))}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* 2-Step Email OTP Change Password Modal */}
      {showChangePasswordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Change Password (Email OTP)</h3>
                <p className="text-[11px] text-slate-500 mt-0.5 font-mono">{profile?.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowChangePasswordModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <BespokeCloseIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="pt-4 space-y-3.5 text-xs">
              {/* Step Indicator */}
              <div className="flex items-center gap-2 text-[11px] font-semibold">
                <span
                  className={`px-2 py-0.5 rounded-md ${passwordStep === 'request'
                    ? 'bg-[#043264] text-white'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}
                >
                  1. Email Verification
                </span>
                <span className="text-slate-300">→</span>
                <span
                  className={`px-2 py-0.5 rounded-md ${passwordStep === 'verify'
                    ? 'bg-[#043264] text-white'
                    : 'bg-slate-100 text-slate-500'
                    }`}
                >
                  2. Enter OTP &amp; New Password
                </span>
              </div>

              {passwordFeedback && (
                <div
                  className={`p-2.5 rounded-lg border text-xs font-medium ${passwordFeedback.type === 'success'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}
                >
                  {passwordFeedback.text}
                </div>
              )}

              {passwordStep === 'request' ? (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 leading-relaxed">
                    For account security, we will send a <strong>6-digit verification code (OTP)</strong> to{' '}
                    <span className="font-mono font-semibold text-slate-900">{profile?.email}</span>. The code is valid
                    for 10 minutes.
                  </div>

                  <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setShowChangePasswordModal(false)}
                      className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={sendingOtp}
                      onClick={handleRequestPasswordOtp}
                      className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#043264] hover:bg-[#012147] disabled:opacity-50 cursor-pointer"
                    >
                      {sendingOtp ? 'Sending OTP...' : 'Send Verification OTP'}
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleChangePasswordSubmit} className="space-y-3.5">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-semibold text-slate-700">6-Digit OTP Code</label>
                      <button
                        type="button"
                        disabled={sendingOtp || resendCooldown > 0}
                        onClick={handleRequestPasswordOtp}
                        className="text-[11px] font-semibold text-[#043264] hover:underline disabled:text-slate-400 disabled:no-underline cursor-pointer"
                      >
                        {sendingOtp
                          ? 'Sending...'
                          : resendCooldown > 0
                            ? `Resend in ${resendCooldown}s`
                            : 'Resend OTP'}
                      </button>
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter 6-digit code"
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 font-mono text-sm tracking-[0.35em] text-center font-bold text-slate-900 focus:outline-none focus:border-[#043264]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">New Password</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[#043264]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Confirm New Password</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[#043264]"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setShowChangePasswordModal(false)}
                      className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={changingPassword || otpCode.length !== 6}
                      className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#043264] hover:bg-[#012147] disabled:opacity-50 cursor-pointer"
                    >
                      {changingPassword ? 'Verifying...' : 'Verify OTP & Update Password'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
