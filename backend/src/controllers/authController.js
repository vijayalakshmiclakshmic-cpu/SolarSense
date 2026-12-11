const User = require('../models/User');
const { signToken } = require('../middleware/auth');

const payload = (u) => ({ token: signToken(u), user: { id: u._id, name: u.name, email: u.email } });
const clean = (v) => String(v || '').trim().toLowerCase();

exports.register = async (req, res, next) => {
  try {
    const { name, password } = req.body;
    const email = clean(req.body.email);
    if (await User.exists({ email }))
      return res.status(409).json({ message: 'An account with this email already exists' });
    const user = await User.create({ name, email, password });
    res.status(201).json(payload(user));
  } catch (e) { next(e); }
};

exports.login = async (req, res, next) => {
  try {
    const email = clean(req.body.email);
    const password = String(req.body.password || '');
    if (!email || !password) return res.status(400).json({ message: 'Enter your email and password' });
    const user = await User.findOne({ email }).select('+password');
    if (!user || !(await user.comparePassword(password)))
      return res.status(401).json({ message: 'Incorrect email or password' });
    res.json(payload(user));
  } catch (e) { next(e); }
};

exports.me = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(401).json({ message: 'Account no longer exists. Please register again' });
    res.json({ id: user._id, name: user.name, email: user.email });
  } catch (e) { next(e); }
};
