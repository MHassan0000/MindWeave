# MindWeave

MindWeave is a private knowledge-map editor for course notes. The React interface lives in `web/src`. Express serves its production build and the same-origin JSON API. Mongoose stores accounts, login sessions and workspaces in MongoDB.

## Studying with MindWeave

- In **New note**, start blank or choose Lecture, Concept or Worked example. The outline is editable and saves with the note.
- Select a note and choose **Focus on this note** to explore its direct connections. **Show full map** returns to the previous view and zoom.
- Finish a **Study review** and choose **Tomorrow** or **Next week**. Open the topic from **Review schedule** in your library on any signed-in device. Completing its next review clears the old date so you can choose another.
- The homepage includes an editable sample notebook and a two-card recall exercise that work before sign-in.

## Run locally

Use Node 24 LTS or a newer supported release and npm. From the project root:

```sh
npm ci
npm run dev
```

Open **http://localhost:5173**. With a MongoDB placeholder, development downloads an official MongoDB binary on first use, binds it to loopback and keeps the database under `.local/mongo`. This initial download needs internet access and disk space. Set `MONGODB_URI` in `.env.local` to use an existing MongoDB deployment. Development prints verification and reset links in the terminal while mail credentials are incomplete. Development sessions use a temporary signing secret until `SESSION_SECRET` is set.

The public homepage includes read-only maps for JavaScript, color theory and music theory, plus a searchable sample notebook. Create an account, verify your email and sign in to open your library. Create a workspace, choose the JavaScript starter or import an exported JSON map. Every workspace edit is saved to MongoDB through the authenticated API.

## Editing

Use Map to drag notes, zoom and fit the canvas. List is the default on phones. Select a note to edit its contents or manage its undirected connections. The sidebar filters by tag and searches titles and content. Press / to search and Escape to close the inspector. A failed private write preserves a downloadable draft. A conflict requires reloading the saved map before applying your edits.

## Data and server

The library searches titles, text and tags across the signed-in student's workspaces. Search results open a note directly. Undo and Redo keep the last 20 saved edits in the current editor session, including deleted notes and their connections. Use Ctrl/Cmd+Z to undo and Ctrl/Cmd+Shift+Z to redo.

Use **Review this topic** in note details to study a note and its neighbors. **Study review** in the toolbar resumes the workspace's current queue on any signed-in device. **Share revision sheet** previews and publishes a read-only edition for 1–30 days. Anyone with its link can read that edition until expiry or revocation. Republish to update it.

Dragging and keyboard moves use `PATCH /api/v1/workspaces/:id` with the current revision and changed note coordinates. The server validates the resulting map and atomically advances the revision, including when multiple selected notes move together.

Search uses `GET /api/v1/workspaces/search?q=…&offset=…`. A workspace's `/study/review` resource stores progress in MongoDB and accepts answers at `/study/review/answer`. The owner manages the `/study/publication` resource. A signed-out reader receives only published note and connection data at `GET /api/v1/sheets/:token`. See the [release guide](docs/release.md) for the preview, benchmark, restore and rollback procedures.

Each bounded workspace is one MongoDB document. Its map and edges update atomically using the owner ID and expected revision as the write filter. A conflicting save returns 409. Every mutation validates its payload. A workspace supports 500 notes, 2,000 links and a 3.5 MiB serialized map. The size budget leaves room in a Vercel Function request and response. Sessions, throttling counters and users have separate collections. Cookie sessions are shared through MongoDB. Email tokens expire, are consumed once and are stored as digests. Password resets invalidate existing sessions.

The API is rooted at `/api/v1`. Account routes cover registration, verification, resend, login, logout, profile and recovery. Workspace routes are `GET/POST /workspaces`, `POST /workspaces/import`, and `GET/PUT/DELETE /workspaces/:id`. PUT expects the complete portable map plus its current revision. DELETE expects its current revision. Browser writes require the configured Origin and the session CSRF token from `GET /auth/csrf`.

