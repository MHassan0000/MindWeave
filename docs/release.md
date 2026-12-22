# MindWeave release checks

## Local acceptance

From the repository root run `npm ci`, `npm run build`, `npm test`, then `npm run test:browser -- --measure`. The suites use disposable databases, an in-process mailbox and the built React app. On Linux, install Chromium first with `npx playwright install --with-deps chromium`.

The API suite times warm searches over ten courses of 500 notes each. The optional browser measurement opens a 500-note, 2,000-link map and reports open time, drag-to-save time and request bytes. Use the same machine and browser to compare releases. Network latency on a deployed origin needs its own measurement.

On the development machine, a warm library search over 5,000 notes had a 95th percentile of 89 ms. The full-map drag originally uploaded 761,763 bytes. The coordinate-only revision-checked write uploaded 88 bytes for the same gesture. Rendering and network time are measured together in the browser journey.

## Vercel preview

1. Assign a stable preview origin. Configure its own database, session secret, EmailJS keys and template IDs using the environment settings listed in the README. Set `APP_ORIGIN` to that exact HTTPS origin and redeploy.
2. Open `/api/ready`. Register with a test inbox, follow the verification link, sign in and import a starter map. Rename it, move a note and confirm its position in a second signed-in browser. Request a password reset and confirm that the old session ends.
3. Delete a connected note, undo twice and reload. Check its position and links. Search the library from another browser and open the same note. Answer two review prompts and resume on a phone.
4. Publish a one-day sheet. Open it signed out, edit the private workspace, and verify that only republishing updates the sheet. Revoke it and refresh the signed-out view.
5. Record the commit, preview origin, test date and results. Record response sizes, latency and the count of 409 responses during simultaneous edits. Keep credentials, share links, note text and account email addresses out of release logs.

## Restore and rollback

For an individual map, export its JSON from the workspace toolbar. In an isolated test database, sign in, choose **Import JSON**, inspect the preview and confirm. Export it again and compare names, note IDs, coordinates, tags and connections. Review progress and publications live in separate collections. A portable map export contains the workspace content only.

For a database recovery drill on an Atlas tier with backups, restore the desired snapshot to a dedicated recovery cluster. Point an isolated preview at that cluster and verify the workspace using its owner account. Record the snapshot time and the time until verification succeeds. Keep the recovery environment private because restored accounts and shared editions may still exist. [Atlas snapshot restore](https://www.mongodb.com/docs/atlas/backup/cloud-backup/restore-from-snapshot/)

For an application rollback, select the previous healthy production deployment in the Vercel project's **Instant Rollback** dialog and confirm the production domain. Then check readiness, sign-in and an existing workspace. Database records persist through a code rollback. A build predating sharing cannot serve published sheets. [Vercel rollback procedure](https://vercel.com/docs/instant-rollback)

## Class pilot

Ask three students to find a note from another course, recover an accidental deletion and review five notes across two devices. Record task completion and points of hesitation with their consent. Use those observations and actual edit-conflict counts to prioritize comparison tools, scheduled review or collaborative editing.
