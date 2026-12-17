// A denylist of revoked ACCESS tokens, keyed by the JWT's unique id (jti).
// Two interchangeable implementations with the same methods: Redis for production, memory for tests.

const denyKey = (jti) => `access:deny:${jti}`;

export class RedisDenylist {
  /** @param {import('ioredis').default} redis */
  constructor(redis) {
    this.redis = redis;
  }

  // The entry lives exactly as long as the JWT would have: Redis deletes it by itself afterwards.
  async deny(jti, ttlSeconds) {
    await this.redis.set(denyKey(jti), '1', 'EX', Math.max(1, ttlSeconds));
  }

  async isDenied(jti) {
    return (await this.redis.exists(denyKey(jti))) === 1;
  }
}

export class MemoryDenylist {
  #entries = new Map();

  async deny(jti, ttlSeconds) {
    this.#entries.set(jti, Date.now() + ttlSeconds * 1000);
  }

  async isDenied(jti) {
    const expiresAt = this.#entries.get(jti);
    if (!expiresAt) return false;
    if (expiresAt <= Date.now()) {
      this.#entries.delete(jti);
      return false;
    }
    return true;
  }
}
