# Family Tree

A family tree app for building your own family records. People are stored in `data/family.json` and managed through the API and the web UI: list, search, view, add, edit, delete, and link parents, spouses, and children. The UI has two tabs: **Tree**, a zoomable family tree laid out by generation with spouse and parent/child connectors, and **Directory**, a searchable card grid of all people. Photos are optional and only shown in Directory/detail when a person has one; Tree nodes show a neutral dummy portrait and birth–death years.

Each person has a unique link at `/person/:id` that opens their record directly, and the detail view includes an automatic timeline built from their birth, children's births, spouses' deaths, and death, shown below the Details card.

## Structure

- `backend/` — TypeScript API built with Node.js and Express
- `data/family.json` — Local data store (starts empty; managed through the API and UI)
- `frontend/` — React, TypeScript, and Tailwind CSS interface built with Vite (Tree and Directory views)
- `data/photos/` — Uploaded person photos (created on first upload)

## Person fields

- `displayName`, `firstName`, `middleName`, `lastName`
- `description`
- `photoUrl` — an uploaded photo URL (`/api/photos/...`) or an external `http(s)` image URL; empty if none
- `dateOfBirth` (required), `dateOfDeath` (optional) — `YYYY-MM-DD`
- `parentIds`, `spouseIds`, `childrenIds` — person ids; relationships are kept in sync in both directions

In the UI, **Add person** collects basic details; **Edit** adds a Relationships section where you can link existing people or create new parents, spouses, and children inline before saving.

## API Endpoints

- `GET /api/health` — Server status
- `GET /api/family` — Full dataset (`{ people }`)
- `GET /api/people?q=...` — List or search people by name/description
- `GET /api/people/:id` — One person with resolved `parents`, `spouses`, `children`, and `siblings`
- `POST /api/people` — Create a person; accepts the fields above, including optional `parentIds`, `spouseIds`, `childrenIds`
- `PUT /api/people/:id` (or `PATCH`) — Edit a person; send any subset of fields, relationship arrays replace the current list
- `DELETE /api/people/:id` — Delete a person and remove them from everyone else's relationships
- `POST /api/photos` — Upload a photo as `{ dataUrl }` (base64 PNG, JPEG, WebP, or GIF, max 5 MB); responds `{ url }`
- `GET /api/photos/:filename` — Serves uploaded photos; files are removed when no person references them

Example:

```bash
curl -X POST http://localhost:8080/api/people \
  -H "Content-Type: application/json" \
  -d "{\"displayName\":\"Alice Parent\",\"firstName\":\"Alice\",\"lastName\":\"Parent\",\"dateOfBirth\":\"1950-05-01\",\"description\":\"Family historian.\"}"
```

## Running

From the project root:

```bash
npm install
npm install --prefix backend
npm install --prefix frontend
npm run dev
```

Or build and run the production server on `http://localhost:8080`:

```bash
npm run build
npm start
```

`npm run dev` starts the Express API on port 8080 and the Vite dev server on port 5173, with `/api` proxied to Express. `npm start` serves the built frontend and the API together on port 8080.
