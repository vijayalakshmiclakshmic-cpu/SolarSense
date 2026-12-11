# SolarSense – Solar Energy Performance and Fault Analysis

Full-stack project: **React.js** (frontend) · **Node.js + Express** (backend) · **MongoDB** (database).

## Run it (3 steps)

Requirements: Node.js 18 or newer. MongoDB is optional for local use (see below).

```bash
npm run setup     # installs backend, frontend and the helper that runs both
npm run dev       # starts API on :5000 and website on :5173
```

Open **http://localhost:5173** and log in with the demo account:

**demo@solarsense.app / demo1234**  (or press "Try the demo account")

You can also register your own account.

### About MongoDB
The backend connects to `MONGO_URI` in `backend/.env` (default `mongodb://127.0.0.1:27017/solarsense`).
- **MongoDB installed and running?** It is used automatically.
- **No MongoDB?** In development the backend starts a built-in MongoDB and keeps its files in `backend/.data`
  (first start downloads it once, so you need internet that time).
- **MongoDB Atlas?** Put the connection string in `backend/.env` as `MONGO_URI`.

On first start the demo account is created with 90 days of realistic data (5 panels, dust, overheating, an open circuit
and a repaired bypass diode), so every page has something to show.

### Sample CSV data
The `sample-data` folder holds the demo panels and ~3,100 readings as CSV files. Import `readings.csv` on the Readings page of any account after adding the panels.

### If login does not work
1. Open http://localhost:5000/api/health. It must say `"status":"ok"` and `"database":"connected"`.
2. The login page shows a red message if the backend or database is not reachable.
3. Run the two parts separately to see errors: `npm run dev --prefix backend` and `npm run dev --prefix frontend`.

## Features
| Requirement | Where |
|---|---|
| Login and registration | Login page, JWT, bcrypt-hashed passwords, every user sees only their own data |
| Professional monitoring dashboard | **Overview**: panel array status, KPIs, energy chart, faults, to-do list |
| Solar installation management | **Installations**: add, edit, delete panels (rated power, tilt, tariff) |
| Daily, weekly, monthly energy charts | **Energy** (and Overview): actual vs expected, with money lost; next-day forecast |
| Weather-based generation analysis | **Weather analysis**: sky condition, weather loss vs fault loss, output by sky type |
| Fault detection and alerts | **Faults** and **Notifications**: open/short circuit, overheating, dust/shading, severe drop, drop vs own history; each with a reason and a fix |
| Financial savings and loss | **Savings & loss**: bill savings, money lost, causes, per panel, monthly, projected loss |
| Maintenance recommendations | **Maintenance**: cleaning/inspection/repair suggestions, reminders, history |
| Before-and-after repair comparison | **Maintenance → Before and after repair**: 7 days before vs after, with chart and verdict |
| Downloadable reports | **Reports**: panel summary, daily totals, all readings, fault log (CSV) and print/save as PDF |

Data input: manual readings or CSV import (template on the Readings page). If you have no sunlight sensor, enter cloud
cover and the system estimates sunlight from cloud cover and time of day.

## How expected output is calculated
```
expected power = rated power × (sunlight ÷ 1000) × (1 − 0.004 × max(0, panel temp − 25))
performance    = actual power ÷ expected power
```
A panel is flagged when performance falls below its weather-adjusted expectation, so cloudy days are not reported as faults.
Weather loss = clear-sky potential − expected. Fault loss = expected − actual (when performance < 90%).

## Folder structure
```
solarsense/
├── package.json            helper scripts (setup, dev)
├── backend/
│   ├── server.js           entry point (connects DB, creates demo account, starts API)
│   ├── .env                local settings (already filled in)
│   └── src/
│       ├── app.js          Express app, CORS, routes, /api/health
│       ├── config/db.js    MongoDB connection (+ built-in fallback for development)
│       ├── models/         User, Panel, Reading, Alert, Maintenance
│       ├── controllers/    auth, panels, readings, analytics, maintenance, alerts, reports
│       ├── routes/         REST routes
│       ├── services/       analysis.js (engine), readingService, maintenanceService, demoData
│       ├── middleware/     JWT auth, validation, error handler
│       └── utils/csv.js    CSV import/export
│   └── tests/              Jest unit tests + Supertest API tests (npm test)
└── frontend/
    ├── vite.config.js      dev proxy: /api → http://localhost:5000
    └── src/
        ├── api.js          all backend calls
        ├── context/        AuthContext
        ├── components/     Sidebar, EnergyChart, Stat, PageHead, Field, StatusBadge
        └── pages/          Auth, Dashboard, Panels, Readings, Energy, Weather, Financial,
                            Faults, Maintenance, Reports, Notifications
```

## API (all except auth and health need `Authorization: Bearer <token>`)
| Method | Endpoint | Purpose |
|---|---|---|
| GET | /api/health | Server and database status |
| POST | /api/auth/register · /api/auth/login | Create account · log in |
| GET | /api/auth/me | Current user |
| GET POST PUT DELETE | /api/panels | Installations |
| GET POST DELETE | /api/readings · POST /api/readings/import | Readings, CSV import |
| GET | /api/analytics/summary · panels · trend?period=daily\|weekly\|monthly · forecast · weather · financial | Dashboard data |
| GET POST PUT DELETE | /api/maintenance · /recommendations · /reminders · /:id/verification | Maintenance and before/after |
| GET PATCH | /api/alerts · /:id/read · /read-all | Notifications |
| GET | /api/reports/performance · performance.csv · daily.csv · readings.csv · faults.csv | Reports |

## Deployment (live URL for the expo)
1. **Database**: create a free MongoDB Atlas cluster, allow access from anywhere, copy the connection string.
2. **Backend (Render)**: new Web Service from `backend/` (see `render.yaml`). Set `MONGO_URI`, `JWT_SECRET`, and
   `CLIENT_URL` = your frontend URL. Check `https://<api>/api/health` shows `database: connected`.
3. **Frontend (Vercel)**: root directory `frontend`, set `VITE_API_URL=https://<api>/api`. `vercel.json` handles page refresh routing.
4. Open the frontend URL and log in with the demo account (created automatically on the first backend start).
