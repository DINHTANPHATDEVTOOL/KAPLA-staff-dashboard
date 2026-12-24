// ==============================================================================
// KAPLA Staff Dashboard — T04: 4-Skill Cambridge & Oxford Assessments
// Upgraded according to Customer Feedback:
// 1. Level-based rubrics (Below Level / On Track / Above Level / N/A)
// 2. Student Selection with Class Code filter & preview card (Image 2)
// 3. DotB-style date range, month, class, risky, progress filters (Image 7 & 8)
// 4. DotB CRM logcall table view for handling hundreds of students monthly
// 5. One-click open full Student Profile & Logcall Modal (Image 5 & 6)
// ==============================================================================

import React, { useState, useEffect, useMemo } from 'react';
import {
  ClipboardCheck,
  Plus,
  Search,
  Filter,
  AlertTriangle,
  Shield,
  ChevronRight,
  User,
  GraduationCap,
  Calendar,
  X,
  ArrowRight,
  LayoutGrid,
  List,
  Eye,
  CheckCircle2,
  Clock,
  BookOpen,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  StudentAssessment,
  Student,
  ClassRoom,
  SkillCompetencyLevel,
  ProgressEvaluation,
} from '../../types';
import { AssessmentService, StudentService, subscribeToTableChanges } from '../../lib/supabase';
import { StudentProfileModal } from './StudentProfileModal';
import { StudentSelector } from './StudentSelector';

interface AssessmentsViewProps {
  onNavigateToIntervention?: (studentId: string, assessmentId: string, issue: string) => void;
}

