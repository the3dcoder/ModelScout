# Project studio

Use **Project studio** in the top bar to explore a software project without
changing your model or game library. The two starting designs cover a branded
piece and something to use. You can work locally from a folder with no account.

## Choose the source

- **Open folder** reads the selected directory, including supported uncommitted files.
- **Browse GitHub** uses the account in [GitHub CLI](https://cli.github.com/manual/gh_api). Check `gh auth status` or use `gh auth login` in a terminal. The menu lists active owned repositories, excluding forks, across up to ten pages of 100. Enter an accessible `owner/repository` or GitHub repository URL directly for other projects.
- GitHub reads use the default branch's current commit. The compressed snapshot is streamed without extraction. Submodules, Git LFS pointers and nested archives do not supply their referenced files. For a slow repository with large dependencies, try a local checkout.

Open **View evidence** to check the counts, skips and strongest matches.
The reader looks at names, manifests, supported source and text documents,
theme colors and artwork. It uses local patterns to propose the app type and
possible features. Check those suggestions in the editable brief. A match for
a feature in documentation may describe a plan.

When **Application** appears, check the app name and its folder. A companion
watch app can have different artwork and features from its phone app. Switching
uses the existing scan. **View evidence** separates project totals from the
selected app and shows which files guided the choice. Detection is a suggestion.
Open a specific local subfolder if a project layout is ambiguous. The shortlist
shows up to 32 apps. The reader tracks up to 4,096 manifest markers and 16,384
directories with evidence, and holds up to 48 artwork candidates across apps.

Switch away and back to recover a brief, dimensions, artwork selections and
phone measurements. Choose **Build local previews** or **Update 3D preview**
to rebuild before export. A saved task ID needs **Check task** again. Closing
the studio or choosing **Change project** ends these in-memory drafts.

The GitHub reader stops at 250,000 entries or 2 GiB of expanded content.
The analysis budget is 512 MiB with limits of 2 MiB per text file and 4 MiB
per image. Unsupported formats are counted. The reader skips links, common
dependency and build directories, generated files and likely credential files.
Local folder counts exclude the contents of pruned directories. Skip rules
cannot identify all sensitive data. See [privacy](../PRIVACY.md#project-studio).

## Check the mark

Compare **Source** and **Raised outline**. A small centered symbol usually
survives reduction better than lettering or a whole screenshot. Pick from
up to 20 ranked images of at most 1 MiB each, choose another image up to
4 MiB on disk or use the project's initials. Supported choices include PNG,
JPEG, WebP, SVG, GIF, BMP and ICO. Adjust contrast or invert the trace.
The 192 × 192 outline represents the raised area. Very fine features can
merge or disappear. Confirm the smallest strokes in the slicer.

## Explore six models locally

Choose **Explore shapes** once to build three pairs. The first uses the
outer edges of your mark to shape a crest and pen caddy. The second pairs a
project-specific crest with a practical object from the table below. The third
uses a radial outline on a matching crest and caddy. Project type, workflow
and available colors influence the set. This local engine uses parametric
families. It can adapt the silhouette and raised art, but it cannot infer
precise physical measurements from your code.

Inspect any completed thumbnail while the rest build. **Stop** keeps the
previous collection and any revisions already saved. **Edit model** opens
the highlighted design. Use the direction selector and the two model tabs
to move around the set. **View collection** returns to all six previews.
**Generate six more** varies the shapes and dimensions. **Project pair**
returns to the two original model families.

For the **Hanging relief crest** and **Twin pen caddy**, choose **Dimensions**
then **Edit outline**. Drag a point, select it and use the arrow keys, or
enter X and Y from 0 to 100. Hold Shift for 0.1-unit nudges. These are
relative coordinates with Y increasing downward. Set print width in mm
under Dimensions. Depth is bounded to accommodate the design, and the
eyelet or pen wells can extend beyond the edited contour.

The outline needs 6–32 ordered points. Keep neighboring points at least
4 units apart and each edge clear of the central 24-unit radius. Use
**Reset point** or **Reset outline** to return to the opening values.
**Apply outline** rebuilds the current model. If the paired crest and caddy
share the same outline, check **Apply to both** to rebuild both. The two
previews change together once both builds succeed. Check eyelet clearance,
cord position, pen diameter, tray depth and loaded balance before use.

## History and comparison

Model Scout saves successful full model generations and rebuilds locally.
This includes **Update 3D preview**, applying an outline, applying a fit
result and building a provider design. Use **Save revision** to add a named
milestone and optional notes. Fit samples and Meshy previews have separate
export workflows. A save failure leaves a completed model available to
export. Check any warning before leaving Studio.

1. Open the same source and application, then choose **History**. Filter
   the loaded entries by name, model family or notes. **Load older revisions**
   fetches another page of 20. Use **Sets only** to find complete collections.
2. **Open copy** rebuilds an editable model from its saved measurements,
   artwork and color. **Reopen set** on the sixth entry rebuilds all six
   original models. Later edits have separate entries. A partial set still
   has individual revisions for completed saves.
3. New edits create child revisions. **Back to collection** restores the
   working collection you had open before entering history. Reopening and
   comparing do not create additional revisions.
4. Check two entries in the order you want them displayed, then choose
   **Compare**. Drag, zoom or select a camera view on either side. Rotation
   and relative zoom are linked. Each object fits its own viewport, so use
   the measurement list to judge actual size differences. The table also
   compares shape, artwork, color, detail, brief and phone guide settings.

The local profile stores up to 2,048 revisions per app and 768 KiB per
record. When full it stops accepting more saves. It never prunes old versions.
Back up the profile with Model Scout closed. Local history follows the
source folder path and app root. Opening a moved project or opening the same
code through GitHub uses a different history. GitHub history follows the
repository and app root across commits. Rebuilding uses the installed
geometry engine. Export approved models if you need to preserve the exact
mesh for manufacturing. See [data handling](../PRIVACY.md#project-studio).

## Generate a project pair

**Build local previews** uses the selected art, palette and project type.
Choose a concept above the viewport. **Dimensions** lets you change the model
family, measurements, base color and supported edge details. Click **Update 3D
preview** after changing them. The previous geometry is hidden while edits
are pending. Rotate by dragging, zoom with the wheel and use the camera
controls to inspect the front, side, rear or top. On the workout stand, use
the angle control to look straight at the phone plane at the selected tilt.
Use the parts list for individual print dimensions.

| Project type | Promotional | Functional |
| --- | --- | --- |
| Trail and geocaching | Trail medallion | Hidden log capsule |
| Fitness | Weight plate badge | Workout phone stand |
| Watch | Trail medallion | Watch puck rest |
| Game | Trail medallion | Player token tray |
| 3D printing | Emblem key tag | Spool label clip |
| Mobile, web or general | Emblem key tag | Workout phone stand |

For custom designs, select one **Design service**. The same selection applies
to render review and can be changed before sending. No automatic cross-provider
retry or comparison spends a second account's credits.

- **ChatGPT via Codex** uses an installed, signed-in Codex CLI. Run `codex login status` to check it. The studio starts a fresh [non-interactive session](https://developers.openai.com/codex/noninteractive) with read-only settings and requests the CLI default model unless you enter a model ID.
- **OpenAI API** uses the Responses API with `gpt-5.4` by default. **Claude API** uses Messages with `claude-sonnet-4-6` by default. Set a session key and use **Model settings** for overrides. Choose a model that supports images and structured output. API billing and access are separate from the desktop chat apps.
- Check the brief and toggles. **Send & generate models** starts one design request. **Research public references first** adds a preceding request with public web search enabled. A service can return incomplete research or unsupported references. Inspect the returned notes and URLs under **Design**. The image goes only to the design step when **Include selected artwork** is checked.

To revise one full model, select it, open **Design** and check **Refine
current model**. Describe the changes in the brief. **Send & refine model**
includes the selected family, measurements, color, edge detail and any custom
outline in the design step. The outline can reveal a recognizable mark.
Studio uses the first returned design in the same family. It keeps your other
models and links the rebuilt version to its parent. The optional research
step receives the reviewed brief without the added geometry.

The design prompt requests three directions, an artwork critique, revised
concepts, fit checks and suggested sculpture prompts. The returned design
document controls family, dimensions, color, edge details and optional original
polygon artwork. Select **Designed mark** when offered to try it. The studio
checks the document and constructs local solids. It never executes provider
code. A service can still return an unusable result. Check the error and your
brief before deciding whether to make another paid request.

In **Design**, expand **References** after a research pass. A warning appears
if a service returns research without usable citations. Each link opens in
your browser only when clicked. Check the destination and the cited claim.
If a service refuses, cuts off output or reports an account limit, review the
message before trying again. The studio never retries a paid submission for you.

**Review render** captures the visible angle. Use **Capture layout** to
compare the front, side, rear and top in one PNG. Switching layouts recaptures
the image and keeps the question. Inspect the PNG and edit the question before
choosing **Send render for review**. This is one separate request with web
search off. Feedback refers to that image. It cannot
measure hidden surfaces or establish physical stability.

## Check fit before printing

Select the stand or capsule, then **Dimensions** and **Preview fit test**.
Start with the same dimensions, material, orientation and slicer settings you
plan to use for the finished part. Expand **Print setup** to enter optional
printer, material and settings notes. **Export set** creates four STL files plus
a GLB, PNG and receipt. The notes go into the test receipt. Print the gauge
and all three mates together.

- The stand gauge shows the angle. Each socket shows clearance in millimetres
  per side. Fit the tab at that angle through its 13 mm engagement. The test
  uses one tab. Check the two-tab alignment on the full print.
- The capsule gauge has a flange. Insert its narrow end into each labeled
  ring until the flange seats on the rim. The numbers show radial clearance
  over 10 mm of engagement. The thin test walls can flex differently from
  the final body and cap.

Choose the number that slides freely with the least play, then **Apply to full
model**. The preview rebuilds locally. The other dimensions stay the same.
**Back to full model** leaves the clearance unchanged. Stand samples are spaced by
0.05 mm and capsule samples by 0.10 mm. Near a limit, samples shift to the
available side of the current value.

After closing the studio, open a project, choose **Dimensions**, select the
matching model family and use **Open fit test**. Choose the test set's
`design.json` (up to 64 KiB). Check the saved measurements, notes and labels.
The studio checks the range and recomputes the clearance list locally. It
does not load external geometry or authenticate the origin of that file.
**Apply to full model** restores the saved measurements with the winning
clearance and uses your current project's artwork, motif and color.
**Back to full model** keeps your current dimensions.

**Workout phone stand** uses a wide base with pairs of angled sockets.
The removable cradle has two tabs, a split front lip and a centered charging
opening. The two STLs cover all four rows. The GLB shows the assembled tilt
selected in **Preview tilt from vertical**.

1. Measure the phone with its case. Choose **Portrait** or **Landscape** in **Phone fit guide** and enter the measurements in mm. The generic phone guide uses a flat back. Check actual lens bumps, side buttons, cable bend and lens clearance separately.
2. Adjust **Case slot**, **Support above seat**, **Stand width** and **Tab clearance per side** as needed. Print the cradle flat on its back. Inspect the lip and sockets for support needs. Test a fit before relying on the stand.
3. Set both tabs in the same row at 0°, 10°, 20° or 30° from vertical. Center the device between the paired lip markings. Check for play and tipping. Record the row, phone orientation, height and base location to repeat a framing setup. Different rows change the camera position as well as tilt.
4. Switch the guide to **Stand only** before export. No phone or lens model is included in the solids. Project studio has no camera capture or exercise tracking.

**Hidden log capsule** has a body and a slip cap with an internal mark.
Measure the roll and test radial clearance. The cap has no gasket or latch.
Keep the contents dry separately. On the watch rest, check the puck, cable
channel and bend. Check the spool clip's bridging and slot in your slicer.

## Optional sculpture

Open **Sculpt** and set a Meshy session key. Review or rewrite the suggested
prompt and acknowledge the credit use. **Start Meshy generation** submits one
text-to-3D request with texture generation. Save the ID before changing
projects or closing the window. Paste an ID and choose **Check task** to
resume without paying for another submission. Closing the window leaves
submitted jobs running. If a submission times out, check the Meshy dashboard
before retrying. An unconfirmed submission clears the prompt approval.
Use the existing ID to check progress. Choose **Start a separate paid task**
only if you intend to use more credits. A task with an unfamiliar status can
be checked again by ID.

Once the task succeeds, choose **Preview sculpture**. The viewer accepts
embedded GLB geometry and textures up to 96 MiB from the Meshy asset host.
Refresh the task if a link expires. Sculptures have unverified scale and
topology. They export as GLB with a PNG and receipt. Use local model families
for dimensioned parts.

## Export

Choose **Export set** for each selected model and pick a parent folder outside
the local source project. Each export creates a separate directory named for
the app, model family, local date and a short unique ID. For example, look
for `Pulse-Steps-stand-fit-2026-12-18-9a14c772fa` after a stand test. The app
checks written bytes with SHA-256. The PNG captures the current view. The color GLB
uses metres, the individual local STLs use millimetres, and `design.json`
records dimensions, part statistics, provenance and file hashes. An interrupted
export can leave a partial directory. Check the reported location before retrying.
The studio keeps recent previews in memory. History stores editable designs.
Export fit samples or sculpture previews before closing or changing projects.

## Implementation references

[Manifold](https://manifoldcad.org/docs/jsapi/) builds solid parts from
[D3 contour](https://d3js.org/d3-contour/contour) outlines. [Three.js](https://threejs.org/docs/pages/GLTFExporter.html) handles GLB export.
The adapters use [OpenAI structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs),
[Claude structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs),
[OpenAI web search](https://developers.openai.com/api/docs/guides/tools-web-search),
[Claude web search](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool),
[Meshy text-to-3D](https://docs.meshy.ai/en/api/v2/text-to-3d) and
[Meshy task status](https://docs.meshy.ai/en/api/v2/tasks).
