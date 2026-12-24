// ==============================================================================
// KAPLA Staff Dashboard — Structured Enterprise Sidebar Navigation
// Grouped into Academic & Care, Operations, and Administration — Zero Icon Clutter
// ==============================================================================

import React, { useMemo } from 'react';
import { DashboardNavSection } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { BespokeCloseIcon } from '../common/CustomIcons';

interface SidebarProps {
  activeSection: DashboardNavSection;
  onSelectSection: (section: DashboardNavSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  pendingCount?: number;
}

interface NavItem {
  id: DashboardNavSection;
  label: string;
  group: 'academic' | 'operations' | 'admin';
  badge?: number;
  adminOrCmOnly?: boolean;
  sysAdminOnly?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelectSection,
  mobileOpen,
  onCloseMobile,
  pendingCount = 0,
}) => {
  const { profile, activeRole, currentBranch, signOut } = useAuth();
  const { t, tDb } = useLanguage();
  const isSysAdmin = profile?.system_role === 'system_admin';
  const isCM = activeRole === 'CM';
  const isHT = activeRole === 'Head Teacher' || (activeRole as string) === 'HT';
  const isSOO = (activeRole as string) === 'SOO';
  const canManageStaffAndClasses = isSysAdmin || isCM || isHT || isSOO;

  const navItems: NavItem[] = useMemo(
    () => [
      { id: 'overview', label: t('nav.overview', 'Academic Overview'), group: 'academic' },
      { id: 'students', label: t('nav.students', 'Student Records'), group: 'academic' },
      { id: 'assessments', label: t('nav.assessments', 'Skill Assessments'), group: 'academic' },
      { id: 'interventions', label: t('nav.interventions', 'Academic Interventions'), group: 'academic' },
      { id: 'supplementary', label: t('nav.supplementary', 'Supplementary Sessions'), group: 'academic' },

      { id: 'care_tasks', label: t('nav.care_tasks', 'HRT Care Tasks'), group: 'operations' },
      { id: 'feedback', label: t('nav.feedback', 'Parent Feedback'), group: 'operations' },
      { id: 'renewal', label: t('nav.renewal', 'Renewals & Tuition'), group: 'operations' },
      {
        id: 'automated_emails',
        label: t('nav.automated_emails', 'Automated Emails'),
        group: 'operations',
        sysAdminOnly: true,
      },

      { id: 'branches_classes', label: t('nav.branches_classes', 'Staff & Classes'), group: 'admin', adminOrCmOnly: false },
      {
        id: 'staff_roles',
        label: t('nav.staff_roles', 'Staff & Permissions'),
        group: 'admin',
        badge: pendingCount,
        adminOrCmOnly: true,
      },
      { id: 'logs', label: t('nav.logs', 'Activity Logs'), group: 'admin' },
    ],
    [t, pendingCount]
  );

  const visibleNavItems = useMemo(
    () =>
      navItems.filter(
        (item) =>
          (!item.sysAdminOnly || isSysAdmin) &&
          (!item.adminOrCmOnly || canManageStaffAndClasses)
      ),
    [navItems, isSysAdmin, canManageStaffAndClasses]
  );

  const groups: { key: NavItem['group']; title: string }[] = [
    { key: 'academic', title: 'Academic & Cohorts' },
    { key: 'operations', title: 'Parent Care & Retention' },
    { key: 'admin', title: 'Administration' },
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#012147] text-slate-200 w-60 xl:w-64 shrink-0 select-none border-r border-white/10">
      {/* Brand Header */}
      <div className="h-16 shrink-0 px-5 flex items-center justify-between border-b border-white/10">
        <button
          type="button"
          onClick={() => {
            onSelectSection('overview');
            onCloseMobile();
          }}
          title="Back to Home"
          className="flex items-center gap-3 min-w-0 text-left cursor-pointer hover:opacity-90 transition-opacity focus:outline-none"
        >
          <img
            src="/assets/kapla-logo-color.png"
            alt="KAPLA"
            className="h-6 w-auto object-contain shrink-0"
          />
          <div className="h-5 w-px bg-white/15 shrink-0" />
          <div className="min-w-0">
            <span className="font-display text-xs font-bold tracking-wide text-white block uppercase">
              Staff Portal
            </span>
            <span className="text-[11px] text-slate-400 truncate block">
              {currentBranch?.name ? tDb(currentBranch.name) : tDb('KAPLA System')}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10"
          aria-label="Close navigation sidebar"
        >
          <BespokeCloseIcon className="w-4 h-4" />
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-5">
        {groups.map((grp) => {
          const items = visibleNavItems.filter((i) => i.group === grp.key);
          if (items.length === 0) return null;
          return (
            <div key={grp.key} className="space-y-1">
              <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400/90">
                {grp.title}
              </div>
              {items.map((item) => {
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    id={`nav-${item.id}`}
                    type="button"
                    onClick={() => {
                      onSelectSection(item.id);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 text-[13px] rounded-lg transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-white/14 text-white font-semibold'
                        : 'text-slate-300 hover:bg-white/6 hover:text-white font-normal'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 transition-colors ${
                          isActive ? 'bg-sky-400' : 'bg-slate-600'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </div>

                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="px-1.5 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[10px] font-bold">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Footer Profile & Sign Out */}
      <div className="p-3 shrink-0 border-t border-white/10 bg-[#001937]">
        <div className="flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg bg-white/5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-md bg-white/15 text-white font-bold text-xs flex items-center justify-center shrink-0">
              {profile?.full_name?.charAt(0)?.toUpperCase() || 'K'}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate leading-tight">
                {profile?.full_name || 'KAPLA Staff'}
              </p>
              <p className="text-[11px] text-slate-400 truncate mt-0.5">
                {isSysAdmin
                  ? t('auth.adminRole', 'System Administrator')
                  : activeRole || t('auth.staffRole', 'Staff')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => signOut()}
            title={t('auth.logout', 'Sign Out')}
            className="px-2 py-1 text-[11px] font-medium text-slate-300 hover:text-white hover:bg-white/10 rounded-md transition-colors shrink-0 cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 sticky top-0 h-screen self-start z-30">{sidebarContent}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={onCloseMobile} />
          <div className="relative z-10 flex h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};
