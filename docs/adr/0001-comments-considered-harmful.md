# ADR 0001: Comments considered harmful

- Status: accepted
- Date: 2026-12-29

## Context

Following Matt Pocock's comment audit prompt (x.com/mattpocockuk/status/2123798388227403983),
every code comment in the repository was categorized as one of:

- **Tautology** — repeats what the code already says. Deleted.
- **Excuse** — lets a hacky implementation get away with it. Deleted, and the
  underlying hack is tracked below for a follow-up fix on `main`.
- **Stale** — references implementation details that no longer exist. Deleted.
- **Decision Record** — documents a non-obvious decision. Deleted from the
  code and moved into this document.

Roughly 900 comment lines were removed; the code, tests, and git history
carry the rest of the information.

## Decision

Comments are banned going forward. The lint rule `anti-slop/no-comments`
(errors on any comment) enforces it, with a ratchet: files grandfathered in
`tools/oxlint/anti-slop/no-comments-baseline.json` may carry up to their
listed number of comments and can only go down. The only allowed comments
are:

- `SAFETY:` justifications, required by `require-safety-comment-for-type-assertion`
- tool directives (`/// <reference …>`, `// @vitest-environment …`, `// @ts-*`, shebangs)
- files grandfathered in the baseline (currently none)

## Decision records moved here

### Denormalized media snapshots on logs

Library queries (`logs.all`) must stay a single indexed scan, so each log
stores a write-time snapshot of its media doc's display fields (name, image,
release year, creator, type, sourceMediaId). Reads prefer the snapshot and
fall back to joining the `media` doc when the snapshot is absent
(`logWithMetadata`, `mediaTypeForLog`). `refreshMediaSnapshots` rewrites the
snapshots whenever a media doc's display fields change (e.g. a creator
backfilled from a later provider call).

### The reading-session chain

A book's reading progress is never stored on the log. Each `readingLogs` row
asserts a cumulative `pagesRead` position for one day (YYYYMMDD key); the
current position is the latest row's assertion, or the `seededPagesRead`
seed (pages read before tracking started, progress-tracking books only)
when no day was logged. Derived semantics:

- A day's own pages = its position delta, unless the day carries an explicit
  `pages` override (re-reads may exceed the position).
- Positions are whole numbers, never negative, and may pass the page count:
  rereading counts as reading.
- Zero, or a position at the day's start, deletes the session instead of
  storing a 0.
- A downward move corrects history rather than logging negative pages: the
  seed absorbs it while no day has asserted a position; after that the most
  recent assertion comes down; when even the day before read more, the move
  is refused ("Behind history") — only the calendar can settle it.
- Marking a book finished jumps the position to the page count, and the
  jump lands in today's reading session.
- The day key is the client's local YYYYMMDD when it supplies one
  (`localToday`), the server's UTC day otherwise.
- Backfill is for forgotten days: navigation is bounded by the client, so
  the only future guard is against the client's own local date (older
  clients send no date and nothing is rejected as future).
- Logging pages on a book that is not being read starts it: the library
  follows the reading log. Finished books stay finished and only accept
  past-day backfills.

### Episode tracking

Episode counts per season ride along like a book's page counts, only on
progress-tracking tv logs (watching / paused / completed), aligned with the
TMDB season list (index i = season i+1), sanitized to non-negative integers.
Anime is excluded — it comes from MAL, so TMDB season data does not apply.

### Media lifecycle

Media docs are shared between users, so they are deleted only when no logs
still reference them. A book's daily reading sessions are deleted together
with its library entry (single remove and bulk delete).

### Query performance

`logs.all` does one scan over all reading sessions to build a
mediaId → position map, so computed pages-read needs no per-log queries.
`logs.getLoggedStatuses` runs parallel unbounded indexed lookups because it
re-runs on every log change and is subscribed per search-results grid; the
denormalized `mediaSourceMediaId` resolves each log in one read.
`readingLogs.getAll` reads media and logs once per distinct book.

### Month carousel and calendar grid

