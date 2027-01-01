import type { Permission } from '@workhub/shared';
import { LayoutDashboard, Settings, Users, type LucideIcon } from 'lucide-react';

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
  { label: 'Members', to: 'members', icon: Users, permission: 'members:read' },
  { label: 'Settings', to: 'settings', icon: Settings, permission: 'org:update' },
];
