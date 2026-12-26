import { loginRequestSchema, registerOrgRequestSchema } from '@workhub/shared';
import { validate } from '../../common/middleware/validate';

export const registerOrgInput = validate({ body: registerOrgRequestSchema });
export const loginInput = validate({ body: loginRequestSchema });
