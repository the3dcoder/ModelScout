# Model Scout current handoff

## 2026-12-18 — Printable collections and Studio transfer, 0.10.0

`codex/studio-printed-collections` builds on `d526075`. Preserve this working
standalone snapshot. The owner moved ongoing Project Studio development to
LLM Brain Base on `codex/project-studio`. Continue library discovery, costing,
inspection and organization here. Do not fork ongoing design changes into
two products. Keep all prior exports, workspaces and revision data.

The [catalog guide](docs/PROJECT_STUDIO.md) covers seven editable designs,
three fit sets, profile color matching, assembled views and history import.
Work spans `app/studio`, `app/preload.cjs`, `src/studio`, notices,
package metadata, test runners and Studio tests. Artwork ranking and
checkerboard recognition now handle wide wordmarks. PrusaSlicer flagged
two lid engravings in early slices. Both were tapered and rechecked.

[Windows checks](docs/VERIFICATION.md) passed with retained fixtures,
including 161 core tests and both desktop runs. The working Windows
application, distribution bundle, local models and proof are retained
under the ignored 0.10.0 release folder. No production profile, transfer
or paid service was used. Run physical fit and support trials before
claiming print performance. Continue model refinements in Brain Base.

## 2026-12-18 — Guided design and functional models 0.9.0

`codex/studio-engineering` builds on `245b8fb` in draft PR #6. This pass
adds local or service-assisted research, three pairs, critique, editable
review and an explicit six-model build. The reader ranks app targets by
purpose, indexes project artwork and loads selected images at the scanned
commit. Game art can start on its own or inside a project. Public portraits
and local crops feed a relief standee, collectibles and an optional reviewed
image sculpture. Engineering adds a measured field kit, lid gauges, phone
fit suggestions and current fit notes across linked pieces.

Parallel work and integration span `app/studio/`, `app/preload.cjs`,
`src/studio/`, package metadata, test scripts, tests, README, privacy,
changelog and the [Studio guide](docs/PROJECT_STUDIO.md). Fixes cover binary
GitHub image reads, delayed appearance layers, stale fit notes, standee
width, shared raster history and unsaved working copies.

With `SCOUT_RETAIN_FIXTURES=1`, `npm test` passed 141 tests, `npm run build`,
`npm run format:check`, `npm audit --omit=dev` (zero findings),
`npm run test:app` (14), `npm run package`, `npm run test:packaged` (14)
and `npm run release:bundle` passed. The unsigned x64 ZIP SHA-256 is
`c63a44e0b3da3e23d18e50a05091e114b1e93e0585310f6998842759f16a83c3`.
See [verification](docs/VERIFICATION.md) for read-only imports, binary
comparisons, retained omissions and the existing Vite chunk warning.

Keep earlier worktrees, builds, fixtures, source projects and live profiles
intact. Live generation belongs to the owner in Studio. Next compare a real
sculpt with the reviewed crop, print the kit gauges and test camera framing
under load. No public release or live generation was performed.

## 2026-12-18 — Creative collections and revision history 0.8.1

`codex/studio-creative` builds on `8ca1735` from the open workbench PR #5.
Keep the previous branches and three parallel worktrees. The geometry
session supplied Manifold solids and mesh tests, directions supplied local
recipes, service refinement and point editing, and revisions supplied
verified local storage and original set links. Desktop integration is
`37f6524`. Package `8edefa8` includes the detached preview fix. Changes span
`app/studio/`, `app/preload.cjs`, `src/studio/`, tests, test scripts, package
metadata and the [Studio guide](docs/PROJECT_STUDIO.md).

The owner chose immediate builds of two experimental pairs and one
project-specific pair, automatic full builds and rebuilds in History, named
milestones, optional paired outline edits, linked comparison, and reopening
an original set or a single working copy. The user's collection stays
available during replay. Model generation services stay owner-operated.
Keep source projects, live profiles, prior builds and retained fixtures intact.

The first packaged 0.8.0 run exposed a late resize after preview teardown.
A deterministic camera test reproduced it before the fix. Use the separate
0.8.1 candidate. With `SCOUT_RETAIN_FIXTURES=1`, `npm test` passed 87 tests.
`npm run build`, `npm run format:check`, `npm run test:app` (12),
`npm audit --omit=dev` (zero findings), `npm run package`,
`npm run test:packaged` (12) and `npm run release:bundle` passed.
The unsigned Windows x64 ZIP SHA-256 is
`59f064835b2b8a4c20cf1f32525c831c155e1de92d7ff8939bb752e35b81fc3b`.
The portable launcher was inspected by extraction. No public release or
live provider request was made. See [verification](docs/VERIFICATION.md) for test coverage,
retained-mode omissions, the Vite chunk warning and the physical test limits.
Next check current pilot artwork, provider responses and physical prints
with the owner. Recheck the stacked base when earlier PRs merge.