export const AssessmentsView: React.FC<AssessmentsViewProps> = ({ onNavigateToIntervention }) => {
  const { currentBranch, profile, activeRole } = useAuth();
  const { t, tDb, language } = useLanguage();

  const isSysAdmin = profile?.system_role === 'system_admin';
  const isCM = activeRole === 'CM';
  const isHT = activeRole === 'Head Teacher' || (activeRole as string) === 'HT';
  const isHRT = activeRole === 'HRT';
  const isTeacher =
    activeRole === 'Main Teacher' ||
    activeRole === 'Supplementary Teacher' ||
    activeRole === 'TA';
  const canCreateAssessment = isSysAdmin || isCM || isHT || isHRT || isTeacher;

  const [assessments, setAssessments] = useState<StudentAssessment[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Filter classes according to teacher assignment if logged in as Teacher
  const displayedClasses = useMemo(() => {
    if (!isTeacher) return classes;
    const teacherName = profile?.full_name?.toLowerCase();
    const teacherId = profile?.id;
    return classes.filter(
      (c) =>
        c.main_teacher_id === teacherId ||
        (teacherName && c.main_teacher_name?.toLowerCase() === teacherName) ||
        c.ta_id === teacherId ||
        (teacherName && c.ta_name?.toLowerCase() === teacherName)
    );
  }, [classes, isTeacher, profile]);

  // View Mode: 'table' (Log View) or 'cards'
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  // Student Profile Modal state
  const [selectedStudentForProfile, setSelectedStudentForProfile] = useState<Student | null>(null);

  // Filter States matching Customer Feedback (Image 7, 8, 9)
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [riskFilter, setRiskFilter] = useState<string>('all');
  const [progressFilter, setProgressFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [monthFilter, setMonthFilter] = useState<string>('all');

  // Customer Request: Month-by-month filtering & pending students detection
  const currentMonthKey = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }, []);
  const [assessmentViewTab, setAssessmentViewTab] = useState<'completed' | 'pending' | 'batch'>('completed');
  const [targetMonth, setTargetMonth] = useState<string>(currentMonthKey);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Batch Class Assessment Grid state (optional fast mode alongside individual modal)
  const [batchClassId, setBatchClassId] = useState<string>('');
  const [batchPeriod, setBatchPeriod] = useState<string>('Monthly Evaluation');
  const [batchDate, setBatchDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [batchSaving, setBatchSaving] = useState<boolean>(false);
  const [batchRows, setBatchRows] = useState<
    Record<
      string,
      {
        selected: boolean;
        listening_level: SkillCompetencyLevel;
        speaking_level: SkillCompetencyLevel;
        reading_level: SkillCompetencyLevel;
        writing_level: SkillCompetencyLevel;
        progress_status: ProgressEvaluation;
        progress_notes: string;
      }
    >
  >({});

  const batchClassStudents = useMemo(() => {
    if (!batchClassId) return [];
    return students
      .filter((s) => s.current_class_id === batchClassId && s.status !== 'dropped')
      .sort((a, b) => a.full_name.localeCompare(b.full_name));
  }, [students, batchClassId]);

  const evaluatedStudentIdsForBatchMonth = useMemo(() => {
    const monthKey = batchDate ? batchDate.slice(0, 7) : currentMonthKey;
    const set = new Set<string>();
    assessments.forEach((a) => {
      if (a.assessment_date?.startsWith(monthKey)) {
        set.add(a.student_id);
      }
    });
    return set;
  }, [assessments, batchDate, currentMonthKey]);

  // Auto-select first class when opening batch tab if none chosen
  useEffect(() => {
    if (assessmentViewTab === 'batch' && !batchClassId && displayedClasses.length > 0) {
      setBatchClassId(displayedClasses[0].id);
    }
  }, [assessmentViewTab, batchClassId, displayedClasses]);

  // Initialize batch rows whenever selected class changes
  useEffect(() => {
    if (!batchClassId) return;
    setBatchRows((prev) => {
      const next: typeof prev = {};
      batchClassStudents.forEach((stu) => {
        if (prev[stu.id]) {
          next[stu.id] = prev[stu.id];
        } else {
          const alreadyDone = evaluatedStudentIdsForBatchMonth.has(stu.id);
          next[stu.id] = {
            selected: !alreadyDone,
            listening_level: 'On Track',
            speaking_level: 'On Track',
            reading_level: 'On Track',
            writing_level: 'On Track',
            progress_status: 'Improved',
            progress_notes: '',
          };
        }
      });
      return next;
    });
  }, [batchClassId, batchClassStudents, evaluatedStudentIdsForBatchMonth]);

  const handleBatchSave = async () => {
    if (!batchClassId || !currentBranch?.id) return;
    const selectedStudents = batchClassStudents.filter((stu) => batchRows[stu.id]?.selected);
    if (selectedStudents.length === 0) {
      setNotice({ type: 'error', text: 'Select at least one student row in the batch grid to save.' });
      return;
    }

    setBatchSaving(true);
    setNotice(null);
    try {
      const payloads = selectedStudents.map((stu) => {
        const row = batchRows[stu.id];
        return {
          student_id: stu.id,
          class_id: batchClassId,
          branch_id: currentBranch.id,
          period: batchPeriod.trim() || 'Monthly Evaluation',
          assessment_date: batchDate || new Date().toISOString().split('T')[0],
          listening_score: levelToScore(row.listening_level),
          speaking_score: levelToScore(row.speaking_level),
          reading_score: levelToScore(row.reading_level),
          writing_score: levelToScore(row.writing_level),
          listening_level: row.listening_level,
          speaking_level: row.speaking_level,
          reading_level: row.reading_level,
          writing_level: row.writing_level,
          progress_status: row.progress_status,
          progress_notes: row.progress_notes.trim() || undefined,
          assessed_by: profile?.id,
        };
      });

      const res = await AssessmentService.bulkCreateAssessments(payloads);
      await loadData();
      setNotice({
        type: res.failedCount > 0 ? 'error' : 'success',
        text:
          res.failedCount > 0
            ? `Saved ${res.savedCount} assessment(s) to Cloud DB (${res.failedCount} failed).`
            : `Successfully saved ${res.savedCount} batch assessment(s) to Cloud DB.`,
      });
      // Uncheck saved rows
      setBatchRows((prev) => {
        const next = { ...prev };
        selectedStudents.forEach((stu) => {
          if (next[stu.id]) next[stu.id] = { ...next[stu.id], selected: false, progress_notes: '' };
        });
        return next;
      });
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Failed to save batch assessments.' });
    } finally {
      setBatchSaving(false);
    }
  };

  const recentMonthOptions = useMemo(() => {
    const opts: { key: string; label: string }[] = [];
    const base = new Date();
    for (let i = 0; i < 6; i++) {
      const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const monthName = d.toLocaleString('en-US', { month: 'long', year: 'numeric' });
      opts.push({
        key,
        label: i === 0 ? `This Month (${key})` : `${monthName} (${key})`,
      });
    }
    return opts;
  }, []);

  // Modal Create 4-Skill Assessment state (Image 2)
  const [showModal, setShowModal] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [filterClassForSelect, setFilterClassForSelect] = useState<string>('');
  const [isChangingStudent, setIsChangingStudent] = useState<boolean>(false);

  // Modal Edit Existing Assessment state
  const [editingAssessment, setEditingAssessment] = useState<StudentAssessment | null>(null);
  const [editSaving, setEditSaving] = useState<boolean>(false);
  const [editForm, setEditForm] = useState<{
    period: string;
    assessment_date: string;
    progress_status: ProgressEvaluation;
    listening_level: SkillCompetencyLevel;
    speaking_level: SkillCompetencyLevel;
    reading_level: SkillCompetencyLevel;
    writing_level: SkillCompetencyLevel;
    strengths: string;
    weaknesses: string;
    progress_notes: string;
  }>({
    period: '',
    assessment_date: '',
    progress_status: 'Improved',
    listening_level: 'On Track',
    speaking_level: 'On Track',
    reading_level: 'On Track',
    writing_level: 'On Track',
    strengths: '',
    weaknesses: '',
    progress_notes: '',
  });

  const scoreToLevel = (score?: number, explicit?: SkillCompetencyLevel): SkillCompetencyLevel => {
    if (explicit) return explicit;
    if (score === undefined || score === null) return 'N/A';
    if (score >= 4.5) return 'Above Level';
    if (score < 3) return 'Below Level';
    return 'On Track';
  };

  const handleOpenEditAssessment = (a: StudentAssessment) => {
    setEditingAssessment(a);
    setEditForm({
      period: a.period || '',
      assessment_date: a.assessment_date || new Date().toISOString().split('T')[0],
      progress_status:
        (a.progress_status as ProgressEvaluation) || (a.has_academic_risk ? 'Needs Attention' : 'Improved'),
      listening_level: scoreToLevel(a.listening_score, a.listening_level),
      speaking_level: scoreToLevel(a.speaking_score, a.speaking_level),
      reading_level: scoreToLevel(a.reading_score, a.reading_level),
      writing_level: scoreToLevel(a.writing_score, a.writing_level),
      strengths: a.strengths || '',
      weaknesses: a.weaknesses || '',
      progress_notes: a.progress_notes || '',
    });
  };

  const handleSaveEditAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAssessment) return;
    setEditSaving(true);
    setNotice(null);
    try {
      await AssessmentService.updateAssessment(editingAssessment.id, {
        period: editForm.period.trim() || editingAssessment.period,
        assessment_date: editForm.assessment_date || editingAssessment.assessment_date,
        listening_score: levelToScore(editForm.listening_level),
        speaking_score: levelToScore(editForm.speaking_level),
        reading_score: levelToScore(editForm.reading_level),
        writing_score: levelToScore(editForm.writing_level),
        listening_level: editForm.listening_level,
        speaking_level: editForm.speaking_level,
        reading_level: editForm.reading_level,
        writing_level: editForm.writing_level,
        progress_status: editForm.progress_status,
        strengths: editForm.strengths.trim() || undefined,
        weaknesses: editForm.weaknesses.trim() || undefined,
        progress_notes: editForm.progress_notes.trim() || undefined,
      });
      setEditingAssessment(null);
      await loadData();
      setNotice({
        type: 'success',
        text: `Updated assessment for ${editingAssessment.student?.full_name || 'student'} in Cloud DB.`,
      });
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'Failed to update assessment.' });
    } finally {
      setEditSaving(false);
    }
  };

  const [form, setForm] = useState<{
    student_id: string;
    class_id: string;
    period: string;
    assessment_date: string;
    progress_status: ProgressEvaluation;
    listening_level: SkillCompetencyLevel;
    speaking_level: SkillCompetencyLevel;
    reading_level: SkillCompetencyLevel;
    writing_level: SkillCompetencyLevel;
    strengths: string;
    weaknesses: string;
    progress_notes: string;
  }>({
    student_id: '',
    class_id: '',
    period: 'Mid-Term',
    assessment_date: new Date().toISOString().split('T')[0],
    progress_status: 'Improved',
    listening_level: 'On Track',
    speaking_level: 'On Track',
    reading_level: 'On Track',
    writing_level: 'On Track',
    strengths: '',
    weaknesses: '',
    progress_notes: '',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const branchId = currentBranch?.id;
      const [assessList, stuList, clsList] = await Promise.all([
        AssessmentService.getAssessments(branchId),
        StudentService.getStudents(branchId, profile?.id, isSysAdmin, isCM),
        StudentService.getClasses(branchId),
      ]);
      setAssessments(assessList);
      setStudents(stuList);
      setClasses(clsList);
    } catch (err) {
      console.error('Error loading assessments:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const unsubAssessments = subscribeToTableChanges('student_assessments', loadData);
    const unsubStudents = subscribeToTableChanges('students', loadData);
    const unsubClasses = subscribeToTableChanges('classes', loadData);
    const unsubProfiles = subscribeToTableChanges('profiles', loadData);
    return () => {
      unsubAssessments();
      unsubStudents();
      unsubClasses();
      unsubProfiles();
    };
  }, [currentBranch?.id]);

  // Selected student in modal
  const selectedStudent = useMemo(() => {
    return students.find((s) => s.id === form.student_id) || null;
  }, [students, form.student_id]);

  // Students filtered for modal selection
  const modalFilteredStudents = useMemo(() => {
    if (!filterClassForSelect) return students;
    return students.filter((s) => s.current_class_id === filterClassForSelect);
  }, [students, filterClassForSelect]);

  const handleStudentSelect = (studentId: string) => {
    const stu = students.find((s) => s.id === studentId);
    setForm((prev) => ({
      ...prev,
      student_id: studentId,
      class_id: stu?.current_class_id || '',
    }));
    setIsChangingStudent(false);
  };

  // Convert level to numeric score for backwards compatibility
  const levelToScore = (level: SkillCompetencyLevel): number => {
    switch (level) {
      case 'Above Level':
        return 4.5;
      case 'On Track':
        return 3.5;
      case 'Below Level':
        return 2.5;
      case 'N/A':
      default:
        return 3.0;
    }
  };

  // Resolve skill level from record
  const resolveSkillLevel = (level?: SkillCompetencyLevel, score?: number): SkillCompetencyLevel => {
    if (level) return level;
    if (score === undefined || score === null) return 'On Track';
    if (score < 3.0) return 'Below Level';
    if (score >= 4.0) return 'Above Level';
    return 'On Track';
  };

  // Skill badge renderer
  const renderSkillBadge = (label: string, level?: SkillCompetencyLevel, score?: number) => {
    const resolved = resolveSkillLevel(level, score);
    const colorMap: Record<SkillCompetencyLevel, string> = {
      'Below Level': 'bg-rose-50 text-rose-700 border-rose-200',
      'On Track': 'bg-emerald-50 text-emerald-700 border-emerald-200',
      'Above Level': 'bg-blue-50 text-blue-700 border-blue-200',
      'N/A': 'bg-slate-100 text-slate-600 border-slate-200',
    };

    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border ${colorMap[resolved]}`}
      >
        <span className="text-slate-500 font-medium">{label}:</span>
        <span>{resolved}</span>
      </span>
    );
  };

  // Submit assessment (Image 2 & 9)
  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentBranch || !form.student_id) return;
    setSubmitting(true);
    try {
      const hasRisk =
        form.listening_level === 'Below Level' ||
        form.speaking_level === 'Below Level' ||
        form.reading_level === 'Below Level' ||
        form.writing_level === 'Below Level' ||
        form.progress_status === 'Needs Attention';

      await AssessmentService.createAssessment({
        student_id: form.student_id,
        class_id: form.class_id || undefined,
        branch_id: currentBranch.id,
        period: form.period,
        assessment_date: form.assessment_date,
        listening_score: levelToScore(form.listening_level),
        speaking_score: levelToScore(form.speaking_level),
        reading_score: levelToScore(form.reading_level),
        writing_score: levelToScore(form.writing_level),
        listening_level: form.listening_level,
        speaking_level: form.speaking_level,
        reading_level: form.reading_level,
        writing_level: form.writing_level,
        progress_status: form.progress_status,
        strengths: form.strengths.trim() || undefined,
        weaknesses: form.weaknesses.trim() || undefined,
        progress_notes: form.progress_notes.trim() || undefined,
        assessed_by: profile?.id,
      });

      setShowModal(false);
      setForm({
        student_id: '',
        class_id: '',
        period: 'Mid-Term',
        assessment_date: new Date().toISOString().split('T')[0],
        progress_status: 'Improved',
        listening_level: 'On Track',
        speaking_level: 'On Track',
        reading_level: 'On Track',
        writing_level: 'On Track',
        strengths: '',
        weaknesses: '',
        progress_notes: '',
      });
      setIsChangingStudent(false);
      await loadData();
    } catch (err: any) {
      console.error('Error creating assessment:', err);
      setNotice({ type: 'error', text: err.message || 'Error saving assessment' });
    } finally {
      setSubmitting(false);
    }
  };

  // Filtered assessments (with DotB style Date, Class, Risky, Progress filters)
  const filteredAssessments = useMemo(() => {
    return assessments.filter((a) => {
      const stuName = a.student?.full_name || '';
      const stuNick = a.student?.nickname || '';
      const stuCode = a.student?.student_code || '';
      const query = searchTerm.toLowerCase().trim();
      const matchSearch =
        !query ||
        stuName.toLowerCase().includes(query) ||
        stuNick.toLowerCase().includes(query) ||
        stuCode.toLowerCase().includes(query) ||
        a.period.toLowerCase().includes(query) ||
        (a.assessed_by_name && a.assessed_by_name.toLowerCase().includes(query));

      const matchClass = classFilter === 'all' || a.class_id === classFilter;

      // Risk filter
      const matchRisk =
        riskFilter === 'all' ||
        (riskFilter === 'risk' && a.has_academic_risk) ||
        (riskFilter === 'safe' && !a.has_academic_risk);

      // Progress filter (Image 9)
      const prog = a.progress_status || (a.has_academic_risk ? 'Needs Attention' : 'Improved');
      const matchProgress = progressFilter === 'all' || prog === progressFilter;

      // Date Range & Month filter (Image 8)
      let matchDate = true;
      if (dateFrom && a.assessment_date < dateFrom) matchDate = false;
      if (dateTo && a.assessment_date > dateTo) matchDate = false;

      if (monthFilter !== 'all') {
        const assessMonth = a.assessment_date.substring(0, 7); // YYYY-MM
        const now = new Date();
        const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const lastMonthStr = `${lastMonthDate.getFullYear()}-${String(lastMonthDate.getMonth() + 1).padStart(2, '0')}`;

        if (monthFilter === 'this_month' && assessMonth !== currentMonthStr) matchDate = false;
        if (monthFilter === 'last_month' && assessMonth !== lastMonthStr) matchDate = false;
      }

      return matchSearch && matchClass && matchRisk && matchProgress && matchDate;
    });
  }, [assessments, searchTerm, classFilter, riskFilter, progressFilter, dateFrom, dateTo, monthFilter]);

  // Pending students for targetMonth (Customer Request: filter all students by month to view pending evaluations)
  const pendingStudents = useMemo(() => {
    return students.filter((s) => {
      const hasAssessment = assessments.some((a) => {
        if (targetMonth === 'all') return a.student_id === s.id;
        return a.student_id === s.id && a.assessment_date && a.assessment_date.startsWith(targetMonth);
      });
      if (hasAssessment) return false;
      if (classFilter !== 'all' && s.current_class_id !== classFilter) return false;
      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        return (
          s.full_name.toLowerCase().includes(q) ||
          (s.nickname && s.nickname.toLowerCase().includes(q)) ||
          s.student_code.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [students, assessments, targetMonth, classFilter, searchTerm]);

  // Overall stats
  const stats = useMemo(() => {
    const total = assessments.length;
    const riskCount = assessments.filter((a) => a.has_academic_risk).length;
    const safeCount = total - riskCount;
    const improvedCount = assessments.filter((a) => {
      const effProg = a.progress_status || (a.has_academic_risk ? 'Needs Attention' : 'Improved');
      return effProg === 'Improved';
    }).length;
    const improvedRate = total > 0 ? Math.round((improvedCount / total) * 100) : 0;
    return { total, riskCount, safeCount, improvedCount, improvedRate };
  }, [assessments]);

  return (
    <div className="space-y-6">
      {/* HEADER WITH VIEW MODE TOGGLE & ACTION */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-slate-900 tracking-tight">
            {t('assessments.title', '4-Skill Competency Assessments')}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {`Evaluate Listening, Speaking, Reading, and Writing at ${currentBranch?.name || 'KAPLA'}`}
          </p>
        </div>

        <div className="flex items-center gap-2 self-stretch sm:self-auto">
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 border border-slate-200">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                viewMode === 'table' ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('assessments.viewModeLog', 'Table View')}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                viewMode === 'cards' ? 'bg-white text-slate-900 shadow-2xs font-semibold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('assessments.viewModeCards', 'Card View')}
            </button>
          </div>

          {canCreateAssessment && (
            <button
              type="button"
              onClick={() => {
                if (!form.student_id && students.length > 0) {
                  const s = students[0];
                  setForm((prev) => ({
                    ...prev,
                    student_id: s.id,
                    class_id: s.current_class_id || '',
                  }));
                }
                setShowModal(true);
              }}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-[#043264] hover:bg-[#012147] transition-colors cursor-pointer"
            >
              + {t('assessments.addBtn', 'Add Assessment')}
            </button>
          )}
        </div>
      </div>

      {/* UNIFIED CLEAN WHITE STATS CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            {'Total Assessments'}
          </span>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{stats.total}</div>
          <span className="text-[11px] text-slate-500">
            {'Evaluated cohort records'}
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            {'On Track & Above'}
          </span>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">{stats.safeCount}</span>
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
          </div>
          <span className="text-[11px] text-slate-500">
            {'Competency standards met'}
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            {'Academic Risk (< Level)'}
          </span>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">{stats.riskCount}</span>
            {stats.riskCount > 0 && <span className="w-2 h-2 rounded-full bg-rose-500" />}
          </div>
          <span className="text-[11px] text-slate-500">
            {'Requires intervention'}
          </span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            {'Progress Rate'}
          </span>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{stats.improvedRate}%</div>
          <span className="text-[11px] text-slate-500">
            {'Marked as Improved'}
          </span>
        </div>
      </div>

      {/* Primary Tab Selector (Completed vs Pending) */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3 rounded-xl border border-slate-200">
        <div className="inline-flex p-1 rounded-lg bg-slate-100 border border-slate-200">
          <button
            type="button"
            onClick={() => setAssessmentViewTab('completed')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              assessmentViewTab === 'completed'
                ? 'bg-white text-[#043264] shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Completed Assessments ({filteredAssessments.length})
          </button>

          <button
            type="button"
            onClick={() => setAssessmentViewTab('pending')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              assessmentViewTab === 'pending'
                ? 'bg-white text-[#043264] shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            <span>Pending Students to Assess ({pendingStudents.length})</span>
          </button>

          {canCreateAssessment && (
            <button
              type="button"
              onClick={() => setAssessmentViewTab('batch')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                assessmentViewTab === 'batch'
                  ? 'bg-white text-[#043264] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#043264]" />
              <span>Class Batch Grid</span>
            </button>
          )}
        </div>

        {/* Month Selector for Pending Students */}
        <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
          <Calendar className="w-4 h-4 text-slate-500" />
          <span className="text-xs font-semibold text-slate-600">Target Month:</span>
          <select
            value={targetMonth}
            onChange={(e) => setTargetMonth(e.target.value)}
            className="bg-transparent text-xs font-bold text-[#043264] focus:outline-none cursor-pointer"
          >
            {recentMonthOptions.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
            <option value="all">All Months</option>
          </select>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between text-xs font-medium ${
            notice.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-slate-400 hover:text-slate-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ==================================================================== */}
      {/* FILTER CONTROLS (DotB style: Date Range, Class, Risky, Progress) */}
      {/* ==================================================================== */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          {/* Search */}
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={
                'Search by student name, code, period, assessor...'
              }
              className="w-full pl-9 pr-4 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#043264]/20"
            />
          </div>

          {/* Quick Filters */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:flex lg:flex-wrap items-center gap-2">
            {/* Class filter */}
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#043264]/20"
            >
              <option value="all">{isTeacher ? 'All Assigned Classes' : t('students.allClasses', 'All Classes')}</option>
              {displayedClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.level})
                </option>
              ))}
            </select>

            {/* Academic Risk filter (Image 7) */}
            <select
              value={riskFilter}
              onChange={(e) => setRiskFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#043264]/20 font-medium"
            >
              <option value="all">{'All Risk Levels'}</option>
              <option value="risk">{'Academic Risk (Below Level)'}</option>
              <option value="safe">{'On Track & Above'}</option>
            </select>

            {/* Progress vs Previous filter (Image 9) */}
            <select
              value={progressFilter}
              onChange={(e) => setProgressFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#043264]/20 font-medium"
            >
              <option value="all">{'All Progress'}</option>
              <option value="Improved">{'Improved'}</option>
              <option value="Maintained">{'Maintained'}</option>
              <option value="Needs Attention">{'Needs Attention'}</option>
              <option value="First Assessment">{'First Assessment'}</option>
            </select>

            {/* Month shortcut filter (Image 8) */}
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#043264]/20"
            >
              <option value="all">{'All Months'}</option>
              <option value="this_month">{'This Month'}</option>
              <option value="last_month">{'Last Month'}</option>
            </select>
          </div>
        </div>

        {/* Date Range Row (DotB style date filter) */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 text-xs text-slate-600">
          <div className="flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <span className="font-medium text-slate-500">{'Date (From):'}</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-2 py-1 rounded-md border border-slate-200 text-xs bg-white"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className="font-medium text-slate-500">{'Date (To):'}</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-2 py-1 rounded-md border border-slate-200 text-xs bg-white"
            />
          </div>

          {(dateFrom || dateTo || monthFilter !== 'all' || riskFilter !== 'all' || progressFilter !== 'all' || classFilter !== 'all' || searchTerm) && (
            <button
              type="button"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
                setMonthFilter('all');
                setRiskFilter('all');
                setProgressFilter('all');
                setClassFilter('all');
                setSearchTerm('');
              }}
              className="text-[#026fd7] hover:underline font-medium text-xs ml-auto"
            >
              {'Reset All Filters'}
            </button>
          )}
        </div>
      </div>

      {/* ==================================================================== */}
      {/* VIEW: CLASS BATCH ASSESSMENT GRID (FAST MODE OPTION) */}
      {/* ==================================================================== */}
      {assessmentViewTab === 'batch' ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-col lg:flex-row lg:items-end justify-between gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">
                  Select Class
                </label>
                <select
                  value={batchClassId}
                  onChange={(e) => setBatchClassId(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-medium bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#043264]/15 focus:border-[#043264]"
                >
                  <option value="">-- Choose a class --</option>
                  {displayedClasses.map((cls) => {
                    const count = students.filter((s) => s.current_class_id === cls.id && s.status !== 'dropped').length;
                    return (
                      <option key={cls.id} value={cls.id}>
                        {cls.name} ({count} students)
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">
                  Assessment Period
                </label>
                <input
                  type="text"
                  value={batchPeriod}
                  onChange={(e) => setBatchPeriod(e.target.value)}
                  placeholder="e.g., Monthly Evaluation"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#043264]/15 focus:border-[#043264]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wider mb-1">
                  Assessment Date
                </label>
                <input
                  type="date"
                  value={batchDate}
                  onChange={(e) => setBatchDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#043264]/15 focus:border-[#043264]"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setBatchRows((prev) => {
                    const next = { ...prev };
                    batchClassStudents.forEach((stu) => {
                      if (next[stu.id]) {
                        next[stu.id] = {
                          ...next[stu.id],
                          listening_level: 'On Track',
                          speaking_level: 'On Track',
                          reading_level: 'On Track',
                          writing_level: 'On Track',
                          progress_status: 'Improved',
                        };
                      }
                    });
                    return next;
                  });
                }}
                className="px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Set All On Track
              </button>
              <button
                type="button"
                disabled={batchSaving || batchClassStudents.filter((s) => batchRows[s.id]?.selected).length === 0}
                onClick={handleBatchSave}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#043264] hover:bg-[#012147] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {batchSaving
                  ? 'Saving...'
                  : `Save Selected (${batchClassStudents.filter((s) => batchRows[s.id]?.selected).length})`}
              </button>
            </div>
          </div>

          {!batchClassId ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Select a class above to evaluate all enrolled students in a single grid.
            </div>
          ) : batchClassStudents.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No active students found in this class.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3 w-10">
                      <input
                        type="checkbox"
                        checked={
                          batchClassStudents.length > 0 &&
                          batchClassStudents.every((s) => batchRows[s.id]?.selected)
                        }
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setBatchRows((prev) => {
                            const next = { ...prev };
                            batchClassStudents.forEach((stu) => {
                              if (next[stu.id]) next[stu.id] = { ...next[stu.id], selected: checked };
                            });
                            return next;
                          });
                        }}
                        className="rounded border-slate-300 text-[#043264] focus:ring-[#043264]"
                      />
                    </th>
                    <th className="py-2.5 px-3">Student</th>
                    <th className="py-2.5 px-2">Listening</th>
                    <th className="py-2.5 px-2">Speaking</th>
                    <th className="py-2.5 px-2">Reading</th>
                    <th className="py-2.5 px-2">Writing</th>
                    <th className="py-2.5 px-2">Progress</th>
                    <th className="py-2.5 px-3">Notes (Optional)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {batchClassStudents.map((stu) => {
                    const row = batchRows[stu.id];
                    if (!row) return null;
                    const alreadyDone = evaluatedStudentIdsForBatchMonth.has(stu.id);
                    const hasRisk =
                      row.listening_level === 'Below Level' ||
                      row.speaking_level === 'Below Level' ||
                      row.reading_level === 'Below Level' ||
                      row.writing_level === 'Below Level';
                    return (
                      <tr
                        key={stu.id}
                        className={`transition-colors ${
                          row.selected ? (hasRisk ? 'bg-rose-50/40' : 'bg-white') : 'bg-slate-50/50 opacity-65'
                        }`}
                      >
                        <td className="py-2.5 px-3">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={(e) =>
                              setBatchRows((prev) => ({
                                ...prev,
                                [stu.id]: { ...prev[stu.id], selected: e.target.checked },
                              }))
                            }
                            className="rounded border-slate-300 text-[#043264] focus:ring-[#043264]"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-slate-900">{stu.full_name}</span>
                            {stu.nickname && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                                {stu.nickname}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-[10px] font-mono text-slate-500">{stu.student_code}</span>
                            {alreadyDone && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Evaluated
                              </span>
                            )}
                            {hasRisk && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                                Risk
                              </span>
                            )}
                          </div>
                        </td>
                        {(['listening_level', 'speaking_level', 'reading_level', 'writing_level'] as const).map(
                          (field) => (
                            <td key={field} className="py-2.5 px-2">
                              <select
                                value={row[field]}
                                onChange={(e) => {
                                  const val = e.target.value as SkillCompetencyLevel;
                                  setBatchRows((prev) => ({
                                    ...prev,
                                    [stu.id]: {
                                      ...prev[stu.id],
                                      selected: true,
                                      [field]: val,
                                      progress_status:
                                        val === 'Below Level' ? 'Needs Attention' : prev[stu.id].progress_status,
                                    },
                                  }));
                                }}
                                className={`w-28 px-2 py-1.5 text-[11px] font-medium rounded-lg border focus:outline-none focus:border-[#043264] ${
                                  row[field] === 'Below Level'
                                    ? 'bg-rose-50 border-rose-300 text-rose-800'
                                    : row[field] === 'Above Level'
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                    : 'bg-white border-slate-200 text-slate-700'
                                }`}
                              >
                                <option value="On Track">On Track</option>
                                <option value="Above Level">Above Level</option>
                                <option value="Below Level">Below Level</option>
                                <option value="N/A">N/A</option>
                              </select>
                            </td>
                          )
                        )}
                        <td className="py-2.5 px-2">
                          <select
                            value={row.progress_status}
                            onChange={(e) =>
                              setBatchRows((prev) => ({
                                ...prev,
                                [stu.id]: {
                                  ...prev[stu.id],
                                  selected: true,
                                  progress_status: e.target.value as ProgressEvaluation,
                                },
                              }))
                            }
                            className="w-32 px-2 py-1.5 text-[11px] font-medium bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#043264]"
                          >
                            <option value="Improved">Improved</option>
                            <option value="Same">Same</option>
                            <option value="Needs Attention">Needs Attention</option>
                          </select>
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            value={row.progress_notes}
                            onChange={(e) =>
                              setBatchRows((prev) => ({
                                ...prev,
                                [stu.id]: {
                                  ...prev[stu.id],
                                  selected: true,
                                  progress_notes: e.target.value,
                                },
                              }))
                            }
                            placeholder="Optional teacher note..."
                            className="w-44 px-2.5 py-1.5 text-[11px] bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#043264]"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : assessmentViewTab === 'pending' ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-4 bg-amber-50/70 border-b border-amber-200/70 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600 shrink-0" />
              <span className="text-xs font-bold text-amber-900">
                Pending Monthly Evaluation • {targetMonth === 'all' ? 'All Months' : targetMonth} ({pendingStudents.length} Students)
              </span>
            </div>
            <span className="text-[11px] text-amber-700">
              Click &quot;Assess Student&quot; to submit Cambridge &amp; Oxford competency report
            </span>
          </div>

          {loading ? (
            <div className="p-12 text-center text-xs text-slate-500">Loading student list...</div>
          ) : pendingStudents.length === 0 ? (
            <div className="p-12 text-center">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
              <h4 className="text-sm font-semibold text-slate-800">
                All Students Evaluated for {targetMonth}!
              </h4>
              <p className="text-xs text-slate-500 mt-1">
                Zero pending assessments remaining. All enrolled students have their Cambridge evaluations recorded.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Student ID &amp; Name</th>
                    <th className="py-3 px-4">Class &amp; Level</th>
                    <th className="py-3 px-4">Parent Contact</th>
                    <th className="py-3 px-4">Assigned HRT</th>
                    <th className="py-3 px-4">Tuition Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pendingStudents.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => setSelectedStudentForProfile(s)}
                            className="w-7 h-7 rounded-full bg-amber-100 text-amber-900 font-bold text-xs flex items-center justify-center hover:scale-105 transition-transform"
                          >
                            {s.full_name.charAt(0)}
                          </button>
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => setSelectedStudentForProfile(s)}
                                className="font-semibold text-slate-900 hover:text-[#026fd7] hover:underline text-left"
                              >
                                {s.full_name}
                              </button>
                              {s.nickname && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                                  {s.nickname}
                                </span>
                              )}
                            </div>
                            <span className="font-mono text-[11px] text-slate-500">{s.student_code}</span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        {s.current_class ? (
                          <div>
                            <span className="font-semibold text-slate-800">{s.current_class.name}</span>
                            <div className="text-[11px] text-slate-500">{s.current_class.level}</div>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">Unassigned</span>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800">{tDb(s.parent_name)}</div>
                        <span className="font-mono text-[11px] text-slate-500">{s.parent_phone}</span>
                      </td>

                      <td className="py-3 px-4 text-slate-700">
                        {s.assigned_hrt?.full_name || s.effective_hrt_name || 'Class Default'}
                      </td>

                      <td className="py-3 px-4">
                        <span className="font-mono text-[11px] text-slate-700">
                          {s.tuition_expiry_date && !s.tuition_expiry_date.startsWith('1970-01-01')
                            ? s.tuition_expiry_date
                            : 'Not set'}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setForm((prev) => ({
                              ...prev,
                              student_id: s.id,
                              class_id: s.current_class_id || '',
                              assessment_date: targetMonth !== 'all' ? `${targetMonth}-15` : new Date().toISOString().split('T')[0],
                              period: targetMonth !== 'all' ? `Monthly Eval ${targetMonth}` : 'Monthly Evaluation',
                            }));
                            setShowModal(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#043264] hover:bg-[#012147] text-white transition-all shadow-xs cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Assess Student</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : viewMode === 'table' ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
          {loading ? (
            <div className="p-12 text-center text-xs text-slate-500">
              {'Loading assessment records...'}
            </div>
          ) : filteredAssessments.length === 0 ? (
            <div className="p-12 text-center">
              <ClipboardCheck className="w-10 h-10 text-slate-400 mx-auto mb-2" />
              <h4 className="text-sm font-semibold text-slate-800">
                {'No Assessments Found'}
              </h4>
              <p className="text-xs text-slate-500 mt-1">
                {'Adjust your filter criteria or record a new 4-skill assessment.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="py-3 px-4">{'Date'}</th>
                    <th className="py-3 px-4">{'Student'}</th>
                    <th className="py-3 px-4">{'Class & Level'}</th>
                    <th className="py-3 px-4">{'Term'}</th>
                    <th className="py-3 px-4">{'4-Skill Competencies'}</th>
                    <th className="py-3 px-4">{'Progress'}</th>
                    <th className="py-3 px-4">{'Risk Status'}</th>
                    <th className="py-3 px-4">{'Assessed By'}</th>
                    <th className="py-3 px-4 text-right">{'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAssessments.map((a) => {
                    const prog = a.progress_status || (a.has_academic_risk ? 'Needs Attention' : 'Improved');
                    const studentObj = a.student || students.find((s) => s.id === a.student_id);

                    return (
                      <tr key={a.id} className="hover:bg-slate-50/70 transition-colors">
                        {/* Date */}
                        <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">
                          {a.assessment_date}
                        </td>

                        {/* Student Name (Clickable to open profile logcall) */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => studentObj && setSelectedStudentForProfile(studentObj)}
                              className="w-7 h-7 rounded-full bg-blue-100 text-[#043264] font-bold text-xs flex items-center justify-center hover:scale-105 transition-transform"
                            >
                              {(a.student?.full_name || 'H').charAt(0)}
                            </button>
                            <div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => studentObj && setSelectedStudentForProfile(studentObj)}
                                  className="font-semibold text-slate-900 hover:text-[#026fd7] hover:underline text-left"
                                >
                                  {a.student?.full_name || 'Student'}
                                </button>
                                {(a.student?.nickname || studentObj?.nickname) && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                                    {a.student?.nickname || studentObj?.nickname}
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] font-mono text-slate-500 font-semibold">
                                {a.student?.student_code || '---'}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Class */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-medium text-slate-800">{a.class?.name || 'PH-Starters-01'}</div>
                          <div className="text-[11px] text-slate-500">{a.class?.level || 'Starters'}</div>
                        </td>

                        {/* Term */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
                            {tDb(a.period)}
                          </span>
                        </td>

                        {/* 4 Skills Competencies Badges */}
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {renderSkillBadge('L', a.listening_level, a.listening_score)}
                            {renderSkillBadge('S', a.speaking_level, a.speaking_score)}
                            {renderSkillBadge('R', a.reading_level, a.reading_score)}
                            {renderSkillBadge('W', a.writing_level, a.writing_score)}
                          </div>
                        </td>

                        {/* Progress vs Previous */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                              prog === 'Improved'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : prog === 'Maintained'
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {prog}
                          </span>
                        </td>

                        {/* Risk status */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          {a.has_academic_risk ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                              <AlertTriangle className="w-3 h-3 text-rose-600" />
                              {'Risk'}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              {'On Track'}
                            </span>
                          )}
                        </td>

                        {/* Assessed By */}
                        <td className="py-3 px-4 whitespace-nowrap text-slate-600">
                          {a.assessed_by_name || 'Minh'}
                        </td>

                        {/* Actions */}
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {canCreateAssessment && (
                              <button
                                type="button"
                                title="Edit Assessment"
                                onClick={() => handleOpenEditAssessment(a)}
                                className="px-2 py-1 rounded-lg text-[11px] font-medium text-slate-600 hover:text-[#043264] bg-white hover:bg-slate-50 border border-slate-200 transition-colors cursor-pointer"
                              >
                                Edit
                              </button>
                            )}

                            {studentObj && (
                              <button
                                type="button"
                                title={'Open Student Profile & Logcall'}
                                onClick={() => setSelectedStudentForProfile(studentObj)}
                                className="p-1.5 rounded-lg text-slate-600 hover:text-[#043264] hover:bg-blue-50 transition-colors"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                            )}

                            {a.has_academic_risk && onNavigateToIntervention && (
                              <button
                                type="button"
                                title={'Create Intervention Ticket'}
                                onClick={() =>
                                  onNavigateToIntervention(
                                    a.student_id,
                                    a.id,
                                    `Weak skills: ${a.weaknesses || 'Academic intervention required'}`
                                  )
                                }
                                className="p-1.5 rounded-lg text-rose-700 hover:bg-rose-50 border border-rose-200 transition-colors"
                              >
                                <Plus className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* ==================================================================== */
        /* VIEW MODE 2: CARDS VIEW */
        /* ==================================================================== */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {loading ? (
            <div className="col-span-2 p-12 text-center text-xs text-slate-500">
              {'Loading assessments...'}
            </div>
          ) : filteredAssessments.length === 0 ? (
            <div className="col-span-2 p-12 text-center bg-white rounded-xl border border-slate-200">
              <ClipboardCheck className="w-10 h-10 text-slate-400 mx-auto mb-2" />
              <h4 className="text-sm font-semibold text-slate-800">
                {'No Assessments Found'}
              </h4>
              <p className="text-xs text-slate-500 mt-1">
                {'Add the first 4-skill assessment for this class cohort.'}
              </p>
            </div>
          ) : (
            filteredAssessments.map((a) => {
              const studentObj = a.student || students.find((s) => s.id === a.student_id);

              return (
                <div
                  key={a.id}
                  className={`p-5 rounded-2xl border transition-shadow bg-white flex flex-col justify-between ${
                    a.has_academic_risk
                      ? 'border-rose-300 shadow-xs ring-1 ring-rose-200'
                      : 'border-slate-200 hover:shadow-xs'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => studentObj && setSelectedStudentForProfile(studentObj)}
                            className="font-bold text-slate-900 text-sm hover:text-[#026fd7] hover:underline text-left cursor-pointer"
                          >
                            {a.student?.full_name || ('Student')}
                          </button>
                          {(a.student?.nickname || studentObj?.nickname) && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                              {a.student?.nickname || studentObj?.nickname}
                            </span>
                          )}
                          <span className="text-[11px] text-slate-500 font-mono">
                            ({a.class?.name || ('Class')})
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {tDb(a.period)} • {'Date: '}
                          {a.assessment_date}
                          {a.progress_status && ` • ${a.progress_status}`}
                        </div>
                      </div>

                      {a.has_academic_risk ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                          <AlertTriangle className="w-3 h-3 text-rose-600" />
                          {'Academic Risk'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                          {'Standard Progress'}
                        </span>
                      )}
                    </div>

                    {/* 4 Skills Competency Badges Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 my-4">
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/60 text-center">
                        <span className="text-[10px] font-semibold text-slate-500 block mb-1">
                          {'Listening'}
                        </span>
                        {renderSkillBadge('', a.listening_level, a.listening_score)}
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/60 text-center">
                        <span className="text-[10px] font-semibold text-slate-500 block mb-1">
                          {'Speaking'}
                        </span>
                        {renderSkillBadge('', a.speaking_level, a.speaking_score)}
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/60 text-center">
                        <span className="text-[10px] font-semibold text-slate-500 block mb-1">
                          {'Reading'}
                        </span>
                        {renderSkillBadge('', a.reading_level, a.reading_score)}
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/60 text-center">
                        <span className="text-[10px] font-semibold text-slate-500 block mb-1">
                          {'Writing'}
                        </span>
                        {renderSkillBadge('', a.writing_level, a.writing_score)}
                      </div>
                    </div>

                    {/* Notes */}
                    <div className="space-y-1.5 text-xs text-slate-600">
                      {a.strengths && (
                        <p>
                          <strong className="text-emerald-700">
                            {'Strengths: '}
                          </strong>
                          {tDb(a.strengths)}
                        </p>
                      )}
                      {a.weaknesses && (
                        <p>
                          <strong className="text-rose-700">
                            {'Areas for Growth: '}
                          </strong>
                          {tDb(a.weaknesses)}
                        </p>
                      )}
                      {a.progress_notes && (
                        <p className="text-[11px] text-slate-500 italic">"{tDb(a.progress_notes)}"</p>
                      )}
                    </div>
                  </div>

                  <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">
                      {'Assessed by: '}
                      {a.assessed_by_name}
                    </span>

                    <div className="inline-flex items-center gap-2">
                      {canCreateAssessment && (
                        <button
                          type="button"
                          onClick={() => handleOpenEditAssessment(a)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-[#043264] hover:text-[#043264] transition-colors cursor-pointer"
                        >
                          Edit
                        </button>
                      )}

                      {studentObj && (
                        <button
                          type="button"
                          onClick={() => setSelectedStudentForProfile(studentObj)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {'Profile'}
                        </button>
                      )}

                      {a.has_academic_risk && onNavigateToIntervention && (
                        <button
                          type="button"
                          onClick={() =>
                            onNavigateToIntervention(
                              a.student_id,
                              a.id,
                              `Weak skills: ${a.weaknesses || 'Academic intervention required'}`
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          {'Open Ticket'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: ADD 4-SKILL ASSESSMENT (EXACTLY MATCHING CUSTOMER IMAGE 2 & 9) */}
      {/* ==================================================================== */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base">
                {t('assessments.modalTitle', 'Add 4-Skill Assessment')}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4 pt-4 text-xs">
              {/* SECTION 1: Searchable & Class-Filtered Student Selection * */}
              <div>
                <label className="block font-semibold text-slate-800 mb-1.5">
                  {t('assessments.studentSelection', 'Select Student (Filter by Class or Search Name)')}
                  <span className="text-rose-500 ml-0.5">*</span>
                </label>
                <StudentSelector
                  students={students}
                  classes={displayedClasses}
                  value={form.student_id}
                  onChange={handleStudentSelect}
                  required
                  placeholder="Search student by name, nickname, code, or class..."
                />
              </div>

              {/* SECTION 2: Term *, Date *, Progress vs Previous (Exact look of Image 2) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('assessments.term', 'Term *')}
                  </label>
                  <select
                    value={form.period}
                    onChange={(e) => setForm({ ...form, period: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-medium"
                  >
                    <option value="Mid-Term">Mid-Term</option>
                    <option value="Final-Term">Final-Term</option>
                    <option value="Monthly Assessment">Monthly Assessment</option>
                    <option value="Semester 1 - Midterm">Semester 1 - Midterm</option>
                    <option value="Semester 1 - Final">Semester 1 - Final</option>
                    <option value="Semester 2 - Midterm">Semester 2 - Midterm</option>
                    <option value="Semester 2 - Final">Semester 2 - Final</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('assessments.date', 'Date *')}
                  </label>
                  <input
                    type="date"
                    required
                    value={form.assessment_date}
                    onChange={(e) => setForm({ ...form, assessment_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-medium"
                  >
                  </input>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('assessments.progressVsPrevious', 'Progress vs Previous')}
                  </label>
                  <select
                    value={form.progress_status}
                    onChange={(e) => setForm({ ...form, progress_status: e.target.value as ProgressEvaluation })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white font-medium"
                  >
                    <option value="Improved">Improved</option>
                    <option value="Maintained">Maintained</option>
                    <option value="Needs Attention">Needs Attention</option>
                    <option value="First Assessment">First Assessment</option>
                  </select>
                </div>
              </div>

              {/* SECTION 3: Skill Competency Levels (3 Levels & N/A) * (Exact look of Image 2) */}
              <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200 space-y-3">
                <span className="font-bold text-slate-800 block text-xs">
                  {t('assessments.competencyLevels', 'Skill Competency Levels (3 Levels & N/A) *')}
                </span>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {/* Listening */}
                  <div>
                    <label className="block font-medium text-slate-600 mb-1">
                      {t('assessments.listening', 'Listening')}
                    </label>
                    <select
                      value={form.listening_level}
                      onChange={(e) => setForm({ ...form, listening_level: e.target.value as SkillCompetencyLevel })}
                      className={`w-full px-2.5 py-2 rounded-lg border text-xs font-semibold bg-white ${
                        form.listening_level === 'Below Level'
                          ? 'border-rose-300 text-rose-700'
                          : form.listening_level === 'On Track'
                          ? 'border-emerald-300 text-emerald-800'
                          : 'border-slate-200 text-slate-800'
                      }`}
                    >
                      <option value="Below Level">Below Level</option>
                      <option value="On Track">On Track</option>
                      <option value="Above Level">Above Level</option>
                      <option value="N/A">N/A</option>
                    </select>
                  </div>

                  {/* Speaking */}
                  <div>
                    <label className="block font-medium text-slate-600 mb-1">
                      {t('assessments.speaking', 'Speaking')}
                    </label>
                    <select
                      value={form.speaking_level}
                      onChange={(e) => setForm({ ...form, speaking_level: e.target.value as SkillCompetencyLevel })}
                      className={`w-full px-2.5 py-2 rounded-lg border text-xs font-semibold bg-white ${
                        form.speaking_level === 'Below Level'
                          ? 'border-rose-300 text-rose-700'
                          : form.speaking_level === 'On Track'
                          ? 'border-emerald-300 text-emerald-800'
                          : 'border-slate-200 text-slate-800'
                      }`}
                    >
                      <option value="Below Level">Below Level</option>
                      <option value="On Track">On Track</option>
                      <option value="Above Level">Above Level</option>
                      <option value="N/A">N/A</option>
                    </select>
                  </div>

                  {/* Reading */}
                  <div>
                    <label className="block font-medium text-slate-600 mb-1">
                      {t('assessments.reading', 'Reading')}
                    </label>
                    <select
                      value={form.reading_level}
                      onChange={(e) => setForm({ ...form, reading_level: e.target.value as SkillCompetencyLevel })}
                      className={`w-full px-2.5 py-2 rounded-lg border text-xs font-semibold bg-white ${
                        form.reading_level === 'Below Level'
                          ? 'border-rose-300 text-rose-700'
                          : form.reading_level === 'On Track'
                          ? 'border-emerald-300 text-emerald-800'
                          : 'border-slate-200 text-slate-800'
                      }`}
                    >
                      <option value="Below Level">Below Level</option>
                      <option value="On Track">On Track</option>
                      <option value="Above Level">Above Level</option>
                      <option value="N/A">N/A</option>
                    </select>
                  </div>

                  {/* Writing */}
                  <div>
                    <label className="block font-medium text-slate-600 mb-1">
                      {t('assessments.writing', 'Writing')}
                    </label>
                    <select
                      value={form.writing_level}
                      onChange={(e) => setForm({ ...form, writing_level: e.target.value as SkillCompetencyLevel })}
                      className={`w-full px-2.5 py-2 rounded-lg border text-xs font-semibold bg-white ${
                        form.writing_level === 'Below Level'
                          ? 'border-rose-300 text-rose-700'
                          : form.writing_level === 'On Track'
                          ? 'border-emerald-300 text-emerald-800'
                          : 'border-slate-200 text-slate-800'
                      }`}
                    >
                      <option value="Below Level">Below Level</option>
                      <option value="On Track">On Track</option>
                      <option value="Above Level">Above Level</option>
                      <option value="N/A">N/A</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* SECTION 4: Strengths & Weaknesses (Exact look of Image 2) */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('assessments.strengths', 'Strengths to Celebrate')}
                </label>
                <input
                  type="text"
                  value={form.strengths}
                  onChange={(e) => setForm({ ...form, strengths: e.target.value })}
                  placeholder={
                    'e.g. Confident natural pronunciation, active group engagement...'
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('assessments.weaknesses', 'Weaknesses to Address')}
                </label>
                <textarea
                  rows={2}
                  value={form.weaknesses}
                  onChange={(e) => setForm({ ...form, weaknesses: e.target.value })}
                  placeholder={
                    'e.g. Needs grammar support for simple present tense third person -s...'
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('assessments.progressNotes', 'Progress Notes / Next Steps')}
                </label>
                <textarea
                  rows={2}
                  value={form.progress_notes}
                  onChange={(e) => setForm({ ...form, progress_notes: e.target.value })}
                  placeholder={
                    'Teacher guidance, tutor recommendations, or parent notes...'
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                />
              </div>

              {/* Modal Footer */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium"
                >
                  {'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={submitting || !form.student_id}
                  className="px-4 py-2 rounded-xl text-white bg-[#043264] hover:bg-[#012147] font-semibold transition-colors disabled:opacity-50 shadow-xs"
                >
                  {submitting
                    ? ('Saving...')
                    : ('Save Assessment')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* EDIT EXISTING ASSESSMENT MODAL */}
      {/* ==================================================================== */}
      {editingAssessment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Edit Competency Assessment</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {editingAssessment.student?.full_name || 'Student'} • {editingAssessment.class?.name || 'Cohort'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingAssessment(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditAssessment} className="space-y-4 pt-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Period</label>
                  <input
                    type="text"
                    required
                    value={editForm.period}
                    onChange={(e) => setEditForm((p) => ({ ...p, period: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-[#043264]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Assessment Date</label>
                  <input
                    type="date"
                    required
                    value={editForm.assessment_date}
                    onChange={(e) => setEditForm((p) => ({ ...p, assessment_date: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-[#043264]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    { key: 'listening_level', label: 'Listening' },
                    { key: 'speaking_level', label: 'Speaking' },
                    { key: 'reading_level', label: 'Reading' },
                    { key: 'writing_level', label: 'Writing' },
                  ] as const
                ).map((skill) => (
                  <div key={skill.key}>
                    <label className="block font-semibold text-slate-700 mb-1">{skill.label}</label>
                    <select
                      value={editForm[skill.key]}
                      onChange={(e) =>
                        setEditForm((p) => ({
                          ...p,
                          [skill.key]: e.target.value as SkillCompetencyLevel,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#043264]"
                    >
                      <option value="Above Level">Above Level</option>
                      <option value="On Track">On Track</option>
                      <option value="Below Level">Below Level</option>
                      <option value="N/A">N/A</option>
                    </select>
                  </div>
                ))}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Overall Progress</label>
                <select
                  value={editForm.progress_status}
                  onChange={(e) =>
                    setEditForm((p) => ({ ...p, progress_status: e.target.value as ProgressEvaluation }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-[#043264]"
                >
                  <option value="Improved">Improved</option>
                  <option value="Same">Same</option>
                  <option value="Needs Attention">Needs Attention</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Strengths</label>
                  <input
                    type="text"
                    value={editForm.strengths}
                    onChange={(e) => setEditForm((p) => ({ ...p, strengths: e.target.value }))}
                    placeholder="Optional..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-[#043264]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Focus Areas / Weaknesses</label>
                  <input
                    type="text"
                    value={editForm.weaknesses}
                    onChange={(e) => setEditForm((p) => ({ ...p, weaknesses: e.target.value }))}
                    placeholder="Optional..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-[#043264]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Teacher Progress Notes</label>
                <textarea
                  rows={3}
                  value={editForm.progress_notes}
                  onChange={(e) => setEditForm((p) => ({ ...p, progress_notes: e.target.value }))}
                  placeholder="Teacher comments and recommendations..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:border-[#043264]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingAssessment(null)}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#043264] hover:bg-[#012147] disabled:opacity-50 cursor-pointer"
                >
                  {editSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* STUDENT PROFILE & LOGCALL MODAL (IMAGE 5 & 6) */}
      {/* ==================================================================== */}
      <StudentProfileModal
        student={selectedStudentForProfile}
        isOpen={Boolean(selectedStudentForProfile)}
        onClose={() => setSelectedStudentForProfile(null)}
        onOpenAddAssessment={
          canCreateAssessment
            ? (stu) => {
                setForm((prev) => ({
                  ...prev,
                  student_id: stu.id,
                  class_id: stu.current_class_id || '',
                }));
                setShowModal(true);
              }
            : undefined
        }
      />
    </div>
  );
};
