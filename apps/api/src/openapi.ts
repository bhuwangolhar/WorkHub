import { OpenApiGeneratorV31, OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import { registerAuthPaths } from './modules/auth';
import { registerAttendancePaths } from './modules/attendance';
import { registerAuditPaths } from './modules/audit';
import { registerDepartmentPaths } from './modules/departments';
import { registerHealthPaths } from './modules/health';
import { registerInvitationPaths } from './modules/invitations';
import { registerLeavePaths } from './modules/leave';
import { registerMemberPaths } from './modules/members';
import { registerProfilePaths } from './modules/profiles';
import { registerRolePaths } from './modules/roles';
import { registerOrganizationPaths } from './modules/organizations';
import { registerSystemPaths } from './modules/system';

export function buildOpenApiDocument() {
  const registry = new OpenAPIRegistry();
  registerHealthPaths(registry);
  registerAuthPaths(registry);
  registerOrganizationPaths(registry);
  registerMemberPaths(registry);
  registerInvitationPaths(registry);
  registerDepartmentPaths(registry);
  registerProfilePaths(registry);
  registerRolePaths(registry);
  registerAuditPaths(registry);
  registerAttendancePaths(registry);
  registerLeavePaths(registry);
  registerSystemPaths(registry);
  return new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: '3.1.0',
    info: { title: 'WorkHub API', version: '0.1.0' },
    servers: [{ url: '/' }],
  });
}
