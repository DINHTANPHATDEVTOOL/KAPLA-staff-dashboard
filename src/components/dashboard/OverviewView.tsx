// ==============================================================================
// KAPLA Staff Portal — Clean Executive Academic & Operations Overview
// Unified Oxford Navy (#043264) & Slate Neutral Design — Live Cloud DB Sync
// ==============================================================================

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  DashboardNavSection,
  Student,
  ClassRoom,
  InterventionTicket,
  ParentFeedback,
  StudentAssessment,
  StudentTask,
  RenewalRecord,
} from '../../types';
import {
  StudentService,
  InterventionService,
  FeedbackService,
  AssessmentService,
  RenewalService,
  subscribeToTableChanges,
} from '../../lib/supabase';
import { BespokeArrowRight } from '../common/CustomIcons';

interface OverviewViewProps {
  onNavigate: (section: DashboardNavSection) => void;
}

interface LiveFeedItem {
  id: string;
  timestamp: number;
  timeLabel: string;
  studentName: string;
  classLabel: string;
  summary: string;
  badgeText: string;
  badgeStyle: string;
  dotStyle: string;
  targetSection: DashboardNavSection;
}

function formatRelativeTime(isoDate?: string): { ts: number; label: string } {
  if (!isoDate) return { ts: 0, label: 'Recent' };
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return { ts: 0, label: isoDate };
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return { ts, label: 'Just now' };
  if (diffMin < 60) return { ts, label: `${diffMin}m ago` };
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return { ts, label: `${diffHours}h ago` };
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays <= 7) return { ts, label: `${diffDays}d ago` };
  return { ts, label: isoDate.slice(0, 10) };
}

