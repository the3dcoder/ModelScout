# Verification

## Reproduce the checks

Use Windows x64 and Node.js 24.15 or newer. Tests create disposable files under
.test-data and isolated app profiles. They never use a live user catalog.
Set `$env:SCOUT_RETAIN_FIXTURES='1'` before these commands unless fixture removal
has been explicitly authorized. Keep generated outputs and release candidates.

1. Run npm ci and npm test for scanning, archives, duplicate hashes, exclusive
   verified transfers, cancellation recovery, metadata, collections, caches,
   cost formulas, STL edits, geometry matching, and keeper validation.
2. Run npm run build followed by npm run test:app for desktop interactions,
   visible preview completion, galleries, filters, cost and mesh dialogs,
   collections, referenced assets, importer loading, and paired geometry review.
3. Run npm run format:check and npm audit --omit=dev.
4. Run npm run package and npm run test:packaged to verify the same workflows
   against the unpacked release executable, including actual WASM loading and
   Three.js addon imports.
5. Run npm run release:bundle after packaging completes. It verifies importer
   WASM hashes against pinned upstream revisions and packages sources/notices
   with the executable. Keep the generated SHA-256 file with the ZIP.

## Local acceptance, 0.10.0

On Windows x64, 161 retained automated checks passed with Node 24.18.0.
Both source and packaged desktop workflows passed, including the new
seven-design catalog, print and assembly views, verified exports and
reopening and applying a clearance test. Format and production dependency
audit checks passed. Retention mode omits destructive fixture checks.

The portable payload matched all 916 unpacked files. All 21 entries in the
Windows distribution ZIP matched the local bundle. The portable wrapper
was inspected by extraction. Desktop tests used the unpacked executable.

Separate read-only source checks used two public profiles and two project
snapshots in isolated profiles. Their private inputs and deliverables stay
outside Git. PrusaSlicer 2.9.8 reported one manifold solid in each of 25 STL
and two 3MF files. All 25 STL files sliced separately without warnings with
a generic 0.4 mm nozzle, 0.16 mm layers, 0.2 mm first layer, 15% infill,
three perimeters and organic supports only on the figures. A first pass
flagged bridging under the fluted and stump lids. Tapered engravings passed
the final run. This is digital verification. Printing, fits, durability and
live generation services remain untested.

## Local acceptance, 0.9.0

On Windows x64 with Node 24.18.0 and fixture retention enabled, `npm test`
passed 141 tests. An initial test expected the old two-family error message.
It now checks the three-family message and exercises field kit sample exports.
Build, format, packaging and bundle commands above passed. All 14 Electron
workflows passed from source and again against the unpacked executable.
The production dependency audit reported zero findings. The shared Vite
chunk still exceeds 500 kB. Retained mode omits the destructive checks
described under 0.5.2, including actual source and collection removal.

- Fictional profile pages exercised delayed outfit layers, cross-origin and
  account request blocking, limits, redirects, cancellation and session
  isolation. The new guided desktop test checked a 768 px crop, background
  removal, project image search, plan validation, edit and reset, resuming a
  plan, six completed 3D previews, reopening the saved set and guarding an
  unsaved working copy. It checked the reviewed image against the simulated
  sculpture submission. Service tests used simulated responses and CLI
  fixtures, including research, draft and critique request separation.
- The engineering workflow edited a measured pencil, checked the updated
  well length, exported and reopened the labeled fit gauges, applied the
  third lid clearance and checked both orientations of a measured phone.
  Geometry tests include closed parts, selected dimensions, width limits,
  two levels of standee relief, clearances and the four stand positions.
  No physical fit, camera stability or field durability is established.
- Separate packaged read-only checks opened six authorized repositories.
  All six selected the expected app type, collection style and companion
  with usable initial artwork. One indexed sprite was loaded from the
  scanned commit. A CLI media type that tried to decode binary PNGs as
  text was replaced and rechecked on three repositories. Both supplied
  public links reached the crop, outline and game planning screens.
  Independent in-memory checks matched the visible pet canvas and the
  three character layers in page order. The real projects and profiles
  were used only for reading, without live generation or revision saves.
