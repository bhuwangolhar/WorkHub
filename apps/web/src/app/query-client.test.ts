import { MutationObserver } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { createQueryClient } from './query-client';

async function staleAfterFailure(status: number): Promise<boolean | undefined> {
  const client = createQueryClient();
  const queryKey = ['organizations', 'o1'];
  client.setQueryData(queryKey, { permissions: [] });
  const mutation = new MutationObserver(client, {
    mutationFn: () => Promise.reject(new ApiError({ status, code: 'X', message: 'x' })),
  });
  await mutation.mutate().catch(() => undefined);
  return client.getQueryState(queryKey)?.isInvalidated;
}

describe('createQueryClient', () => {
  it('re-reads permissions after a refused action, and only then', async () => {
    await expect(staleAfterFailure(403)).resolves.toBe(true);
    await expect(staleAfterFailure(409)).resolves.toBe(false);
  });
});
