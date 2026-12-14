// SQL uses snake_case columns; the rest of users-api uses camelCase fields.
// All of the translation lives here, so services and controllers never see SQL shapes.

export function toUserRow(user) {
  return {
    first_name: user.firstName,
    last_name: user.lastName,
    email: user.email.toLowerCase(),
    phone: user.phone ?? null,
    date_of_birth: user.dateOfBirth ?? null,
    // JSONB columns: send objects as JSON text.
    address: user.address ? JSON.stringify(user.address) : null,
    avatar: user.avatar ? JSON.stringify(user.avatar) : null,
    role: user.role,
    password_hash: user.passwordHash ?? null,
    github_id: user.githubId ?? null,
  };
}

export function fromUserRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
    phone: row.phone,
    dateOfBirth: row.date_of_birth, // already "YYYY-MM-DD" text (see db/pool.js)
    address: row.address, // JSONB comes back as an object
    avatar: row.avatar,
    role: row.role,
    passwordHash: row.password_hash,
    githubId: row.github_id,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}
