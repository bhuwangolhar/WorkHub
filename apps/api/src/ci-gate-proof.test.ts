import { expect, it } from 'vitest';

it('deliberately fails to prove the CI gate', () => {
  expect(1).toBe(2);
});
