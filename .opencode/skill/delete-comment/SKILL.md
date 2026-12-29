---
name: delete-comment
description: Audit and delete code comments the way ADR 0001 established — categorize, delete, move decision records to the ADR, and ratchet the lint baseline.
---

# Delete comments

Run the comment audit from ADR 0001 (`docs/adr/0001-comments-considered-harmful.md`) over the requested scope (`my codebase` or one section).

## Steps

1. Find every comment in scope (`//`, `/* */`, JSDoc, JSX `{/* */}`, trailing).
2. Categorize each one:
    - **Tautology** — repeats what the code says. Delete.
    - **Excuse** — justifies a hacky implementation. Delete, note the hack for a follow-up fix on `main` (do not file GitHub issues; fixes land in a later commit on `main`).
    - **Stale** — references code or details that no longer exist. Delete.
    - **Decision Record** — documents an important, non-obvious decision. Delete from code and append a concise record to `docs/adr/0001-comments-considered-harmful.md`.
3. Update the ratchet: any file that keeps comments (should be only `SAFETY:` comments, tool directives like `/// <reference …>` / `// @vitest-environment …`, or genuinely irreducible ones) gets an entry in `tools/oxlint/anti-slop/no-comments-baseline.json` with the exact remaining count. Files can only go down — never raise a count.
4. Never delete:
    - `SAFETY:` comments (required by `anti-slop/require-safety-comment-for-type-assertion`)
    - compiler/tool directives (`/// <reference …>`, `// @ts-*`, `// @vitest-environment …`, shebangs)
    - anything in `**/_generated/**`, `routeTree.gen.ts`, or other generated code
5. Run `pnpm vp lint` to confirm `anti-slop/no-comments` passes with the updated baseline.
6. Report: comments deleted per category, comments kept and why, LOC shed, and any Excuse fixes queued for `main`.
