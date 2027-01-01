import { listMembersQuerySchema, type ListMembersQuery } from '@workhub/shared';
import { useSearchParams } from 'react-router';

const DEFAULTS = listMembersQuerySchema.parse({});

/**
 * The list's search, filters, sort and page live in the URL, so a reload, the back button and a
 * shared link all show the same view.
 */
export function useMemberListQuery() {
  const [params, setParams] = useSearchParams();
  // A hand-edited URL falls back to the defaults instead of breaking the screen.
  const parsed = listMembersQuerySchema.safeParse(Object.fromEntries(params));
  const query = parsed.success ? parsed.data : DEFAULTS;

  function update(changes: Partial<Record<keyof ListMembersQuery, string | number | undefined>>) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        // Any change other than the page itself starts again at page 1.
        if (!('page' in changes)) next.delete('page');
        for (const [key, value] of Object.entries(changes)) {
          if (value === undefined || value === '') next.delete(key);
          else next.set(key, String(value));
        }
        return next;
      },
      { replace: true },
    );
  }

  return { query, update };
}
