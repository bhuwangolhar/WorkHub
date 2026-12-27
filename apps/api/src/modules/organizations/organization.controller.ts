import type { TenantHandler } from '../tenancy';
import { updateOrganizationInput } from './organization.schemas';
import { getOrganization, updateOrganization } from './organization.service';

export const readOrganization: TenantHandler = async ({ context, tx }) => ({
  body: await getOrganization(tx, context),
});

export const changeOrganization: TenantHandler = async ({ context, tx, req }) => {
  const { body } = updateOrganizationInput.data(req);
  return { body: await updateOrganization(tx, context, body) };
};
