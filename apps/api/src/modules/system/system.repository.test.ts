import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { toLogSafeError } from '../../common/errors/log-safe-error';
import { createUnitOfWork } from '../../common/unit-of-work';
import { createTestDatabase } from '../../test/database';
import { buildCapturingLogger } from '../../test/helpers';
import { createSystemRepository } from './system.repository';
import { appMetadata } from './system.schema';

const database = createTestDatabase();
const repository = createSystemRepository(database.db);
const unitOfWork = createUnitOfWork(database.db);

beforeEach(() => database.reset());
afterAll(() => database.close());

describe('system repository', () => {
  it('returns undefined for a missing key', async () => {
    await expect(repository.findByKey('nope')).resolves.toBeUndefined();
  });

  it('inserts and reads back a row', async () => {
    await repository.upsert('k', 'v');
    await expect(repository.findByKey('k')).resolves.toMatchObject({ key: 'k', value: 'v' });
  });

  it('updates in place and lets the trigger advance updated_at', async () => {
    const first = await repository.upsert('k', '1');
    await sleep(10);
    const second = await repository.upsert('k', '2');

    expect(second.value).toBe('2');
    expect(second.createdAt).toEqual(first.createdAt);
    expect(second.updatedAt.getTime()).toBeGreaterThan(first.updatedAt.getTime());
  });

  it('is protected by the database CHECK constraint', async () => {
    await expect(repository.upsert('   ', 'x')).rejects.toMatchObject({
      cause: { code: '23514', constraint: 'ck_app_metadata_key_not_blank' },
    });
  });
});

describe('unit of work', () => {
  it('commits when the callback resolves', async () => {
    await unitOfWork((tx) => createSystemRepository(tx).upsert('saved', '1'));
    await expect(repository.findByKey('saved')).resolves.toBeDefined();
  });

  it('rolls back when the callback throws', async () => {
    await expect(
      unitOfWork(async (tx) => {
        await createSystemRepository(tx).upsert('lost', '1');
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    await expect(repository.findByKey('lost')).resolves.toBeUndefined();
  });

  it('hides uncommitted writes from other connections', async () => {
    await unitOfWork(async (tx) => {
      await createSystemRepository(tx).upsert('pending', '1');
      await expect(repository.findByKey('pending')).resolves.toBeUndefined();
    });
  });
});

describe('log-safe database errors', () => {
  it('keeps parameter values out of the logs', async () => {
    const insert = () =>
      database.db.insert(appMetadata).values({ key: 'dup', value: 'super-secret-value' });
    await insert();
    const error: unknown = await insert().catch((reason: unknown) => reason);
    // The raw error really does carry the value, which is why it is sanitised.
    expect(String(error)).toContain('super-secret-value');

    const { logger, lines } = buildCapturingLogger();
    logger.error({ err: toLogSafeError(error) }, 'query failed');

    const output = lines.join('');
    expect(output).not.toContain('super-secret-value');
    expect(output).toContain('23505');
    expect(output).toContain('pk_app_metadata');
  });
});
