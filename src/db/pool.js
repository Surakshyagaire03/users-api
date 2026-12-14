import pg from 'pg';
import { config } from '../config/env.js';

const { Pool, types } = pg;

// By default pg turns a DATE column into a JS Date at LOCAL midnight, which shifts the day in our
// timezone (UTC+5:45). Return the plain "YYYY-MM-DD" text instead (type 1082 = DATE).
types.setTypeParser(1082, (value) => value);

/** Shared connection pool: create once per process. */
export function createPool(connectionString = config.databaseUrl) {
  if (!connectionString) throw new Error('DATABASE_URL is not set (see .env.example)');
  return new Pool({
    connectionString,
    // Fail fast in tests / bad config instead of hanging.
    connectionTimeoutMillis: 5_000,
  });
}
