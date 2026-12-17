import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createRedis } from '../../src/redis.js';
import { RefreshTokensRepository } from '../../src/repositories/refresh-tokens.repository.js';

// Real Redis (docker compose up -d), on database 15 so dev data in db 0 is never touched.
const redis = createRedis(process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:6379/15');
const repo = new RefreshTokensRepository(redis);
const inOneHour = () => new Date(Date.now() + 3600_000).toISOString();

describe('RefreshTokensRepository (Redis)', () => {
  beforeEach(() => redis.flushdb());
  afterAll(() => redis.quit());

  it('stores a token by hash and finds it by hash and by id', async () => {
    const row = await repo.create({ userId: 'u1', tokenHash: 'h1', familyId: 'f1', expiresAt: inOneHour() });
    expect((await repo.findByHash('h1')).id).toBe(row.id);
    expect((await repo.findById(row.id)).tokenHash).toBe('h1');
    expect(await repo.findByHash('missing')).toBeNull();
  });

  it('sets a TTL so Redis deletes the key by itself', async () => {
    await repo.create({ userId: 'u1', tokenHash: 'h1', familyId: 'f1', expiresAt: inOneHour() });
    const ttl = await redis.ttl('refresh:token:h1');
    expect(ttl).toBeGreaterThan(3500);
    expect(ttl).toBeLessThanOrEqual(3600);
  });

  it('revokeFamily marks every token of the login chain, but keeps the record', async () => {
    await repo.create({ userId: 'u1', tokenHash: 'h1', familyId: 'f1', expiresAt: inOneHour() });
    await repo.create({ userId: 'u1', tokenHash: 'h2', familyId: 'f1', expiresAt: inOneHour() });
    await repo.create({ userId: 'u1', tokenHash: 'h3', familyId: 'f2', expiresAt: inOneHour() });
    await repo.revokeFamily('f1');
    expect((await repo.findByHash('h1')).revokedAt).not.toBeNull();
    expect((await repo.findByHash('h2')).revokedAt).not.toBeNull();
    expect((await repo.findByHash('h3')).revokedAt).toBeNull();
  });

  it('revokeAllForUser revokes every session of that user only', async () => {
    await repo.create({ userId: 'u1', tokenHash: 'a', familyId: 'f1', expiresAt: inOneHour() });
    await repo.create({ userId: 'u1', tokenHash: 'b', familyId: 'f2', expiresAt: inOneHour() });
    await repo.create({ userId: 'u2', tokenHash: 'c', familyId: 'f3', expiresAt: inOneHour() });
    await repo.revokeAllForUser('u1');
    expect((await repo.findByHash('a')).revokedAt).not.toBeNull();
    expect((await repo.findByHash('b')).revokedAt).not.toBeNull();
    expect((await repo.findByHash('c')).revokedAt).toBeNull();
  });
});
