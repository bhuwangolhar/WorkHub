import type { Permission } from '@workhub/shared';
import {
  BookUser,
  Building2,
  LayoutDashboard,
  Clock,
  CalendarDays,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  label: string;
  /** Relative to /app/:orgId. */
  to: string;
  icon: LucideIcon;
  permission?: Permission;
}

/** Each feature step adds its own entry here. */
export const NAV_ITEMS: readonly NavItem[] = [
  { label: 'Dashboard', to: '', icon: LayoutDashboard },
  { label: 'Attendance', to: 'attendance', icon: Clock, permission: 'attendance:read_own' },
  { label: 'Leave', to: 'leave', icon: CalendarDays, permission: 'leave:apply' },
  { label: 'Members', to: 'members', icon: Users, permission: 'members:read' },
  { label: 'Directory', to: 'directory', icon: BookUser },
  { label: 'Departments', to: 'departments', icon: Building2, permission: 'departments:manage' },
  { label: 'Roles', to: 'roles', icon: ShieldCheck, permission: 'roles:manage' },
  { label: 'Audit log', to: 'audit', icon: ScrollText, permission: 'audit:read' },
  { label: 'Settings', to: 'settings', icon: Settings, permission: 'org:update' },
];
