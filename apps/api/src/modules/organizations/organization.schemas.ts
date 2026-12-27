import { updateOrganizationRequestSchema } from '@workhub/shared';
import { validate } from '../../common/middleware/validate';

export const updateOrganizationInput = validate({ body: updateOrganizationRequestSchema });
