// Orchestrates login flows. Knows nothing about HTTP or cookies (that's the controller's job).
export class AuthService {
  constructor(usersService, tokenService) {
    this.users = usersService;
    this.tokens = tokenService;
  }

  async #session(user) {
    const refresh = await this.tokens.issueRefreshToken(user.id);
    return { user, accessToken: this.tokens.signAccessToken(user), refresh };
  }

  async register(data) {
    return this.#session(await this.users.create(data)); // always role "customer"
  }

  async login(email, password) {
    return this.#session(await this.users.verifyCredentials(email, password));
  }

  async loginWithGithub(profile) {
    return this.#session(await this.users.findOrCreateFromGithub(profile));
  }

  async refresh(refreshToken) {
    const { userId, refresh } = await this.tokens.rotateRefreshToken(refreshToken);
    const user = await this.users.getById(userId); // re-read: picks up role changes
    return { user, accessToken: this.tokens.signAccessToken(user), refresh };
  }

  // Logout kills BOTH tokens: the refresh family (so no new access tokens) and the current access token
  // (so it stops working immediately, not 15 minutes later).
  async logout({ refreshToken, accessToken } = {}) {
    await this.tokens.revokeRefreshToken(refreshToken);
    await this.tokens.denylistAccessToken(accessToken);
  }

  async changePassword(userId, currentPassword, newPassword, { accessToken } = {}) {
    await this.users.changePassword(userId, currentPassword, newPassword);
    await this.tokens.revokeAllForUser(userId); // log out every device
    await this.tokens.denylistAccessToken(accessToken); // and cut off the token that made this request
  }
}
