import { updateProfileRequestSchema } from '@workhub/shared';
import { z } from 'zod';
import { validate } from '../../common/middleware/validate';

const params = z.object({ orgId: z.uuid(), memberId: z.uuid() });

export const readProfileInput = validate({ params });
export const updateProfileInput = validate({ params, body: updateProfileRequestSchema });
