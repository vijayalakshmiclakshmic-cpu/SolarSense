const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { protect } = require('./middleware/auth');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();
// CORS: localhost on any port (development) plus every URL listed in CLIENT_URL (comma separated)
const allowed = (process.env.CLIENT_URL || '').split(',').map((u) => u.trim().replace(/\/$/, '')).filter(Boolean);
app.use(cors({
  origin(origin, cb) {
    if (!origin || allowed.includes('*') || allowed.includes(origin) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return cb(null, true);
    return cb(null, false);
  },
}));
app.use(express.json({ limit: '2mb' })); // 2 MB allows CSV imports

// Health check: proves backend hosting and database connectivity after deployment
app.get('/', (req, res) => res.json({ name: 'SolarSense API', health: '/api/health' }));
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    ...(app.locals.dbError ? { error: app.locals.dbError } : {}),
    time: new Date().toISOString(),
  });
});

// Without a database every data route answers with a clear message instead of hanging
app.use('/api', (req, res, next) => {
  if (req.path === '/health' || mongoose.connection.readyState === 1) return next();
  res.status(503).json({ message: 'The database is not connected. Start MongoDB or set MONGO_URI in backend/.env, then restart the backend.' });
});

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/panels', protect, require('./routes/panelRoutes'));
app.use('/api/readings', protect, require('./routes/readingRoutes'));
app.use('/api/analytics', protect, require('./routes/analyticsRoutes'));
app.use('/api/maintenance', protect, require('./routes/maintenanceRoutes'));
app.use('/api/alerts', protect, require('./routes/alertRoutes'));
app.use('/api/reports', protect, require('./routes/reportRoutes'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
