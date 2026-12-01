---
name: project-ops
description: Use when pushing, deploying, running the gate or executing a plan with subagents in flute-hero
---

# Project operations facts

- **Push.** Plain `git push` uses a credential without the `workflow` scope and is refused for workflow files. Push with `git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push origin main`.
- **Integration.** Finished branches merge locally into `main` and get pushed. There are no PRs (parent's standing preference).
- **Deploy.** `.github/workflows/deploy.yml` deploys `dist` to GitHub Pages on every push to `main`. It needs `actions/upload-pages-artifact@v5` and `actions/deploy-pages@v5`; v3 upload produced no artifact. Live: https://jonaseck2.github.io/flute-hero/. The repo is public under the MIT licence.
- **Gate.** `npm run gate` runs typecheck, unit tests, build and e2e. CI runs the same command plus `python3 scripts/check_context_budget.py`.
- **Parallel builds.** One worktree per feature. Tasks run in waves of disjoint files. Subagents edit and test only; the controller commits explicit paths. Every implementer runs the full `npx tsc --noEmit` before reporting: parallel agents told to ignore type errors once left the gate red. Files edited by several UI tasks (`en.ts`, `style.css`) mean those tasks run one at a time.
- **Feature toggles.** Optional features are registered in `src/features.ts` and can be switched off in Settings (from the drills-and-tone plan on).
- **Follow-up tracker.** https://claude.ai/artifact/2H1sWDcCXHuhDYPzQKY7t8 (Sheets). Human-only checks go there as "With the kids".
- **Branch protection on `main` (set 2026-12-01, parent's yes).** Force pushes and branch deletion are refused. No required reviews, no required checks, admins not enforced, so direct pushes and merges to `main` still work without the parent. Change it with `gh api -X PUT repos/jonaseck2/flute-hero/branches/main/protection`.
- **e2e port.** Playwright serves `vite preview` on `E2E_PORT` (default 4173, `--strictPort`). When several worktrees run the gate at once, give each its own port (`E2E_PORT=4174 npm run gate`), or the second gate fails at the e2e step. Within ONE worktree, Vite 8 refuses a second `vite preview` for the same project on any port ("Found another Vite preview process"). Parallel agents in one worktree therefore run typecheck and unit tests only. The controller runs the full gate once after both finish.
- **Concert storage.** IndexedDB database `flute-hero-concerts` (version 1), written by `src/concert/store.ts`. Caps: 5 recordings per song, 100 MB in total, 6 minutes per recording (`prune` in `src/concert/prune.ts`, `MAX_CONCERT_S` in `concertScreen.ts`). Recordings never leave the device unless the player shares one. Everything else stays in the `flute-hero.v1` localStorage blob.
- **Goals e2e fixtures.** `e2e/make-wav.ts` writes `song.mid`, `song.musicxml`, `<id>-goal.wav` and `song.json` (with the note count) into `test-results/fixtures/`. The test song is pinned by id, `nu-tandas-tusen-juleljus`. Specs: `e2e/goals.spec.ts` (entry, import, transpose, concert, features off) and `e2e/goal-ladder.spec.ts` (own `goal` project).

