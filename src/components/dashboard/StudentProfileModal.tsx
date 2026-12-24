// ==============================================================================
// KAPLA Staff Dashboard — Student Profile & Comprehensive Logcall Modal
// High-fidelity Oxford Quality student record with unified chronological CRM activity feed
// ==============================================================================

import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  User,
  GraduationCap,
  Calendar,
  Phone,
  Mail,
  ShieldAlert,
  ShieldCheck,
  ClipboardCheck,
  MessageSquare,
  Award,
  BookOpen,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Plus,
  Filter,
  Search,
  ExternalLink,
  PhoneCall,
  History,
  TrendingUp,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import {
  Student,
  StudentAssessment,
  ParentFeedback,
  InterventionTicket,
  StudentTask,
  SupplementarySession,
  ClassTransfer,
  SkillCompetencyLevel,
} from '../../types';
import {
  AssessmentService,
  FeedbackService,
  InterventionService,
  StudentService,
  SupplementaryService,
  subscribeToTableChanges,
} from '../../lib/supabase';

interface StudentProfileModalProps {
  student: Student | null;
  isOpen: boolean;
  onClose: () => void;
  onOpenAddAssessment?: (student: Student) => void;
  onOpenAddFeedback?: (student: Student) => void;
  onOpenIntervention?: (student: Student) => void;
}

type TabType = 'all' | 'assessments' | 'feedback' | 'interventions' | 'history';

interface UnifiedTimelineEvent {
  id: string;
  type: 'assessment' | 'feedback' | 'intervention' | 'care_task' | 'tutor' | 'transfer';
  date: string;
  title: string;
  subtitle?: string;
  content?: string;
  secondaryContent?: string;
  statusBadge?: { label: string; color: string };
  metaBadge?: { label: string; color: string };
  rawItem: any;
  actorName?: string;
}

