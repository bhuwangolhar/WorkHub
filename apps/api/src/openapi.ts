import { OpenApiGeneratorV31, OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import { registerAuthPaths } from './modules/auth';
import { registerHealthPaths } from './modules/health';
import { registerOrganizationPaths } from './modules/organizations';
import { registerSystemPaths } from './modules/system';

export function buildOpenApiDocument() {
  const registry = new OpenAPIRegistry();
  registerHealthPaths(registry);
  registerAuthPaths(registry);
  registerOrganizationPaths(registry);
  registerSystemPaths(registry);
  return new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: '3.1.0',
    info: { title: 'WorkHub API', version: '0.1.0' },
    servers: [{ url: '/' }],
  });
}
