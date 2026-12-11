// Manual re-seed:  npm run seed   (resets the demo account)
require('dotenv').config();
const connectDB = require('./config/db');
const { disconnectDB } = connectDB;
const { seedDemo } = require('./services/demoData');

(async () => {
  await connectDB(process.env.MONGO_URI);
  const r = await seedDemo();
  console.log(`Seed complete: ${r.readings} readings, ${r.alerts} notifications`);
  console.log('Login with demo@solarsense.app / demo1234');
  await disconnectDB();
})().catch((e) => { console.error(e.message); process.exit(1); });