## 2026-12-18 — Studio workbench 0.7.0

`codex/studio-workbench` builds on `codex/project-studio` at `43df13e`.
PRs #3 and #4 were still open at packaging. Recheck the base after either
merges. The four [parallel workstreams](docs/STUDIO_SESSIONS.md) integrated
app selection (`bab324d`), fit pieces (`bc9b21c`), provider recovery
(`6aa6dc3`) and camera controls (`d5950a0`). The packaged code is `1d6403b`.
Keep the four worktrees, previous builds and generated fixtures intact.

Changes span `app/studio/`, `app/preload.cjs`, `src/studio/`, studio tests,
test runners, package metadata and documentation. A project scan supports
app-specific drafts in memory. Rebuild previews after switching. The owner
chose three labeled clearances, an Apply action, reopening exported fit test
receipts, optional printer/material/settings notes and app-family-date-ID
folders. See [Project studio](docs/PROJECT_STUDIO.md). An export failure
after 11 sample previews was reproduced and fixed with a regression test.

With `SCOUT_RETAIN_FIXTURES=1`, `npm test` passed 65 tests, `npm run build`,
`npm run format:check`, `npm run test:app` (11), `npm audit --omit=dev`
(zero findings), `npm run package`, `npm run test:packaged` (11) and
`npm run release:bundle` passed. The unsigned Windows x64 ZIP SHA-256 is
`9c37c54966c388e6c84e83abf74851334f4edb1ed4d62cb192d0f0d63465d9fb`.
See [verification](docs/VERIFICATION.md) for checks, the Vite chunk warning
and omitted destructive workflows. Projects were fictional, services simulated.
The owner runs all live generations in the app. Next check pilot project
detection, service responses, print clearances and loaded stand stability
before making physical claims. No release was published.

## 2026-12-18 — Project studio 0.6.0

Work on `codex/project-studio` builds on the pending game asset library branch.
The scope includes GitHub and folder analysis, artwork review, paired promotional
and functional designs, dimensional edits, previews and verified exports.
`app/studio/` owns the reader, provider clients, CAD worker and IPC.
`src/studio/` owns the dialog. Only the owner runs live generation inside the app.
Fitted geometry stays local. Meshy is a separate reviewed job with an ID for
manual status checks and GLB preview. Render review requires a separate send.
The workout stand uses removable tabs at 0°, 10°, 20° and 30° from vertical.
It has an illustrative portrait and landscape guide. The log capsule is a slip fit.
See the [studio guide](docs/PROJECT_STUDIO.md) and [parallel session prompts](docs/STUDIO_SESSIONS.md).

Changes include main/preload registration, shared mesh checks, new studio tests,
retained test runners, build workflow, package metadata, notices and docs.
With `SCOUT_RETAIN_FIXTURES=1`, `npm test` passed 38 tests. `npm run build`,
`npm run format:check`, `npm run test:app` (nine), `npm audit --omit=dev`
(zero), `npm run package`, `npm run test:packaged` (nine) and
`npm run release:bundle` passed. The first fit and research tests found a
number interfering with the 30° cradle and artwork attached during research.
Both fixes passed. The packaged GitHub picker recognized both pilot projects,
including artwork, during read-only checks. See [verification](docs/VERIFICATION.md).

Keep the unsigned candidate and all previous artifacts. The local Windows ZIP
SHA-256 is `47a41a26a4195d9b66cfa1d0df47abddd30f876348d86174e054ba7370d39d7e`.
Check the draft against the pending game branch and verify its base again after
PR #3 merges. Live generation and physical trials remain owner-run. No production
provider output was evaluated. Preserve isolated profiles and retained fixtures.
Next record the first design feedback and physical fit measurements before
claiming camera stability or print tolerances.

## 2026-10-03 — Game asset library

Goal: extend the existing discovery, filtering, duplicate and copy workflows to
support a complete game-asset directory. The owner will choose the destination
and run the feature in the updated application. Development must not copy,
move or delete personal assets or use the live app profile.

Approved design: game mode indexes all file extensions and extensionless files;
archive contents remain opt-in. Prepare a new unique-file library with fresh
SHA-256 hashes, category/family folders, readable names, source aliases,
historical original-path mappings when available, category JSONL indexes and a
Markdown entry point. Copying requires a separate reviewed action. Preserve
originals and never overwrite targets. Flag relative-reference files; do not
claim that maps/atlases/projects are repaired or ready for runtime use.

