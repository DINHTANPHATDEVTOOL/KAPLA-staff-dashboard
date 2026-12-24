// ==============================================================================
// KAPLA Staff Dashboard — Staff & Classes · Roles & Assignments View
// Customer Reference: Images 1, 2, 3, 4
// 1. KAPLA PH Staff Directory with Assigned Classes & Add/Edit Staff Modals
// 2. Classes & Teaching Teams with Add/Edit Class Modals
// 3. Whole-Class Cascading Level & Class Code Advancement ("Thay đổi nguyên lớp")
// 4. Complete Teacher Authorization & Permission Scoping
// ==============================================================================

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Users,
  BookOpen,
  Plus,
  Pencil,
  X,
  CheckCircle2,
  AlertCircle,
  Building2,
  Calendar,
  Search,
  Trash2,
} from 'lucide-react';
import { Branch, ClassRoom, StaffDirectoryItem, StaffRole, ALL_STAFF_ROLES, ROLE_LABELS, Student, StudentAssessment } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { StudentService, AssessmentService, BranchService, subscribeToTableChanges } from '../../lib/supabase';

export const BranchesClassesView: React.FC = () => {
  const { currentBranch, availableBranches, switchBranch, refreshProfile, profile, activeRole } = useAuth();

  const isSysAdmin = profile?.system_role === 'system_admin';
  const isCM = activeRole === 'CM';
  const isHT = activeRole === 'Head Teacher' || (activeRole as string) === 'HT';
  const isSOO = (activeRole as string) === 'SOO';
  // Admin, CM, HT, SOO can manage staff and classes; teachers view in read-only
  const canManage = isSysAdmin || isCM || isHT || isSOO;

  const [staffList, setStaffList] = useState<StaffDirectoryItem[]>([]);
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [assessments, setAssessments] = useState<StudentAssessment[]>([]);
  const [branchesList, setBranchesList] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchStaff, setSearchStaff] = useState('');
  const [searchClass, setSearchClass] = useState('');

  // Center / Campus Modal State (System Admin ONLY)
  const [isAddingBranch, setIsAddingBranch] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [branchCode, setBranchCode] = useState('');
  const [branchName, setBranchName] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [branchPhone, setBranchPhone] = useState('');
  const [branchStatus, setBranchStatus] = useState<'active' | 'inactive'>('active');
  const [savingBranch, setSavingBranch] = useState(false);

  // Toast feedback
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Modals state
  const [editingClass, setEditingClass] = useState<ClassRoom | null>(null);
  const [isAddingClass, setIsAddingClass] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffDirectoryItem | null>(null);
  const [isAddingStaff, setIsAddingStaff] = useState(false);

  // Class Form State
  const [classCode, setClassCode] = useState('');
  const [classLevel, setClassLevel] = useState('');
  const [mainTeacherName, setMainTeacherName] = useState('');
  const [hrtName, setHrtName] = useState('');
  const [taName, setTaName] = useState('');
  const [schedule, setSchedule] = useState('');
  const [savingClass, setSavingClass] = useState(false);

  // Staff Form State
  const [staffFullName, setStaffFullName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffRole, setStaffRole] = useState<StaffRole>('Main Teacher');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffAssignedClasses, setStaffAssignedClasses] = useState<string[]>([]);
  const [staffClassSearch, setStaffClassSearch] = useState('');
  const [savingStaff, setSavingStaff] = useState(false);
  const [deletingStaff, setDeletingStaff] = useState<StaffDirectoryItem | null>(null);
  const [deletingStaffBusy, setDeletingStaffBusy] = useState(false);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const branchId = currentBranch?.id;
      const [staffData, classData, studentData, assessData, branchData] = await Promise.all([
        StudentService.getStaffList(branchId),
        StudentService.getClasses(branchId),
        StudentService.getStudents(branchId, profile?.id, isSysAdmin, true),
        AssessmentService.getAssessments(branchId),
        isSysAdmin ? BranchService.getBranches().catch(() => availableBranches) : Promise.resolve(availableBranches),
      ]);
      setStaffList(staffData);
      setClasses(classData);
      setStudents(studentData);
      setAssessments(assessData);
      setBranchesList(branchData);
    } catch (err) {
      console.error('Failed to load staff & classes:', err);
    } finally {
      setLoading(false);
    }
  }, [currentBranch?.id, profile?.id, isSysAdmin]);

  const currentMonthKey = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }, []);

  const staffWorkloadMap = useMemo(() => {
    const evaluatedIds = new Set(
      assessments.filter((a) => a.assessment_date?.startsWith(currentMonthKey)).map((a) => a.student_id)
    );
    const map = new Map<string, { classCount: number; studentCount: number; evaluatedCount: number; evalRate: number }>();
    staffList.forEach((st) => {
      const assignedClassSet = new Set((st.assigned_classes || []).map((n) => n.toLowerCase()));
      const stNameLower = st.full_name.trim().toLowerCase();
      const matchedStudents = students.filter((s) => {
        if (s.status === 'dropped') return false;
        const clsName = s.current_class?.name?.toLowerCase() || '';
        const matchByClass = clsName && assignedClassSet.has(clsName);
        const matchByHrt = st.is_auth_profile && s.assigned_hrt_id === st.id;
        const matchByTeacher = s.assigned_teacher_name?.trim().toLowerCase() === stNameLower;
        return matchByClass || matchByHrt || matchByTeacher;
      });
      const evalCount = matchedStudents.filter((s) => evaluatedIds.has(s.id)).length;
      const rate = matchedStudents.length > 0 ? Math.round((evalCount / matchedStudents.length) * 100) : 0;
      map.set(st.id, {
        classCount: st.assigned_classes?.length || 0,
        studentCount: matchedStudents.length,
        evaluatedCount: evalCount,
        evalRate: rate,
      });
    });
    return map;
  }, [staffList, students, assessments, currentMonthKey]);

  useEffect(() => {
    loadData();
    const unsubClasses = subscribeToTableChanges('classes', loadData);
    const unsubProfiles = subscribeToTableChanges('profiles', loadData);
    const unsubMemberships = subscribeToTableChanges('branch_memberships', loadData);
    const unsubSuppMeta = subscribeToTableChanges('supplementary_sessions', loadData);
    const unsubStudents = subscribeToTableChanges('students', loadData);
    const unsubAssess = subscribeToTableChanges('student_assessments', loadData);
    return () => {
      unsubClasses();
      unsubProfiles();
      unsubMemberships();
      unsubSuppMeta();
      unsubStudents();
      unsubAssess();
    };
  }, [loadData]);

  // Open Edit Class Modal
  const handleOpenEditClass = (cls: ClassRoom) => {
    setEditingClass(cls);
    setClassCode(cls.name || '');
    setClassLevel(cls.level || '');
    setMainTeacherName(cls.main_teacher_name || '');
    setHrtName(cls.default_hrt_name || '');
    setTaName(cls.ta_name || '');
    setSchedule(cls.schedule || '');
  };

  // Export Attendance / Class Roster (.xlsx) for a single class
  const handleExportClassRoster = async (cls: ClassRoom) => {
    const classStudents = students
      .filter((s) => s.current_class_id === cls.id && s.status !== 'dropped')
      .sort((a, b) => a.full_name.localeCompare(b.full_name));

    const XLSX = await import('xlsx');
    const rows =
      classStudents.length > 0
        ? classStudents.map((s, idx) => ({
            'No.': idx + 1,
            'Student ID': s.student_code,
            'Full Name': s.full_name,
            Nickname: s.nickname || '',
            Birthdate: s.date_of_birth || '',
            'Parent Name': s.parent_name || '',
            'Parent Phone': s.parent_phone || '',
            'Tuition Expiry':
              s.tuition_expiry_date && !s.tuition_expiry_date.startsWith('1970-01-01')
                ? s.tuition_expiry_date
                : 'N/A',
            'Assigned HRT': s.assigned_hrt?.full_name || cls.default_hrt_name || 'N/A',
            'Attendance / Notes': '',
          }))
        : [{ Note: `No active students currently enrolled in ${cls.name}` }];

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, cls.name.slice(0, 31));
    const dateStr = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `KAPLA_Roster_${cls.name.replace(/[^a-zA-Z0-9_-]/g, '_')}_${dateStr}.xlsx`);
    showToast(`Exported roster for ${cls.name} (${classStudents.length} students).`, 'success');
  };

  // Open Add Class Modal
  const handleOpenAddClass = () => {
    setIsAddingClass(true);
    setClassCode('');
    setClassLevel('Level 7');
    setMainTeacherName('');
    setHrtName('');
    setTaName('');
    setSchedule('Tue - Thu 19:00 - 20:50');
  };

  // Save Class (Handles Add & Edit with Whole-Class Cascade)
  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!classCode.trim()) {
      showToast('Class Code / Name is required.', 'error');
      return;
    }
    if (!classLevel.trim()) {
      showToast('Level is required.', 'error');
      return;
    }

    setSavingClass(true);
    try {
      // Find teacher and HRT IDs from staffList
      const teacherObj = staffList.find(
        (s) => s.full_name.toLowerCase() === mainTeacherName.trim().toLowerCase()
      );
      const hrtObj = staffList.find(
        (s) => s.full_name.toLowerCase() === hrtName.trim().toLowerCase()
      );
      const taObj = staffList.find(
        (s) => s.full_name.toLowerCase() === taName.trim().toLowerCase()
      );

      if (editingClass) {
        // CASCADING UPDATE: Modifying class code or level cascades across the whole class
        const result = await StudentService.updateClass(editingClass.id, {
          name: classCode.trim(),
          level: classLevel.trim(),
          main_teacher_id: teacherObj?.id,
          main_teacher_name: mainTeacherName.trim() || undefined,
          default_hrt_id: hrtObj?.id,
          default_hrt_name: hrtName.trim() || undefined,
          ta_id: taObj?.id,
          ta_name: taName.trim() || undefined,
          schedule: schedule.trim() || undefined,
        });

        const cascadeMsg =
          result.cascadedStudentsCount > 0
            ? ` Changes automatically cascaded to all ${result.cascadedStudentsCount} enrolled student(s).`
            : '';
        showToast(`Class "${classCode.trim()}" updated successfully.${cascadeMsg}`, 'success');
        setEditingClass(null);
      } else {
        // Create new class
        await StudentService.createClass({
          branch_id: currentBranch?.id || 'a0000000-0000-0000-0000-000000000001',
          name: classCode.trim(),
          level: classLevel.trim(),
          default_hrt_id: hrtObj?.id,
          default_hrt_name: hrtName.trim() || undefined,
          main_teacher_id: teacherObj?.id,
          main_teacher_name: mainTeacherName.trim() || undefined,
          ta_id: taObj?.id,
          ta_name: taName.trim() || undefined,
          schedule: schedule.trim() || 'Standard Class Schedule',
        });
        showToast(`Class cohort "${classCode.trim()}" created successfully.`, 'success');
        setIsAddingClass(false);
      }
      await loadData();
    } catch (err: any) {
      showToast(err?.message || 'Failed to save class cohort.', 'error');
    } finally {
      setSavingClass(false);
    }
  };

  // Open Edit Staff Modal
  const handleOpenEditStaff = (staff: StaffDirectoryItem) => {
    setEditingStaff(staff);
    setStaffFullName(staff.full_name || '');
    setStaffEmail(staff.email || '');
    setStaffRole(staff.role || 'Main Teacher');
    setStaffPhone(staff.phone || '');
    setStaffAssignedClasses(staff.assigned_classes || []);
    setStaffClassSearch('');
  };

  // Open Add Staff Modal
  const handleOpenAddStaff = () => {
    setIsAddingStaff(true);
    setStaffFullName('');
    setStaffEmail('');
    setStaffRole('Main Teacher');
    setStaffPhone('');
    setStaffAssignedClasses([]);
    setStaffClassSearch('');
  };

  const handleConfirmDeleteStaff = async () => {
    if (!deletingStaff) return;
    setDeletingStaffBusy(true);
    try {
      await StudentService.deleteStaffDirectoryItem(
        deletingStaff.id,
        currentBranch?.id || 'a0000000-0000-0000-0000-000000000001'
      );
      showToast(`Removed "${deletingStaff.full_name}" from Staff Directory.`, 'success');
      setDeletingStaff(null);
      await loadData();
    } catch (err: any) {
      showToast(err?.message || 'Failed to remove staff entry.', 'error');
    } finally {
      setDeletingStaffBusy(false);
    }
  };

  // Save Staff (Add & Edit)
  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffFullName.trim()) {
      showToast('Full Name is required.', 'error');
      return;
    }
    if (!staffEmail.trim()) {
      showToast('Email address is required.', 'error');
      return;
    }

    setSavingStaff(true);
    try {
      if (editingStaff) {
        await StudentService.updateStaffDirectory(editingStaff.id, {
          full_name: staffFullName.trim(),
          email: staffEmail.trim(),
          role: staffRole,
          phone: staffPhone.trim(),
          branch_id: currentBranch?.id || 'a0000000-0000-0000-0000-000000000001',
          assigned_classes: staffAssignedClasses,
        });
        showToast(`Staff member "${staffFullName.trim()}" updated successfully.`, 'success');
        setEditingStaff(null);
      } else {
        await StudentService.createStaff({
          full_name: staffFullName.trim(),
          email: staffEmail.trim(),
          role: staffRole,
          phone: staffPhone.trim(),
          branch_id: currentBranch?.id || 'a0000000-0000-0000-0000-000000000001',
          assigned_classes: staffAssignedClasses,
        });
        showToast(`Staff member "${staffFullName.trim()}" registered successfully.`, 'success');
        setIsAddingStaff(false);
      }
      await loadData();
    } catch (err: any) {
      showToast(err?.message || 'Failed to save staff member.', 'error');
    } finally {
      setSavingStaff(false);
    }
  };

  // Filter staff by search query
  const filteredStaff = useMemo(() => {
    if (!searchStaff.trim()) return staffList;
    const q = searchStaff.toLowerCase();
    return staffList.filter(
      (s) =>
        s.full_name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.role.toLowerCase().includes(q) ||
        s.assigned_classes.some((c) => c.toLowerCase().includes(q))
    );
  }, [staffList, searchStaff]);

  // Filter classes by search query
  const filteredClasses = useMemo(() => {
    if (!searchClass.trim()) return classes;
    const q = searchClass.toLowerCase();
    return classes.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.level.toLowerCase().includes(q) ||
        (c.main_teacher_name && c.main_teacher_name.toLowerCase().includes(q)) ||
        (c.default_hrt_name && c.default_hrt_name.toLowerCase().includes(q)) ||
        (c.schedule && c.schedule.toLowerCase().includes(q))
    );
  }, [classes, searchClass]);

  // Available teachers & HRTs for modal dropdowns
  const availableTeachers = useMemo(() => {
    return staffList.filter(
      (s) =>
        s.role === 'Main Teacher' ||
        s.role === 'Head Teacher' ||
        s.role === 'HT' ||
        s.role === 'Supplementary Teacher'
    );
  }, [staffList]);

  const availableHrts = useMemo(() => {
    return staffList.filter((s) => s.role === 'HRT');
  }, [staffList]);

  const availableTas = useMemo(() => {
    return staffList.filter((s) => s.role === 'TA');
  }, [staffList]);

  const handleOpenAddBranch = () => {
    if (!isSysAdmin) return;
    setEditingBranch(null);
    setBranchCode('');
    setBranchName('');
    setBranchAddress('');
    setBranchPhone('');
    setBranchStatus('active');
    setIsAddingBranch(true);
  };

  const handleOpenEditBranch = (branch: Branch) => {
    if (!isSysAdmin) return;
    setEditingBranch(branch);
    setBranchCode(branch.code);
    setBranchName(branch.name);
    setBranchAddress(branch.address || '');
    setBranchPhone(branch.phone || '');
    setBranchStatus(branch.status || 'active');
    setIsAddingBranch(true);
  };

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSysAdmin) {
      showToast('Only System Administrators can manage centers.', 'error');
      return;
    }
    if (!branchCode.trim() || !branchName.trim()) {
      showToast('Center code and name are required.', 'error');
      return;
    }
    setSavingBranch(true);
    try {
      if (editingBranch) {
        await BranchService.updateBranch(editingBranch.id, {
          code: branchCode,
          name: branchName,
          address: branchAddress,
          phone: branchPhone,
          status: branchStatus,
        });
        showToast(`Updated center "${branchName.trim()}".`, 'success');
      } else {
        await BranchService.createBranch({
          code: branchCode,
          name: branchName,
          address: branchAddress,
          phone: branchPhone,
          status: branchStatus,
        });
        showToast(`Created new center "${branchName.trim()}" (${branchCode.trim().toUpperCase()}).`, 'success');
      }
      setIsAddingBranch(false);
      setEditingBranch(null);
      await refreshProfile();
      await loadData();
    } catch (err: any) {
      showToast(err?.message || 'Failed to save center.', 'error');
    } finally {
      setSavingBranch(false);
    }
  };

  return (
    <div className="space-y-8 pb-12">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-lg border flex items-center gap-2.5 text-xs font-semibold animate-in fade-in slide-in-from-bottom-2 ${
            toast.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
              : 'bg-rose-50 text-rose-800 border-rose-300'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* Section 0: KAPLA Campus / Center Directory (System Admin ONLY) */}
      {/* -------------------------------------------------------------------- */}
      {isSysAdmin && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#026fd7]" />
                KAPLA Centers &amp; Campuses
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                  System Admin Only
                </span>
              </h3>
              <p className="text-xs text-slate-500">
                Add new KAPLA campuses or update center details. New centers are immediately available across staff onboarding and branch switching.
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenAddBranch}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl text-white bg-[#043264] hover:bg-[#012147] shadow-sm hover:shadow transition-all shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Center
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {branchesList.map((br) => {
              const isCurrent = currentBranch?.id === br.id;
              return (
                <div
                  key={br.id}
                  className={`bg-white rounded-2xl border p-4 shadow-xs flex flex-col justify-between gap-3 transition-all ${
                    isCurrent ? 'border-[#026fd7] ring-1 ring-blue-100' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="inline-block font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                          {br.code}
                        </span>
                        <h4 className="text-sm font-bold text-slate-900 mt-1.5 truncate">{br.name}</h4>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                          br.status === 'active'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}
                      >
                        {br.status === 'active' ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    {br.address && (
                      <p className="text-[11px] text-slate-500 line-clamp-2">{br.address}</p>
                    )}
                    {br.phone && (
                      <p className="text-[11px] text-slate-500 font-mono">{br.phone}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    {isCurrent ? (
                      <span className="text-[11px] font-semibold text-[#026fd7]">Currently Viewing</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => switchBranch(br.id)}
                        className="text-[11px] font-semibold text-slate-600 hover:text-[#026fd7] cursor-pointer"
                      >
                        Switch to Center &rarr;
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenEditBranch(br)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-white hover:text-[#026fd7] hover:bg-blue-50 border border-slate-200 hover:border-blue-200 rounded-lg transition-all cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      Edit
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* Section 1: Campus Staff Directory */}
      {/* -------------------------------------------------------------------- */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-[#026fd7]" />
              {currentBranch?.name || 'KAPLA'} Staff Directory
            </h3>
            <p className="text-xs text-slate-500">
              Teaching faculty, homeroom educators, and class assignments at {currentBranch?.name || 'this campus'}.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search staff or class..."
                value={searchStaff}
                onChange={(e) => setSearchStaff(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#026fd7] w-48 transition-all"
              />
            </div>

            {/* Add Staff / Teacher Button: Only for authorized roles */}
            {canManage && (
              <button
                type="button"
                onClick={handleOpenAddStaff}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl text-white bg-[#026fd7] hover:bg-[#025cb3] shadow-sm hover:shadow transition-all shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                + Add Staff / Teacher
              </button>
            )}
          </div>
        </div>

        {/* Staff Table */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading staff directory...</div>
          ) : filteredStaff.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No staff members found matching criteria.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                    <th className="py-3 px-3 text-center w-11">No.</th>
                    <th className="py-3 px-5">Full Name</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Email</th>
                    <th className="py-3 px-4">Assigned Classes</th>
                    <th className="py-3 px-4">Workload ({currentMonthKey})</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStaff.map((staff, idx) => (
                    <tr key={staff.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-3 text-center font-mono text-[11px] font-semibold text-slate-400 tabular-nums whitespace-nowrap">
                        {idx + 1}
                      </td>
                      <td className="py-3.5 px-5 font-bold text-slate-900 whitespace-nowrap">
                        {staff.full_name}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`font-medium ${
                            staff.role === 'Main Teacher'
                              ? 'text-[#026fd7]'
                              : staff.role === 'Head Teacher' || staff.role === 'HT'
                              ? 'text-indigo-600 font-semibold'
                              : staff.role === 'CM'
                              ? 'text-sky-700 font-bold'
                              : staff.role === 'HRT'
                              ? 'text-emerald-700'
                              : 'text-slate-700'
                          }`}
                        >
                          {staff.role}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-600">
                        {staff.email}
                      </td>
                      <td className="py-3.5 px-4">
                        {staff.assigned_classes && staff.assigned_classes.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5 items-center">
                            {staff.assigned_classes.map((clsName) => (
                              <span
                                key={clsName}
                                className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono font-medium bg-slate-100 text-slate-800 border border-slate-200"
                              >
                                {clsName}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-400 font-medium">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        {(() => {
                          const wl = staffWorkloadMap.get(staff.id);
                          if (!wl || wl.studentCount === 0) {
                            return <span className="text-slate-400 text-[11px]">0 students</span>;
                          }
                          return (
                            <div className="min-w-[125px] space-y-1">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-semibold text-slate-800 tabular-nums">
                                  {wl.studentCount} stu
                                </span>
                                <span className="text-slate-500 tabular-nums">
                                  {wl.evaluatedCount}/{wl.studentCount} ({wl.evalRate}%)
                                </span>
                              </div>
                              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    wl.evalRate >= 80
                                      ? 'bg-emerald-500'
                                      : wl.evalRate >= 40
                                      ? 'bg-[#043264]'
                                      : 'bg-amber-500'
                                  }`}
                                  style={{ width: `${Math.min(100, wl.evalRate)}%` }}
                                />
                              </div>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {canManage ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEditStaff(staff)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-white hover:text-[#026fd7] hover:bg-blue-50 border border-slate-200 hover:border-blue-200 rounded-lg transition-all cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              Edit
                            </button>
                            {!staff.is_auth_profile && (isSysAdmin || isCM) && (
                              <button
                                type="button"
                                onClick={() => setDeletingStaff(staff)}
                                title="Remove directory entry"
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-rose-600 bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 rounded-lg transition-all cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-300 text-[11px]">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* -------------------------------------------------------------------- */}
      {/* Section 2: Classes & Teaching Teams */}
      {/* -------------------------------------------------------------------- */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#026fd7]" />
              Classes & Teaching Teams
            </h3>
            <p className="text-xs text-slate-500">
              Classroom cohorts, level assignments, and designated teaching faculty teams.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search class cohort..."
                value={searchClass}
                onChange={(e) => setSearchClass(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#026fd7] w-48 transition-all"
              />
            </div>

            {/* Add Class Button: Only for authorized roles */}
            {canManage && (
              <button
                type="button"
                onClick={handleOpenAddClass}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl text-white bg-[#026fd7] hover:bg-[#025cb3] shadow-sm hover:shadow transition-all shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                + Add Class
              </button>
            )}
          </div>
        </div>

        {/* Classes Table */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-400">Loading classes...</div>
          ) : filteredClasses.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No classroom cohorts found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                    <th className="py-3 px-3 text-center w-11">No.</th>
                    <th className="py-3 px-5">Class Code / Name</th>
                    <th className="py-3 px-4">Level</th>
                    <th className="py-3 px-4">Main Teacher</th>
                    <th className="py-3 px-4">HRT / TA</th>
                    <th className="py-3 px-4">Schedule</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredClasses.map((cls, idx) => {
                    const hrtOrTa = [cls.default_hrt_name, cls.ta_name]
                      .filter(Boolean)
                      .join(' / ');

                    return (
                      <tr key={cls.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-3 text-center font-mono text-[11px] font-semibold text-slate-400 tabular-nums whitespace-nowrap">
                          {idx + 1}
                        </td>
                        <td className="py-3.5 px-5 font-bold text-slate-900 font-mono whitespace-nowrap">
                          {cls.name}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-[#043264]">
                          {cls.level}
                        </td>
                        <td className="py-3.5 px-4 text-slate-800 font-medium">
                          {cls.main_teacher_name || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-slate-700">
                          {hrtOrTa || '—'}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600">
                          {cls.schedule || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleExportClassRoster(cls)}
                              title="Export class student roster to Excel (.xlsx)"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-white hover:text-[#043264] hover:bg-slate-50 border border-slate-200 hover:border-[#043264]/40 rounded-lg transition-all cursor-pointer"
                            >
                              Roster
                            </button>
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => handleOpenEditClass(cls)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-white hover:text-[#026fd7] hover:bg-blue-50 border border-slate-200 hover:border-blue-200 rounded-lg transition-all cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                                Edit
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
      </div>

      {/* -------------------------------------------------------------------- */}
      {/* Modal 1: Edit Class & Class Code (Customer Reference Image 4) */}
      {/* -------------------------------------------------------------------- */}
      {(editingClass || isAddingClass) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in zoom-in-95">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editingClass ? 'Edit Class & Class Code' : 'Add Class Cohort'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingClass(null);
                  setIsAddingClass(false);
                }}
                className="text-slate-400 hover:text-slate-600 rounded-lg p-1 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveClass} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Class Code / Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. PH-L9-0003"
                  value={classCode}
                  onChange={(e) => setClassCode(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#026fd7] focus:ring-1 focus:ring-[#026fd7]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Level <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Level 9"
                  value={classLevel}
                  onChange={(e) => setClassLevel(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#026fd7] focus:ring-1 focus:ring-[#026fd7]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Main Teacher
                </label>
                <input
                  type="text"
                  list="teacher-suggestions"
                  placeholder="e.g. Leonid Formin (Optional)"
                  value={mainTeacherName}
                  onChange={(e) => setMainTeacherName(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#026fd7] focus:ring-1 focus:ring-[#026fd7]"
                />
                <datalist id="teacher-suggestions">
                  {availableTeachers.map((t) => (
                    <option key={t.id} value={t.full_name} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">HRT</label>
                  <input
                    type="text"
                    list="hrt-suggestions"
                    placeholder="e.g. Lê Ngọc Khánh Vy"
                    value={hrtName}
                    onChange={(e) => setHrtName(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#026fd7] focus:ring-1 focus:ring-[#026fd7]"
                  />
                  <datalist id="hrt-suggestions">
                    {availableHrts.map((h) => (
                      <option key={h.id} value={h.full_name} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">TA</label>
                  <input
                    type="text"
                    list="ta-suggestions"
                    placeholder="Optional TA"
                    value={taName}
                    onChange={(e) => setTaName(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#026fd7] focus:ring-1 focus:ring-[#026fd7]"
                  />
                  <datalist id="ta-suggestions">
                    {availableTas.map((ta) => (
                      <option key={ta.id} value={ta.full_name} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Schedule</label>
                <input
                  type="text"
                  placeholder="e.g. Tue - Thu 19:00 - 20:50"
                  value={schedule}
                  onChange={(e) => setSchedule(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#026fd7] focus:ring-1 focus:ring-[#026fd7]"
                />
              </div>

              {/* Footer */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setEditingClass(null);
                    setIsAddingClass(false);
                  }}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingClass}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#026fd7] hover:bg-[#025cb3] rounded-xl transition-all shadow-sm disabled:opacity-50"
                >
                  {savingClass ? 'Saving...' : 'Save Class'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* Modal 2: Add / Edit Staff & Teacher */}
      {/* -------------------------------------------------------------------- */}
      {(editingStaff || isAddingStaff) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in zoom-in-95">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editingStaff ? 'Edit Staff / Teacher' : 'Add Staff / Teacher'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingStaff(null);
                  setIsAddingStaff(false);
                }}
                className="text-slate-400 hover:text-slate-600 rounded-lg p-1 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleSaveStaff} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Zandile Tanaka Hlomayi"
                  value={staffFullName}
                  onChange={(e) => setStaffFullName(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#026fd7] focus:ring-1 focus:ring-[#026fd7]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Role <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={staffRole}
                    onChange={(e) => setStaffRole(e.target.value as StaffRole)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#026fd7]"
                  >
                    {ALL_STAFF_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r] || r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
                  <input
                    type="text"
                    placeholder="e.g. 0912 345 678"
                    value={staffPhone}
                    onChange={(e) => setStaffPhone(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#026fd7]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  placeholder="e.g. zandile.hlomayi@kapla.edu.vn"
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#026fd7]"
                />
              </div>

              {/* Assigned Classes Selector with Live Search */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Assigned Classes ({staffAssignedClasses.length} selected)
                  </label>
                  {staffAssignedClasses.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setStaffAssignedClasses([])}
                      className="text-[11px] text-slate-500 hover:text-rose-600 font-medium cursor-pointer"
                    >
                      Clear selection
                    </button>
                  )}
                </div>

                {classes.length > 5 && (
                  <div className="relative mb-2">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={staffClassSearch}
                      onChange={(e) => setStaffClassSearch(e.target.value)}
                      placeholder="Filter class code or level..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#026fd7]"
                    />
                  </div>
                )}

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl max-h-40 overflow-y-auto space-y-1.5">
                  {classes.length === 0 ? (
                    <div className="text-xs text-slate-400">No classes registered yet.</div>
                  ) : (
                    classes
                      .filter(
                        (cls) =>
                          !staffClassSearch.trim() ||
                          cls.name.toLowerCase().includes(staffClassSearch.trim().toLowerCase()) ||
                          cls.level.toLowerCase().includes(staffClassSearch.trim().toLowerCase())
                      )
                      .map((cls) => {
                        const isChecked = staffAssignedClasses.includes(cls.name);
                        return (
                          <label
                            key={cls.id}
                            className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer hover:bg-white p-1 rounded transition-colors"
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setStaffAssignedClasses([...staffAssignedClasses, cls.name]);
                                } else {
                                  setStaffAssignedClasses(
                                    staffAssignedClasses.filter((c) => c !== cls.name)
                                  );
                                }
                              }}
                              className="rounded border-slate-300 text-[#026fd7] focus:ring-[#026fd7]"
                            />
                            <span className="font-mono font-medium">{cls.name}</span>
                            <span className="text-slate-400 text-[10px]">({cls.level})</span>
                          </label>
                        );
                      })
                  )}
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  Select cohorts where this staff member serves as the designated educator.
                </p>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setEditingStaff(null);
                    setIsAddingStaff(false);
                  }}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingStaff}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#026fd7] hover:bg-[#025cb3] rounded-xl transition-all shadow-sm disabled:opacity-50"
                >
                  {savingStaff ? 'Saving...' : editingStaff ? 'Save Changes' : 'Save Staff'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Center Modal (System Admin ONLY) */}
      {isSysAdmin && isAddingBranch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden animate-in zoom-in-95">
            <div className="px-6 py-4 bg-[#043264] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-amber-300" />
                <h3 className="font-display text-sm font-bold">
                  {editingBranch ? 'Edit KAPLA Center' : 'Add New KAPLA Center'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddingBranch(false)}
                className="p-1 text-white/70 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveBranch} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Center Code *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={16}
                    value={branchCode}
                    onChange={(e) => setBranchCode(e.target.value.toUpperCase())}
                    placeholder="e.g. KAPLA-BT"
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-[#026fd7]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Status
                  </label>
                  <select
                    value={branchStatus}
                    onChange={(e) => setBranchStatus(e.target.value as 'active' | 'inactive')}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:border-[#026fd7]"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Center Name *
                </label>
                <input
                  type="text"
                  required
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  placeholder="e.g. KAPLA Binh Tan Campus"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-[#026fd7]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Address
                </label>
                <input
                  type="text"
                  value={branchAddress}
                  onChange={(e) => setBranchAddress(e.target.value)}
                  placeholder="Street address, District, City"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-[#026fd7]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Hotline / Phone
                </label>
                <input
                  type="text"
                  value={branchPhone}
                  onChange={(e) => setBranchPhone(e.target.value)}
                  placeholder="e.g. 028 1234 5678"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-[#026fd7]"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddingBranch(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingBranch}
                  className="px-5 py-2 text-xs font-semibold text-white bg-[#043264] hover:bg-[#012147] rounded-xl shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {savingBranch ? 'Saving...' : editingBranch ? 'Save Center' : 'Create Center'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Remove Staff Directory Item Modal */}
      {deletingStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-sm p-6 animate-in zoom-in-95">
            <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mb-3">
              <Trash2 className="w-5 h-5" />
            </div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Remove Staff from Directory?
            </h3>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
              Remove <strong>{deletingStaff.full_name}</strong> ({deletingStaff.email}) from the campus Staff Directory and unassign any linked classes?
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingStaff(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingStaffBusy}
                onClick={handleConfirmDeleteStaff}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {deletingStaffBusy ? 'Removing...' : 'Remove Staff'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