export const OverviewView: React.FC<OverviewViewProps> = ({ onNavigate }) => {
  const { currentBranch, profile, activeRole } = useAuth();
  const { t, tDb } = useLanguage();

  const isSysAdmin = profile?.system_role === 'system_admin';
  const isCM = activeRole === 'CM';
  const isHT = activeRole === 'Head Teacher' || (activeRole as string) === 'HT';
  const isSOO = (activeRole as string) === 'SOO';
  const hasFullBranchScope = isSysAdmin || isCM || isHT || isSOO;

  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [interventions, setInterventions] = useState<InterventionTicket[]>([]);
  const [feedbacks, setFeedbacks] = useState<ParentFeedback[]>([]);
  const [assessments, setAssessments] = useState<StudentAssessment[]>([]);
  const [careTasks, setCareTasks] = useState<StudentTask[]>([]);
  const [renewals, setRenewals] = useState<RenewalRecord[]>([]);

  const currentMonthKey = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }, []);

  const loadLiveOverview = useCallback(async () => {
    try {
      const branchId = currentBranch?.id;
      const [stuData, clsData, intervData, fbData, assessData, taskData, renData] = await Promise.all([
        StudentService.getStudents(branchId, profile?.id, isSysAdmin, hasFullBranchScope),
        StudentService.getClasses(branchId),
        InterventionService.getInterventions(branchId),
        FeedbackService.getFeedbacks(branchId),
        AssessmentService.getAssessments(branchId),
        StudentService.getCareTasks(branchId, profile?.id, isSysAdmin, hasFullBranchScope),
        RenewalService.getRecords(branchId),
      ]);
      setStudents(stuData);
      setClasses(clsData);
      setInterventions(intervData);
      setFeedbacks(fbData);
      setAssessments(assessData);
      setCareTasks(taskData);
      setRenewals(renData);
    } catch (err) {
      console.error('Error loading live overview:', err);
    } finally {
      setLoading(false);
    }
  }, [currentBranch?.id, profile?.id, isSysAdmin, hasFullBranchScope]);

  useEffect(() => {
    loadLiveOverview();
    const unsubs = [
      subscribeToTableChanges('students', loadLiveOverview),
      subscribeToTableChanges('classes', loadLiveOverview),
      subscribeToTableChanges('interventions', loadLiveOverview),
      subscribeToTableChanges('parent_feedbacks', loadLiveOverview),
      subscribeToTableChanges('student_assessments', loadLiveOverview),
      subscribeToTableChanges('student_tasks', loadLiveOverview),
      subscribeToTableChanges('renewal_tracking', loadLiveOverview),
    ];
    return () => unsubs.forEach((u) => u());
  }, [loadLiveOverview]);

  const metrics = useMemo(() => {
    const openInterventions = interventions.filter((i) => i.status === 'open' || i.status === 'in_progress');
    const awaitingVerifyInterventions = interventions.filter((i) => i.status === 'resolved');
    const openFeedbacks = feedbacks.filter((f) => f.status === 'open' || f.status === 'in_progress');
    const resolvedFeedbacks = feedbacks.filter((f) => f.status === 'resolved');
    const pendingCareTasks = careTasks.filter((tk) => tk.status === 'pending' || tk.status === 'in_progress');

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const expiringStudentIds = new Set<string>();
    let unsetTuitionCount = 0;

    students.forEach((s) => {
      if (!s.tuition_expiry_date || s.tuition_expiry_date.startsWith('1970-01-01')) {
        unsetTuitionCount++;
        return;
      }
      const exp = new Date(s.tuition_expiry_date);
      exp.setHours(0, 0, 0, 0);
      const diffDays = Math.ceil((exp.getTime() - today.getTime()) / 86400000);
      if (diffDays <= 30) {
        expiringStudentIds.add(s.id);
      }
    });
    renewals.forEach((r) => {
      if (r.status !== 'renewed' && (r.risk_level === 'high' || r.days_remaining <= 30)) {
        expiringStudentIds.add(r.student_id);
      }
    });

    const evaluatedThisMonthIds = new Set<string>();
    assessments.forEach((a) => {
      if (a.assessment_date?.startsWith(currentMonthKey)) {
        evaluatedThisMonthIds.add(a.student_id);
      }
    });

    const evaluatedInScope = students.filter((s) => evaluatedThisMonthIds.has(s.id)).length;
    const pendingEvalInScope = Math.max(0, students.length - evaluatedInScope);
    const evalRate = students.length > 0 ? Math.round((evaluatedInScope / students.length) * 100) : 0;

    // Unified Academic Risk count (matches Student Records & Assessments):
    // union of students whose latest assessment has_academic_risk === true OR have open/in_progress intervention tickets
    const latestAssessByStudent = new Map<string, StudentAssessment>();
    assessments.forEach((a) => {
      const prev = latestAssessByStudent.get(a.student_id);
      if (!prev || (a.assessment_date || '') >= (prev.assessment_date || '')) {
        latestAssessByStudent.set(a.student_id, a);
      }
    });
    const academicRiskStudentIds = new Set<string>();
    latestAssessByStudent.forEach((a, stuId) => {
      if (a.has_academic_risk) academicRiskStudentIds.add(stuId);
    });
    openInterventions.forEach((i) => {
      if (i.student_id) academicRiskStudentIds.add(i.student_id);
    });

    return {
      totalStudents: students.length,
      activeCohorts: classes.length,
      openInterventionsCount: openInterventions.length,
      academicRiskCount: academicRiskStudentIds.size,
      awaitingVerifyCount: awaitingVerifyInterventions.length,
      openFeedbacksCount: openFeedbacks.length,
      resolvedFeedbacksCount: resolvedFeedbacks.length,
      pendingCareTasksCount: pendingCareTasks.length,
      expiringTuitionCount: expiringStudentIds.size,
      unsetTuitionCount,
      evaluatedInScope,
      pendingEvalInScope,
      evalRate,
    };
  }, [students, classes, interventions, feedbacks, careTasks, renewals, assessments, currentMonthKey]);

  const liveFeed = useMemo<LiveFeedItem[]>(() => {
    const studentById = new Map<string, Student>();
    students.forEach((s) => studentById.set(s.id, s));
    const items: LiveFeedItem[] = [];

    assessments.slice(0, 8).forEach((a) => {
      const stu = a.student || studentById.get(a.student_id);
      const rel = formatRelativeTime(a.created_at || a.assessment_date);
      items.push({
        id: `assess-${a.id}`,
        timestamp: rel.ts,
        timeLabel: rel.label,
        studentName: stu?.full_name || 'Student',
        classLabel: a.class?.name || stu?.current_class?.name || 'Cohort',
        summary: `${a.period} recorded by ${a.assessed_by_name || 'Educator'} — L:${a.listening_score} S:${a.speaking_score} R:${a.reading_score} W:${a.writing_score}`,
        badgeText: a.has_academic_risk ? 'Below Level' : 'Evaluated',
        badgeStyle: a.has_academic_risk
          ? 'bg-rose-50 text-rose-700 border-rose-200'
          : 'bg-emerald-50 text-emerald-700 border-emerald-200',
        dotStyle: a.has_academic_risk ? 'bg-rose-500' : 'bg-emerald-500',
        targetSection: 'assessments',
      });
    });

    interventions.slice(0, 8).forEach((i) => {
      const stu = i.student || studentById.get(i.student_id);
      const rel = formatRelativeTime(i.updated_at || i.created_at);
      items.push({
        id: `interv-${i.id}`,
        timestamp: rel.ts,
        timeLabel: rel.label,
        studentName: stu?.full_name || 'Student',
        classLabel: i.class?.name || stu?.current_class?.name || 'Cohort',
        summary: `Intervention (${(i.status || 'open').replace(/_/g, ' ')}): ${i.issue_description} • Owner: ${i.assigned_staff_name || 'Unassigned'}`,
        badgeText: i.status === 'verified' ? 'Verified' : 'Intervention',
        badgeStyle:
          i.status === 'verified'
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
            : 'bg-amber-50 text-amber-800 border-amber-200',
        dotStyle: i.status === 'verified' ? 'bg-emerald-500' : 'bg-amber-500',
        targetSection: 'interventions',
      });
    });

    feedbacks.slice(0, 8).forEach((f) => {
      const stu = f.student || studentById.get(f.student_id);
      const rel = formatRelativeTime(f.updated_at || f.created_at);
      items.push({
        id: `fb-${f.id}`,
        timestamp: rel.ts,
        timeLabel: rel.label,
        studentName: stu?.full_name || 'Student',
        classLabel: stu?.current_class?.name || 'Parent Care',
        summary: `Parent ${(f.feedback_type || 'inquiry').replace(/_/g, ' ')} (${f.channel || 'other'}): ${f.content} • Owner: ${f.assigned_staff_name || 'Unassigned'}`,
        badgeText: f.status === 'resolved' ? 'Resolved' : 'Open Feedback',
        badgeStyle:
          f.status === 'resolved'
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
            : 'bg-slate-100 text-slate-700 border-slate-200',
        dotStyle: f.status === 'resolved' ? 'bg-emerald-500' : 'bg-[#043264]',
        targetSection: 'feedback',
      });
    });

    careTasks.slice(0, 6).forEach((tk) => {
      const stu = tk.student || studentById.get(tk.student_id);
      const rel = formatRelativeTime(tk.updated_at || tk.created_at || tk.due_date);
      items.push({
        id: `task-${tk.id}`,
        timestamp: rel.ts,
        timeLabel: rel.label,
        studentName: stu?.full_name || 'Student',
        classLabel: stu?.current_class?.name || 'Worklist',
        summary: `Care Task "${tk.title}" — Due ${tk.due_date} (${tk.status})`,
        badgeText: tk.status === 'completed' ? 'Completed' : 'Care Task',
        badgeStyle:
          tk.status === 'completed'
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
            : 'bg-slate-100 text-slate-700 border-slate-200',
        dotStyle: tk.status === 'completed' ? 'bg-emerald-500' : 'bg-[#043264]',
        targetSection: 'care_tasks',
      });
    });

    renewals
      .filter((r) => r.status === 'renewed' || r.contact_count > 0)
      .slice(0, 5)
      .forEach((r) => {
        const stu = r.student || studentById.get(r.student_id);
        const rel = formatRelativeTime(r.updated_at || r.last_contact_date);
        items.push({
          id: `ren-${r.id}`,
          timestamp: rel.ts,
          timeLabel: rel.label,
          studentName: stu?.full_name || 'Student',
          classLabel: stu?.current_class?.name || 'Tuition',
          summary:
            r.status === 'renewed'
              ? `Tuition renewed${r.new_expiry_date ? ` through ${r.new_expiry_date}` : ''}`
              : `Renewal outreach logged (${r.contact_count} contact${r.contact_count > 1 ? 's' : ''}) — Status: ${r.status}`,
          badgeText: r.status === 'renewed' ? 'Renewed' : 'Outreach',
          badgeStyle:
            r.status === 'renewed'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-amber-50 text-amber-800 border-amber-200',
          dotStyle: r.status === 'renewed' ? 'bg-emerald-500' : 'bg-amber-500',
          targetSection: 'renewal',
        });
      });

    if (items.length === 0 && students.length > 0) {
      [...students]
        .sort(
          (a, b) =>
            new Date(b.updated_at || b.created_at || 0).getTime() -
            new Date(a.updated_at || a.created_at || 0).getTime()
        )
        .slice(0, 6)
        .forEach((s) => {
          const rel = formatRelativeTime(s.updated_at || s.created_at);
          items.push({
            id: `stu-${s.id}`,
            timestamp: rel.ts,
            timeLabel: rel.label,
            studentName: s.full_name,
            classLabel: s.current_class?.name || 'Unassigned',
            summary: `Enrolled student (${s.student_code}) • HRT: ${s.assigned_hrt?.full_name || s.current_class?.default_hrt_name || 'Unassigned'} • Teacher: ${s.assigned_teacher_name || s.current_class?.main_teacher_name || 'Unassigned'}`,
            badgeText: 'Active Roster',
            badgeStyle: 'bg-slate-100 text-slate-700 border-slate-200',
            dotStyle: 'bg-[#043264]',
            targetSection: 'students',
          });
        });
    }

    return items.sort((a, b) => b.timestamp - a.timestamp).slice(0, 8);
  }, [students, assessments, interventions, feedbacks, careTasks, renewals]);

  // Personalized "My Action Items" for the logged-in staff member
  const myActionItems = useMemo(() => {
    const myId = profile?.id;
    const myNameLower = (profile?.full_name || '').trim().toLowerCase();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Determine classes & students belonging directly to this user
    const myClassIds = new Set(
      classes
        .filter(
          (c) =>
            (myId && (c.default_hrt_id === myId || c.main_teacher_id === myId || c.ta_id === myId)) ||
            (myNameLower &&
              (c.default_hrt_name?.toLowerCase() === myNameLower ||
                c.main_teacher_name?.toLowerCase() === myNameLower ||
                c.ta_name?.toLowerCase() === myNameLower))
        )
        .map((c) => c.id)
    );

    const myStudents = students.filter(
      (s) =>
        (myId && s.assigned_hrt_id === myId) ||
        (myNameLower && s.assigned_teacher_name?.toLowerCase() === myNameLower) ||
        (s.current_class_id && myClassIds.has(s.current_class_id))
    );
    const scopeStudents = myStudents.length > 0 ? myStudents : students;
    const isPersonalScope = myStudents.length > 0;

    const evaluatedIds = new Set(
      assessments.filter((a) => a.assessment_date?.startsWith(currentMonthKey)).map((a) => a.student_id)
    );
    const myPendingEval = scopeStudents.filter((s) => !evaluatedIds.has(s.id)).length;

    const myOpenFeedbacks = feedbacks.filter((f) => {
      if (f.status !== 'open' && f.status !== 'in_progress') return false;
      if (!isPersonalScope && hasFullBranchScope) return true;
      return (
        (myId && (f.assigned_staff_id === myId || f.owner_id === myId)) ||
        (myNameLower &&
          (f.assigned_staff_name?.toLowerCase() === myNameLower ||
            f.owner_name?.toLowerCase() === myNameLower))
      );
    });

    const myOpenInterventions = interventions.filter((i) => {
      if (i.status === 'verified') return false;
      if (!isPersonalScope && hasFullBranchScope) return true;
      return (
        (myId && i.assigned_staff_id === myId) ||
        (myNameLower && i.assigned_staff_name?.toLowerCase() === myNameLower)
      );
    });

    const myExpiringTuition = scopeStudents.filter((s) => {
      if (!s.tuition_expiry_date || s.tuition_expiry_date.startsWith('1970-01-01')) return false;
      const exp = new Date(s.tuition_expiry_date);
      exp.setHours(0, 0, 0, 0);
      return Math.ceil((exp.getTime() - today.getTime()) / 86400000) <= 30;
    }).length;

    const dueSoonFeedbacks = myOpenFeedbacks.filter((f) => {
      if (!f.due_date) return false;
      const diff = Math.ceil((new Date(f.due_date).getTime() - today.getTime()) / 86400000);
      return diff <= 3;
    }).length;

    return {
      isPersonalScope,
      scopeCount: scopeStudents.length,
      myPendingEval,
      myOpenFeedbackCount: myOpenFeedbacks.length,
      dueSoonFeedbacks,
      myOpenInterventionCount: myOpenInterventions.length,
      myExpiringTuition,
    };
  }, [profile, classes, students, assessments, feedbacks, interventions, currentMonthKey, hasFullBranchScope]);

  // Multi-Sheet Monthly Executive Excel Export (lazy-loads xlsx on click)
  const handleExportExecutiveReport = async () => {
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    const evaluatedIds = new Set(
      assessments.filter((a) => a.assessment_date?.startsWith(currentMonthKey)).map((a) => a.student_id)
    );

    // Sheet 1: Executive Summary
    const summaryRows = [
      { Metric: 'Campus', Value: currentBranch?.name || 'All Campuses' },
      { Metric: 'Report Month', Value: currentMonthKey },
      { Metric: 'Generated Date', Value: new Date().toISOString().slice(0, 10) },
      { Metric: 'Total Active Students', Value: metrics.totalStudents },
      { Metric: 'Active Classroom Cohorts', Value: metrics.activeCohorts },
      { Metric: `Evaluated Students (${currentMonthKey})`, Value: metrics.evaluatedInScope },
      { Metric: `Evaluation Completion Rate (%)`, Value: `${metrics.evalRate}%` },
      { Metric: 'Active Academic Interventions', Value: metrics.openInterventionsCount },
      { Metric: 'Open Parent Feedback Cases', Value: metrics.openFeedbacksCount },
      { Metric: 'Expiring Tuition (≤30 days)', Value: metrics.expiringTuitionCount },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), '1_Campus_Summary');

    // Sheet 2: Class & Staff Evaluation Progress
    const classRows = classes.map((cls) => {
      const clsStudents = students.filter((s) => s.current_class_id === cls.id);
      const clsEvaluated = clsStudents.filter((s) => evaluatedIds.has(s.id)).length;
      const rate = clsStudents.length > 0 ? Math.round((clsEvaluated / clsStudents.length) * 100) : 0;
      return {
        'Class Code': cls.name,
        Level: cls.level || '',
        'Main Teacher': cls.main_teacher_name || 'Unassigned',
        'Default HRT': cls.default_hrt_name || 'Unassigned',
        'Total Students': clsStudents.length,
        [`Evaluated (${currentMonthKey})`]: clsEvaluated,
        Pending: clsStudents.length - clsEvaluated,
        'Completion %': `${rate}%`,
      };
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(classRows), '2_Class_Eval_Progress');

    // Sheet 3: Academic Risk & Interventions
    const riskRows = interventions.map((i) => ({
      'Student Name': i.student?.full_name || '',
      'Student ID': i.student?.student_code || '',
      Class: i.class?.name || '',
      Issue: i.issue_description || '',
      'Assigned Staff': i.assigned_staff_name || 'Unassigned',
      Status: i.status,
      'Due Date': i.due_date || '',
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(riskRows.length > 0 ? riskRows : [{ Note: 'No active interventions' }]),
      '3_Academic_Risk'
    );

    // Sheet 4: Tuition & Renewal Risk
    const renewalRows = renewals.map((r) => ({
      'Student Name': r.student?.full_name || '',
      'Student ID': r.student?.student_code || '',
      'Expiry Date': r.current_expiry_date,
      'Days Remaining': r.days_remaining,
      'Risk Level': r.risk_level,
      Status: r.status,
      'Assigned HRT': r.assigned_hrt_name || '',
      Notes: r.notes || '',
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(renewalRows.length > 0 ? renewalRows : [{ Note: 'No tracked tuition renewals' }]),
      '4_Tuition_Renewals'
    );

    XLSX.writeFile(wb, `KAPLA_Executive_Report_${currentMonthKey}.xlsx`);
  };

  return (
    <div className="space-y-6">
      {/* Executive Campus Summary Banner */}
      <div className="rounded-2xl bg-[#043264] text-white p-6 sm:p-7 shadow-sm border border-[#012147]">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-white/10 text-slate-100 font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                Live Cloud Sync
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-slate-200 font-medium">
                {currentBranch?.name ? tDb(currentBranch.name) : 'All Campuses'}
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-sky-200 font-semibold">
                {isSysAdmin ? 'System Admin' : activeRole || 'Staff'}
              </span>
            </div>

            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
              {`Welcome back, ${profile?.full_name || 'Educator'}`}
            </h2>
            <p className="text-xs sm:text-sm text-slate-200/90 leading-relaxed">
              {`Managing ${metrics.totalStudents} active student(s) across ${metrics.activeCohorts} classroom cohort(s). Monthly evaluation completion for ${currentMonthKey} is at ${metrics.evalRate}%.`}
            </p>
          </div>

          {/* Clean Actionable Progress Summary */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleExportExecutiveReport}
              disabled={loading}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              Export Monthly Excel
            </button>
            <button
              type="button"
              onClick={() => onNavigate('assessments')}
              className="px-4 py-2.5 rounded-xl bg-white text-[#043264] hover:bg-slate-100 text-xs font-semibold transition-colors cursor-pointer"
            >
              {`Evaluations (${metrics.evaluatedInScope}/${metrics.totalStudents})`}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('care_tasks')}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {`Care Tasks (${metrics.pendingCareTasksCount})`}
            </button>
          </div>
        </div>
      </div>

      {/* Personalized My Action Items Strip */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {myActionItems.isPersonalScope ? 'My Action Items Today' : 'Campus Priority Action Items'}
            </h3>
            <p className="text-xs text-slate-500">
              {myActionItems.isPersonalScope
                ? `Auto-filtered for ${profile?.full_name || 'your account'} (${myActionItems.scopeCount} assigned students)`
                : `Live priority queue across ${currentBranch?.name || 'campus'}`}
            </p>
          </div>
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 self-start sm:self-auto">
            {currentMonthKey} Focus
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => onNavigate('assessments')}
            className="text-left p-3 rounded-lg border border-slate-200 hover:border-[#043264] hover:bg-slate-50/70 transition-colors cursor-pointer"
          >
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Pending Evaluations</div>
            <div className="mt-1 flex items-center justify-between">
              <span className="text-lg font-bold text-slate-900 tabular-nums">{myActionItems.myPendingEval}</span>
              <span className="text-[11px] font-semibold text-[#043264]">Open Grid →</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('feedback')}
            className="text-left p-3 rounded-lg border border-slate-200 hover:border-[#043264] hover:bg-slate-50/70 transition-colors cursor-pointer"
          >
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Assigned Feedback</div>
            <div className="mt-1 flex items-center justify-between">
              <span className="text-lg font-bold text-slate-900 tabular-nums">{myActionItems.myOpenFeedbackCount}</span>
              <span className="text-[11px] font-medium text-amber-700">
                {myActionItems.dueSoonFeedbacks > 0 ? `${myActionItems.dueSoonFeedbacks} due ≤3d` : 'Review →'}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('interventions')}
            className="text-left p-3 rounded-lg border border-slate-200 hover:border-[#043264] hover:bg-slate-50/70 transition-colors cursor-pointer"
          >
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Open Interventions</div>
            <div className="mt-1 flex items-center justify-between">
              <span className="text-lg font-bold text-slate-900 tabular-nums">{myActionItems.myOpenInterventionCount}</span>
              <span className="text-[11px] font-semibold text-[#043264]">Follow up →</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('renewal')}
            className="text-left p-3 rounded-lg border border-slate-200 hover:border-[#043264] hover:bg-slate-50/70 transition-colors cursor-pointer"
          >
            <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Expiring Tuition (≤30d)</div>
            <div className="mt-1 flex items-center justify-between">
              <span className="text-lg font-bold text-slate-900 tabular-nums">{myActionItems.myExpiringTuition}</span>
              <span className="text-[11px] font-semibold text-rose-700">Outreach →</span>
            </div>
          </button>
        </div>
      </div>

      {/* Unified Clean White KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          onClick={() => onNavigate('students')}
          className="bg-white p-5 rounded-xl border border-slate-200 hover:border-[#043264]/50 transition-colors cursor-pointer group"
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {t('overview.kpiStudents', 'Total Tracked Students')}
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-display text-2xl font-bold text-slate-900 tabular-nums">
              {loading ? '—' : metrics.totalStudents}
            </span>
            <span className="text-xs font-medium text-slate-500">
              {`${metrics.activeCohorts} cohorts`}
            </span>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>{`${metrics.pendingEvalInScope} pending ${currentMonthKey} eval`}</span>
            <BespokeArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#043264] transition-colors" />
          </div>
        </div>

        <div
          onClick={() => onNavigate('interventions')}
          className="bg-white p-5 rounded-xl border border-slate-200 hover:border-[#043264]/50 transition-colors cursor-pointer group"
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {t('overview.kpiInterventions', 'Active Interventions')}
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-display text-2xl font-bold text-slate-900 tabular-nums">
              {loading ? '—' : metrics.academicRiskCount}
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  metrics.academicRiskCount > 0 ? 'bg-rose-500' : 'bg-emerald-500'
                }`}
              />
              {metrics.awaitingVerifyCount > 0
                ? `${metrics.awaitingVerifyCount} awaiting sign-off`
                : metrics.academicRiskCount === 0
                  ? 'All clear'
                  : metrics.openInterventionsCount > 0
                    ? 'In progress'
                    : 'Needs intervention'}
            </span>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>{`${metrics.openInterventionsCount} open ticket(s) • ${interventions.length} total`}</span>
            <BespokeArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#043264] transition-colors" />
          </div>
        </div>

        <div
          onClick={() => onNavigate('feedback')}
          className="bg-white p-5 rounded-xl border border-slate-200 hover:border-[#043264]/50 transition-colors cursor-pointer group"
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {t('overview.kpiFeedback', 'Open Parent Feedback')}
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-display text-2xl font-bold text-slate-900 tabular-nums">
              {loading ? '—' : metrics.openFeedbacksCount}
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  metrics.openFeedbacksCount > 0 ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
              />
              {metrics.openFeedbacksCount === 0 ? 'No open cases' : '48h SLA active'}
            </span>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>{`${metrics.resolvedFeedbacksCount} resolved case(s)`}</span>
            <BespokeArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#043264] transition-colors" />
          </div>
        </div>

        <div
          onClick={() => onNavigate('renewal')}
          className="bg-white p-5 rounded-xl border border-slate-200 hover:border-[#043264]/50 transition-colors cursor-pointer group"
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {t('overview.kpiRenewal', 'Expiring Tuition (≤30d)')}
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="font-display text-2xl font-bold text-slate-900 tabular-nums">
              {loading ? '—' : metrics.expiringTuitionCount}
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  metrics.expiringTuitionCount > 0 ? 'bg-rose-500' : 'bg-emerald-500'
                }`}
              />
              {metrics.expiringTuitionCount === 0 ? 'No urgent due' : 'Outreach due'}
            </span>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>
              {metrics.unsetTuitionCount > 0
                ? `${metrics.unsetTuitionCount} pending expiry setup`
                : 'All tuition dates configured'}
            </span>
            <BespokeArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#043264] transition-colors" />
          </div>
        </div>
      </div>

      {/* Quick Workflows — Structured & Calm */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('assessments')}
          className="text-left p-4 rounded-xl bg-white border border-slate-200 hover:border-[#043264]/50 transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900 group-hover:text-[#043264]">
              Record Monthly Evaluation
            </span>
            <BespokeArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#043264]" />
          </div>
          <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
            {`${metrics.pendingEvalInScope} student(s) awaiting ${currentMonthKey} 4-skill assessment.`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('interventions')}
          className="text-left p-4 rounded-xl bg-white border border-slate-200 hover:border-[#043264]/50 transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900 group-hover:text-[#043264]">
              Open Academic Intervention
            </span>
            <BespokeArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#043264]" />
          </div>
          <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
            Create remediation plans for below-level students and assign educators.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('feedback')}
          className="text-left p-4 rounded-xl bg-white border border-slate-200 hover:border-[#043264]/50 transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900 group-hover:text-[#043264]">
              Record Parent Feedback
            </span>
            <BespokeArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#043264]" />
          </div>
          <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
            Filter by class or search student name to log parent calls and assign staff.
          </p>
        </button>
      </div>

      {/* Real-Time Campus Activity Stream */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900">
              Real-Time Campus Activity Stream
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Live updates across Assessments, Interventions, Parent Feedback, Care Tasks, and Student Roster
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-md">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            Real-time
          </span>
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-slate-400">Loading campus activity...</div>
        ) : liveFeed.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500">
            No campus records available yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {liveFeed.map((act) => (
              <div
                key={act.id}
                onClick={() => onNavigate(act.targetSection)}
                className="px-5 py-3.5 flex items-start justify-between gap-4 hover:bg-slate-50/80 transition-colors cursor-pointer"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${act.dotStyle}`} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-slate-900">{act.studentName}</span>
                      <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                        {act.classLabel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed line-clamp-2">{act.summary}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className={`text-[11px] font-medium px-2 py-0.5 rounded border hidden sm:inline-block ${act.badgeStyle}`}>
                    {act.badgeText}
                  </span>
                  <span className="text-[11px] text-slate-400 w-16 text-right">{act.timeLabel}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
