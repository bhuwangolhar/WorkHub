import {
  DEFAULT_ROLE_PERMISSIONS,
  hasAnyPermission,
  hasPermission,
  PERMISSIONS,
  toPermissionSet,
} from '@workhub/shared';
import { describe, expect, it } from 'vitest';

describe('permission model', () => {
  it('lists each of the 22 permissions from the brief once', () => {
    expect(new Set(PERMISSIONS).size).toBe(22);
    expect(PERMISSIONS).toHaveLength(22);
  });

  it('keeps organization deletion and billing for the owner', () => {
    expect(DEFAULT_ROLE_PERMISSIONS.owner).toEqual(PERMISSIONS);
    for (const role of ['admin', 'manager', 'employee'] as const) {
      expect(DEFAULT_ROLE_PERMISSIONS[role]).not.toContain('org:delete');
      expect(DEFAULT_ROLE_PERMISSIONS[role]).not.toContain('billing:manage');
    }
  });

  it('gives employees self-service only', () => {
    expect(DEFAULT_ROLE_PERMISSIONS.employee).toEqual([
      'attendance:read_own',
      'leave:apply',
      'documents:read',
    ]);
  });

  it('grants nothing for unknown stored strings', () => {
    const granted = toPermissionSet(['leave:apply', 'root:everything']);
    expect([...granted]).toEqual(['leave:apply']);
    expect(hasPermission(granted, 'audit:read')).toBe(false);
    expect(hasAnyPermission(granted, ['audit:read', 'leave:apply'])).toBe(true);
  });
});
