// ==============================================================================
// KAPLA Staff Dashboard — AppLayout (Dashboard Container)
// ==============================================================================

import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import { Sidebar } from './Sidebar';
import { TopBar, OperationalAlertSummary } from './TopBar';
import { OverviewView } from './OverviewView';
import { StudentProfileModal } from './StudentProfileModal';
import { DashboardNavSection, Student, ClassRoom, StaffDirectoryItem } from '../../types';
import { useAuth } from '../../context/AuthContext';
import {
  MockStorageService,
  realSupabase,
  subscribeToTableChanges,
  StudentService,
  FeedbackService,
  InterventionService,
  InAppNotificationService,
  InAppNotification,
} from '../../lib/supabase';
import {
  SECTION_TO_PATH,
  SECTION_TO_TITLE,
  getSectionFromPath,
  isAuthPath,
  syncBrowserPath,
} from '../../utils/routes';

const StaffApprovalView = lazy(() =>
  import('./StaffApprovalView').then((m) => ({ default: m.StaffApprovalView }))
);
const BranchesClassesView = lazy(() =>
  import('./BranchesClassesView').then((m) => ({ default: m.BranchesClassesView }))
);
const StudentListView = lazy(() =>
  import('./StudentListView').then((m) => ({ default: m.StudentListView }))
);
const CareTasksView = lazy(() =>
  import('./CareTasksView').then((m) => ({ default: m.CareTasksView }))
);
const AssessmentsView = lazy(() =>
  import('./AssessmentsView').then((m) => ({ default: m.AssessmentsView }))
);
const InterventionsView = lazy(() =>
  import('./InterventionsView').then((m) => ({ default: m.InterventionsView }))
);
const FeedbackView = lazy(() =>
  import('./FeedbackView').then((m) => ({ default: m.FeedbackView }))
);
const SupplementaryView = lazy(() =>
  import('./SupplementaryView').then((m) => ({ default: m.SupplementaryView }))
);
const RenewalView = lazy(() =>
  import('./RenewalView').then((m) => ({ default: m.RenewalView }))
);
const ActivityLogsView = lazy(() =>
  import('./ActivityLogsView').then((m) => ({ default: m.ActivityLogsView }))
);
const AutomatedEmailsView = lazy(() =>
  import('./AutomatedEmailsView').then((m) => ({ default: m.AutomatedEmailsView }))
);