## EmailJS setup

1. Connect a sender in the EmailJS dashboard under **Email Services** and copy its service ID.
2. Under **Account → Security**, select **Server-side** API access. Copy the public and private keys from your account settings. [EmailJS server-side setup](https://www.emailjs.com/docs/examples/nodejs/)
3. Create an account email template. Set **To Email** to `{{email}}`, **Subject** to `{{subject}}`, and **From Name** to `MindWeave`. Use the connected sender address and leave **CC** and **BCC** empty. Put `{{message}}` in the body and add a link using `<a href="{{link}}">{{action}}</a>`. MindWeave sends the subject, text, and link for each account action. [EmailJS template fields](https://www.emailjs.com/docs/user-guide/creating-email-templates/)
4. Set `MAIL_PROVIDER=emailjs` and fill in `EMAILJS_SERVICE_ID`, `EMAILJS_PUBLIC_KEY`, `EMAILJS_PRIVATE_KEY`, `EMAILJS_VERIFY_TEMPLATE_ID`, and `EMAILJS_RESET_TEMPLATE_ID` in `.env.local`. You can use the same template ID for verification and password reset. Keep the keys in the server environment. Restart development and test registration and password reset with an inbox you own.

If verification delivery fails after signup, the account stays pending. Use **Resend verification** after delivery is restored, or retry signup with the same credentials. For a local test while email delivery is unavailable, run `npm run dev -- --local-mail`. Open the verification and reset links printed in that terminal. Add `--local-db` to use the database in `.local/mongo` if Atlas is unavailable.

Set `MAIL_PROVIDER=smtp` to use SMTP instead. Fill in `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, and `MAIL_FROM` for that provider.

## Checks and deployment

```sh
npm test
npm run build
npm start
```

Tests use an isolated MongoDB and in-process test mailbox. The build type-checks the frontend and produces `dist/`. The production server serves this directory and the API. The runtime needs the `server/` and `shared/` directories, `dist/`, the package manifest, lockfile and production dependencies.

Run `npm run test:browser` after the build for the desktop and mobile browser journeys. The runner uses installed Chrome on Windows and Playwright Chromium on Linux. Install the Linux test browser with `npx playwright install --with-deps chromium`.

### Vercel

1. Import the repository with its root as the project directory. Choose Node 24. The checked-in `vercel.json` selects Vite, runs `npm run build`, publishes `dist` and routes `/api/*` to `api/entry.js`.
2. Provision a MongoDB database reachable from the Vercel function. Create a database-scoped user with index creation permissions. Configure your mail provider and verify its sender address.
3. In Vercel Project Settings → Environment Variables, set `MONGODB_URI`, `SESSION_SECRET`, and the settings for the selected mail provider. Generate a separate production session secret with at least 32 random bytes. Set `APP_ORIGIN` to the exact public HTTPS origin, with no trailing slash. Use production mode and set `TRUST_PROXY_HOPS=1` for one trusted Vercel proxy hop. `PORT` is used by the local listener.
4. Deploy and check `/api/ready`. Verify a registration email, then save a note and open it on another device. Set a separate database, sender configuration and exact origin on a stable preview domain when testing preview deployments. Redeploy after changing variables.

The function initializes Express on first request, shares its initialization promise across concurrent requests, and reuses the connection pool. The Vercel CDN serves the web build. See [Vercel Node.js functions](https://vercel.com/docs/functions/runtimes/node-js) and [project configuration](https://vercel.com/docs/project-configuration/vercel-json).

Use `GET /api/live` for process checks and `GET /api/ready` for database checks. Enable managed database backups and test restoration in an isolated database. Before enabling public traffic, verify a real email round trip, session cookies behind the deployed proxy, cross-device persistence, and restore/rollback using the deployment's credentials. Keep the prior service build available for rollback.

See the [feature roadmap](docs/roadmap.md) for the next releases and their acceptance checks. The [original semester migration plan](docs/archive/full-stack-plan.md) is archived for reference.
