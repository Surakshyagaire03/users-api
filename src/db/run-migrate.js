import { migrate } from './migrate.js';
import { createPool } from './pool.js';

const pool = createPool();
try {
  await migrate(pool);
} finally {
  await pool.end();
}
