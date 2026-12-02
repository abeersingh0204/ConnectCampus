# CampusConnect

CampusConnect helps Chitkara University students find people for campus activities, host rooms and events, and coordinate plans.

## Features

- Discover, search, and host campus rooms
- Publish and register for club events, with waitlists
- Manage room chat, check-in, and reminders
- View activity history and rate room hosts
- Block accounts and submit private safety reports

## Run locally

The application is in [`frontend/`](./frontend/).

```powershell
cd frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```

Add your Firebase web app settings to `frontend/.env.local` before using authentication or Firestore. Never commit that file or any service-account credentials.

See the [Firebase setup guide](./frontend/FIREBASE_SETUP.md) for database configuration and the [admin setup guide](./frontend/ADMIN_SETUP.md) for admin access.

## Checks

Run from `frontend/`:

```powershell
npm run lint
npm run build
```

## Deployment

The frontend can be deployed to Vercel with `frontend/` as the project root. Add the required `VITE_FIREBASE_*` variables in the deployment settings and authorize the deployed domain in Firebase Authentication.
