/**
 * middleware/auth.js - JWT authentication & role-based access middleware.
 * Supports strict auth, optional guest-friendly auth, and role checks (user/author/admin).
 */
const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET || 'kitabghar_college_mvp_secret';

function extractToken(req) {
  const header = req.headers['authorization'];
  if (!header) return null;
  return header.startsWith('Bearer ') ? header.slice(7) : header;
}

function authenticate(req, res, next) {
  const token = extractToken(req);
  if (!token) return res.status(401).json({ message: 'Authentication required' });
  try {
    req.user = jwt.verify(token, SECRET); // { id, email, role, name }
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
}

function optionalAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    req.user = jwt.verify(token, SECRET);
  } catch {
    req.user = null;
  }
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        message: `Access restricted to: ${roles.join(', ')}`
      });
    }
    next();
  };
}

const requireAdmin = requireRole('admin');

module.exports = { authenticate, optionalAuth, requireRole, requireAdmin, SECRET };
