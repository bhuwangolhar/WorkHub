import { listMembersQuerySchema, updateMemberRequestSchema } from '@workhub/shared';
import { z } from 'zod';
import { validate } from '../../common/middleware/validate';

const memberParams = z.object({ orgId: z.uuid(), memberId: z.uuid() });

export const listMembersInput = validate({ query: listMembersQuerySchema });
export const updateMemberInput = validate({
  params: memberParams,
  body: updateMemberRequestSchema,
});
export const removeMemberInput = validate({ params: memberParams });
