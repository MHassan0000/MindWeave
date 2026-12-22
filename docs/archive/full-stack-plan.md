# MindWeave full-stack implementation plan (archived)

Implementation update: the shipped React/Vite TypeScript client lives in `web/src`, with Express in `server` and its Vercel entry point in `api`. The implementation uses atomic, revision-checked workspace documents with a 3.5 MiB budget. See `README.md` for the implemented HTTP contract, local setup, tests and Vercel deployment. The milestones below record the original design proposal.

MindWeave is a personal knowledge map. The semester release should let a student sign in, open a workspace for a course, capture an idea, connect it to another note and pick up the same graph on a second device. Build and demonstrate that journey early. It exercises the interface, authorization, database and deployment in one short workflow.

## 1. Preserve the working product

| Existing implementation | Migration decision |
| --- | --- |
| `index.html`, six CSS files and eleven ordered scripts | Keep the static version usable while the React app is under construction. Capture desktop and phone screenshots plus a short interaction checklist before porting. |
| `js/01-state.js` and `js/07-render.js` share mutable page state and rebuild DOM | Give React ownership of rendering. Represent selected note, filters and view in the route or query string. Keep transient drag and editor state close to the component that owns it. |
| `js/03-storage.js` loads a single workspace from `mindweave.workspace.v1` | Offer a previewed, private import after sign-in. Keep the seven-note JavaScript map as an optional starter workspace for new users. |
| `js/05-notes.js` and `js/06-connections.js` implement note editing and undirected links | Preserve plain text, case-insensitive tag matching, unsaved-edit protection, duplicate-link prevention and cleanup of links on delete. Enforce data rules in the API. |
| Graph controls, drawers and themes | Preserve saved coordinates, zoom, fit, selection across views, keyboard search, Escape, focus restoration and `mindweave.theme.v1`. Keep list view as the initial choice on phones. |

Ship private accounts, multiple course workspaces, graph and list views, search, tags, import and versioned JSON export in the first release. Consider shared workspaces after release. Sharing changes the ownership model and would require memberships, invitations and revocation across every workspace endpoint.

## 2. Architecture and repository layout

Use one npm workspace with TypeScript throughout. The browser calls relative `/api/v1` URLs. In development Vite proxies those requests to Express. In production one Express service behind HTTPS serves the API and the compiled client. This keeps the cookie, frontend routes and API on one public origin and gives a semester team one service to deploy.

| Proposed path | Responsibility |
| --- | --- |
| `apps/web/src` | Vite, React, React Router, TanStack Query, feature folders for auth, workspaces and the note editor. Reuse the current design tokens and port the note cards to React. Use React Flow with custom note nodes for drag, pan, zoom and fit. |
| `apps/api/src` | Express app factory, separate process entry point, environment validation, session middleware, feature routers, Mongoose models and services for writes spanning collections. |
| `packages/contracts` | Zod request and response schemas, API error codes and versioned import/export types shared by web and API. Database models stay server-side. |
| `tests/e2e` | Browser journeys against the built application, a disposable Mongo replica set and a test mail inbox. |

The first runnable slice is **sign in → create a workspace → save one note → see it after signing in on a second browser**. Implement this with the real API before building the full graph. Keep React Query as the source of server data and component state as the source of unsaved edits. Clear private caches on logout or account switch. Send the final position once per completed drag and announce “Saved” only after acknowledgement.

## 3. MongoDB data design

| Collection | Fields and indexes | Rule |
| --- | --- | --- |
| Users | Normalized email with a unique index, display name, password hash, verified timestamp, session generation, timestamps | Return an explicit public profile. Increment session generation on password reset and check it when authenticating requests. |
| Workspaces | Owner ID, name, timestamps, mutation counter, optional import key. Index owner + updated time + ID, unique partial index on owner + import key when present | All workspace operations derive the owner from the authenticated session. |
| Notes | Workspace ID, title, body, display tags, normalized tag keys, x/y, timestamps, revision | Index workspace + updated time + ID for cursor pagination and workspace + tag keys for filtering. Match expected revision on updates. |
| Connections | Workspace ID, lower endpoint ID, higher endpoint ID, created time | Canonically sort IDs. Use a unique compound index on workspace + both endpoints and a second index on workspace + higher endpoint for incident-edge lookups. Both endpoints must exist in that workspace and differ. |
| Sessions | Session ID, user ID, generation, absolute expiry and idle expiry | Use a shared Mongo session store with expiry cleanup. Enforce expiry at request time. |
| Account tokens | User ID, purpose, token digest, expiry | Unique index on digest and TTL index on expiry. Atomically consume an unexpired verification or reset token once. |

