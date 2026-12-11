const jwt = require('jsonwebtoken');

const secret = () => process.env.JWT_SECRET || 'dev-only-secret-change-me';

function signToken(user) {
  return jwt.sign({ id: user._id, name: user.name }, secret(), { expiresIn: '7d' });
}

function protect(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'Please log in to continue' });
  try {
    req.user = jwt.verify(token, secret());
    next();
  } catch {
    res.status(401).json({ message: 'Your session has expired. Please log in again' });
  }
}

module.exports = { protect, signToken };
