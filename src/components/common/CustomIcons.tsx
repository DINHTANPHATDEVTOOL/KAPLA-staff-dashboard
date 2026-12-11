// ==============================================================================
// KAPLA Staff Portal — Bespoke Minimalist Vector Icons & Unified Badges
// Unified Oxford Navy (#043264) & Slate Neutral System — Zero Rainbow Gradients
// ==============================================================================

import React from 'react';
import type { LucideIcon } from 'lucide-react';

export const VietnamFlag: React.FC<{ className?: string }> = ({ className = 'w-4 h-3' }) => (
  <svg
    viewBox="0 0 30 20"
    className={`inline-block shrink-0 rounded-xs overflow-hidden ${className}`}
    aria-label="Vietnam Flag"
  >
    <rect width="30" height="20" fill="#DA251D" />
    <polygon
      fill="#FFFF00"
      points="15,4 16.54,8.75 21.54,8.75 17.5,11.69 19.04,16.44 15,13.5 10.96,16.44 12.5,11.69 8.46,8.75 13.46,8.75"
    />
  </svg>
);

export const USFlag: React.FC<{ className?: string }> = ({ className = 'w-4 h-3' }) => (
  <svg
    viewBox="0 0 38 20"
    className={`inline-block shrink-0 rounded-xs overflow-hidden ${className}`}
    aria-label="US Flag"
  >
    <rect width="38" height="20" fill="#B22234" />
    <rect y="1.54" width="38" height="1.54" fill="#FFFFFF" />
    <rect y="4.62" width="38" height="1.54" fill="#FFFFFF" />
    <rect y="7.69" width="38" height="1.54" fill="#FFFFFF" />
    <rect y="10.77" width="38" height="1.54" fill="#FFFFFF" />
    <rect y="13.85" width="38" height="1.54" fill="#FFFFFF" />
    <rect y="16.92" width="38" height="1.54" fill="#FFFFFF" />
    <rect width="15.2" height="10.77" fill="#3C3B6E" />
    <circle cx="3" cy="2.7" r="0.7" fill="#FFFFFF" />
    <circle cx="7.5" cy="2.7" r="0.7" fill="#FFFFFF" />
    <circle cx="12" cy="2.7" r="0.7" fill="#FFFFFF" />
    <circle cx="5.2" cy="5.4" r="0.7" fill="#FFFFFF" />
    <circle cx="9.8" cy="5.4" r="0.7" fill="#FFFFFF" />
    <circle cx="3" cy="8.1" r="0.7" fill="#FFFFFF" />
    <circle cx="7.5" cy="8.1" r="0.7" fill="#FFFFFF" />
    <circle cx="12" cy="8.1" r="0.7" fill="#FFFFFF" />
  </svg>
);

/**
 * Bespoke Minimalist Geometric Vector Icons (1.75px crisp stroke)
 */
export const BespokeSearchIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <circle cx="8.75" cy="8.75" r="5.25" stroke="currentColor" strokeWidth="1.6" />
    <path d="M12.75 12.75L16.5 16.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const BespokeBellIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path
      d="M10 3.25C7.38 3.25 5.25 5.38 5.25 8V11.25L3.75 13.25H16.25L14.75 11.25V8C14.75 5.38 12.62 3.25 10 3.25Z"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <path d="M8.25 15.5C8.6 16.25 9.25 16.75 10 16.75C10.75 16.75 11.4 16.25 11.75 15.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const BespokeRefreshIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path
      d="M15.75 10A5.75 5.75 0 1 1 14.1 5.95L16 7.75M16 4.25V7.75H12.5"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const BespokeCloseIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M5.5 5.5L14.5 14.5M14.5 5.5L5.5 14.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const BespokeChevronDown: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
    <path d="M4 6.25L8 10.25L12 6.25" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const BespokeArrowRight: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
    <path d="M3.5 8H12.5M9 4.5L12.5 8L9 11.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export type StaffRoleVariant =
  | 'system_admin'
  | 'center_manager'
  | 'academic_director'
  | 'lead_teacher'
  | 'hrt'
  | 'customer_service';

interface RoleBadgeProps {
  role: StaffRoleVariant | string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Unified Monogram Role Emblem — Restrained Oxford Navy & Slate (Zero rainbow clash)
 */
export const RoleBadgeIcon: React.FC<RoleBadgeProps> = ({ role, size = 'sm', className = '' }) => {
  const sizeClasses = {
    sm: 'w-6 h-6 text-[10px]',
    md: 'w-8 h-8 text-xs',
    lg: 'w-10 h-10 text-sm',
  }[size];

  const getAbbrev = (r: string): string => {
    const norm = r.toLowerCase();
    if (norm.includes('admin')) return 'AD';
    if (norm === 'cm' || norm.includes('manager')) return 'CM';
    if (norm === 'ht' || norm.includes('head')) return 'HT';
    if (norm.includes('hrt')) return 'HR';
    if (norm === 'ta') return 'TA';
    if (norm.includes('soo')) return 'SO';
    if (norm.includes('ec') || norm.includes('cskh')) return 'EC';
    return 'TC';
  };

  return (
    <div
      className={`rounded-lg bg-[#043264] text-white font-bold tracking-tight flex items-center justify-center shrink-0 select-none ${sizeClasses} ${className}`}
      title={String(role)}
    >
      {getAbbrev(String(role || 'Staff'))}
    </div>
  );
};

interface DuotoneContainerProps {
  icon: LucideIcon;
  variant?: 'blue' | 'emerald' | 'amber' | 'rose' | 'purple' | 'slate' | 'navy';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

/**
 * Unified Calm Icon Surface — Neutral Slate / Soft Brand Tint (No saturated gradients)
 */
export const DuotoneContainer: React.FC<DuotoneContainerProps> = ({
  icon: Icon,
  variant = 'slate',
  size = 'md',
  className = '',
}) => {
  const sizeMap = {
    sm: 'w-7 h-7',
    md: 'w-8 h-8',
    lg: 'w-10 h-10',
    xl: 'w-12 h-12',
  }[size];

  const iconSizeMap = {
    sm: 'w-3.5 h-3.5',
    md: 'w-4 h-4',
    lg: 'w-4 h-4',
    xl: 'w-5 h-5',
  }[size];

  const variantStyles = {
    blue: 'bg-slate-100 text-[#043264] border border-slate-200/80',
    navy: 'bg-[#043264] text-white',
    emerald: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80',
    amber: 'bg-amber-50 text-amber-800 border border-amber-200/80',
    rose: 'bg-rose-50 text-rose-700 border border-rose-200/80',
    purple: 'bg-slate-100 text-slate-700 border border-slate-200/80',
    slate: 'bg-slate-100 text-slate-700 border border-slate-200/80',
  }[variant];

  return (
    <div
      className={`rounded-lg flex items-center justify-center shrink-0 ${sizeMap} ${variantStyles} ${className}`}
    >
      <Icon className={iconSizeMap} />
    </div>
  );
};