Keep note documents separate so editing one note never requires rewriting an entire graph. Use Mongoose transactions for note deletion plus incident-edge cleanup, workspace deletion and import. For structural writes, first update the parent workspace mutation counter inside the transaction, then check endpoints or quotas and write the children. This makes a racing delete and connect contend on the same document. Keep transactions short, use the driver's retry handling and dispatch email outside transaction callbacks. Local development and CI need a replica set. [Mongoose transactions](https://mongoosejs.com/docs/transactions.html)

## 4. HTTP contract

All paths below sit under `/api/v1`. Private routes require a live session and a workspace ownership check. Scope child lookups by workspace and ID together. Return the same 404 for an absent or inaccessible workspace.

| Routes | Behavior and response |
| --- | --- |
| `POST /auth/register`, `/auth/verify`, `/auth/resend-verification`, `/auth/login`, `/auth/logout`; `GET /auth/me`, `/auth/csrf` | Register, verify and start a session. Restore the profile on refresh. Let users request another verification email if delivery fails. |
| `POST /auth/forgot-password`, `/auth/reset-password` | Accept a recovery request with a generic response. Confirm a new password and invalidate existing sessions. |
| `GET/POST /workspaces`; `GET/PATCH/DELETE /workspaces/:wid` | List, create, open, rename or delete a workspace. Show its name and note count before confirming deletion. |
| `GET/POST /workspaces/:wid/notes`; `GET/PATCH/DELETE /workspaces/:wid/notes/:nid` | Cursor-paginated list, note details and revision-checked mutations. Allowlist editable fields, including coordinates. Return the saved document or 204 on deletion. |
| `GET /workspaces/:wid/graph`; `POST /workspaces/:wid/connections`; `DELETE /workspaces/:wid/connections/:eid` | Return lightweight note summaries, positions and edges. Link two notes or remove an edge. Treat repeated creation of the same pair as an existing link. |
| `POST /workspaces/import`; `GET /workspaces/:wid/export` | Create a private workspace atomically from a validated file or legacy payload. Export portable JSON with schema version, notes, dates, coordinates and links. |

Use a consistent error body with a code, message, optional field errors and request ID. Define 400 for malformed input, 401 for expired sessions, 409 for stale edits, 413 for oversized imports and 429 for throttling. Preserve the user's draft after failure. On a conflict, show the saved version alongside their draft and let them decide which text to apply.

**Initial capacity targets.** Start with 500 notes and 2,000 connections per workspace, 120 characters per title, 10,000 per body and 12 tags per note. Limit JSON imports to 8 MiB and review these proposed budgets with real fixtures. Use separate smaller body limits for ordinary mutations. Count UTF-8 bytes when checking import/export round trips and enforce a workspace byte budget below the import limit, including serialization overhead. Provide an actionable limit message before a write. For this bounded release, preserve case-insensitive substring search across titles and bodies with an owner-scoped, workspace-bounded query and escaped literal input. Debounce search, combine it with exact normalized tag filters and return matched IDs for graph highlighting. Profile before adding a dedicated search service.

## 5. Authentication and configuration

Use email and password with Argon2id through a maintained library. Tune the work factor on the deployment host using OWASP guidance. Require email verification before workspace access. Use generic recovery responses, rate-limit by account and IP in a shared store, and give verification and reset tokens distinct purposes. Build email links from the configured public origin. Let a GET open a confirmation screen and consume the token with POST so email scanners cannot use it by visiting the link. [Password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) · [Password recovery guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)

