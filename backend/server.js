require('dotenv').config();
const app = require('./src/app');
const connectDB = require('./src/config/db');
const { ensureDemoAccount } = require('./src/services/demoData');

const PORT = process.env.PORT || 5000;

(async () => {
  let dbError = null;
  try {
    await connectDB(process.env.MONGO_URI);
    // Makes sure demo@solarsense.app / demo1234 always works, so login can be tested straight away
    if (process.env.SEED_DEMO !== 'false') await ensureDemoAccount();
  } catch (e) {
    dbError = e;
    app.locals.dbError = e.message;
  }
  try {
    const server = app.listen(PORT, () => {
      if (dbError) {
        console.error('\n⚠ The API is running on http://localhost:' + PORT + ' but there is NO DATABASE.');
        console.error('  Login will show "database not connected" until you fix MongoDB:');
        console.error('  1) install MongoDB Community Server and start it, OR');
        console.error('  2) paste a free MongoDB Atlas connection string into backend/.env as MONGO_URI.  Then restart.\n');
        return;
      }
      console.log(`\n✔ SolarSense API running on http://localhost:${PORT}`);
      console.log('  Health check : http://localhost:' + PORT + '/api/health');
      if (process.env.SEED_DEMO !== 'false') console.log('  Demo login   : demo@solarsense.app / demo1234');
    });
    server.on('error', (e) => {
      console.error(e.code === 'EADDRINUSE' ? `\n✖ Port ${PORT} is already in use. Close the other backend (or old SolarSense) and run again.` : `\n✖ ${e.message}`);
      process.exit(1);
    });
  } catch (e) {
    console.error('\nServer not started:', e.message);
    process.exit(1);
  }
})();
