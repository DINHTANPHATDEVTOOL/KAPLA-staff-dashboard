// ==============================================================================
// KAPLA Staff Dashboard — Reusable Searchable & Class-Filtered Student Selector
// ==============================================================================

import React, { useMemo, useState } from 'react';
import { Search, X, GraduationCap, Check } from 'lucide-react';
import { ClassRoom, Student } from '../../types';

interface StudentSelectorProps {
  students: Student[];
  classes?: ClassRoom[];
  value: string;
  onChange: (studentId: string) => void;
  label?: string;
  required?: boolean;
  placeholder?: string;
}

export const StudentSelector: React.FC<StudentSelectorProps> = ({
  students,
  classes,
  value,
  onChange,
  label = 'Select Student',
  required = true,
  placeholder = 'Search by student name, nickname, or code...',
}) => {
  const [classFilter, setClassFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isPicking, setIsPicking] = useState<boolean>(!value);

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === value) || null,
    [students, value]
  );

  // Build unique sorted class options from classes prop + student.current_class
  const classOptions = useMemo(() => {
    const map = new Map<string, string>();
    (classes || []).forEach((c) => {
      if (c.id && c.name) map.set(c.id, c.level ? `${c.name} (${c.level})` : c.name);
    });
    students.forEach((s) => {
      if (s.current_class?.id && s.current_class?.name && !map.has(s.current_class.id)) {
        map.set(
          s.current_class.id,
          s.current_class.level ? `${s.current_class.name} (${s.current_class.level})` : s.current_class.name
        );
      }
    });
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [classes, students]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      const matchesClass =
        classFilter === 'all' ||
        (classFilter === '__unassigned__' ? !s.current_class_id : s.current_class_id === classFilter);
      if (!matchesClass) return false;
      if (!q) return true;
      return (
        s.full_name.toLowerCase().includes(q) ||
        (s.nickname && s.nickname.toLowerCase().includes(q)) ||
        s.student_code.toLowerCase().includes(q) ||
        (s.current_class?.name && s.current_class.name.toLowerCase().includes(q))
      );
    });
  }, [students, classFilter, searchQuery]);

  const handleSelect = (studentId: string) => {
    onChange(studentId);
    setIsPicking(false);
  };

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-semibold text-slate-700">
        {label} {required && <span className="text-rose-500">*</span>}
      </label>

      {/* Hidden native input for HTML form required validation */}
      {required && (
        <input
          type="text"
          value={value}
          onChange={() => {}}
          required
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
        />
      )}

      {selectedStudent && !isPicking ? (
        <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-blue-50/70 border border-blue-200">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[#043264] text-white font-bold text-xs flex items-center justify-center shrink-0">
              {selectedStudent.full_name.charAt(0)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="font-semibold text-slate-900 text-xs truncate">
                  {selectedStudent.full_name}
                </span>
                {selectedStudent.nickname && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                    {selectedStudent.nickname}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                <span className="font-mono font-semibold text-slate-700">{selectedStudent.student_code}</span>
                <span>•</span>
                <span>{selectedStudent.current_class?.name || 'Unassigned'}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsPicking(true)}
            className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 shrink-0 cursor-pointer"
          >
            Change
          </button>
        </div>
      ) : (
        <div className="border border-slate-200 rounded-xl bg-slate-50/70 p-2.5 space-y-2">
          {/* Class Filter + Search Input */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-[#043264]"
            >
              <option value="all">All Classes ({students.length} students)</option>
              {classOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value="__unassigned__">Unassigned Class</option>
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={placeholder}
                className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-none focus:border-[#043264]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Results List */}
          <div className="max-h-40 overflow-y-auto bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
            {filteredStudents.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">
                No matching students found.
              </div>
            ) : (
              filteredStudents.slice(0, 80).map((s) => {
                const isSelected = s.id === value;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSelect(s.id)}
                    className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isSelected ? 'bg-blue-50 text-[#043264]' : 'hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold truncate">{s.full_name}</span>
                        {s.nickname && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                            {s.nickname}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                        <span className="font-mono">{s.student_code}</span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-0.5">
                          <GraduationCap className="w-3 h-3 text-slate-400" />
                          {s.current_class?.name || 'Unassigned'}
                        </span>
                      </div>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-[#043264] shrink-0" />}
                  </button>
                );
              })
            )}
            {filteredStudents.length > 80 && (
              <div className="px-3 py-1.5 text-[10px] text-slate-500 bg-slate-50 text-center">
                Showing first 80 of {filteredStudents.length} students — select a class or type to narrow down.
              </div>
            )}
          </div>

          {selectedStudent && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setIsPicking(false)}
                className="text-[11px] font-medium text-slate-500 hover:text-slate-700"
              >
                Keep current selection
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
