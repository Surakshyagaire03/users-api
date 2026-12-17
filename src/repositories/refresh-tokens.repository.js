import { randomUUID } from 'node:crypto';

// Key design:
//   refresh:token:{sha256}    → JSON metadata for one token        (TTL = token lifetime)
//   refresh:id:{id}           → the token's hash (to find it by id) (same TTL)
//   refresh:family:{familyId} → SET of hashes from one login        (same TTL)
//   refresh:user:{userId}     → SET of hashes of one user           (same TTL)
// Only the SHA-256 HASH of a refresh token is ever stored, never the token itself.
const tokenKey = (hash) => `refresh:token:${hash}`;
const idKey = (id) => `refresh:id:${id}`;
const familyKey = (familyId) => `refresh:family:${familyId}`;
const userKey = (userId) => `refresh:user:${userId}`;

function ttlSeconds(expiresAt) {
  const ms = new Date(expiresAt).getTime() - Date.now();
  return Math.max(1, Math.ceil(ms / 1000));
}

/** Same method names as the in-memory version, so TokenService did not change. */
export class RefreshTokensRepository {
  /** @param {import('ioredis').default} redis */
  constructor(redis) {
    this.redis = redis;
  }

  async create(data) {
    const id = randomUUID();
    const now = new Date().toISOString();
    const row = {
      id,
      userId: data.userId,
      tokenHash: data.tokenHash,
      familyId: data.familyId,
      expiresAt: data.expiresAt,
      revokedAt: data.revokedAt ?? null,
      replacedBy: data.replacedBy ?? null,
      createdAt: now,
      updatedAt: now,
    };

    const ttl = ttlSeconds(row.expiresAt);
    const pipe = this.redis.pipeline(); // send all commands in one round trip
    pipe.set(tokenKey(row.tokenHash), JSON.stringify(row), 'EX', ttl);
    pipe.set(idKey(id), row.tokenHash, 'EX', ttl);
    pipe.sadd(familyKey(row.familyId), row.tokenHash);
    pipe.expire(familyKey(row.familyId), ttl);
    pipe.sadd(userKey(row.userId), row.tokenHash);
    pipe.expire(userKey(row.userId), ttl);
    await pipe.exec();
    return row;
  }

  async findByHash(tokenHash) {
    const raw = await this.redis.get(tokenKey(tokenHash));
    return raw ? JSON.parse(raw) : null;
  }

  async findById(id) {
    const tokenHash = await this.redis.get(idKey(id));
    return tokenHash ? this.findByHash(tokenHash) : null;
  }

  async update(id, changes) {
    const current = await this.findById(id);
    if (!current) return null;

    const row = { ...current, ...changes, updatedAt: new Date().toISOString() };
    await this.redis.set(tokenKey(row.tokenHash), JSON.stringify(row), 'EX', ttlSeconds(row.expiresAt));
    return row;
  }

  // Mark tokens revoked, but KEEP them (with their remaining TTL): reuse detection must still find them.
  async #revokeHashes(hashes) {
    const now = new Date().toISOString();
    for (const tokenHash of hashes) {
      const row = await this.findByHash(tokenHash);
      if (!row || row.revokedAt) continue;
      const ttl = await this.redis.ttl(tokenKey(tokenHash));
      if (ttl <= 0) continue;
      await this.redis.set(tokenKey(tokenHash), JSON.stringify({ ...row, revokedAt: now, updatedAt: now }), 'EX', ttl);
    }
  }

  async revokeFamily(familyId) {
    await this.#revokeHashes(await this.redis.smembers(familyKey(familyId)));
  }

  async revokeAllForUser(userId) {
    await this.#revokeHashes(await this.redis.smembers(userKey(userId)));
  }
}
