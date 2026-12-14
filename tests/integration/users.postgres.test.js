import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { UsersRepository } from '../../src/repositories/users.repository.js';
import { resetTestDb } from '../setup/postgres.js';

describe('UsersRepository (real PostgreSQL)', () => {
  let pool;
  let repo;

  beforeAll(async () => {
    pool = await resetTestDb();
    repo = new UsersRepository(pool);
  });
  beforeEach(() => pool.query('TRUNCATE users'));
  afterAll(() => pool.end());

  const sita = {
    firstName: 'Sita',
    lastName: 'Gurung',
    email: 'Sita@Example.com',
    role: 'customer',
    passwordHash: 'hash',
    address: { street: 'Lakeside 5', city: 'Pokhara', country: 'Nepal' },
    dateOfBirth: '2002-11-03',
  };

  it('create → findById round-trips objects and dates (no timezone shift)', async () => {
    const created = await repo.create(sita);
    const found = await repo.findById(created.id);
    expect(found.email).toBe('sita@example.com');
    expect(found.address).toEqual(sita.address);
    expect(found.dateOfBirth).toBe('2002-11-03');
    expect(found.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('findByEmail ignores case', async () => {
    await repo.create(sita);
    expect(await repo.findByEmail('SITA@EXAMPLE.COM')).not.toBeNull();
  });

  it('the unique index rejects a duplicate email in any case → 409', async () => {
    await repo.create(sita);
    await expect(repo.create({ ...sita, email: 'SITA@example.com' })).rejects.toMatchObject({ status: 409 });
  });

  it('two parallel inserts of the same email: exactly one wins', async () => {
    const results = await Promise.allSettled([repo.create(sita), repo.create({ ...sita, email: 'sita@EXAMPLE.com' })]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((r) => r.status === 'rejected').reason).toMatchObject({ status: 409 });
  });

  it('a SQL-injection string is just data, never SQL', async () => {
    await repo.create(sita);
    expect(await repo.findByEmail("' OR '1'='1")).toBeNull();
    expect(await repo.findByEmail("x'; DROP TABLE users;--")).toBeNull();
    expect(await repo.findAll()).toHaveLength(1); // the table is still there
  });

  it('the CHECK constraint refuses an unknown role', async () => {
    await expect(repo.create({ ...sita, role: 'superuser' })).rejects.toMatchObject({ code: '23514' });
  });

  it('update changes fields and moves updatedAt; delete removes the row', async () => {
    const created = await repo.create(sita);
    const updated = await repo.update(created.id, { phone: '+977-9811111111' });
    expect(updated.phone).toBe('+977-9811111111');
    expect(updated.updatedAt >= created.updatedAt).toBe(true);

    expect(await repo.delete(created.id)).toBe(true);
    expect(await repo.findById(created.id)).toBeNull();
    expect(await repo.update(created.id, { phone: 'x' })).toBeNull();
  });

  it('findAll sorts by last name then first name', async () => {
    await repo.create({ ...sita, email: 'b@x.co', firstName: 'Bina', lastName: 'Thapa' });
    await repo.create({ ...sita, email: 'a@x.co', firstName: 'Anil', lastName: 'Gurung' });
    expect((await repo.findAll()).map((u) => u.firstName)).toEqual(['Anil', 'Bina']);
  });
});