Branch: `codex/game-asset-library`, based on merged PR #2 / main `92789a0`.
Implementation is complete in `app/game-formats.cjs`, `app/game-library.cjs`, the
scanner, catalog, IPC/preload, asset-library dialog, raster previews and tests.
New asset folders use category/family/hash-prefix paths and readable hashed names;
category JSONL indexes have at most 1,000 entries per chunk. Hash updates are
batched and index writers are bounded. Packaging retains earlier frontend/output
files and selects only current manifest outputs.

Initial evidence: game discovery and verified unique-copy tests pass. A separate
read-only inventory counted 201,335 files, 609 directories and 60 extensions;
fresh content hashing found 160,096 unique hashes and 41,239 extra copies, with
no read errors, source fingerprint changes or historical hash mismatches.
These private library facts are validation evidence, not distributable content.

Verification: 31 core/feature tests pass with `SCOUT_RETAIN_FIXTURES=1`; all eight
source and all eight 0.5.2 packaged desktop workflows pass. Format/build,
dependency audit, unsigned Windows packaging and full source/notices ZIP pass.
ZIP SHA-256: `e32f88e4951f7cd4fb4d71729662074fff1fc56d640040aaa3c6f41e8d6afde0`.
Artifact: `release/0.5.2/Model-Scout-0.5.2-Windows-x64.zip`. ASAR verification
matched six core source files and all six manifest frontend outputs; the ZIP
contains 20 entries including four pinned importer/source archives and notices.
The real game-mode scan took 25.09 seconds with zero errors and an average
unfiltered gallery query of 19.42 ms. Private receipt:
`artifacts/benchmarks/1791080840283/receipt.json` (never publish its source paths).

A negative anchored test-name exclusion unexpectedly ran the earlier full
31-test suite, including generated fixture removals, and all passed. This was
reported to the owner; only isolated fixtures were affected. A harmless probe
verified positive skip-pattern behavior. Retained-fixture checks now omit four
core move/relocation tests and desktop source/collection removal. The owner has
not answered the deletion exception question; do not run those remaining
destructive desktop workflows without approval. CI uses retained-fixture mode.

Delivery: [PR #3](https://github.com/the3dcoder/ModelScout/pull/3) is open and
attached to the app task. Check its live Windows checks for hosted verification;
the local checks below cover the actual source and packaged build. After review,
the owner can extract the complete ZIP, select Game asset library, scan, choose
Create asset library, prepare, then confirm the reviewed copy. Do not run that
copy on their behalf. Keep local candidates/artifacts. The unique library is a
snapshot at preparation time; it does not continuously synchronize source files.

Review checkpoint: three P2 findings reproduced with failing tests, then fixed:
unique-view preparation now expands only the display collapse to retain aliases;
destinations are checked against all scanned roots including empty/unmatched ones;
cancelled and interrupted scans restore previous mode/root metadata with attempted
scope retained separately. The 31 retained core tests pass after these fixes.
Read-only follow-up review found no remaining Important/Critical findings.
Final 0.5.2 checks passed: `SCOUT_RETAIN_FIXTURES=1 npm test` (31), build,
`npm run test:app` (eight), `npm run format:check`, `npm audit --omit=dev` (zero),
`npm run package`, retained `npm run test:packaged` (eight), and
`npm run release:bundle`. The unsigned ZIP hash and packaged source/manifest
bytes were independently checked. Preserve earlier local 0.5.0/0.5.1 candidates.

Hosted checkpoint: paired runs on both initial heads disagree on the cancelled
mode UI check: one passes while one times out waiting for the family selector.
Core/build checks pass. Ten additional local game workflows and a renderer run
at 6x CPU throttling pass. Progress/metadata failure diagnostics were added;
the diagnostic head `c2d0db6` passed both hosted Windows runs
[37173760635](https://github.com/the3dcoder/ModelScout/actions/runs/37173760635)
and [37173762458](https://github.com/the3dcoder/ModelScout/actions/runs/37173762458).
Read-only tracing found no confirmed production race. Keep the diagnostics and
investigate if the earlier intermittent timeout recurs; do not claim its cause
was fixed. No production code changed after the verified 0.5.2 bundle.

See [README](README.md), [verification](docs/VERIFICATION.md) and
[roadmap](docs/ROADMAP.md) for current product behavior and evidence boundaries.
