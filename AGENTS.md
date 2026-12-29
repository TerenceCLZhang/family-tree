# AGENTS.md

Guidance for coding agents working in this repository.

## Project overview

Family tree manager. The user builds their own tree, starting from an empty store (`data/family.json` is `{ "people": [] }`). The Express API handles CRUD for people and keeps parent/spouse/child relationships in sync in both directions. The React + Tailwind frontend is a simple, neutral interface with two tabs: a zoomable/pannable Tree laid out by generation (couples side by side, children below with connectors) and a Directory grid of person cards. Both open a detail view with family links, and the create/edit modal supports optional photo upload. Tree nodes show a neutral dummy portrait when no photo is set and display the birth–death years; detail, directory, and form views only render photos when present (no initials or placeholder avatar boxes there). Relationships are edited only when editing an existing person, where you can link existing people or create new parents/spouses/children inline.

## Commands

Run from the project root.

| Task | Command |
| --- | --- |
| Install all deps | `npm install && npm install --prefix backend && npm install --prefix frontend` |
| Dev (API 8080 + Vite 5173) | `npm run dev` |
| Build both | `npm run build` |
| Production server (8080) | `npm start` |
| Typecheck | `npm run typecheck` |
| Lint | `npm run lint` |
| Tests | `npm test` |
| Backend only | `npm run dev --prefix backend` / `npm run build --prefix backend` |
| Frontend only | `npm run dev --prefix frontend` / `npm run build --prefix frontend` |

Jest tests live in `backend/tests/` (API integration via supertest) and `frontend/tests/` (timeline and tree layout utils). ESLint uses the root `eslint.config.mjs` (flat config, TS recommended rules). `.github/workflows/ci.yml` runs install, typecheck, lint, tests, and build (`verify`) plus `npm audit --audit-level=low` across root/backend/frontend (`audit`) on pushes/PRs; `.github/CODEOWNERS` assigns `* @TerenceCLZhang`; `.github/pull_request_template.md` asks for Context, Short description, and Tests. `main` has branch protection: PR-only (enforced for admins), required `verify` and `audit` checks with strict up-to-date branches, no force pushes or deletions. `.github/workflows/pr-review.yml` + `.github/scripts/pr-risk.mjs` request the code owner's review on non-owner PRs and label/comment a `risk/*` score. `.github/dependabot.yml` uses a multi-ecosystem group to combine npm (root, backend, frontend) and GitHub Actions updates into one weekly PR; `.github/workflows/dependabot-automerge.yml` enables auto-merge for patch/minor-only PRs (major updates stay manual), waiting for the required CI checks.

## Structure

- `backend/src/server.ts` — entry point, listens on `PORT` (default 8080)
- `backend/src/app.ts` — Express app; mounts `/api`, serves `/api/photos` from `data/photos/`, serves `frontend/dist` in production with SPA fallback, JSON error handler (JSON body limit 8 MB for photo uploads)
- `backend/src/routes/api.ts` — all API routes, validation, and relationship syncing
- `backend/src/data.ts` — loads/normalizes and saves `data/family.json`; exports `PHOTOS_DIR`
- `backend/src/photos.ts` — saves base64 data-URL uploads to `data/photos/` (max 5 MB; PNG/JPEG/WebP/GIF) and deletes unreferenced files
- `backend/src/types.ts` — backend domain types (`Person`, `FamilyData`, response shapes)
- `frontend/vite.config.ts` — React + `@tailwindcss/vite` plugins, `/api` proxy to port 8080
- `frontend/src/App.tsx` — loads people, client-side search, Tree/Directory tab state, detail/form state, `/person/:id` URL routing (pushState, popstate/back-forward, deep links), create/edit/delete handlers; on edit save, creates inline-added people first, remaps their temp ids, then updates the person (rolls back created people on failure)
- `frontend/src/api.ts` — typed fetch helpers for the API (`PersonInput`, `PersonSubmission`, `PendingRelatedPerson`, `uploadPhoto`)
- `frontend/src/types.ts` — frontend copies of domain types
- `frontend/src/ui.ts` — shared Tailwind class strings for buttons, inputs, and labels
- `frontend/src/utils/people.ts` — date/lifespan/name formatting helpers
- `frontend/src/utils/image.ts` — reads an image file and resizes it via canvas to a JPEG data URL (max 600px)
- `frontend/src/utils/treeLayout.ts` — builds the family tree layout: family units (anchor + rootless spouses), parent-child groups, tidy subtree widths, generation rows, and canvas dimensions (fixed node sizes, no DOM measuring)
- `frontend/src/utils/timeline.ts` — builds the automatic person timeline (birth, children's births, spouses' deaths, death) sorted by date with ages at each event
- `frontend/src/styles.css` — Tailwind CSS v4 entry and base body styles
- `frontend/src/components/` — `SiteHeader`, `FamilyTree` (Tree tab: layout, SVG connectors, zoom controls, drag-to-pan from anywhere on the board, scroll-wheel zoom toward the cursor, search dim/highlight), `PersonNode` (fixed-size tree card; click opens details, no edit/delete buttons on the tree board), `PersonCard` (Directory tab card), `PersonDetail` (overlay at `/person/:id` with optional photo, About, Family, Details, auto Timeline below Details, Edit/Delete), `PersonForm` (create/edit modal: photo upload/preview/optional Advanced Image URL field, fields; edit-only Relationships section with existing-person dropdown, inline "New parent/spouse/child" mini-form, and Remove buttons), `RelationGroup`, `Stat`
- `data/family.json` — the live "database" (read fresh from disk on each API request, rewritten after mutations)
- `data/photos/` — uploaded photo files (gitignored; created on first upload)