- The portable launcher was inspected by extraction. All 914 payload
  files matched the tested unpacked app by SHA-256. Thirty selected archive
  entries plus the unpacked Manifold WASM and GLB exporter matched the build
  inputs. All 20 ZIP files matched the bundle. The executable and ZIP
  matched their checksum files. The launcher is unsigned and was not run.
  No public release was published.

## Local acceptance, 0.8.1

The 0.8.0 candidate passed the source suite, then failed the packaged Studio
workbench check when a resize arrived after its host was detached. A focused
test deliberately delivered that callback during removal and reproduced
the same null reference on the packaged 0.8.0 app. The 0.8.1 fix captures
the host and checks its identity and connection before attaching a new
renderer or measuring the canvas. The camera and workbench tests passed
with that fix. Use 0.8.1 for testing and retain 0.8.0 as the failed candidate.

On Windows x64 with Node 24.18.0, version 0.8.1 passed all 87 retained core
tests and all 12 desktop workflows from source and again with the unpacked
executable. All 914 files extracted from the portable payload matched the
unpacked build by SHA-256. The 22 selected app archive entries, the unpacked
Manifold WASM and GLB exporter matched the build inputs. The ZIP and executable
matched their checksum receipts. All 20 ZIP entries matched the bundle.
The portable launcher was inspected by extraction and was not run. Both
executables are unsigned. No public release was published.

The production build and formatting check passed. The production dependency
audit reported zero vulnerabilities. Vite still flags a shared chunk over
500 kB. The four destructive core exclusions, duplicate copy substitution
and omitted collection removal described under 0.5.2 still apply.

- Generated projects exercised three directions, a project-specific
  companion, seeded variations and six real 3D previews. Tests checked
  opening clearance, closed solids, consistent winding, positive volume,
  tray floor and the depth and diameter of two pen wells. These are digital
  checks. Cord fit, loaded stability, handling and print quality require
  physical trials.
- Electron exercised invalid coordinates, arrow keys, pointer drag, reset,
  the initially unchecked pair option, and separate child records with
  matching outlines. Changing the outline changed the STL hash. Restarting
  the app, restoring the original six and reopening a single named version
  reproduced the original crest STL hash in the same build.
- The test compared two live 3D canvases using a preset, drag and wheel zoom.
  It checked changes in width, finish and silhouette, returned to the prior
  collection, restored a landscape phone guide, checked stale artwork and
  stopped a later batch. A second run loaded older history beyond page 1.
  Tests covered app and repository isolation, interrupted saves, corrupted
  entries, invalid sets and forged or mismatched revision IDs.
- Simulated API and CLI responses covered design, research, consent and
  optional current-model refinement. A simulated design request without
  artwork updated just the selected model. No live provider call, private
  project scan, personal library or active profile was used.

## Local acceptance, 0.7.0

On Windows x64 with Node 24.18.0, the retained suite passed 65 core tests
and all 11 desktop workflows from source and again against the unpacked app.
The four destructive core exclusions, duplicate copy substitution and omitted
collection removal described under 0.5.2 still apply. Formatting, production
build and runtime audit passed with zero audit findings. Vite still reports
a shared chunk over 500 kB.

The Windows x64 portable executable and unpacked app are unsigned. The
executable and ZIP matched their SHA-256 receipts. All 20 ZIP entries
were checked against the release bundle. The four pinned source archives
were reused after checking their previous SHA-256 manifest. The bundler
checked both importer binaries against the pinned upstream revisions.
The desktop workflows ran against the unpacked executable. The portable
launcher itself was not exercised.

- Generated folders and in-memory tarballs covered app ranking, nested
  companions, platform artwork, skip rules, budgets, links and cancellation.
  Switching apps retained each draft and invalidated old exports and references
  for the newly selected app. A reference opened only through a simulated
  browser after a click.