Every calendar renders the same month view: three month panels ride one
strip translated by a CSS variable outside React, so a drag never
re-renders. A settle timer (360ms, matching the stylesheet's transitions)
commits the month swap and returns the strip to rest in the same frame. The
card height interpolates between the two panels' heights during a drag; a
pull past a neighbour, or toward a month that cannot exist, resists like a
rubber band. Navigation stops at the current month — future months are not
a valid reading target, past months stay reachable for backfill. The URL is
the source of truth for month/year; outside changes win. Screen-reader live
regions are prepared before the first announcement, and today's cell holds
keyboard focus on load until it has stuck (capped at 10s; any user input
cancels).

The grid primitive (ui-sdk) keeps cell coordinates on data attributes read
from the event target; one swipe per grid at a time; a settle requires a
clearly horizontal, deliberate gesture (dx > dy, reach max(48px, 12% of
width) or a flick of 24px at velocity 0.5); vertical gestures belong to the
page scroll. Arrow keys at month edges jump months; Space steps into the
cell's pill. Focus is delivered on bind via `pendingFocusDate` because React
may not have committed cells yet and the same date can sit in a hidden
panel's edge days; focus targets the non-inert element only. The viewport
uses `overflow-clip`, not `hidden` — a hidden scroller still moves for
programmatic focus, which misplaced the months.

### Dialog back-button intercept

`use-dialog-history` installs one global popstate handler. Each open dialog
pushes a guard history entry preserving the router state. Back-press
priority: blur a focused input → close the topmost dialog → normal
navigation; stacked dialogs pop one layer per press. A manual close
triggers `history.back()` and re-arms the guard while dialogs remain.
`skipDialogHistoryBack()` drops the guard silently when a router link is
clicked from inside a dialog — the guard pop would otherwise race and cancel
the navigation. `PopStateEvent.state` is the destination entry, not the
popped one, so the guard flag cannot be read from it.

### Media filters in the URL

Every filter param is optional; an absent `type` means the profile's default
media type (a static default in the URL would pin the library to movies and
be indistinguishable from an explicit `?type=movie`). Invalid values catch
to absent. The two calendar views (movie calendar, book reading log) form a
family: switching media type keeps a calendar-ish view, maps calendar ↔ log,
and falls back to the list otherwise; grid and list always carry over.
Month/year params are dropped on non-calendar views so a later calendar
visit starts at the current month. Setters write the effective
profile-normalized type. While the profile is loading the URL type is used
as-is; disabled types are derived away once it is ready.

### Media log dialog

One dialog serves the add and edit flows. While the pages-read field is
visible, an empty input means 0, not "leave unchanged" — the backend treats
a missing value as keep-old, so a reset could never be saved otherwise. A
completed show with nothing stored submits full season counts, like a
finished book jumping to its page count. Focus rule: changed status → Save,
unchanged → Cancel.

### Config and tooling notes

- Root `vite.config.ts` was migrated from `.oxlintrc.json`.
- Root `vp test` includes only `*.test.ts`: Confect `*.spec.ts` modules are
  function specs, not tests; each package's vitest config scopes its real
  tests when run directly.
- The staged pre-commit hook runs `vp check --fix` on staged files and
  aborts on unfixable errors.
- Sessions: 30-day sliding window with a daily `updateAge` refresh (the
  Convex adapter disables Better Auth's cookie cache).
- Google OAuth needs `accessType: "offline"` and
  `prompt: "select_account"`: Google only issues a refresh token on first
  consent (Better Auth docs).
- `@backend` alias exists because the nitro module runner does not apply
  tsconfig paths; React Compiler uses the native (Rust) path because the
  Babel path is legacy under Vite 8.
- The movie-calendar viewport scrolled `overflow-clip` vs `hidden` as above;
  React Query devtools are disabled because their toggle grabs focus after
  the calendar's data settles, breaking keyboard focus.
- jsdom has no real pointer capture, so `calendar-grid.test.ts` stubs the
  three capture methods and opts the file into a jsdom environment.

## Excuses found (to fix on `main`)

- Backend function implementations return display-string literals
  (`"Added to library"`, `"Already added"`, `"Behind history"`,
  `"Session removed"`, `"Pages updated"`, `"No changes"`, `"Position too
  low"`, `"Position too high"`, `"Book updated"`, `"Session added"`,
  `"Book finished"`) instead of typed results; clients string-match to
  branch. Replace with discriminated unions / tagged errors.