export const StudentProfileModal: React.FC<StudentProfileModalProps> = ({
  student,
  isOpen,
  onClose,
  onOpenAddAssessment,
  onOpenAddFeedback,
  onOpenIntervention,
}) => {
  const { language, tDb } = useLanguage();
  const { currentBranch } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>('all');
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');

  const [assessments, setAssessments] = useState<StudentAssessment[]>([]);
  const [feedbacks, setFeedbacks] = useState<ParentFeedback[]>([]);
  const [interventions, setInterventions] = useState<InterventionTicket[]>([]);
  const [careTasks, setCareTasks] = useState<StudentTask[]>([]);
  const [transfers, setTransfers] = useState<ClassTransfer[]>([]);
  const [tutorSessions, setTutorSessions] = useState<SupplementarySession[]>([]);
  const [copiedSummary, setCopiedSummary] = useState<boolean>(false);
  const [quickLogBusy, setQuickLogBusy] = useState<string | null>(null);
  const [quickLogToast, setQuickLogToast] = useState<string | null>(null);

  useEffect(() => {
    if (!student || !isOpen) return;

    let mounted = true;
    const fetchStudentData = async () => {
      setLoading(true);
      try {
        const [assessList, feedList, intervList, tasksList, transList, sessList] = await Promise.all([
          AssessmentService.getAssessments(student.branch_id),
          FeedbackService.getFeedbacks(student.branch_id),
          InterventionService.getInterventions(student.branch_id),
          StudentService.getCareTasks(student.branch_id),
          StudentService.getTransfers(student.id),
          SupplementaryService.getSessions(student.branch_id),
        ]);

        if (!mounted) return;

        // Filter for this student
        setAssessments(assessList.filter((a: StudentAssessment) => a.student_id === student.id));
        setFeedbacks(feedList.filter((f: ParentFeedback) => f.student_id === student.id));
        setInterventions(intervList.filter((i: InterventionTicket) => i.student_id === student.id));
        setCareTasks(tasksList.filter((t: StudentTask) => t.student_id === student.id));
        setTransfers(transList);

        // Find tutor sessions where this student is an attendee
        const studentSessions = sessList.filter((s: SupplementarySession) =>
          s.attendees?.some((att) => att.student_id === student.id)
        );
        setTutorSessions(studentSessions);
      } catch (err) {
        console.error('Error fetching student profile data:', err);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    fetchStudentData();
    const unsubs = [
      subscribeToTableChanges('students', fetchStudentData),
      subscribeToTableChanges('classes', fetchStudentData),
      subscribeToTableChanges('student_assessments', fetchStudentData),
      subscribeToTableChanges('parent_feedbacks', fetchStudentData),
      subscribeToTableChanges('interventions', fetchStudentData),
      subscribeToTableChanges('student_tasks', fetchStudentData),
      subscribeToTableChanges('supplementary_sessions', fetchStudentData),
    ];

    return () => {
      mounted = false;
      unsubs.forEach((u) => u());
    };
  }, [student, isOpen]);

  // Tuition calculation (never treat 1970-01-01 DB sentinel or blank as expired)
  const hasRealTuitionExpiry = Boolean(
    student?.tuition_expiry_date &&
    student.tuition_expiry_date.trim() !== '' &&
    !student.tuition_expiry_date.startsWith('1970-01-01')
  );

  const tuitionInfo = useMemo(() => {
    if (!student || !hasRealTuitionExpiry) {
      return { days: 0, status: 'safe', label: 'N/A', color: 'bg-slate-50 text-slate-600 border-slate-200' };
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const expiry = new Date(student.tuition_expiry_date!);
    expiry.setHours(0, 0, 0, 0);
    const diffTime = expiry.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return {
        days: diffDays,
        status: 'expired',
        label: `Expired ${Math.abs(diffDays)}d ago`,
        color: 'bg-rose-50 text-rose-700 border-rose-200',
      };
    }
    if (diffDays <= 14) {
      return {
        days: diffDays,
        status: 'warning',
        label: `Due in ${diffDays}d`,
        color: 'bg-amber-50 text-amber-700 border-amber-200',
      };
    }
    return {
      days: diffDays,
      status: 'safe',
      label: `${diffDays}d remaining`,
      color: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }, [student, language]);

  // Helper for skill level badge
  const renderSkillLevelBadge = (label: string, level?: SkillCompetencyLevel, score?: number) => {
    let resolvedLevel = level;
    if (!resolvedLevel && score !== undefined) {
      if (score < 3.0) resolvedLevel = 'Below Level';
      else if (score >= 4.0) resolvedLevel = 'Above Level';
      else resolvedLevel = 'On Track';
    }
    resolvedLevel = resolvedLevel || 'On Track';

    const colorMap: Record<SkillCompetencyLevel, string> = {
      'Below Level': 'bg-rose-50 text-rose-700 border-rose-200',
      'On Track': 'bg-emerald-50 text-emerald-700 border-emerald-200',
      'Above Level': 'bg-blue-50 text-blue-700 border-blue-200',
      'N/A': 'bg-slate-100 text-slate-600 border-slate-200',
    };

    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${colorMap[resolvedLevel]}`}
      >
        <span className="font-medium text-slate-500">{label}:</span>
        <span>{resolvedLevel}</span>
      </span>
    );
  };

  // Compile Unified Chronological Timeline (DotB Logcall format)
  const unifiedTimeline: UnifiedTimelineEvent[] = useMemo(() => {
    const events: UnifiedTimelineEvent[] = [];

    // 1. 4-Skill Assessments
    assessments.forEach((a) => {
      events.push({
        id: `as-${a.id}`,
        type: 'assessment',
        date: a.assessment_date,
        title: `${'4-Skill Assessment'} — ${tDb(a.period)}`,
        subtitle: a.assessed_by_name ? `${'Assessed by'}: ${a.assessed_by_name}` : undefined,
        content: a.strengths ? `${'Strengths'}: ${tDb(a.strengths)}` : undefined,
        secondaryContent: a.weaknesses ? `${'Areas for Growth'}: ${tDb(a.weaknesses)}` : undefined,
        statusBadge: a.has_academic_risk
          ? {
            label: 'Academic Risk',
            color: 'bg-rose-100 text-rose-800 border-rose-200',
          }
          : {
            label: a.progress_status || ('On Track'),
            color: 'bg-emerald-100 text-emerald-800 border-emerald-200',
          },
        metaBadge: a.progress_status
          ? {
            label: a.progress_status,
            color: a.progress_status === 'Needs Attention' ? 'bg-amber-100 text-amber-800 border-amber-200' : 'bg-blue-100 text-blue-800 border-blue-200',
          }
          : undefined,
        rawItem: a,
        actorName: a.assessed_by_name,
      });
    });

    // 2. Parent Feedbacks & Call Logs
    feedbacks.forEach((f) => {
      const channelLabel = (f.channel || 'other').toUpperCase();
      const fbSubtitleParts = [
        f.parent_name?.trim(),
        f.parent_phone?.trim(),
        `${'Staff'}: ${f.assigned_staff_name || 'HRT'}`,
      ].filter(Boolean);
      events.push({
        id: `fb-${f.id}`,
        type: 'feedback',
        date: f.created_at ? f.created_at.split('T')[0] : f.due_date,
        title: `${'Parent Log Call / Feedback'} (${channelLabel})`,
        subtitle: fbSubtitleParts.join(' • '),
        content: tDb(f.content),
        secondaryContent: f.resolution_notes ? `${'Resolution'}: ${tDb(f.resolution_notes)}` : undefined,
        statusBadge:
          f.status === 'resolved'
            ? { label: 'Resolved', color: 'bg-emerald-100 text-emerald-800 border-emerald-200' }
            : f.status === 'in_progress'
              ? { label: 'In Progress', color: 'bg-blue-100 text-blue-800 border-blue-200' }
              : { label: 'Open / Pending', color: 'bg-amber-100 text-amber-800 border-amber-200' },
        metaBadge: {
          label: (f.feedback_type || 'inquiry').replace(/_/g, ' ').toUpperCase(),
          color: f.feedback_type === 'complaint' ? 'bg-rose-100 text-rose-800 border-rose-200' : 'bg-purple-100 text-purple-800 border-purple-200',
        },
        rawItem: f,
        actorName: f.assigned_staff_name,
      });
    });

    // 3. Academic Interventions & Tutor Tickets
    interventions.forEach((i) => {
      events.push({
        id: `it-${i.id}`,
        type: 'intervention',
        date: i.created_at ? i.created_at.split('T')[0] : i.due_date,
        title: `${'Academic Intervention Plan'}`,
        subtitle: `${'Assigned to'}: ${i.assigned_staff_name || 'HRT'} • ${'Due'}: ${i.due_date}`,
        content: `${'Issue'}: ${tDb(i.issue_description)}`,
        secondaryContent: `${'Action Plan'}: ${tDb(i.action_plan)}${i.verification_notes ? ` | ${'Verification'}: ${tDb(i.verification_notes)}` : ''
          }`,
        statusBadge:
          i.status === 'verified'
            ? { label: 'Verified by CM/HT', color: 'bg-emerald-100 text-emerald-800 border-emerald-200' }
            : i.status === 'resolved'
              ? { label: 'Resolved (Awaiting Verification)', color: 'bg-blue-100 text-blue-800 border-blue-200' }
              : { label: 'Open Ticket', color: 'bg-rose-100 text-rose-800 border-rose-200' },
        rawItem: i,
        actorName: i.assigned_staff_name,
      });
    });

    // 4. Care Tasks / Reminders
    careTasks.forEach((t) => {
      events.push({
        id: `ct-${t.id}`,
        type: 'care_task',
        date: t.due_date,
        title: `${'Care Task'}: ${tDb(t.title)}`,
        subtitle: `${'Due Date'}: ${t.due_date}`,
        content: t.notes ? tDb(t.notes) : undefined,
        statusBadge:
          t.status === 'completed'
            ? { label: 'Completed', color: 'bg-emerald-100 text-emerald-800 border-emerald-200' }
            : { label: 'Pending', color: 'bg-amber-100 text-amber-800 border-amber-200' },
        rawItem: t,
      });
    });

    // 5. Tutor / Supplementary Sessions
    tutorSessions.forEach((s) => {
      const attendeeRecord = s.attendees?.find((att) => att.student_id === student?.id);
      events.push({
        id: `ts-${s.id}`,
        type: 'tutor',
        date: s.session_date,
        title: `${'Supplementary Tutor Session'}: ${tDb(s.title)}`,
        subtitle: [
          s.start_time && s.end_time ? `${s.start_time} - ${s.end_time}` : s.start_time || '',
          `${'Teacher'}: ${s.teacher_name || 'Lead Teacher'}`,
        ]
          .filter(Boolean)
          .join(' • '),
        content: [
          s.topic ? `${'Topic'}: ${tDb(s.topic)}` : '',
          s.target_objective ? `${'Objective'}: ${tDb(s.target_objective)}` : '',
        ]
          .filter(Boolean)
          .join(' • ') || undefined,
        secondaryContent: attendeeRecord?.teacher_feedback
          ? `${'Tutor Feedback'}: ${tDb(attendeeRecord.teacher_feedback)}`
          : undefined,
        statusBadge: {
          label:
            attendeeRecord?.attendance_status === 'attended' || attendeeRecord?.attendance_status === 'present'
              ? ('Attended')
              : attendeeRecord?.attendance_status === 'absent'
                ? ('Absent')
                : attendeeRecord?.attendance_status === 'excused'
                  ? ('Excused')
                  : ('Scheduled'),
          color:
            attendeeRecord?.attendance_status === 'attended' || attendeeRecord?.attendance_status === 'present'
              ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
              : attendeeRecord?.attendance_status === 'absent'
                ? 'bg-rose-100 text-rose-800 border-rose-200'
                : 'bg-blue-100 text-blue-800 border-blue-200',
        },
        rawItem: s,
        actorName: s.teacher_name,
      });
    });

    // 6. Class Transfers
    transfers.forEach((tr) => {
      events.push({
        id: `tr-${tr.id}`,
        type: 'transfer',
        date: tr.transfer_date,
        title: `${'Class Transfer'}: ${tr.from_class_name || 'Previous Class'} → ${tr.to_class_name || 'New Class'}`,
        subtitle: tr.transferred_by_name ? `${'Transferred by'}: ${tr.transferred_by_name}` : undefined,
        content: `${'Reason'}: ${tDb(tr.reason)}`,
        statusBadge: {
          label: 'Transferred',
          color: 'bg-indigo-100 text-indigo-800 border-indigo-200',
        },
        rawItem: tr,
        actorName: tr.transferred_by_name,
      });
    });

    // Sort descending by date
    return events.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [assessments, feedbacks, interventions, careTasks, tutorSessions, transfers, language, tDb, student?.id]);

  // Filtered timeline based on tab and search
  const filteredTimeline = useMemo(() => {
    return unifiedTimeline.filter((item) => {
      // Tab filter
      if (activeTab === 'assessments' && item.type !== 'assessment') return false;
      if (activeTab === 'feedback' && item.type !== 'feedback') return false;
      if (activeTab === 'interventions' && item.type !== 'intervention' && item.type !== 'tutor') return false;
      if (activeTab === 'history' && item.type !== 'transfer' && item.type !== 'care_task') return false;

      // Search term
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        const matchTitle = item.title.toLowerCase().includes(query);
        const matchContent = item.content?.toLowerCase().includes(query);
        const matchSub = item.subtitle?.toLowerCase().includes(query);
        return matchTitle || matchContent || matchSub;
      }
      return true;
    });
  }, [unifiedTimeline, activeTab, searchTerm]);

  // Latest assessment stats
  const latestAssessment = assessments[0];
  const hasAcademicRisk = assessments.some((a) => a.has_academic_risk) || interventions.some((i) => i.status !== 'verified');
  const openInterventionCount = interventions.filter((i) => i.status === 'open' || i.status === 'in_progress').length;
  const pendingFeedbackCount = feedbacks.filter((f) => f.status === 'open' || f.status === 'in_progress').length;

  const buildParentSummaryText = () => {
    if (!student) return '';
    const className = student.current_class?.name || 'Unassigned';
    const teacherName = student.assigned_teacher_name || student.current_class?.main_teacher_name || 'Teacher';
    const hrtName = student.assigned_hrt?.full_name || student.effective_hrt_name || 'HRT';
    const lines = [
      `KAPLA ACADEMIC PROGRESS SUMMARY`,
      `Student: ${student.full_name}${student.nickname ? ` (${student.nickname})` : ''} — ${student.student_code}`,
      `Class: ${className} | Teacher: ${teacherName} | HRT: ${hrtName}`,
    ];
    if (latestAssessment) {
      lines.push(
        `Latest Evaluation (${latestAssessment.period} — ${latestAssessment.assessment_date}):`,
        `- Listening: ${latestAssessment.listening_level || latestAssessment.listening_score} | Speaking: ${latestAssessment.speaking_level || latestAssessment.speaking_score}`,
        `- Reading: ${latestAssessment.reading_level || latestAssessment.reading_score} | Writing: ${latestAssessment.writing_level || latestAssessment.writing_score}`,
        `- Progress: ${latestAssessment.progress_status || (latestAssessment.has_academic_risk ? 'Needs Attention' : 'On Track')}`
      );
      if (latestAssessment.strengths) lines.push(`- Strengths: ${latestAssessment.strengths}`);
      if (latestAssessment.weaknesses) lines.push(`- Focus Areas: ${latestAssessment.weaknesses}`);
      if (latestAssessment.progress_notes) lines.push(`- Teacher Note: ${latestAssessment.progress_notes}`);
    } else {
      lines.push(`Latest Evaluation: Pending monthly evaluation.`);
    }
    if (tutorSessions.length > 0) {
      lines.push(`Supplementary Tutoring Sessions Logged: ${tutorSessions.length}`);
    }
    lines.push(`Thank you for partnering with KAPLA!`);
    return lines.join('\n');
  };

  const handleCopyParentSummary = async () => {
    const text = buildParentSummaryText();
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    }
  };

  const handlePrintPdfReport = () => {
    if (!student) return;
    const win = window.open('', '_blank', 'width=920,height=980');
    if (!win) return;

    const origin = window.location.origin;
    const logoUrl = `${origin}/assets/kapla-logo-color.png`;
    const campusName = currentBranch?.name || 'KAPLA English System';
    const generatedDate = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const reportRef = `RPT-${(student.student_code || 'STU').replace(/[^A-Za-z0-9-]/g, '')}-${new Date()
      .toISOString()
      .slice(0, 7)
      .replace('-', '')}`;

    const esc = (v?: string | number | null) =>
      String(v ?? '—')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const resolveSkillMeta = (level?: SkillCompetencyLevel, score?: number) => {
      let resolved = level;
      if (!resolved && typeof score === 'number' && !Number.isNaN(score)) {
        if (score >= 4.0) resolved = 'Above Level';
        else if (score >= 3.0) resolved = 'On Track';
        else resolved = 'Below Level';
      }
      const label = resolved || 'On Track';
      const numericScore =
        typeof score === 'number' && !Number.isNaN(score)
          ? score
          : label === 'Above Level'
            ? 4.5
            : label === 'On Track'
              ? 3.5
              : label === 'Below Level'
                ? 2.2
                : 0;
      const pct = Math.max(0, Math.min(100, Math.round((numericScore / 5) * 100)));

      if (label === 'Above Level') {
        return {
          label,
          scoreText: typeof score === 'number' ? `${score.toFixed(1)} / 5.0` : 'Exceeds Standard',
          pct,
          badgeBg: '#eff6ff',
          badgeColor: '#1d4ed8',
          badgeBorder: '#bfdbfe',
          barColor: '#2563eb',
        };
      }
      if (label === 'Below Level') {
        return {
          label,
          scoreText: typeof score === 'number' ? `${score.toFixed(1)} / 5.0` : 'Needs Support',
          pct,
          badgeBg: '#fff1f2',
          badgeColor: '#be123c',
          badgeBorder: '#fecdd3',
          barColor: '#e11d48',
        };
      }
      if (label === 'N/A') {
        return {
          label: 'Not Assessed',
          scoreText: '—',
          pct: 0,
          badgeBg: '#f8fafc',
          badgeColor: '#64748b',
          badgeBorder: '#e2e8f0',
          barColor: '#94a3b8',
        };
      }
      return {
        label: 'On Track',
        scoreText: typeof score === 'number' ? `${score.toFixed(1)} / 5.0` : 'Meets Standard',
        pct,
        badgeBg: '#ecfdf5',
        badgeColor: '#047857',
        badgeBorder: '#a7f3d0',
        barColor: '#10b981',
      };
    };

    const resolveProgressPill = (assessment: StudentAssessment) => {
      const status =
        assessment.progress_status || (assessment.has_academic_risk ? 'Needs Attention' : 'On Track');
      if (status === 'Needs Attention' || assessment.has_academic_risk) {
        return {
          label: status,
          bg: '#fff1f2',
          color: '#be123c',
          border: '#fecdd3',
        };
      }
      if (status === 'Improved') {
        return {
          label: status,
          bg: '#ecfdf5',
          color: '#047857',
          border: '#a7f3d0',
        };
      }
      return {
        label: status,
        bg: '#eff6ff',
        color: '#1d4ed8',
        border: '#bfdbfe',
      };
    };

    const teacherDisplay =
      student.assigned_teacher_name ||
      student.current_class?.main_teacher_name ||
      latestAssessment?.assessed_by_name ||
      '';
    const hrtDisplay = student.assigned_hrt?.full_name || student.effective_hrt_name || '';

    const skillCardsHtml = latestAssessment
      ? [
          { name: 'Listening', meta: resolveSkillMeta(latestAssessment.listening_level, latestAssessment.listening_score) },
          { name: 'Speaking', meta: resolveSkillMeta(latestAssessment.speaking_level, latestAssessment.speaking_score) },
          { name: 'Reading', meta: resolveSkillMeta(latestAssessment.reading_level, latestAssessment.reading_score) },
          { name: 'Writing', meta: resolveSkillMeta(latestAssessment.writing_level, latestAssessment.writing_score) },
        ]
          .map(
            (s) => `
          <div class="skill-card">
            <div class="skill-top">
              <span class="skill-name">${s.name}</span>
              <span class="skill-score">${esc(s.meta.scoreText)}</span>
            </div>
            <div class="skill-badge" style="background:${s.meta.badgeBg};color:${s.meta.badgeColor};border-color:${s.meta.badgeBorder};">
              ${esc(s.meta.label)}
            </div>
            <div class="skill-bar-track">
              <div class="skill-bar-fill" style="width:${s.meta.pct}%;background:${s.meta.barColor};"></div>
            </div>
          </div>`
          )
          .join('')
      : '';

    const latestProgressPill = latestAssessment ? resolveProgressPill(latestAssessment) : null;

    const trendRowsHtml =
      assessments.length > 1
        ? assessments
            .slice(0, 6)
            .reverse()
            .map((a) => {
              const l = resolveSkillMeta(a.listening_level, a.listening_score);
              const sp = resolveSkillMeta(a.speaking_level, a.speaking_score);
              const r = resolveSkillMeta(a.reading_level, a.reading_score);
              const w = resolveSkillMeta(a.writing_level, a.writing_score);
              const p = resolveProgressPill(a);
              const miniPill = (m: ReturnType<typeof resolveSkillMeta>) =>
                `<span class="mini-pill" style="background:${m.badgeBg};color:${m.badgeColor};border-color:${m.badgeBorder};">${esc(m.label)}</span>`;
              return `<tr>
                <td class="mono">${esc(a.assessment_date)}</td>
                <td><strong>${esc(a.period)}</strong></td>
                <td>${miniPill(l)}</td>
                <td>${miniPill(sp)}</td>
                <td>${miniPill(r)}</td>
                <td>${miniPill(w)}</td>
                <td><span class="mini-pill" style="background:${p.bg};color:${p.color};border-color:${p.border};font-weight:700;">${esc(p.label)}</span></td>
              </tr>`;
            })
            .join('')
        : '';

    const tutoringHtml =
      tutorSessions.length > 0
        ? `
        <div class="tutor-summary-bar">
          <span class="tutor-count">${tutorSessions.length}</span>
          <span>Supplementary tutoring session${tutorSessions.length > 1 ? 's' : ''} recorded to reinforce academic mastery.</span>
        </div>
        <table class="clean-table" style="margin-top:8px;">
          <thead>
            <tr>
              <th style="width:18%;">Date</th>
              <th style="width:42%;">Focus Topic / Objective</th>
              <th style="width:22%;">Tutor</th>
              <th style="width:18%;">Status</th>
            </tr>
          </thead>
          <tbody>
            ${tutorSessions
              .slice(0, 5)
              .map(
                (s) => `<tr>
                <td class="mono">${esc(s.session_date)}</td>
                <td>${esc(s.topic || 'Academic Reinforcement Session')}</td>
                <td>${esc(s.teacher_name || 'Academic Team')}</td>
                <td><span class="mini-pill" style="background:#f1f5f9;color:#334155;border-color:#cbd5e1;text-transform:capitalize;">${esc(s.status || 'scheduled')}</span></td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>`
        : `<div class="empty-pill">
            <span class="dot-ok"></span>
            <span>No supplementary tutoring sessions are currently required for this evaluation period.</span>
          </div>`;

    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <base href="${origin}/" />
  <title>KAPLA Academic Progress Report — ${esc(student.full_name)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 0;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #e2e8f0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      color: #0f172a;
      line-height: 1.48;
    }
    .preview-toolbar {
      position: sticky;
      top: 0;
      z-index: 50;
      background: #0f172a;
      color: #f8fafc;
      padding: 10px 24px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 13px;
      box-shadow: 0 2px 10px rgba(15, 23, 42, 0.25);
    }
    .toolbar-actions {
      display: flex;
      gap: 10px;
    }
    .btn {
      border: none;
      border-radius: 8px;
      padding: 8px 16px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-primary {
      background: #2563eb;
      color: #ffffff;
    }
    .btn-primary:hover { background: #1d4ed8; }
    .btn-ghost {
      background: rgba(255, 255, 255, 0.12);
      color: #f8fafc;
    }
    .btn-ghost:hover { background: rgba(255, 255, 255, 0.2); }

    .sheet {
      width: 210mm;
      min-height: 297mm;
      margin: 20px auto;
      background: #ffffff;
      box-shadow: 0 12px 36px rgba(15, 23, 42, 0.14);
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    /* Official Oxford Navy Brand Banner */
    .banner {
      background: linear-gradient(135deg, #043264 0%, #073f7d 62%, #0a4d94 100%);
      color: #ffffff;
      padding: 22px 32px 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 4px solid #d4af37;
      position: relative;
    }
    .banner-left {
      display: flex;
      align-items: center;
      gap: 16px;
    }
    .kapla-logo {
      height: 46px;
      width: auto;
      max-width: 195px;
      object-fit: contain;
      display: block;
    }
    .banner-divider {
      width: 1px;
      height: 38px;
      background: rgba(255, 255, 255, 0.25);
    }
    .banner-campus {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.9px;
      color: #fde68a;
    }
    .banner-tagline {
      font-size: 10.5px;
      color: rgba(255, 255, 255, 0.82);
      margin-top: 2px;
    }
    .banner-right {
      text-align: right;
    }
    .doc-title {
      font-size: 17px;
      font-weight: 800;
      letter-spacing: 0.7px;
      text-transform: uppercase;
      color: #ffffff;
    }
    .doc-subtitle {
      font-size: 11px;
      color: #cbd5e1;
      margin-top: 2px;
    }
    .doc-meta {
      margin-top: 6px;
      font-size: 10px;
      color: rgba(255, 255, 255, 0.78);
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }

    /* Accreditation Strip */
    .accreditation-strip {
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      padding: 7px 32px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 10px;
      color: #475569;
      font-weight: 600;
      letter-spacing: 0.3px;
    }
    .accreditation-badges {
      display: flex;
      gap: 14px;
      align-items: center;
    }
    .acc-dot {
      color: #d4af37;
      margin-right: 4px;
    }

    /* Main Content Body */
    .content {
      padding: 22px 32px 24px;
      flex: 1;
      display: flex;
      flex-direction: column;
    }

    /* Student Identity Card */
    .student-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-left: 4px solid #043264;
      border-radius: 10px;
      padding: 15px 18px;
      display: grid;
      grid-template-columns: 1.4fr 1fr 1fr;
      gap: 12px 20px;
      margin-bottom: 20px;
    }
    .field-label {
      display: block;
      font-size: 9.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.6px;
      color: #64748b;
      margin-bottom: 3px;
    }
    .field-value {
      font-size: 13px;
      font-weight: 600;
      color: #0f172a;
    }
    .student-name-main {
      font-size: 15.5px;
      font-weight: 800;
      color: #043264;
      display: inline-flex;
      align-items: center;
      gap: 7px;
      flex-wrap: wrap;
    }
    .nickname-pill {
      display: inline-block;
      background: #fef3c7;
      color: #92400e;
      border: 1px solid #fcd34d;
      border-radius: 999px;
      padding: 1px 9px;
      font-size: 11px;
      font-weight: 700;
    }
    .code-badge {
      display: inline-block;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      background: #e2e8f0;
      color: #1e293b;
      border-radius: 5px;
      padding: 2px 8px;
      font-size: 12px;
      font-weight: 700;
    }
    .muted-italic {
      color: #94a3b8;
      font-style: italic;
      font-weight: 500;
    }

    /* Section Headings */
    .section-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin: 18px 0 10px;
      padding-bottom: 6px;
      border-bottom: 1.5px solid #e2e8f0;
    }
    .section-title {
      font-size: 12px;
      font-weight: 800;
      color: #043264;
      text-transform: uppercase;
      letter-spacing: 0.7px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .section-bar {
      width: 4px;
      height: 14px;
      background: #d4af37;
      border-radius: 2px;
      display: inline-block;
    }
    .section-meta {
      font-size: 11px;
      color: #64748b;
      font-weight: 500;
    }

    /* Assessment Summary Header */
    .eval-meta-strip {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 9px 14px;
      margin-bottom: 12px;
      font-size: 12px;
    }
    .eval-meta-left {
      display: flex;
      gap: 16px;
      flex-wrap: wrap;
      color: #334155;
    }
    .status-pill {
      display: inline-flex;
      align-items: center;
      padding: 3px 11px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      border: 1px solid;
    }

    /* 4-Skill Competency Grid */
    .skills-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 14px;
    }
    .skill-card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 11px 12px;
    }
    .skill-top {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      margin-bottom: 7px;
    }
    .skill-name {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      color: #334155;
    }
    .skill-score {
      font-size: 11px;
      font-weight: 700;
      color: #64748b;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    .skill-badge {
      display: inline-block;
      font-size: 11px;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 6px;
      border: 1px solid;
      margin-bottom: 8px;
    }
    .skill-bar-track {
      height: 6px;
      width: 100%;
      background: #f1f5f9;
      border-radius: 999px;
      overflow: hidden;
    }
    .skill-bar-fill {
      height: 100%;
      border-radius: 999px;
    }

    /* Qualitative Feedback Callout Cards */
    .feedback-stack {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .feedback-card {
      border-radius: 8px;
      padding: 10px 14px;
      border: 1px solid #e2e8f0;
      font-size: 12.5px;
      color: #1e293b;
    }
    .feedback-card.strengths {
      background: #f0fdf4;
      border-color: #bbf7d0;
      border-left: 4px solid #10b981;
    }
    .feedback-card.develop {
      background: #fffbeb;
      border-color: #fde68a;
      border-left: 4px solid #f59e0b;
    }
    .feedback-card.remarks {
      background: #f8fafc;
      border-color: #cbd5e1;
      border-left: 4px solid #043264;
    }
    .feedback-heading {
      font-size: 10.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 3px;
    }
    .feedback-card.strengths .feedback-heading { color: #047857; }
    .feedback-card.develop .feedback-heading { color: #b45309; }
    .feedback-card.remarks .feedback-heading { color: #043264; }

    /* Clean Tables */
    .clean-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11.5px;
      border-radius: 8px;
      overflow: hidden;
      border: 1px solid #e2e8f0;
    }
    .clean-table th {
      background: #043264;
      color: #ffffff;
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      padding: 8px 10px;
      text-align: left;
    }
    .clean-table td {
      padding: 8px 10px;
      border-bottom: 1px solid #e2e8f0;
      color: #1e293b;
      vertical-align: middle;
    }
    .clean-table tbody tr:nth-child(even) {
      background: #f8fafc;
    }
    .mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 11px;
    }
    .mini-pill {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 5px;
      border: 1px solid;
      font-size: 10px;
      font-weight: 600;
      white-space: nowrap;
    }

    /* Tutoring Summary */
    .tutor-summary-bar {
      display: flex;
      align-items: center;
      gap: 10px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 8px;
      padding: 9px 14px;
      font-size: 12px;
      color: #1e3a8a;
      font-weight: 500;
    }
    .tutor-count {
      background: #043264;
      color: #ffffff;
      font-weight: 800;
      font-size: 12px;
      width: 24px;
      height: 24px;
      border-radius: 999px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .empty-pill {
      display: flex;
      align-items: center;
      gap: 9px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 10px 14px;
      font-size: 12px;
      color: #475569;
    }
    .dot-ok {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      background: #10b981;
      display: inline-block;
      flex-shrink: 0;
    }

    /* Grading Scale Legend */
    .legend-bar {
      margin-top: 16px;
      padding: 8px 12px;
      background: #f8fafc;
      border: 1px dashed #cbd5e1;
      border-radius: 8px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 10px;
      color: #475569;
      flex-wrap: wrap;
      gap: 8px;
    }
    .legend-items {
      display: flex;
      gap: 12px;
      align-items: center;
    }

    /* Sign-Off Block */
    .signoff-grid {
      margin-top: auto;
      padding-top: 24px;
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 36px;
    }
    .signoff-box {
      text-align: center;
    }
    .signoff-role {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.6px;
      color: #64748b;
    }
    .signoff-line {
      margin: 34px auto 6px;
      width: 78%;
      border-bottom: 1px solid #94a3b8;
    }
    .signoff-name {
      font-size: 12px;
      font-weight: 700;
      color: #043264;
    }

    /* Institutional Footer */
    .footer {
      background: #043264;
      color: rgba(255, 255, 255, 0.85);
      padding: 10px 32px;
      font-size: 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-top: 2px solid #d4af37;
    }
    .footer strong {
      color: #ffffff;
    }

    @media print {
      html, body {
        background: #ffffff;
      }
      .no-print {
        display: none !important;
      }
      .sheet {
        width: 100%;
        min-height: 297mm;
        margin: 0;
        box-shadow: none;
      }
    }
  </style>
</head>
<body>
  <div class="preview-toolbar no-print">
    <div><strong>KAPLA Report Card Preview</strong> &mdash; ${esc(student.full_name)} (${esc(student.student_code)})</div>
    <div class="toolbar-actions">
      <button class="btn btn-primary" onclick="window.print()">Print / Save as PDF</button>
      <button class="btn btn-ghost" onclick="window.close()">Close</button>
    </div>
  </div>

  <div class="sheet">
    <!-- Official KAPLA Institutional Banner -->
    <header class="banner">
      <div class="banner-left">
        <img
          id="kapla-report-logo"
          class="kapla-logo"
          src="${logoUrl}"
          alt="KAPLA American Creative English"
          onerror="this.style.display='none'"
        />
        <div class="banner-divider"></div>
        <div>
          <div class="banner-campus">${esc(campusName)}</div>
          <div class="banner-tagline">American Creative English &bull; STEAM &amp; Robotics</div>
        </div>
      </div>
      <div class="banner-right">
        <div class="doc-title">Academic Progress Report</div>
        <div class="doc-subtitle">Oxford Quality &amp; Cambridge Competency Evaluation</div>
        <div class="doc-meta">Ref: ${esc(reportRef)} &nbsp;|&nbsp; Issued: ${esc(generatedDate)}</div>
      </div>
    </header>

    <!-- Global Accreditations Strip -->
    <div class="accreditation-strip">
      <div class="accreditation-badges">
        <span><span class="acc-dot">&#9733;</span>Oxford Quality Certified (2025–2028)</span>
        <span><span class="acc-dot">&#9733;</span>Cambridge English Qualifications</span>
        <span><span class="acc-dot">&#9733;</span>National Geographic Learning</span>
      </div>
      <span>Official Parent Copy</span>
    </div>

    <main class="content">
      <!-- Student Profile Identity Card -->
      <section class="student-card">
        <div>
          <span class="field-label">Student Full Name</span>
          <div class="student-name-main">
            <span>${esc(student.full_name)}</span>
            ${student.nickname ? `<span class="nickname-pill">${esc(student.nickname)}</span>` : ''}
          </div>
        </div>
        <div>
          <span class="field-label">Student ID</span>
          <div class="field-value"><span class="code-badge">${esc(student.student_code)}</span></div>
        </div>
        <div>
          <span class="field-label">Class &amp; Academic Level</span>
          <div class="field-value">
            ${esc(student.current_class?.name || 'Unassigned')}${student.current_class?.level ? ` <span style="color:#475569;font-weight:500;">(${esc(student.current_class.level)})</span>` : ''}
          </div>
        </div>
        <div>
          <span class="field-label">Main Academic Teacher</span>
          <div class="field-value">
            ${teacherDisplay ? esc(teacherDisplay) : '<span class="muted-italic">Pending Assignment</span>'}
          </div>
        </div>
        <div>
          <span class="field-label">Homeroom Teacher (HRT)</span>
          <div class="field-value">
            ${hrtDisplay ? esc(hrtDisplay) : '<span class="muted-italic">Pending Assignment</span>'}
          </div>
        </div>
        <div>
          <span class="field-label">Evaluation Term</span>
          <div class="field-value">
            ${latestAssessment ? esc(latestAssessment.period) : '<span class="muted-italic">Awaiting Evaluation</span>'}
          </div>
        </div>
      </section>

      <!-- Latest 4-Skill Competency Evaluation -->
      <div class="section-header" style="margin-top:0;">
        <div class="section-title"><span class="section-bar"></span>4-Skill Competency Assessment</div>
        <div class="section-meta">${latestAssessment ? `Assessed on ${esc(latestAssessment.assessment_date)}` : 'Current Term'}</div>
      </div>

      ${
        latestAssessment
          ? `
        <div class="eval-meta-strip">
          <div class="eval-meta-left">
            <div><strong>Period:</strong> ${esc(latestAssessment.period)}</div>
            <div><strong>Assessed By:</strong> ${esc(latestAssessment.assessed_by_name || teacherDisplay || 'KAPLA Academic Team')}</div>
          </div>
          ${
            latestProgressPill
              ? `<span class="status-pill" style="background:${latestProgressPill.bg};color:${latestProgressPill.color};border-color:${latestProgressPill.border};">
                  Overall: ${esc(latestProgressPill.label)}
                </span>`
              : ''
          }
        </div>

        <div class="skills-grid">
          ${skillCardsHtml}
        </div>

        <div class="feedback-stack">
          <div class="feedback-card strengths">
            <div class="feedback-heading">Key Strengths</div>
            <div>${esc(latestAssessment.strengths || 'Demonstrates positive engagement and steady participation during class activities.')}</div>
          </div>
          <div class="feedback-card develop">
            <div class="feedback-heading">Areas to Develop</div>
            <div>${esc(latestAssessment.weaknesses || 'Continue consistent home review and speaking practice to reinforce fluency.')}</div>
          </div>
          <div class="feedback-card remarks">
            <div class="feedback-heading">Teacher's Remarks &amp; Recommendations</div>
            <div>${esc(latestAssessment.progress_notes || 'Making steady progress aligned with KAPLA Oxford Quality benchmarks.')}</div>
          </div>
        </div>`
          : `<div class="empty-pill">No monthly 4-skill competency evaluation has been recorded yet for this student.</div>`
      }

      ${
        assessments.length > 1
          ? `
        <div class="section-header">
          <div class="section-title"><span class="section-bar"></span>Competency Progress History</div>
          <div class="section-meta">Recent ${Math.min(6, assessments.length)} Evaluations</div>
        </div>
        <table class="clean-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Period</th>
              <th>Listening</th>
              <th>Speaking</th>
              <th>Reading</th>
              <th>Writing</th>
              <th>Progress</th>
            </tr>
          </thead>
          <tbody>
            ${trendRowsHtml}
          </tbody>
        </table>`
          : ''
      }

      <!-- Supplementary Tutoring Summary -->
      <div class="section-header">
        <div class="section-title"><span class="section-bar"></span>Supplementary Tutoring &amp; Support</div>
        <div class="section-meta">${tutorSessions.length > 0 ? `${tutorSessions.length} Session(s)` : 'Standard Track'}</div>
      </div>
      ${tutoringHtml}

      <!-- Competency Rubric Legend -->
      <div class="legend-bar">
        <strong>Competency Rubric (Oxford &amp; Cambridge Scale):</strong>
        <div class="legend-items">
          <span><strong style="color:#1d4ed8;">Above Level</strong> (4.0 – 5.0)</span>
          <span>&bull;</span>
          <span><strong style="color:#047857;">On Track</strong> (3.0 – 3.9)</span>
          <span>&bull;</span>
          <span><strong style="color:#be123c;">Below Level</strong> (&lt; 3.0)</span>
        </div>
      </div>

      <!-- Official Sign-Off -->
      <div class="signoff-grid">
        <div class="signoff-box">
          <div class="signoff-role">Academic Teacher / Assessor</div>
          <div class="signoff-line"></div>
          <div class="signoff-name">${esc(latestAssessment?.assessed_by_name || teacherDisplay || 'KAPLA Academic Faculty')}</div>
        </div>
        <div class="signoff-box">
          <div class="signoff-role">Head Teacher / Center Manager</div>
          <div class="signoff-line"></div>
          <div class="signoff-name">${esc(campusName)}</div>
        </div>
      </div>
    </main>

    <!-- Institutional Footer -->
    <footer class="footer">
      <div><strong>KAPLA American Creative English</strong> &bull; Official Academic Progress Report</div>
      <div>Confidential &mdash; For Parent &amp; Academic Team Use Only</div>
    </footer>
  </div>

  <script>
    (function () {
      var printed = false;
      function triggerPrint() {
        if (printed) return;
        printed = true;
        setTimeout(function () { window.print(); }, 180);
      }
      var logo = document.getElementById('kapla-report-logo');
      if (logo && !logo.complete) {
        logo.addEventListener('load', triggerPrint);
        logo.addEventListener('error', triggerPrint);
        setTimeout(triggerPrint, 800);
      } else {
        window.addEventListener('load', triggerPrint);
      }
    })();
  </script>
</body>
</html>`;
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  const handleQuickCareLog = async (presetTitle: string, taskType: 'call_care' | 'parent_meeting' = 'call_care') => {
    if (!student) return;
    setQuickLogBusy(presetTitle);
    try {
      const todayIso = new Date().toISOString().slice(0, 10);
      try {
        const created = await StudentService.createCareTask({
          student_id: student.id,
          branch_id: student.branch_id,
          title: presetTitle,
          task_type: taskType,
          due_date: todayIso,
          status: 'completed',
          notes: `Quick Care Log recorded for ${student.full_name} (${student.student_code})`,
        });
        setCareTasks((prev) => [created, ...prev]);
      } catch {
        // HRT / EC / Teacher accounts do not have INSERT permission on student_tasks by RLS policy;
        // persist the 1-click care log cleanly in parent_feedbacks so it appears in the student's Cloud timeline.
        const fbLog = await FeedbackService.createFeedback({
          student_id: student.id,
          branch_id: student.branch_id,
          parent_name: student.parent_name?.trim() || 'Parent',
          parent_phone: student.parent_phone?.trim() || '',
          feedback_type: 'inquiry',
          channel: presetTitle.toLowerCase().includes('zalo') ? 'zalo' : 'phone',
          content: `[Quick Care Log] ${presetTitle}`,
          due_date: todayIso,
          status: 'resolved',
          resolution_notes: `Logged via 1-Click Quick Care Log on ${todayIso}`,
        });
        setFeedbacks((prev) => [fbLog, ...prev]);
      }
      setQuickLogToast(`Logged "${presetTitle}" to Cloud DB`);
      setTimeout(() => setQuickLogToast(null), 3000);
    } catch (err: any) {
      setQuickLogToast(err?.message || 'Failed to log care activity');
      setTimeout(() => setQuickLogToast(null), 3500);
    } finally {
      setQuickLogBusy(null);
    }
  };

  if (!isOpen || !student) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* ================================================================== */}
        {/* MODAL HEADER: Rich Student Profile Identity Bar */}
        {/* ================================================================== */}
        <div className="p-5 sm:p-6 bg-[#043264] text-white relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center text-xl font-bold shadow-inner">
                {student.full_name.charAt(0)}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-bold tracking-tight text-white">{student.full_name}</h2>
                  {student.nickname && (
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-amber-950 font-bold text-xs shadow-xs">
                      {student.nickname}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-md bg-white/20 text-white font-mono text-xs font-semibold border border-white/20">
                    {student.student_code}
                  </span>
                  {hasAcademicRisk ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/25 border border-rose-400 text-rose-200 text-xs font-semibold">
                      <AlertTriangle className="w-3 h-3 text-rose-300" />
                      {'Academic Attention'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400 text-emerald-200 text-xs font-semibold">
                      <CheckCircle2 className="w-3 h-3 text-emerald-300" />
                      {'Good Standing'}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-sky-100 mt-1.5 font-light">
                  <span className="flex items-center gap-1">
                    <GraduationCap className="w-3.5 h-3.5 text-sky-300" />
                    <strong>{student.current_class?.name || assessments[0]?.class?.name || 'N/A'}</strong>
                    {(student.current_class?.level || assessments[0]?.class?.level) &&
                      ` (${student.current_class?.level || assessments[0]?.class?.level})`}
                  </span>
                  <span>•</span>
                  <span>
                    {'Teacher'}: {student.assigned_teacher_name || student.current_class?.main_teacher_name || assessments[0]?.class?.main_teacher_name || 'N/A'}
                  </span>
                  <span>•</span>
                  <span>
                    HRT: {student.assigned_hrt?.full_name || student.effective_hrt_name || student.current_class?.default_hrt_name || 'N/A'}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 self-stretch sm:self-auto pt-2 sm:pt-0 pr-8 border-t border-white/10 sm:border-none">
              <button
                type="button"
                onClick={handleCopyParentSummary}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 text-white font-semibold text-xs border border-white/20 transition-colors cursor-pointer"
              >
                {copiedSummary ? 'Copied Summary' : 'Copy Parent Summary'}
              </button>

              <button
                type="button"
                onClick={handlePrintPdfReport}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 text-white font-semibold text-xs border border-white/20 transition-colors cursor-pointer"
              >
                Print / PDF Report
              </button>

              {onOpenAddAssessment && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAddAssessment(student);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-[#043264] hover:bg-sky-50 font-semibold text-xs transition-colors shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {'Assessment'}
                </button>
              )}

              {onOpenAddFeedback && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAddFeedback(student);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-xs border border-white/20 transition-colors"
                >
                  <PhoneCall className="w-3.5 h-3.5 text-sky-300" />
                  {'+ Log Call'}
                </button>
              )}

              {onOpenIntervention && hasAcademicRisk && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenIntervention(student);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/30 hover:bg-rose-500/40 text-rose-100 font-semibold text-xs border border-rose-400/40 transition-colors"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {'Intervention'}
                </button>
              )}
            </div>
          </div>

          {/* Quick info badges row */}
          <div className="mt-4 pt-3 border-t border-white/15 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="bg-white/10 rounded-xl px-3 py-1.5 backdrop-blur-xs">
              <span className="text-[10px] text-sky-200 block uppercase font-medium">
                {'Parent & Phone'}
              </span>
              <span className="font-semibold text-white truncate block">
                {[student.parent_name?.trim(), student.parent_phone?.trim()].filter(Boolean).join(' • ') || 'N/A'}
              </span>
            </div>
            <div className="bg-white/10 rounded-xl px-3 py-1.5 backdrop-blur-xs">
              <span className="text-[10px] text-sky-200 block uppercase font-medium">
                {'Tuition Expiry'}
              </span>
              <span className="font-semibold text-white font-mono block">
                {hasRealTuitionExpiry ? `${student.tuition_expiry_date} (${tuitionInfo.label})` : 'N/A'}
              </span>
            </div>
            <div className="bg-white/10 rounded-xl px-3 py-1.5 backdrop-blur-xs">
              <span className="text-[10px] text-sky-200 block uppercase font-medium">
                {'Open Interventions'}
              </span>
              <span className={`font-semibold ${openInterventionCount > 0 ? 'text-amber-300' : 'text-emerald-300'}`}>
                {openInterventionCount} {'active'}
              </span>
            </div>
            <div className="bg-white/10 rounded-xl px-3 py-1.5 backdrop-blur-xs">
              <span className="text-[10px] text-sky-200 block uppercase font-medium">
                {'Pending Feedback'}
              </span>
              <span className={`font-semibold ${pendingFeedbackCount > 0 ? 'text-amber-300' : 'text-emerald-300'}`}>
                {pendingFeedbackCount} {'pending'}
              </span>
            </div>
          </div>
        </div>

        {/* ================================================================== */}
        {/* 1-CLICK QUICK CARE LOG STRIP (SYNCED TO CLOUD DB) */}
        {/* ================================================================== */}
        <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mr-1">
              Quick Care Log:
            </span>
            {[
              { label: 'Called – Confirmed Renewal', type: 'call_care' as const },
              { label: 'Sent Zalo Reminder', type: 'call_care' as const },
              { label: 'No Answer – Retry Tomorrow', type: 'call_care' as const },
              { label: 'Shared Monthly Progress', type: 'parent_meeting' as const },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                disabled={quickLogBusy !== null}
                onClick={() => handleQuickCareLog(preset.label, preset.type)}
                className="px-2.5 py-1 rounded-md text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:border-[#043264] hover:text-[#043264] transition-colors disabled:opacity-50 cursor-pointer"
              >
                {quickLogBusy === preset.label ? 'Saving...' : `+ ${preset.label}`}
              </button>
            ))}
          </div>
          {quickLogToast && (
            <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-md">
              {quickLogToast}
            </span>
          )}
        </div>

        {/* ================================================================== */}
        {/* MONTHLY PROGRESS TREND MATRIX (RECENT 6 EVALUATIONS) */}
        {/* ================================================================== */}
        {assessments.length > 1 && (
          <div className="px-5 py-3 bg-white border-b border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                Monthly Competency Trend (Recent {Math.min(6, assessments.length)} Evaluations)
              </span>
              <span className="text-[10px] text-slate-400">Oldest → Latest</span>
            </div>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] border-b border-slate-200">
                  <tr>
                    <th className="py-1.5 px-2.5">Date / Period</th>
                    <th className="py-1.5 px-2">Listening</th>
                    <th className="py-1.5 px-2">Speaking</th>
                    <th className="py-1.5 px-2">Reading</th>
                    <th className="py-1.5 px-2">Writing</th>
                    <th className="py-1.5 px-2.5 text-right">Progress</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...assessments]
                    .slice(0, 6)
                    .reverse()
                    .map((a) => {
                      const renderSkill = (lvl?: string, score?: number) => {
                        const label =
                          lvl ||
                          (score !== undefined
                            ? score >= 4.5
                              ? 'Above Level'
                              : score < 3
                                ? 'Below Level'
                                : 'On Track'
                            : 'N/A');
                        const cls =
                          label === 'Below Level'
                            ? 'text-rose-700 font-semibold'
                            : label === 'Above Level'
                              ? 'text-emerald-700 font-semibold'
                              : 'text-slate-700';
                        return <span className={cls}>{label}</span>;
                      };
                      return (
                        <tr key={a.id} className="hover:bg-slate-50/60">
                          <td className="py-1.5 px-2.5 font-medium text-slate-800 whitespace-nowrap">
                            <span className="font-mono text-[10px] text-slate-500 mr-1.5">{a.assessment_date}</span>
                            {a.period}
                          </td>
                          <td className="py-1.5 px-2">{renderSkill(a.listening_level, a.listening_score)}</td>
                          <td className="py-1.5 px-2">{renderSkill(a.speaking_level, a.speaking_score)}</td>
                          <td className="py-1.5 px-2">{renderSkill(a.reading_level, a.reading_score)}</td>
                          <td className="py-1.5 px-2">{renderSkill(a.writing_level, a.writing_score)}</td>
                          <td className="py-1.5 px-2.5 text-right font-semibold text-[#043264]">
                            {a.progress_status || (a.has_academic_risk ? 'Needs Attention' : 'On Track')}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================================================================== */}
        {/* LATEST 4-SKILL COMPETENCY SNAPSHOT (Cambridge & Oxford Quality) */}
        {/* ================================================================== */}
        {latestAssessment && (
          <div className="bg-slate-50 border-b border-slate-200 px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-[#043264]" />
              <span className="font-bold text-slate-800">
                {'Latest 4-Skill Competency'} ({tDb(latestAssessment.period)} - {latestAssessment.assessment_date}):
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {renderSkillLevelBadge('Listening', latestAssessment.listening_level, latestAssessment.listening_score)}
              {renderSkillLevelBadge('Speaking', latestAssessment.speaking_level, latestAssessment.speaking_score)}
              {renderSkillLevelBadge('Reading', latestAssessment.reading_level, latestAssessment.reading_score)}
              {renderSkillLevelBadge('Writing', latestAssessment.writing_level, latestAssessment.writing_score)}
            </div>
          </div>
        )}

        {/* ================================================================== */}
        {/* NAVIGATION TABS & SEARCH BAR */}
        {/* ================================================================== */}
        <div className="px-6 py-3 bg-white border-b border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${activeTab === 'all'
                ? 'bg-[#043264] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
            >
              {'All Activities (Log Call)'} ({unifiedTimeline.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('assessments')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${activeTab === 'assessments'
                ? 'bg-[#043264] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
            >
              {'4-Skill Assessments'} ({assessments.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('feedback')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${activeTab === 'feedback'
                ? 'bg-[#043264] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
            >
              {'Parent Feedback & Calls'} ({feedbacks.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('interventions')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${activeTab === 'interventions'
                ? 'bg-[#043264] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
            >
              {'Interventions & Tutor'} ({interventions.length + tutorSessions.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${activeTab === 'history'
                ? 'bg-[#043264] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
            >
              {'Enrollment & Tasks'} ({transfers.length + careTasks.length})
            </button>
          </div>

          <div className="relative min-w-[200px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={'Filter log notes...'}
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#043264]/20"
            />
          </div>
        </div>

        {/* ================================================================== */}
        {/* UNIFIED LOGCALL TIMELINE FEED */}
        {/* ================================================================== */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 bg-slate-50/50">
          {loading ? (
            <div className="p-12 text-center text-xs text-slate-500">
              {'Loading student complete log history...'}
            </div>
          ) : filteredTimeline.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-2xl border border-slate-200">
              <History className="w-10 h-10 text-slate-400 mx-auto mb-2" />
              <h4 className="text-sm font-semibold text-slate-800">
                {'No Log Activity Found'}
              </h4>
              <p className="text-xs text-slate-500 mt-1">
                {'Record assessments, parent care calls, or tutor interventions to track student growth.'}
              </p>
            </div>
          ) : (
            <div className="relative pl-6 space-y-4 before:content-[''] before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
              {filteredTimeline.map((item) => {
                // Determine icon & color based on event type
                let iconEl = <ClipboardCheck className="w-4 h-4 text-blue-600" />;
                let dotBorder = 'border-blue-500 bg-blue-50';

                if (item.type === 'feedback') {
                  iconEl = <PhoneCall className="w-4 h-4 text-purple-600" />;
                  dotBorder = 'border-purple-500 bg-purple-50';
                } else if (item.type === 'intervention') {
                  iconEl = <ShieldAlert className="w-4 h-4 text-rose-600" />;
                  dotBorder = 'border-rose-500 bg-rose-50';
                } else if (item.type === 'tutor') {
                  iconEl = <GraduationCap className="w-4 h-4 text-emerald-600" />;
                  dotBorder = 'border-emerald-500 bg-emerald-50';
                } else if (item.type === 'transfer') {
                  iconEl = <ArrowRightLeft className="w-4 h-4 text-indigo-600" />;
                  dotBorder = 'border-indigo-500 bg-indigo-50';
                } else if (item.type === 'care_task') {
                  iconEl = <CheckCircle2 className="w-4 h-4 text-amber-600" />;
                  dotBorder = 'border-amber-500 bg-amber-50';
                }

                return (
                  <div key={item.id} className="relative group">
                    {/* Timeline Node Dot */}
                    <div
                      className={`absolute -left-6 top-3 w-5 h-5 rounded-full border-2 ${dotBorder} flex items-center justify-center -translate-x-1/2 z-10 transition-transform group-hover:scale-110 shadow-2xs`}
                    >
                      <div className="w-1.5 h-1.5 rounded-full bg-slate-700" />
                    </div>

                    {/* Timeline Event Card */}
                    <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-xs transition-shadow">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                          <span className="p-1 rounded-lg bg-slate-100">{iconEl}</span>
                          <span className="font-bold text-slate-900 text-xs sm:text-sm">{item.title}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {item.metaBadge && (
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${item.metaBadge.color}`}
                            >
                              {item.metaBadge.label}
                            </span>
                          )}
                          {item.statusBadge && (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${item.statusBadge.color}`}
                            >
                              {item.statusBadge.label}
                            </span>
                          )}
                          <span className="text-[11px] font-mono text-slate-400 bg-slate-50 px-2 py-0.5 rounded-md">
                            {item.date}
                          </span>
                        </div>
                      </div>

                      {item.subtitle && (
                        <p className="text-[11px] text-slate-500 mt-2 font-medium">{item.subtitle}</p>
                      )}

                      {/* 4-Skill breakdown if assessment */}
                      {item.type === 'assessment' && item.rawItem && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 my-2.5">
                          {renderSkillLevelBadge('Listening', item.rawItem.listening_level, item.rawItem.listening_score)}
                          {renderSkillLevelBadge('Speaking', item.rawItem.speaking_level, item.rawItem.speaking_score)}
                          {renderSkillLevelBadge('Reading', item.rawItem.reading_level, item.rawItem.reading_score)}
                          {renderSkillLevelBadge('Writing', item.rawItem.writing_level, item.rawItem.writing_score)}
                        </div>
                      )}

                      {item.content && (
                        <div className="text-xs text-slate-700 mt-2 bg-slate-50/70 p-2.5 rounded-xl border border-slate-100 leading-relaxed">
                          {item.content}
                        </div>
                      )}

                      {item.secondaryContent && (
                        <div className="text-xs text-slate-600 mt-1.5 pl-2 border-l-2 border-[#043264]/40 font-light italic">
                          {item.secondaryContent}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-white border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span>
            {`Showing comprehensive log record for student ID ${student.student_code}`}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold"
          >
            {'Close Profile'}
          </button>
        </div>
      </div>
    </div>
  );
};