Use `express-session` with a Mongo-backed store. Regenerate the session ID at login, destroy the session on logout and expire its cookie. Set host-only, HttpOnly, SameSite=Lax cookies and Secure in production. Start with a 12-hour idle limit and a seven-day absolute lifetime. Use a session-bound CSRF token and validate Origin on browser mutations, including authentication forms. Configure trusted proxy hops for the actual deployment. Apply Helmet, explicit validation and request limits at the API boundary. [Express session configuration](https://expressjs.com/en/resources/middleware/session/)

The root `.env.local` contains the full application configuration proposed for this release. Root development scripts should load it explicitly for Express and read the port for Vite's server-side proxy configuration. Validate types at startup and reject missing secrets, placeholder credentials and insecure production origins. Serve only the client build directory. In production, inject the same keys from the host's secret settings. The client needs only relative URLs. Vite exposes prefixed client variables in browser builds, so keep credentials in the server configuration. [Vite environment handling](https://vite.dev/guide/env-and-mode)

| Keys | What to supply |
| --- | --- |
| `NODE_ENV`, `PORT`, `APP_ORIGIN`, `TRUST_PROXY_HOPS` | Local defaults are filled in. Set production mode, the host-assigned port, the public HTTPS origin and the verified proxy count when deploying. |
| `MONGODB_URI` | A connection string including database name, using a database-scoped application account. Use separate credentials and databases for development, staging and production. |
| `SESSION_SECRET` | An independently generated high-entropy secret per deployment, shared by all replicas. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | SMTP provider details and verified sender. Require STARTTLS on port 587 or use implicit TLS on 465. Route CI mail to a disposable inbox. |

## 6. Interface and migration experience

**Workspace home.** After sign-in, show the student's courses with note counts and last-edited times. Give a first-time user three meaningful choices: start empty, explore the JavaScript sample or import a workspace. Use the existing muted note palette and light/dark themes across auth, dashboard and editor.

**Editor.** On desktop, keep the searchable note rail, central canvas and contextual inspector. Put graph/list and fit controls near the canvas. On tablet, collapse the rail into a drawer. At the existing 700px phone breakpoint, default to the list and open a full-height note sheet. Expose linking and unlinking from the list so a keyboard or touch user can complete every task. Provide a keyboard way to move a node. Restore focus after closing sheets, respect reduced motion and announce save errors and connection results.

**Feedback.** Distinguish loading, empty workspace, zero search results, saving, saved, offline and conflict states. Keep drafts on screen after an unsuccessful save and offer retry. Prompt before discarding changes. Confirm destructive actions with the note or workspace name and describe their effect on links.

**Existing data.** On the original browser origin, detect `mindweave.workspace.v1` after sign-in. Display the destination account, note and link counts, and validation issues before upload. Map old string IDs to database IDs, preserve coordinates and valid timestamps, deduplicate undirected pairs and report invalid references. Require explicit acceptance of any skipped entries. Use a stable per-import key and return the existing result on retry. Keep the local copy. For a domain or port change, ship a download action on the original site before cutover and accept that file on the new site. A browser holding only a local copy must be able to complete this path.

## 7. Delivery sequence and acceptance gates

Illustrative six-week schedule for one student. Each milestone ends with a demonstrable result.

| Week | Build | Demonstrate before proceeding |
| --- | --- | --- |
| 1 | Capture parity fixtures, scaffold web/API/contracts, pin Node and npm versions, add root dev/build/test scripts, replica-set setup and CI. Deploy a staging shell. | Fresh checkout with filled configuration serves React and makes a successful same-origin API request backed by Mongo. |
| 2 | Implement account lifecycle, private workspaces and one simple note editor. | Verify an account, save a note, open it in a second browser, reset the password and confirm old sessions expire. A second account cannot read or edit that note. |
| 3 | Port graph/list, inspector, search, tags, theme and connection controls. Add stale-write handling and transactional cleanup. | Drag survives reload, reversed duplicate links collapse, and simultaneous delete/connect leaves zero orphan edges. |
| 4 | Finish course dashboard, phone layouts, accessibility and import/export. | Import the original seven notes and nine links, retry without duplication, and round-trip a user-created map including coordinates. Complete a note-and-link journey at 375px and with keyboard alone. |
| 5 | Exercise failure states, large fixtures and production configuration on staging. | A network interruption preserves the draft. Two tabs editing the same note produce a recoverable conflict. Production build passes the checks below. |
| 6 | Rehearse migration, restore and rollback. Publish the built release and prepare a short semester demo. | From a fresh browser, register, receive mail, import a course map, link a note, open it on a phone and recover the account. Record release identifier and restore evidence. |

## 8. Release checks and operations

- **Functional tests.** Unit-test tag normalization, legacy ID mapping, canonical edge pairs and validation boundaries. Run API integration tests on a real disposable replica set for session expiry, CSRF, two-account isolation on every child route, reset token reuse, import retry, concurrent graph writes and rollback on failure. Use Playwright for the end-to-end journeys above.
- **Usability and performance.** Check 375px, 768px and 1440px layouts, light and dark contrast, keyboard navigation and focus return. Seed a 500-note map and 2,000 edges. Proposed targets on a documented staging machine are a usable workspace within two seconds on simulated fast 4G and p95 note saves below 500 ms with ten concurrent users. Record measurements, payload sizes and slow queries. If canvas rendering misses the target, render visible nodes first and load full note bodies on selection.
- **Release pipeline.** Run clean dependency install, lint, type-check, unit/integration tests, client/server builds and staging browser tests. Deploy the same immutable build to production. Apply indexes in an explicit migration step and verify them before traffic switches. Route API errors to JSON and browser deep links to the SPA. Smoke-test both after deployment.
- **Operations.** Expose separate liveness and Mongo-backed readiness endpoints. Log request IDs, latency, status and non-sensitive error codes. Redact cookies, reset links, passwords and note contents. Monitor API errors, failed email deliveries, database saturation and backup status. Drain requests and close Mongo connections on shutdown.
- **Recovery.** Enable daily database backups with an initial seven-day retention target. Before launch, restore into an isolated database and verify note counts, graph links and account access. Keep the previous application build deployable and use backwards-compatible schema changes across the rollback window. Document who can roll back the service and restore the database. Preserve the old site's export route through migration.

Release when these gates pass on the deployed build with working mail, a verified restore and a completed cross-device user journey.
