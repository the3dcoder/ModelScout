# Parallel development prompts

## 0.8.0 integration

Four sessions split the collection workflow into geometry, direction and
outline tools, revision storage, and desktop integration. The shared contour
validator lives in `app/studio/outline.mjs`. The geometry worker and point
editor both use it. The storage module verifies the previous five entries when
the sixth save completes a set. Integration owns the IPC contract, linked
views, tests of real desktop interactions, packaging and the handoff.

## 0.7.0 workbench

These five sessions were integrated for 0.7.0. See [verification](VERIFICATION.md)
for the checks and [the backlog](ROADMAP.md) for the remaining owner trials.
The prompts below record the original division of work.

Use one prompt per session in a separate checkout of the same reviewed commit.
Keep work on separate branches. Give the integration session ownership of
shared files, package versions, test registration and the canonical handoff.
The other sessions should send their evidence to that session for inclusion.
No prompt requires a paid provider call or access to personal projects.

## 1. Project evidence and artwork

```text
Work in Model Scout. Read AGENTS.md, HANDOFF.md and docs/PROJECT_STUDIO.md.
Preserve other work and never delete anything. Set SCOUT_RETAIN_FIXTURES=1
and use only generated fixtures and isolated SCOUT_TEST_DATA profiles.

Own app/studio/project.cjs, app/studio/github.cjs and a new
tests/studio-reader.test.cjs. Improve local project detection for monorepos
containing multiple apps, watch companions and platform-specific artwork.
Return ranked app candidates with evidence and separate artwork per app.
Keep the existing top-level project fields compatible. Prove bounded reads,
cancellation, skipped credentials, link handling and deterministic ranking
with generated local and tarball fixtures. No live GitHub or provider calls.
Report the data contract, changed paths and exact test results to integration.
Ask one tap-to-answer question at a time if needed and include a recommendation.
```

## 2. Printable fit

```text
Work in Model Scout. Read AGENTS.md, HANDOFF.md and docs/PROJECT_STUDIO.md.
Preserve other work and never delete anything. Set SCOUT_RETAIN_FIXTURES=1
and use only generated fixtures and isolated SCOUT_TEST_DATA profiles.

Own app/studio/solids.cjs, app/studio/designs.cjs and a new
tests/studio-fit.test.cjs. Add small material-saving calibration pieces
for the indexed stand tabs and capsule cap. Reuse the production dimensions.
Keep existing model defaults and field identifiers compatible. Test real
Manifold intersections across the insertion path and at clearance extremes.
Check the flat print face, cable opening and seated depth. Provide the
interface contract and any physical tests still needed. Do not claim
stability, waterproofing or a verified real fit. No provider calls.
Send changed paths and test evidence to integration. Ask one tap-to-answer
question at a time if needed and include a recommendation.
```

## 3. Provider reliability

```text
Work in Model Scout. Read AGENTS.md, HANDOFF.md and docs/PROJECT_STUDIO.md.
Preserve other work and never delete anything. Set SCOUT_RETAIN_FIXTURES=1
and use only generated fixtures and isolated SCOUT_TEST_DATA profiles.

Own app/studio/providers.cjs, app/studio/meshy.cjs and a new
tests/studio-services.test.cjs. Review official provider documentation.
Add actionable diagnostics for refusals, truncated responses, missing search
citations, expired downloads, account limits and uncertain job submission.
Never echo keys, source files or signed URLs. Keep existing exports compatible.
Use simulated responses and a simulated CLI only. Never send a live prompt,
start a task, perform automatic retries or change providers silently.
Report changed paths, exact checks and any renderer contracts to integration.
Ask one tap-to-answer question at a time if needed and include a recommendation.
```

## 4. Visual review

```text
Work in Model Scout. Read AGENTS.md, HANDOFF.md and docs/PROJECT_STUDIO.md.
Preserve other work and never delete anything. Set SCOUT_RETAIN_FIXTURES=1
and use only generated fixtures and isolated SCOUT_TEST_DATA profiles.

Own src/studio/Stage.jsx, a new src/studio/stage.css and a new
tests/studio-camera.test.cjs. Add keyboard-accessible front, side and rear
views, dimensional framing and a return-to-angle control for the stand.
Preserve the existing capture interface and camera reset. Check the smallest
window and desktop layouts, PNG framing, resize behavior, guide visibility
and resource disposal across repeated switches. No provider calls.
Report changed paths, screenshots and exact checks to integration.
Ask one tap-to-answer question at a time if needed and include a recommendation.
```

## 5. Integration and delivery

```text
Coordinate Model Scout using AGENTS.md, HANDOFF.md and docs/PROJECT_STUDIO.md.
Confirm each session's branch and owned paths. Preserve all prior work,
artifacts and release directories. Never delete, reset, clean or broadly
stage files. Set SCOUT_RETAIN_FIXTURES=1 and use isolated profiles.

Integrate the reviewed changes from the project, fit, provider and visual
sessions. Own the shared UI, IPC, test scripts, release version, documentation
and canonical HANDOFF.md. Register the additional tests. Verify authorizations
and source boundaries. Run the retained checks in docs/VERIFICATION.md,
inspect the packaged screens, verify the ZIP and report the exact commit,
test outcomes, limits and next steps. Keep generation simulated. The owner
runs all live generation, physical checks and public release decisions.
Ask one tap-to-answer question at a time if needed and include a recommendation.
```
