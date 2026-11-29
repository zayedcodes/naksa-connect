const jwt = require('jsonwebtoken');
const { ValidationError, UnauthorizedError, ForbiddenError, ConflictError } = require('../errors');

class AuthService {
  constructor({ repo, compare, hash, jwtSecret, setupToken }) {
    Object.assign(this, { repo, compare, hash, jwtSecret, setupToken });
  }

  async login(email, password) {
    const user = email && (await this.repo.findUserByEmail(email));
    // Same message for unknown email and wrong password (no account enumeration).
    if (!user || !(await this.compare(password || '', user.passwordHash))) throw new UnauthorizedError('invalid email or password');
    const token = jwt.sign({ sub: user.id }, this.jwtSecret, { expiresIn: '8h' });
    return { token, role: user.role };
  }

  authenticateToken(token) {
    try { return jwt.verify(token, this.jwtSecret).sub; } catch { throw new UnauthorizedError('invalid or expired token'); }
  }

  // One-time bootstrap: works only while NO admin exists and the server-side token matches.
  async setupFirstAdmin({ token, email, password }) {
    if (!this.setupToken || token !== this.setupToken) throw new ForbiddenError('invalid setup token');
    if ((await this.repo.countAdmins()) > 0) throw new ConflictError('setup has already been completed');
    if (!email || !password || password.length < 8) throw new ValidationError('email and a password of 8+ characters are required');
    return this.repo.createAdmin({ email, passwordHash: await this.hash(password) });
  }
}
module.exports = { AuthService };