- Real Manifold geometry checks covered 20 fit sets, closed meshes, separate
  parts and insertion paths. A regression test reproduced export failure
  after 11 sample previews. The fix preserves both full designs. A desktop
  check exported four stand test STLs, reopened the receipt after closing
  Studio, restored a 30° tilt and applied 0.27 mm clearance with changed
  artwork. Malformed, inconsistent, oversized and mismatched receipts were
  rejected. The compact capsule test also verified dismissing without applying.
- Camera checks covered keyboard operation, framing, resizing, guide
  exclusion, active-view PNG export and WebGL disposal. The review sheet
  measures 960 × 960 pixels. Inspected the packaged sample layout, review
  sheet and landscape guide. Compared 18 packaged app files with source or
  current build outputs and verified the unpacked Manifold WASM and GLB exporter.
- All generation services and the Codex process used simulated results.
  Tests covered refusal, truncation, rate limits, missing citations, expired
  links and an uncertain submission followed by recovery via task ID.
  This wave used fictional projects. Live GitHub detection, the installed CLI,
  service output, physical fit, stability and camera repeatability remain
  outside these checks.

## Local acceptance, 0.6.0

The retained suite passed 38 core tests and all nine desktop workflows from
source and again against the Windows x64 unpacked build. The same retention
exclusions described below for 0.5.2 apply. Format, build, runtime dependency
audit (zero findings), packaging and release bundle checks passed. Vite
reported a shared chunk over 500 kB. The portable candidate is unsigned.
The 18 checked files in the application archive matched the working files.
This covered the studio modules, changed main process modules, runtime notices
and current frontend manifest outputs. The unpacked Manifold WASM and GLB
exporter matched their installed dependencies. The executable and ZIP hashes
matched their receipts. All 20 ZIP entries were checked against the bundle.

Studio checks used fictional folder and tarball projects, real local rendering
and verified exports. Tests covered all eight families at range limits, the
stand at four angles, three widths and four insertion depths, artwork selection,
portrait and landscape guides, a case thickness warning, and the minimum
window. They caught a collision with a raised number at 30° and an image
attachment on the Codex research pass. Both regressions have passing tests.

A separate read-only run opened two authorized projects through the packaged
GitHub picker. Both showed the expected app title, type, design pair and
nonempty source and outline previews. The run stopped before generation.
Normal test runs require no GitHub credentials. Direct provider and Meshy
requests used simulated responses. The Codex design path used a simulated
pass. No paid request, live output quality, physical fit, camera stability or
environmental durability was verified. Check [the studio guide](PROJECT_STUDIO.md)
before the first owner-run design review.

## Local acceptance, 0.5.2

Use `SCOUT_RETAIN_FIXTURES=1` to retain generated originals and collections.
This mode passes 31 core/feature tests and all eight source desktop workflows,
plus the same eight workflows against the unpacked Windows release executable.
It skips four core move/relocation checks, substitutes copying for the duplicate
move UI check, and omits collection-removal UI execution. CI uses this mode.
Do not describe it as complete move/delete coverage. The full 31-test source
suite also passed locally in this session, but an attempted anchored negative
name filter failed to exclude its destructive fixture checks. The behavior was
reproduced in a harmless two-test fixture; positive `--test-skip-pattern` exclusions
were verified before enabling retained-fixture checks. That earlier 31-test run
preceded the category chunking regression added in 0.5.2. No personal libraries or
live app profiles were used by tests.

New coverage: model mode unchanged; all-file game discovery, unknown/extensionless
types, opt-in archive members, family/saved filters, scoped unique results,
fresh SHA-256 deduplication, aliases/historical paths, category-index writer
rotation, reviewed copy, source retention, changed/tampered-plan rejection,
1,000-entry category chunks and hash-prefix asset folders,
destination containment, cancellation, raster previews/gallery, persisted scan
mode and minimum supported window size. Copy tests verify actual file bytes,
source fingerprints, catalogs and receipts. Native dialogs/reveal and cloud calls
remain intercepted or mocked where applicable.

