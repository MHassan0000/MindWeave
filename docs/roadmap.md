# MindWeave roadmap

All four milestones are implemented. The release checks below describe the acceptance criteria. The preview deployment and class pilot are the remaining field checks. See the [release guide](release.md) for repeatable verification.

The next semester demo should follow one student from lecture to exam. They rearrange a course map, recover a mistaken edit, find a concept from another course and use its connections to test what they remember. Build that journey in independently releasable steps.

## Release sequence

| Order | Milestone | User-visible result | Estimated effort |
| --- | --- | --- | --- |
| 1 | Reversible editing | Undo a move, edit, deletion or connection change in one action | 3–5 days |
| 2 | Library-wide search | Find a note across courses and open it in context | 3–5 days |
| 3 | Exam review | Practice a topic on a phone and resume on a laptop | 4–6 days |
| 4 | Read-only sharing | Give classmates a revision sheet the owner can revoke | 3–5 days |

Estimates assume one developer familiar with the app and include automated checks. Search and review can ship independently. Sharing comes last because it introduces a new audience for private material.

### 1. Make edits reversible

Start with the interaction students already rely on most heavily. Add Undo and Redo to the workspace toolbar with keyboard equivalents. A completed drag counts as one action. Undoing a deleted note restores its text, position, tags and incident connections together.

Keep a bounded, per-workspace history of changes in the editor. Feed each undo through the existing revision-checked save path. Keep native text undo inside form fields. Clear redo on a fresh edit and invalidate history when the user loads a different server revision after a conflict. Retain the existing export and retry actions for failed saves.

**Release check.** Drag a note, delete it, undo twice, then reload. Its original coordinates and links should match on a second device. Exercise the same sequence with a delayed save and a competing edit from a second tab. A failed write must leave the user's draft recoverable.

### 2. Search the whole library

Add a search field in the workspace library with results showing the note title, workspace, matching excerpt and tags. Opening a result selects the note and brings it into view on the map or opens its inspector on mobile. Give selected notes a shareable-in-your-own-account URL so refresh and browser Back work naturally.

Start with an authenticated, paginated search endpoint over the owner's embedded notes. Limit query length, treat terms as literal text, and return only the fields needed for each result. Debounce typing and discard stale responses. Benchmark with ten full workspaces before deciding whether a separate search index is worthwhile.

**Release check.** A query with two matching courses returns both. A second account using the same query sees only its own results. Keyboard selection, browser Back and opening a deleted result each have a browser test. Record search latency on the fixture, with an initial target of 500 ms at the 95th percentile on a warm API.

### 3. Turn connections into study prompts

Add **Review this topic** to the note inspector. Start with the selected note and its direct neighbors. Show the title as a prompt, let the student recall the idea, then reveal the note and its linked concepts. **Again** puts a card back in the queue and **Got it** advances. Provide a single-note session for concepts with no links.

Store session progress separately from the workspace, keyed to the signed-in student. Use stable note IDs and the current saved note text. Skip deleted notes, make repeated answers idempotent and avoid changing the map revision when a card is answered.

**Release check.** Begin on desktop, answer two prompts and resume on a phone at the correct card. Double-tapping an answer counts once. A deleted note cannot strand a session. Ask three students to complete a five-note review and observe where they hesitate before adding reminders or scheduling.

### 4. Publish a read-only revision sheet

Let the owner preview and publish a snapshot of a workspace. Show exactly which note text and tags recipients will see. Later private edits stay private until the owner republishes. Add an expiry date and a revoke action beside the share link.

Store published snapshots separately from editable workspaces. Serve them through a dedicated read-only route using an opaque link. Apply size and creation limits and exclude account details from the public representation. Check expiry and revocation on every read and prevent stale shared responses from being served from a cache.

**Release check.** Open the link signed out on mobile. A later private edit appears only after republishing. Revoking the link or deleting its workspace makes a fresh request fail immediately. Exercise expired links, unauthorized publishing and attempts to save from the public page in API tests.

## Delivery and operating checks

- **Before the first feature**, exercise registration, verification, reset and cross-device saving on a stable Vercel preview with its own database and email settings. Record how to restore a test workspace and roll back a deployment.
- **With every milestone**, run the production build, API suite and desktop/mobile browser journeys. Add coverage for the milestone's release check, keyboard use, both themes and the existing version 1 JSON import/export contract.
- **At the current map limits**, measure opening, dragging and saving a 500-note, 2,000-link fixture. Track request size, save latency and conflict frequency before changing the whole-map write API. If individual moves are expensive, introduce revision-checked move operations first and retain the existing import format.
- **After a class pilot**, choose the next investment using observed problems. Frequent conflicting edits justify a comparison-and-recovery view. Repeated requests to revisit older material justify spaced review. Demand for co-editing warrants a permissions and concurrency design before live cursors or presence.


## Topic focus, note templates and scheduled review

The three improvements below are implemented. The browser journeys cover switching views, protecting an edited template and opening a scheduled topic from a phone.

| Feature | Student workflow | Implementation |
| --- | --- | --- |
| 1. Focus on a topic | Select a note to display it and its direct neighbors. Restore the previous camera when leaving focus mode. | Derive a filtered view from the existing graph in React. Keep the underlying workspace and its saved layout intact. |
| 2. Note templates | Offer Lecture, Concept and Worked Example in the new-note form. A Worked Example starts with Problem, Steps and Takeaway. | Provide three editable text outlines. Save through the existing note API and preserve blank-note creation. |
| 3. Review later | After a review, let the student choose Tomorrow or Next week. Show due topics in the library. | Store a due date with private study progress. Start with an in-app queue and handle deleted topics and time zones. |

Obsidian's local graph is a precedent for navigating the immediate neighborhood of a note. Its templates show how reusable text can support repeatable capture. [Local graph](https://obsidian.md/help/plugins/graph) · [Templates](https://obsidian.md/help/plugins/templates)

MIT Open Learning summarizes evidence for distributing practice across sessions. Students can choose either interval after a completed review. Dates follow the calendar in the student’s browser time zone. The library lists overdue and upcoming topics in date order. [Spaced and interleaved practice](https://openlearning.mit.edu/mit-faculty/research-based-learning-findings/spaced-and-interleaved-practice)