export const AppLayout: React.FC = () => {
  const { currentBranch, refreshProfile, profile, activeRole } = useAuth();
  const [activeSection, setActiveSection] = useState<DashboardNavSection>(() => {
    if (typeof window !== 'undefined') {
      return getSectionFromPath(window.location.pathname) || 'overview';
    }
    return 'overview';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [prefillIntervention, setPrefillIntervention] = useState<{
    studentId: string;
    assessmentId?: string;
    issue?: string;
  } | null>(null);
  const [alertSummary, setAlertSummary] = useState<OperationalAlertSummary>({
    pendingApprovals: 0,
    openFeedbacks: 0,
    activeInterventions: 0,
    pendingCareTasks: 0,
    expiringTuition: 0,
  });
  const [quickSearchStudents, setQuickSearchStudents] = useState<Student[]>([]);
  const [quickSearchClasses, setQuickSearchClasses] = useState<ClassRoom[]>([]);
  const [quickSearchStaff, setQuickSearchStaff] = useState<StaffDirectoryItem[]>([]);
  const [quickProfileStudent, setQuickProfileStudent] = useState<Student | null>(null);
  const [initialStudentClassFilter, setInitialStudentClassFilter] = useState<string | null>(null);
  const [inAppNotifications, setInAppNotifications] = useState<InAppNotification[]>([]);
  const [liveToast, setLiveToast] = useState<InAppNotification | null>(null);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const notifBootstrappedRef = useRef(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isSysAdmin = profile?.system_role === 'system_admin';
  const isCM = activeRole === 'CM';
  const isHT = activeRole === 'Head Teacher' || (activeRole as string) === 'HT';
  const isSOO = (activeRole as string) === 'SOO';
  const canManageStaffAndClasses = isSysAdmin || isCM || isHT || isSOO;

  // Guard: restrict manager-only and System Admin-only sections
  useEffect(() => {
    if (!canManageStaffAndClasses && activeSection === 'staff_roles') {
      setActiveSection('overview');
    } else if (!isSysAdmin && (activeSection === 'automated_emails' || activeSection === 'logs')) {
      setActiveSection('overview');
    }
  }, [canManageStaffAndClasses, isSysAdmin, activeSection]);

  // Sync browser URL & document.title whenever Dashboard section changes
  useEffect(() => {
    const targetPath = SECTION_TO_PATH[activeSection] || '/overview';
    // Replace history entry when transitioning from /login or / so Back doesn't bounce to login
    const shouldReplace = isAuthPath(window.location.pathname);
    syncBrowserPath(targetPath, {
      replace: shouldReplace,
      title: SECTION_TO_TITLE[activeSection],
    });
  }, [activeSection]);

  // Support browser Back / Forward buttons across Dashboard sections
  useEffect(() => {
    const onPopState = () => {
      const nextSection = getSectionFromPath(window.location.pathname);
      if (nextSection) {
        if (!canManageStaffAndClasses && nextSection === 'staff_roles') {
          setActiveSection('overview');
        } else if (!isSysAdmin && (nextSection === 'automated_emails' || nextSection === 'logs')) {
          setActiveSection('overview');
        } else {
          setActiveSection(nextSection);
        }
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [canManageStaffAndClasses, isSysAdmin]);

  // Load live operational counts for Sidebar badge & TopBar Alerts Bell
  const checkOperationalCounts = async () => {
    try {
      let pendingApprovals = 0;
      if (realSupabase) {
        const { count } = await realSupabase
          .from('profiles')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'pending');
        pendingApprovals = count || 0;
      } else {
        const profiles = MockStorageService.getProfiles();
        pendingApprovals = profiles.filter((p) => p.status === 'pending').length;
      }
      setPendingCount(pendingApprovals);

      const branchId = currentBranch?.id;
      const [stuList, clsList, staffList, fbList, intList, taskList, notifList] = await Promise.all([
        StudentService.getStudents(branchId, profile?.id, isSysAdmin, canManageStaffAndClasses),
        StudentService.getClasses(branchId),
        StudentService.getStaffList(branchId),
        FeedbackService.getFeedbacks(branchId),
        InterventionService.getInterventions(branchId),
        StudentService.getCareTasks(branchId, profile?.id, isSysAdmin, canManageStaffAndClasses),
        InAppNotificationService.getNotifications({
          branchId,
          userEmail: profile?.email,
          isManager: canManageStaffAndClasses,
        }),
      ]);
      setQuickSearchStudents(stuList);
      setQuickSearchClasses(clsList);
      setQuickSearchStaff(staffList);
      setInAppNotifications(notifList);

      // Detect newly arrived unread notifications after initial load -> show Live Web Toast + Desktop Notification
      if (!notifBootstrappedRef.current) {
        notifBootstrappedRef.current = true;
        notifList.forEach((n) => seenNotifIdsRef.current.add(n.id));
      } else {
        const brandNew = notifList.find((n) => !n.read && !seenNotifIdsRef.current.has(n.id));
        notifList.forEach((n) => seenNotifIdsRef.current.add(n.id));
        if (brandNew) {
          setLiveToast(brandNew);
          if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
          toastTimerRef.current = setTimeout(() => setLiveToast(null), 6500);
          if (
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            try {
              new Notification(brandNew.title, {
                body: brandNew.message.slice(0, 140),
                icon: '/favicon.png',
              });
            } catch {
              // ignore browser notification errors
            }
          }
        }
      }

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const expiringTuition = stuList.filter((s) => {
        if (!s.tuition_expiry_date || s.tuition_expiry_date.startsWith('1970-01-01')) return false;
        const exp = new Date(s.tuition_expiry_date);
        exp.setHours(0, 0, 0, 0);
        return Math.ceil((exp.getTime() - today.getTime()) / 86400000) <= 30;
      }).length;

      setAlertSummary({
        pendingApprovals,
        openFeedbacks: fbList.filter((f) => f.status === 'open' || f.status === 'in_progress').length,
        activeInterventions: intList.filter((i) => i.status !== 'verified').length,
        pendingCareTasks: taskList.filter((t) => t.status === 'pending' || t.status === 'in_progress').length,
        expiringTuition,
      });
    } catch {
      // ignore transient errors
    }
  };

  useEffect(() => {
    checkOperationalCounts();
    const unsubs = [
      subscribeToTableChanges('profiles', checkOperationalCounts),
      subscribeToTableChanges('students', checkOperationalCounts),
      subscribeToTableChanges('parent_feedbacks', checkOperationalCounts),
      subscribeToTableChanges('interventions', checkOperationalCounts),
      subscribeToTableChanges('student_tasks', checkOperationalCounts),
      subscribeToTableChanges('renewal_tracking', checkOperationalCounts),
      subscribeToTableChanges('supplementary_sessions', checkOperationalCounts),
    ];
    return () => unsubs.forEach((u) => u());
  }, [activeSection, currentBranch?.id, profile?.id, isSysAdmin, canManageStaffAndClasses]);

  const handleDismissNotification = async (notificationId: string) => {
    setInAppNotifications((prev) => prev.filter((n) => n.id !== notificationId));
    await InAppNotificationService.dismissNotification(notificationId);
  };

  const handleMarkAllNotificationsRead = async () => {
    const currentIds = inAppNotifications.map((n) => n.id);
    setInAppNotifications([]);
    setLiveToast(null);
    await InAppNotificationService.markAllAsRead(currentIds);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshProfile();
      await checkOperationalCounts();
      setRefreshTick((prev) => prev + 1);
    } finally {
      setTimeout(() => setRefreshing(false), 350);
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50 selection:bg-blue-100 selection:text-blue-900">
      {/* Sidebar */}
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        pendingCount={pendingCount}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          activeSection={activeSection}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onRefreshData={handleRefresh}
          refreshing={refreshing}
          onNavigate={setActiveSection}
          alertSummary={alertSummary}
          inAppNotifications={inAppNotifications}
          onDismissNotification={handleDismissNotification}
          onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
          canViewStaffApprovals={canManageStaffAndClasses}
          searchStudents={quickSearchStudents}
          searchClasses={quickSearchClasses}
          searchStaff={quickSearchStaff}
          onQuickOpenStudent={(stu) => setQuickProfileStudent(stu)}
          onQuickOpenClass={(clsId) => {
            setInitialStudentClassFilter(clsId);
            setActiveSection('students');
          }}
        />

        <main key={refreshTick} className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          <Suspense
            fallback={
              <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-xs text-slate-500">
                Loading module...
              </div>
            }
          >
            {activeSection === 'overview' && (
              <OverviewView onNavigate={setActiveSection} />
            )}

            {activeSection === 'staff_roles' && (
              <StaffApprovalView />
            )}

            {activeSection === 'branches_classes' && (
              <BranchesClassesView />
            )}

            {activeSection === 'students' && (
              <StudentListView
                onNavigate={setActiveSection}
                initialClassFilter={initialStudentClassFilter}
                onClearInitialClassFilter={() => setInitialStudentClassFilter(null)}
              />
            )}

            {activeSection === 'care_tasks' && (
              <CareTasksView />
            )}

            {activeSection === 'assessments' && (
              <AssessmentsView
                onNavigateToIntervention={(studentId, assessmentId, issue) => {
                  setPrefillIntervention({ studentId, assessmentId, issue });
                  setActiveSection('interventions');
                }}
              />
            )}

            {activeSection === 'interventions' && (
              <InterventionsView
                onNavigate={setActiveSection}
                prefillIntervention={prefillIntervention}
                onClearPrefill={() => setPrefillIntervention(null)}
              />
            )}

            {activeSection === 'feedback' && (
              <FeedbackView onNavigate={setActiveSection} />
            )}

            {activeSection === 'supplementary' && (
              <SupplementaryView />
            )}

            {activeSection === 'renewal' && (
              <RenewalView />
            )}

            {activeSection === 'automated_emails' && isSysAdmin && (
              <AutomatedEmailsView onNavigate={setActiveSection} />
            )}

            {activeSection === 'logs' && isSysAdmin && (
              <ActivityLogsView />
            )}
          </Suspense>
        </main>
      </div>

      {/* Real-Time In-App Notification Toast */}
      {liveToast && (
        <div className="fixed bottom-5 right-5 z-50 w-80 sm:w-96 bg-white border border-slate-200 rounded-2xl shadow-2xl p-4 flex items-start gap-3 animate-in fade-in slide-in-from-bottom-4 duration-200">
          <div className="w-2.5 h-2.5 rounded-full bg-[#026fd7] mt-1.5 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#026fd7]">
              New Portal Notification
            </p>
            <p className="text-xs font-bold text-slate-900 mt-0.5 line-clamp-1">{liveToast.title}</p>
            <p className="text-xs text-slate-600 mt-1 line-clamp-2 leading-relaxed">{liveToast.message}</p>
            <div className="flex items-center gap-2 mt-2.5">
              <button
                type="button"
                onClick={() => {
                  const target =
                    (liveToast.targetSection === 'automated_emails' || liveToast.targetSection === 'logs') && !isSysAdmin
                      ? 'overview'
                      : liveToast.targetSection;
                  handleDismissNotification(liveToast.id);
                  setActiveSection(target);
                  setLiveToast(null);
                }}
                className="px-2.5 py-1 rounded-lg bg-[#043264] hover:bg-[#012147] text-white text-[11px] font-semibold cursor-pointer transition-colors"
              >
                Open Now
              </button>
              <button
                type="button"
                onClick={() => {
                  handleDismissNotification(liveToast.id);
                  setLiveToast(null);
                }}
                className="px-2.5 py-1 rounded-lg text-slate-500 hover:bg-slate-100 text-[11px] font-medium cursor-pointer transition-colors"
              >
                Mark Read &amp; Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Quick Search Student Profile Modal */}
      <StudentProfileModal
        student={quickProfileStudent}
        isOpen={Boolean(quickProfileStudent)}
        onClose={() => setQuickProfileStudent(null)}
        onOpenAddAssessment={() => setActiveSection('assessments')}
        onOpenAddFeedback={() => setActiveSection('feedback')}
        onOpenIntervention={(stu) => {
          setPrefillIntervention({
            studentId: stu.id,
            issue: `Follow-up intervention for ${stu.full_name}`,
          });
          setActiveSection('interventions');
        }}
      />
    </div>
  );
};
