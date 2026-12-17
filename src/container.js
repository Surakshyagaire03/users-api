import { config } from './config/env.js';
import { AuthController } from './controllers/auth.controller.js';
import { AvatarController } from './controllers/avatar.controller.js';
import { UsersController } from './controllers/users.controller.js';
import { createAuthenticate } from './middleware/authenticate.js';
import { apiRateLimit, authRateLimit, corsPolicy, securityHeaders, verifyOrigin } from './middleware/security.js';
import { createImageUpload } from './middleware/upload.js';
import { RefreshTokensRepository } from './repositories/refresh-tokens.repository.js';
import { RedisDenylist } from './auth/denylist.js';
import { createPool } from './db/pool.js';
import { createRedis } from './redis.js';
import { InMemoryRefreshTokensRepository } from './repositories/in-memory-refresh-tokens.repository.js';
import { InMemoryUsersRepository } from './repositories/in-memory-users.repository.js';
import { UsersRepository } from './repositories/users.repository.js';
import { AuthService } from './services/auth.service.js';
import { AvatarService } from './services/avatar.service.js';
import { GithubOAuthClient } from './services/github-oauth.client.js';
import { ImageService } from './services/image.service.js';
import { TokenService } from './services/token.service.js';
import { UsersService } from './services/users.service.js';
import { LocalDiskStorage } from './storage/local-disk.storage.js';
import { S3Storage } from './storage/s3.storage.js';

// Pick the storage implementation from config. Both have the same methods (put/get/delete/...).
function createStorage(uploads) {
  if (uploads.driver === 's3') return new S3Storage(config.s3);
  return new LocalDiskStorage({ dir: uploads.localDir, publicBaseUrl: uploads.publicBaseUrl });
}

// Composition root. `overrides` lets tests swap pieces (fake hasher, fake GitHub fetch, ...).
export function createContainer(overrides = {}) {
  // Production: PostgreSQL. Tests pass { usersRepository } or { useInMemory: true } and never touch the database.
  const pool = overrides.pool ?? (overrides.usersRepository || overrides.useInMemory ? null : createPool());
  const usersRepository =
    overrides.usersRepository ?? (overrides.useInMemory ? new InMemoryUsersRepository() : new UsersRepository(pool));
  // Production: Redis. Tests pass { useInMemory: true } (or their own repository) and never touch Redis.
  const redis = overrides.redis ?? (overrides.refreshTokensRepository || overrides.useInMemory ? null : createRedis());
  const refreshTokensRepository =
    overrides.refreshTokensRepository ?? (overrides.useInMemory ? new InMemoryRefreshTokensRepository() : new RefreshTokensRepository(redis));

  const usersService =
    overrides.usersService ??
    new UsersService(usersRepository, { hash: overrides.hashPassword, verify: overrides.verifyPassword });
  const tokenService = new TokenService(
    refreshTokensRepository,
    { ...config.auth, ...overrides.auth },
    redis ? { denylist: new RedisDenylist(redis) } : undefined, // no Redis (tests) → in-memory denylist
  );
  const authService = new AuthService(usersService, tokenService);
  const githubClient = new GithubOAuthClient({ ...config.github, ...overrides.github }, { fetch: overrides.fetch });

  const uploads = { ...config.uploads, ...overrides.uploads };
  const storage = overrides.storage ?? createStorage(uploads);
  const avatarService = new AvatarService(usersService, new ImageService(), storage, { maxBytes: uploads.maxBytes });

  const security = { ...config.security, ...overrides.security };

  return {
    pool,
    redis,
    usersRepository,
    refreshTokensRepository,
    usersService,
    tokenService,
    authService,
    githubClient,
    authenticate: createAuthenticate(tokenService),
    usersController: new UsersController(usersService),
    authController: new AuthController(authService, usersService, githubClient),
    storage,
    uploads,
    avatarService,
    avatarController: new AvatarController(avatarService),
    avatarUpload: createImageUpload({ fieldName: 'avatar', maxBytes: uploads.maxBytes }),
    // ── 2.5 security middleware (created here so tests can use tiny limits) ──
    security,
    securityHeaders: securityHeaders(),
    corsPolicy: corsPolicy(security.corsOrigins),
    verifyOrigin: verifyOrigin(security.corsOrigins),
    apiRateLimit: apiRateLimit(security.apiRateLimit),
    authRateLimit: authRateLimit(security.authRateLimit),
  };
}
