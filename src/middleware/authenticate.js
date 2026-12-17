import { unauthorized } from '../utils/http-error.js';

// Authentication = "WHO are you?"  Reads "Authorization: Bearer <accessToken>" and sets req.user = { id, role }.
export function createAuthenticate(tokenService) {
  return async function authenticate(req, res, next) {
    const [scheme, token] = (req.get('authorization') ?? '').split(' ');
    if (!/^Bearer$/i.test(scheme) || !token) {
      res.set('WWW-Authenticate', 'Bearer');
      return next(unauthorized('Missing Bearer access token'));
    }
    try {
      const user = tokenService.verifyAccessToken(token);
      // A logged-out token is still cryptographically valid until it expires, so ask the denylist.
      if (await tokenService.isAccessTokenDenied(user.jti)) throw unauthorized('Access token revoked');
      req.user = { id: user.id, role: user.role };
      next();
    } catch (err) {
      res.set('WWW-Authenticate', 'Bearer error="invalid_token"');
      next(err);
    }
  };
}
