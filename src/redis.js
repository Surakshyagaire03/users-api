import Redis from 'ioredis';
import { config } from './config/env.js';

/**
 * Create a Redis client for auth token storage and logout revocation.
 *
 * Key design (Assignment 3.2):
 *   refresh:token:{sha256}     → JSON metadata (TTL = token lifetime)
 *   refresh:family:{familyId}  → SET of token hashes
 *   refresh:user:{userId}      → SET of token hashes
 *   access:deny:{jti}          → "1" (TTL = remaining access-token lifetime)
 */
export function createRedis(url = config.redisUrl) {
  const client = new Redis(url, {
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    lazyConnect: false,
  });

  client.on('error', (err) => {
    // Never crash the process on a single command error; log for ops.
    console.error('[redis]', err.message);
  });

  return client;
}

export async function pingRedis(client) {
  const pong = await client.ping();
  if (pong !== 'PONG') throw new Error(`Unexpected Redis PING reply: ${pong}`);
  return pong;
}