Independent review identified three additional regressions: unique-view
preparation omitted aliases, filtered destination checks omitted other scan
roots, and cancelled mode changes mislabeled the restored catalog. All three
failed newly added tests before fixes and now pass. Coverage includes an empty
scan root, stale duplicate aliases, process-reopen mode recovery, and desktop
preparation from unique results.

Two earlier hosted runs intermittently timed out on the cancelled-mode family
selector check while paired runs on identical commits passed. Ten repeated local
game workflows and a 6x renderer-throttled run passed. Failure diagnostics were
retained; both hosted Windows runs on diagnostic head `c2d0db6` passed. No
production race or root cause was confirmed, so this is a known verification
uncertainty rather than a claimed application fix.

A read-only large-library scan found 201,335 files across 609 directories, with
zero errors, in 25.09 seconds; average unfiltered gallery-page query was 19.42 ms.
A separate complete SHA-256 pass found 160,096 unique hashes and 41,239 extra
copies, with zero read/fingerprint errors. Timing includes storage/cache effects.
This does not establish the runtime of a full-library prepared export or copy;
development did not copy the owner's library. Receipts and paths remain private
under ignored artifacts.

Format checks, build, dependency audit and manifest-based portable packaging
passed. Packaging retains earlier generated outputs and includes only current
manifest files. The build is unsigned. Maps/atlases/projects are flagged for
reference review; reference rewriting and source conversion are not implemented.

## Historical local acceptance, 0.4.1

The Windows source suite has 27 passing core/feature tests. Seven source desktop
workflows and the same seven packaged workflows pass. Desktop fixtures cover
scan/preview, reviewed duplicate moves, mocked cloud consent, static galleries,
failed previews, favorites/tags, saved searches, FDM/resin estimates, profile
import/export, mesh analysis/edit/export, collection lifecycle, referenced assets,
OpenCascade previews, Assimp loading, and the license viewer. UI checks include
normal and minimum supported window sizes. Geometry fixtures compare STL/OBJ/PLY,
placement and winding changes, scale and shape differences, invalid files,
active-worker cancellation, cache reuse, changed-fingerprint invalidation, and
saved-estimate relocation. Desktop regression fixtures verify paired previews,
geometry keeper protection across 21 groups, and exact-duplicate keeper choices
across 51 groups. Source and packaged desktop suites each cover these workflows.

Reliability fixtures verify case-insensitive filename search, including accented
names; separate paged folder/archive matches; explicit path scope; saved scope;
matching bulk selection and CSV output; file filters and pagination; thumbnail
preparation and retries; search focus; zero-candidate duplicate completion; failed
scan recovery after reload; both directions of imported density conversion; saved
and legacy estimate review; preserved manual quantities; and catalog migration
with interrupted-scan recovery. Core tests exercise a generated G-code file above
128 MiB, identical results from both import entry points, stale-source rejection,
and the retained archive-member limit. Folder/reveal shell calls, native file
dialogs, and paid cloud requests are intercepted in tests; source file operations,
parsers, cost calculations, previews, SQLite persistence, and transfers are real.

The portable build is unsigned. Source tests and local packaged tests do not
establish GitHub-hosted CI, code-signing, or every format/model combination. Cloud
requests are mocked in tests; a paid live API request is not part of release checks.
C++ importer toolchains are not rebuilt; source and build instructions accompany
matching upstream binaries. Self-intersections, wall thickness, advanced repair,
shape-similarity duplicates, and vendor resin-file estimates remain unsupported.

## Optional library benchmark

Run node scripts/benchmark.cjs followed by an explicit folder path. Add
--duplicates to include content hashing. It reads source files and writes only an
isolated catalog and receipt under artifacts/benchmarks. Do not publish receipts
without reviewing their paths and metadata. Compare timings on the same machine
and storage, noting operating-system cache effects. Private-library benchmark
records and historical test receipts are kept outside the public source tree.
