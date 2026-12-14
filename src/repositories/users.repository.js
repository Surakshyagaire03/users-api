import { fromUserRow, toUserRow } from '../db/mappers.js';
import { conflict } from '../utils/http-error.js';

// 23505 = unique_violation: two requests registered the same email at the same moment.
function rethrowUnique(err) {
  if (err?.code === '23505') throw conflict('Email is already registered');
  throw err;
}

/**
 * PostgreSQL implementation. Same method names as the in-memory version, so UsersService did not change.
 * Every query uses $1, $2 ... placeholders: the values travel separately from the SQL text,
 * so user input can never change the shape of a query (no SQL injection).
 */
export class UsersRepository {
  /** @param {import('pg').Pool} pool */
  constructor(pool) {
    this.pool = pool;
  }

  async create(data) {
    const row = toUserRow(data);
    try {
      const { rows } = await this.pool.query(
        `INSERT INTO users (
           first_name, last_name, email, phone, date_of_birth, address, avatar,
           role, password_hash, github_id
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         RETURNING *`,
        [
          row.first_name,
          row.last_name,
          row.email,
          row.phone,
          row.date_of_birth,
          row.address,
          row.avatar,
          row.role,
          row.password_hash,
          row.github_id,
        ],
      );
      return fromUserRow(rows[0]);
    } catch (err) {
      rethrowUnique(err);
    }
  }

  async findById(id) {
    const { rows } = await this.pool.query('SELECT * FROM users WHERE id = $1', [id]);
    return fromUserRow(rows[0]);
  }

  async findByEmail(email) {
    const { rows } = await this.pool.query('SELECT * FROM users WHERE lower(email) = lower($1)', [email]);
    return fromUserRow(rows[0]);
  }

  async findByGithubId(githubId) {
    const { rows } = await this.pool.query('SELECT * FROM users WHERE github_id = $1', [githubId]);
    return fromUserRow(rows[0]);
  }

  async findAll() {
    const { rows } = await this.pool.query('SELECT * FROM users ORDER BY last_name ASC, first_name ASC');
    return rows.map(fromUserRow);
  }

  async update(id, changes) {
    const current = await this.findById(id);
    if (!current) return null;

    const next = toUserRow({ ...current, ...changes, id });
    try {
      const { rows } = await this.pool.query(
        `UPDATE users SET
           first_name = $2,
           last_name = $3,
           email = $4,
           phone = $5,
           date_of_birth = $6,
           address = $7,
           avatar = $8,
           role = $9,
           password_hash = $10,
           github_id = $11,
           updated_at = now()
         WHERE id = $1
         RETURNING *`,
        [
          id,
          next.first_name,
          next.last_name,
          next.email,
          next.phone,
          next.date_of_birth,
          next.address,
          next.avatar,
          next.role,
          next.password_hash,
          next.github_id,
        ],
      );
      return fromUserRow(rows[0]);
    } catch (err) {
      rethrowUnique(err);
    }
  }

  async delete(id) {
    const { rowCount } = await this.pool.query('DELETE FROM users WHERE id = $1', [id]);
    return rowCount > 0;
  }
}
