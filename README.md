# Model Scout

A Windows workbench for organizing 3D models, printing files and game asset libraries.

Search folders or drives, browse a cached gallery, keep multi-part projects together, and review exactly what will be copied or moved. Model Scout also includes filament and resin cost profiles and basic STL inspection and editing.

Version 0.10.0 retains [Project studio](docs/PROJECT_STUDIO.md) with seven editable designs, fit tests and local revision history. The organizer works independently. Ongoing model design work continues in LLM Brain Base.

## Run it

Use Windows 10/11 x64. Build the release ZIP with the commands below, or download a published build when one is available under [Releases](https://github.com/the3dcoder/ModelScout/releases). Extract the complete ZIP and run **Model-Scout-0.9.0.exe**. No installer is required. The current build is unsigned.

The portable executable stores its catalog, thumbnails, profiles, design history and transfer logs in `%APPDATA%\Model Scout`. Back up that folder while the app is closed to preserve your library metadata and saved designs. Source models stay in their original folders until you confirm a move.

To run from source, install Node.js 24.15 or newer and Git:

```powershell
npm ci
npm start
```

## Design from a project

1. Open **Project studio**. Choose a local folder, browse your signed-in GitHub CLI account or enter an accessible repository as `owner/name`. You can also start with **Game artwork** and load a public Cache Pal or Guidlands profile, screenshot or image.
2. For a project with several apps, check **Application**, the evidence and the project type. **Game artwork** also searches images across an open project. Crop one subject and compare the raised outline with the source.
3. Choose **Guided design**. Set a goal, select a companion and choose **Prepare plan**. Local planning measures the artwork and uses project evidence. Inspect the critique, change any of the six designs and choose **Build six models**. **Explore shapes** still builds an immediate local collection.
4. Choose **Edit model**. Adjust measurements, color or detail. Use **Edit outline** on a crest or caddy to drag points, enter coordinates or reset. **Apply to both** is available for a matching pair.
5. Successful full builds and rebuilds save locally. Choose **Save revision** for a named milestone with notes. In **History**, compare two revisions with linked 3D views, open an editable copy or use **Sets only** and **Reopen set** to recover the original six.
6. For optional service work, review the brief, artwork and web settings before sending. **Refine current model** revises the selected design in place. **Review render** captures the current view or four views for a separate request.
7. For the workout stand, field kit or log capsule, choose **Dimensions** and **Preview fit test**. Export and print the small set. **Open fit test** can reload its `design.json` later. Choose the clearance that works and select **Apply to full model**.
8. **Export set** saves the selected model to a new folder with a color GLB, preview PNG, measurements, hashes and one STL per locally modeled part.

The [studio guide](docs/PROJECT_STUDIO.md) covers game standees, optional rounded sculpts from a reviewed image, indexed workout stands, fitted kits, provider access and physical checks.

## Create a unique game asset library

1. Select **Game asset library · all files**, add folders, then **Search locations**.
   This mode retains every regular file, including unknown extensions and
   extensionless license files. Links/junctions are skipped. Archive contents
   remain opt-in; the archive containers themselves are indexed.
2. Browse by family, extension, suggested category, tags or filename. Common
   raster images up to 8 MiB have local on-demand previews; 3D thumbnails retain
   their existing cache. SVG/editor formats and unsupported media remain listed.
3. Choose **Create asset library** and select the entire scan or current filters.
   Choose an existing parent outside the scanned folders. Preparation creates a
   new timestamped folder, hashes each selected file, and writes a reviewable
   catalog and full copy plan. A failed or cancelled catalog cannot be copied.
4. Review the unique count, size, sample organization, full copy plan and reference
   warnings. Confirm the review checkbox, then **Copy unique assets to new library**.
   Copies use new category/family/hash-prefix folders and shortened readable names with full
   SHA-256 suffixes. Identical category/family levels are combined. Exactly one
   copy is planned per SHA-256; every original remains in place. Targets are never
   overwritten, source fingerprints/hashes are rechecked, and copies are verified.
5. Give another chat the new folder's **START_HERE.md** path. It links to smaller
   category indexes, split into at most 1,000 entries each. `assets.jsonl` contains one canonical asset per hash;
   `sources.jsonl` retains every source/duplicate alias, pack mapping, tags and
   collection provenance. `copy-plan.jsonl` records full destinations;
   `copy-receipt.json` and `copy-journal.jsonl` establish which copies succeeded.

The **Unique files** view collapses hash-confirmed duplicates within the active
filters. Unhashed files stay visible. Run **Check duplicates** or prepare an asset
library to establish hashes; a filename match alone never removes a result.
Preparing from this view expands the duplicate collapse, preserving every matching
source alias and freshly verifying its content. The remaining file filters apply.

Categories inferred from source folders and file extensions require review.
When `00_CATALOG/FILE_INDEX.jsonl` exists, bounded historical original-path/pack
mappings are retained; its old hashes are never trusted for duplicate decisions.
Historical mappings are information about earlier organization, not proof that
old source paths still exist. License documents are indexed, but licensing is not
inferred. Preparation, catalog export and copying stay local.

This is an organized source library. Phaser atlases/fonts and Tiled maps can need
companion files and relative paths, so reference-bearing formats are flagged.
The unique library changes names and paths; it does not rewrite references or
convert source/editor assets into runtime-ready files. Consult the aliases to
reconstruct or repair asset sets before use. See the primary
[Phaser loader documentation](https://docs.phaser.io/phaser/concepts/loader) and
[Tiled map format](https://doc.mapeditor.org/en/stable/reference/json-map-format/).

Cancellation retains generated files and writes incomplete status; copying stops
between operations and retains originals. A process exit can leave a partial
library; consult the journal and prepare a fresh library to retry. Plans are valid
for 24 hours in the current app session and cannot be executed twice. Keep existing
partial outputs until you decide how to handle them. Review free disk space for
the assets and catalogs before copying.

## Organize a model library

1. Add search folders or drives. ZIP scanning is optional; 7z and RAR additionally require a local [7-Zip installation](https://www.7-zip.org/).
2. Search filenames by default, without inheriting matches from parent folders or archives. Matching folder and ZIP/7z/RAR names appear separately; their contents are not included automatically. Choose **Paths** or **All file details** to search broader fields explicitly. Combine tags with all/any/exclude filters, mark favorites, and save searches.
3. Switch between the list and gallery. Thumbnails are generated for visible cards and cached; **Prepare this page** is an explicit background action.
4. Select related files and choose **Collection**. Keep creator, source link, license notes, and project notes with the set. One file can belong to several collections. Membership survives rescans; unavailable files are counted separately.
5. Run **Check duplicates**. Exact matches use SHA-256 after size filtering. Choose a keeper and review moving extras to a separate folder.
6. Use **Matching geometry** to compare selected STL, OBJ, and PLY files, or all supported files in the current catalog. Compare candidates in paired previews, keep at least one file per group, and explicitly select extras for transfer review.
7. Choose **Copy / move selected**, set a destination, and review the file-by-file plan. Existing files are never overwritten. Every copy is verified before a moved source is removed.

Category organization retains the original search-root folder, subfolders, and filenames. Collections are virtual groups, so adding a file to one does not move it. After an in-app move, scan the destination to see that file again with its collection, tags, favorites, notes, and saved cost estimate. The estimate retains its original fingerprint and may need review.

Search is insensitive to letter case, including accented names. Quoted phrases and multiple words are supported; `%` and `_` are literal characters. Folder/archive matches have their own pagination and open/reveal controls. File filters and bulk selection/export apply to model results. Archive names are indexed without unpacking them; searching inside archives remains opt-in. Rescan once after upgrading from 0.4.0 to populate folder/archive names. Existing saved searches use names by default; save them with a broader scope if needed.

Geometry comparison matches the same triangles at a fixed precision of 0.00001 model units. It ignores placement, vertex/triangle order, winding, normals, colors, and materials, while preserving scale and orientation. Units and intended use are not compared. Rotation, different triangulation, or precision differences may miss matches. These are review candidates, distinct from byte-identical duplicates; no file is automatically selected or removed. Processing is local and bounded to 64 MiB, 500,000 triangles, and 45 seconds per file. Completed results and failures are cached for unchanged files; cancel and resume, or explicitly retry failures. Groups are paged, with up to 80 files shown in each group.

**Include declared OBJ/glTF assets** adds supported local material, texture, and buffer references to the review plan. Shared support files are copied once per destination and their originals remain in place, even during a model move. Missing or unsafe references block the plan. Other project formats, extension-specific glTF references, and archive-contained projects may need manual review. External assets are preserved during transfer; previews do not fetch those textures or buffers.

## Printing costs

Use filament or resin profiles with your own material prices, printer power and purchase cost, equipment lifetime, maintenance, electricity, labor, failure allowance, consumables, finishing, packaging, and target margin. Resin profiles also cover wash/cure equipment and consumables.

Enter whole-job time and material from your slicer, or import supported text G-code comments. Export/import Model Scout profiles as versioned JSON. Estimates retain their inputs and file version. Omitted rates are flagged; example/default values are not market prices. Vendor printer profiles and proprietary resin job formats are not imported automatically. A mesh volume alone cannot establish realistic printing time or material use.

Ordinary G-code imports read bounded header/footer windows, consistently from the library and file picker, including files larger than the preview limit. Archive members retain the extraction limit. Imported material conversions retain source units and density. Changing the density or material unit clears a converted quantity for review; manually entered quantities stay unchanged when density changes. Older imported estimates without conversion history require a reviewed quantity before saving again.

## Model inspection and editing

STL tools report bounds, triangles, degenerate/duplicate faces, boundary and non-manifold edges, components, winding, and signed volume. Uniform scale, XYZ rotation, and removal of zero-area or duplicate triangles produce a preview and a **new STL file** with a verification receipt.

These are basic diagnostics, not a printability guarantee. They do not detect all self-intersections, thin walls, unsupported overhangs, or non-manifold vertices. STL has no inherent units; confirm the input units in your slicer. Editing is bounded to 64 MiB and 500,000 triangles. Export discards color/materials because STL cannot preserve them.

## Supported discovery formats

`stl obj 3mf amf gcode ply fbx dae blend step stp iges igs skp sldprt sldasm scad g gco cff 3ds gltf glb usdz`

An optional extended set adds more CAD and slicer formats. Discovery, validity, preview support, and purpose identification are separate capabilities. Unsupported previews remain searchable and transferable. File/path categories are suggestions; dimensions and geometry do not establish what an object is for.

## Privacy

Project studio uses your GitHub CLI session for GitHub reads. Local analysis and previews work without a provider. Sending a design brief, sending a captured view and submitting a Meshy job are separate actions. Review each payload and the provider's costs first. See [studio data handling](PRIVACY.md#project-studio).

Scanning, hashing, thumbnails, costs, and mesh tools run locally. There is no telemetry, account requirement, or automatic upload. Optional **cloud identification** sends only the explicitly reviewed rendered PNG and file extension to OpenAI. It requires a user-supplied API key kept in memory for the session, incurs provider charges, and produces suggestions that need review. Models and local paths are not included in that request. See [PRIVACY.md](PRIVACY.md).

## Development and releases

```powershell
$env:SCOUT_RETAIN_FIXTURES = "1"
npm test
npm run build
npm run test:app
npm run format:check
npm run package
npm run test:packaged
npm run release:bundle
```

Tests use generated fixtures and isolated profiles. They do not use a personal model library. The public release ZIP includes the executable, licenses, and corresponding source snapshots for the native importers. Distribute that complete ZIP. See [CONTRIBUTING.md](CONTRIBUTING.md), [verification](docs/VERIFICATION.md), and [importer build instructions](docs/BUILD_IMPORTERS.md).

The retained-fixture mode above omits source-removal/metadata-removal checks and
tests copying in the duplicate desktop flow. CI uses this mode. Only unset it
when deletion of generated test fixtures is authorized. Builds retain earlier
versioned frontend outputs; packaging uses only the current Vite manifest.
An existing unpacked release or release ZIP is preserved: choose a fresh output
before packaging or bundling the same version again.

The unique library is a snapshot of the selected files at preparation time.
Prepare again after adding or editing source assets; excluded duplicate aliases
are recorded as they existed when hashed. Canonical sources are rechecked during
copying. This feature does not continuously synchronize a changing directory.

Current limits: Windows x64 is the tested target; nested archives are not expanded; preview reads stop at 128 MiB; complex CAD/native application files may require their original software. Transfers are logged but do not have automatic undo. Scans skip symbolic links and junctions inside the search tree. Shape similarity, advanced mesh repair, website synchronization, and direct slicer integrations remain [future work](docs/FEATURE_RESEARCH.md).

## License and credits

Model Scout's original code is [MIT licensed](LICENSE). Electron, React, Three.js, SQLite, Lucide, yauzl, AssimpJS, and OpenCascade provide the underlying runtime, interface, parsing, and conversion tools. Their licenses remain separate, including LGPL terms for the CAD importer. See [third-party components](docs/THIRD_PARTY.md) and [runtime notices](notices/RUNTIME-NOTICES.txt).
