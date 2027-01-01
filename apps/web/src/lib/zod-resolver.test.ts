import { registerOrgRequestSchema } from '@workhub/shared';
import { describe, expect, it } from 'vitest';
import { zodResolver } from './zod-resolver';

const resolve = (values: Parameters<ReturnType<typeof resolver>>[0]) =>
  resolver()(values, undefined, { fields: {}, shouldUseNativeValidation: false });
const resolver = () => zodResolver(registerOrgRequestSchema);

const valid = {
  organizationName: '  Acme  ',
  fullName: 'Asha',
  email: 'asha@example.com',
  password: 'long enough password',
};

describe('zodResolver', () => {
  it('returns the parsed values', async () => {
    expect(await resolve(valid)).toMatchObject({
      values: { organizationName: 'Acme' },
      errors: {},
    });
  });

  it('returns one message for each invalid field', async () => {
    const result = await resolve({ ...valid, email: 'nope', password: 'short' });
    expect(result.errors).toMatchObject({
      email: { message: 'Enter a valid email address' },
      password: { message: 'Use at least 10 characters' },
    });
    expect(result.values).toEqual({});
  });
});
