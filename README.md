# WCTR Archive

WCTR Archive is a team-based document archive application. It uses React/Vite for the browser UI, Express for the REST API, PostgreSQL for application data and sessions, and cookie-based authentication.

## Run locally on Windows

Requirements: Node.js 22 or newer and a running PostgreSQL database.

1. Create local environment files from the examples:

   ```powershell
   Copy-Item backend/.env.example backend/.env
   Copy-Item frontend/.env.example frontend/.env.local
   ```

   Set the local database password and a random `SESSION_SECRET` of at least 32 characters in `backend/.env`. Do not commit either environment file.

2. Create database `wctr_archive`, then run these SQL files in pgAdmin Query Tool against that database, in order:

   - `backend/migrations/001_initial_schema.sql`
   - `backend/migrations/002_session_store.sql`
   - `backend/seeds/001_initial_reference_data.sql`
   - `backend/migrations/003_notifications.sql`

3. Install dependencies once:

   ```powershell
   cd backend
   npm install
   cd ../frontend
   npm install
   ```

4. Start the API in one terminal:

   ```powershell
   cd backend
   npm run dev
   ```

5. Start Vite in a second terminal:

   ```powershell
   cd frontend
   npm run dev
   ```

Open the Vite URL, normally `http://localhost:5173`. The backend health checks are `http://localhost:3000/api/health` and `http://localhost:3000/api/health/db`.

The frontend API address is configured with `VITE_API_BASE_URL` in `frontend/.env.local`. The backend's allowed browser origin is configured with `FRONTEND_ORIGIN` in `backend/.env`.

## Checks

Run in their respective folders:

```powershell
# frontend
npm run lint
npm run build

# backend
npm run test:upload
npm run test:access
```

`test:access` is an integration test. It requires PostgreSQL and the backend server to be running, and creates temporary accounts and documents that it removes at the end.

Uploaded files are stored under `backend/storage/attachments/` and their metadata is stored in PostgreSQL. Keep the storage directory private and backed up with the database in a deployment environment.
