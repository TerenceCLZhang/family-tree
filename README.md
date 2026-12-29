# Family Tree

A local family tree manager built with React, Tailwind CSS, and an Express API. People live in `data/family.json` and start empty (`{ "people": [] }`). No database or external services are required.

## What you can do

- **Tree view** — people laid out by generation, couples side by side, with parent/child connectors. Drag anywhere to pan, scroll or pinch to zoom toward the cursor (20%–150%), use `−` / `+` / `Fit` / `Reset`, and search to highlight matches.
- **Directory view** — searchable card grid of all people.
- **Person pages** — every person has a unique link at `/person/:id`; direct links, reloads, and browser back/forward open their details. The detail view includes an optional photo, About, Family links, Details, and an automatic chronological **Timeline** (birth, children's births, spouses' deaths, death, with ages; family events link to that person).
- **Add, edit, and connect** — add people with the form; edit relationships in the edit modal by linking existing people or creating new parents, spouses, and children inline. Relationships stay in sync in both directions, and deleting a person cleans up everyone else's links.
- **Photos** — optional. Upload an image (resized in the browser, PNG/JPEG/WebP/GIF, max 5 MB) or paste an image URL under **Advanced** when adding/editing. Directory, detail, form, and relation views show a photo only when one is set; tree nodes use a neutral silhouette when no photo is set or an image fails to load.

## Data model

`data/family.json` is read fresh on each API request and rewritten after mutations. Uploaded photos are stored in `data/photos/` (gitignored) and removed when no person references them.

| Field | Notes |
| --- | --- |
| `displayName` | Required, max 120 characters |
| `dateOfBirth` | Required, `YYYY-MM-DD` |
| `dateOfDeath` | Optional `YYYY-MM-DD`; cannot be before `dateOfBirth` |
| `firstName`, `middleName`, `lastName` | Optional, max 80 characters each |
| `description` | Optional, max 5000 characters |
| `photoUrl` | Empty, `http(s)` URL, or site-relative path such as `/api/photos/<file>`; data URLs are rejected (upload via `POST /api/photos` first) |
| `parentIds`, `spouseIds`, `childrenIds` | Arrays of person ids; kept in sync in both directions |

Dates must be valid calendar dates. Relationships cannot self-reference, target unknown ids, combine conflicting roles (parent/spouse/child), or create a parent/child cycle.

## API

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Status and `peopleCount` |
| `GET` | `/api/family` | Full `{ people }` dataset |
| `GET` | `/api/people?q=...` | `{ count, people }`; `q` searches names and description |
| `GET` | `/api/people/:id` | `{ person, parents, spouses, children, siblings }` (siblings share at least one parent) |
| `POST` | `/api/people` | Create a person (201); accepts any fields above, including relationship arrays |
| `PUT` / `PATCH` | `/api/people/:id` | Partial update; a supplied relationship array replaces that list, an omitted one is unchanged |
| `DELETE` | `/api/people/:id` | Delete a person and remove reciprocal relationships |
| `POST` | `/api/photos` | Upload `{ dataUrl }` (base64 image data URL) → `{ url }` |
| `GET` | `/api/photos/:filename` | Serve an uploaded photo |

## Running

Requires Node.js 18+ and npm.

```bash
npm install
npm install --prefix backend
npm install --prefix frontend
npm run dev
```

`npm run dev` starts the Express API on port 8080 and the Vite dev server on `http://localhost:5173` (with `/api` proxied to Express).

To build and serve everything from one server on `http://localhost:8080` (including direct `/person/:id` links):

```bash
npm run build
npm start
```

The backend listens on `PORT` (default `8080`). `npm run build` runs TypeScript checks for both packages.

Checks: `npm run typecheck`, `npm run lint`, and `npm test` (Jest: backend API validation/relationships/photos and frontend timeline/tree layout). GitHub Actions runs these plus the build (`verify` job) and `npm audit --audit-level=low` for root, backend, and frontend (`audit` job) on every PR; both checks must pass before merging. `main` is protected: changes must go through a pull request (template: Context, Short description, Tests) with up-to-date branches, no force pushes or deletions. Each PR also gets an automatic code-owner review request (for non-owner authors) and a `risk/low|medium|high` label with a scored comment. Dependabot consolidates npm updates (root, backend, frontend) and GitHub Actions into one weekly PR; patch/minor-only PRs auto-merge after CI passes, while PRs containing major updates wait for manual review. See `AGENTS.md` for the detailed file map and UI verification checklist.
