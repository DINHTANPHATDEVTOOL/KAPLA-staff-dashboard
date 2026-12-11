// ==============================================================================
// KAPLA Staff Dashboard — AppLayout (Dashboard Container)
// ==============================================================================

import React, { useState, useEffect, Suspense, lazy } from 'react';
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

  const isSysAdmin = profile?.system_role === 'system_admin';
  const isCM = activeRole === 'CM';
  const isHT = activeRole === 'Head Teacher' || (activeRole as string) === 'HT';
  const isSOO = (activeRole as string) === 'SOO';
  const canManageStaffAndClasses = isSysAdmin || isCM || isHT || isSOO;

  // Guard: if non-manager tries to access manager-only sections, redirect to overview
  useEffect(() => {
    if (!canManageStaffAndClasses && activeSection === 'staff_roles') {
      setActiveSection('overview');
    }
  }, [canManageStaffAndClasses, activeSection]);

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
        } else {
          setActiveSection(nextSection);
        }
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [canManageStaffAndClasses]);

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
      const [stuList, clsList, staffList, fbList, intList, taskList] = await Promise.all([
        StudentService.getStudents(branchId, profile?.id, isSysAdmin, canManageStaffAndClasses),
        StudentService.getClasses(branchId),
        StudentService.getStaffList(branchId),
        FeedbackService.getFeedbacks(branchId),
        InterventionService.getInterventions(branchId),
        StudentService.getCareTasks(branchId, profile?.id, isSysAdmin, canManageStaffAndClasses),
      ]);
      setQuickSearchStudents(stuList);
      setQuickSearchClasses(clsList);
      setQuickSearchStaff(staffList);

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
    ];
    return () => unsubs.forEach((u) => u());
  }, [activeSection, currentBranch?.id, profile?.id, isSysAdmin, canManageStaffAndClasses]);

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

        <main key={refreshTick} className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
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

            {activeSection === 'automated_emails' && (
              <AutomatedEmailsView onNavigate={setActiveSection} />
            )}

            {activeSection === 'logs' && (
              <ActivityLogsView />
            )}
          </Suspense>
        </main>
      </div>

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