## Architecture notes

- No database or ORM: `loadData()` uses `fs.readFileSync`, `saveData()` writes the JSON file. `DATA_PATH` and `PHOTOS_DIR` can be redirected with `FAMILY_DATA_PATH` and `FAMILY_PHOTOS_DIR` so API tests use a temporary directory and never touch `data/family.json` or `data/photos/`.
- Person fields: `displayName` (required) and `dateOfBirth` (required), `firstName`, `middleName`, `lastName`, `description`, `photoUrl`, `dateOfDeath` (`YYYY-MM-DD` or empty), and relationship arrays `parentIds`, `spouseIds`, `childrenIds`.
- `photoUrl` must be empty, an `http(s)` URL, or a site-relative path such as `/api/photos/<file>`; data URLs are rejected in `photoUrl` (use `POST /api/photos` first). Replacing or deleting a person removes the old uploaded file only if no other person still references it.
- Display name and date of birth are required on create and cannot be cleared on update; date of death cannot be before date of birth; relationships reject self-links, unknown ids, parent/spouse/child conflicts, and parent cycles.
- Relationships are bidirectional: adding a parent sets the parent's `childrenIds`, adding a child sets the child's `parentIds`, and adding a spouse updates both `spouseIds`. Removing links and deleting a person clean up all reciprocal references.
- `POST`/`PUT`/`PATCH` accept `parentIds`, `spouseIds`, `childrenIds`; a provided array replaces that list, while an omitted array is left unchanged. `PUT`/`PATCH` are partial updates for scalar fields too.
- API endpoints: `GET /api/health`, `GET /api/family`, `GET /api/people?q=`, `GET /api/people/:id`, `POST /api/people`, `PUT|PATCH /api/people/:id`, `DELETE /api/people/:id`, `POST /api/photos` (`{ dataUrl }` -> `{ url }`).
- `GET /api/people/:id` returns `PersonDetailResponse`: `{ person, parents, spouses, children, siblings }` with full person objects resolved; siblings share at least one parent.
- Frontend uses relative `fetch('/api/...')`; Vite proxies `/api` to `http://localhost:8080` in dev.
- Domain types are duplicated in `backend/src/types.ts` and `frontend/src/types.ts`; keep them in sync when changing the data shape.

## Styling

- Tailwind CSS v4 (CSS-first, no `tailwind.config.js`), plain default palette: `bg-gray-50` page, white cards with `rounded-xl border border-gray-200 shadow-sm`, blue-600 primary buttons, gray text scale. Keep it simple and neutral; no custom theme tokens or component libraries.
- Prefer utility classes directly in JSX; put repeated class strings in `ui.ts`. Do not add component libraries or extra global CSS files unless necessary.
- Keep components `PersonNode`, `PersonCard`, `PersonDetail`, `PersonForm`, `RelationGroup`, and `Stat` updated together when changing the person model, since they all render person fields/relations/photos.
- Photos are optional and shown in portrait rectangles with rounded corners (`rounded-lg`) everywhere: `PersonNode` falls back to `/person-placeholder.svg` when no photo is set (and network errors also fall back), while directory, detail, and form views render `<img>` only when `photoUrl` is set and never use initials or placeholder tiles. `PersonForm` keeps the manual image URL input inside a collapsible **Advanced** section (expanded by default when editing a person who already has a `photoUrl`).
- Tree layout (`treeLayout.ts`) assumes fixed `NODE_WIDTH`/`NODE_HEIGHT` constants; keep `PersonNode` at those dimensions if you change them.

## Conventions

- TypeScript strict mode in both packages. Backend is CommonJS (`tsc` -> `dist/`); frontend is ESM React 18 + Vite.
- Backend: 2-space indent, single quotes, semicolons, named exports, `type` imports (`import type { ... }`).
- Frontend: function components with hooks, default-exported component files, typed props.
- Keep API responses shaped as defined in `types.ts`; the frontend depends on those field names.
- Do not commit `node_modules/`, `dist/`, `data/photos/`, or `.env*` files (see `.gitignore`).
- Update `README.md` when changing commands, endpoints, or the data format.

## Verifying UI changes

Start both servers with `npm run dev` and open `http://localhost:5173`. Check: empty state → Add person (fields + optional photo upload/preview, no Relationships section) → create more people and link them in Edit (link existing, create new inline, remove pending, save) → Tree tab shows generations, couples, and connectors; zoom/pan works; search dims non-matches → Directory tab shows the card grid → detail opens at `/person/:id`, shows photo only when present, auto timeline under Details → back/forward/close keep URL in sync → Edit modal keeps Image URL under Advanced → delete and clean up test data. `npm start` after `npm run build` serves the production bundle at `http://localhost:8080` (SPA fallback supports direct `/person/:id` links).
