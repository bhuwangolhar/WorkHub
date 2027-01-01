# ADR-004: Keeping leave balances correct under concurrency

## Context

Two managers can approve at the same moment, an employee can send two applications at once, and a check made in application code can be out of date by the time it is acted on. Transactions run at Read Committed.

## Decision

- Every change that depends on a balance locks the balance row with `SELECT ... FOR UPDATE` before reading it: applying, approving and cancelling approved leave.
- Approving and cancelling lock the request row first, then the balance. One order everywhere, so the two locks can't deadlock.
- Overlaps are refused by an exclusion constraint over the member and the date range, limited to pending and approved requests.
- `CHECK (used_days <= allocated_days)` backs up the code.
- Days used are changed with `used_days = used_days + n`, never by writing back a value read earlier.

## Alternatives

- **Serializable isolation:** correct, but every caller would need retry logic, and the conflicts here are confined to a few known rows.
- **Optimistic version column:** the same retries, for no gain at this level of contention.
- **Check for overlaps in the service:** two concurrent requests would both find none.

## Consequences

Requests touching one member's balance queue behind each other, which is a very small amount of waiting. Pending days are counted when applying but only deducted on approval. The working-day count is fixed at application time, so a holiday added later doesn't change an existing request.
