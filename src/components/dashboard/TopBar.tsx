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
  const [globalQuery, setGlobalQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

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
        {/* Visible Global Quick Search Box (No shortcut required) */}
        <div className="relative hidden lg:block w-64 xl:w-72">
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
                        className={`w-full text-left px-3.5 py-2 text-xs flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer ${
                          isSelected ? 'font-semibold text-[#043264] bg-slate-50' : 'text-slate-700'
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

        {/* Live Operational Alerts Bell */}
        {onNavigate && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setAlertsOpen(!alertsOpen)}
              title="Operational Alerts"
              className="relative h-8 w-8 flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <BespokeBellIcon className="w-4 h-4" />
              {totalAlertsCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#043264] text-white text-[10px] font-bold flex items-center justify-center">
                  {totalAlertsCount > 99 ? '99+' : totalAlertsCount}
                </span>
              )}
            </button>

            {alertsOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setAlertsOpen(false)} />
                <div className="absolute right-0 mt-1.5 w-72 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-40">
                  <div className="px-3.5 py-2 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">Operational Worklist</span>
                    <span className="text-[11px] text-slate-500">{totalAlertsCount} active</span>
                  </div>
                  {alertItems.length === 0 ? (
                    <div className="px-4 py-5 text-center text-xs text-slate-500">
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
                          className="w-full text-left px-3.5 py-2 text-xs hover:bg-slate-50 flex items-center justify-between transition-colors cursor-pointer"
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
                  )}
                </div>
              </>
            )}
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
    </header>
  );
};
