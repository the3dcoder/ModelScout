# Privacy

Model Scout stores the catalog, thumbnail cache, personal metadata, collections,
cost profiles, estimates, and operation logs on your PC in
`%APPDATA%\Model Scout`. Logs and exported CSV files can contain full local paths.
There is no telemetry or automatic model upload.

Scanning, archive inspection, hashing, previews, costing, and mesh operations run
locally. A scan reads the folders you choose, skips linked directories inside the
search tree, and may be incomplete if access is denied. 7z/RAR support invokes your
locally installed 7-Zip executable. Embedded model scripts are not executed.

Cloud identification is optional. After you review and submit the displayed
preview, the app sends that PNG and the file extension to OpenAI's Responses API,
using your API key. It does not send the original file, filename, local path, tags,
or notes. A rendered image may itself contain recognizable or sensitive geometry.
The request sets `store: false`; provider retention and processing policies still
apply. The key remains in process memory for the session and is cleared when the
app exits. Returned suggestions are stored locally with the model's analysis.

Review a transfer plan before copying or moving. Copies leave originals intact;
moves remove a source only after verification. There is no permanent-delete
feature for library cleanup, and no automatic undo. The log records each outcome.

To back up metadata, close the app and copy its data folder. Removing that folder
while the app is closed resets the catalog and local settings without removing
source models. Include its backup and journal files when preserving operation
history. Source code and test artifacts do not include your live data folder.

## Project studio

Opening a folder inspects supported files locally. Browsing GitHub queries the
account signed into GitHub CLI. Opening a repository requests the current commit
and its source snapshot from GitHub. Filtering happens on this PC after download.
The reader does not check out, run, edit or upload repository code.
Loading an indexed image from GitHub requests that file at the scanned commit.
The project image list contains relative paths and stays in memory.

**Load public profile** contacts the selected Cache Pal or Guidlands site
without your browser login. Studio uses a temporary sandboxed session to
read the portrait, including the public scripts, display data and sprites
needed to draw it. The site receives normal request information such as
your IP address and the requested profile. A profile link alone does not
submit an image to a generation service. **Choose image** and cropping are local.
An independent artwork project uses a hash of the profile URL or original
image bytes to locate its History. Artwork imported into an existing project
uses that app's History. The saved raster and any subject name in the design
can still identify the character. Review them before sharing a design.

While a project is open, the studio keeps app selections, edited briefs,
artwork, task details and measurements in memory. Switching apps is local.
**Explore shapes** builds on this computer. Full local builds, including
designs built from service replies, automatically save an editable revision
in the current profile under `studio/revisions`. Named revisions add a label
and optional notes. Records contain the brief, an artwork PNG, a thumbnail,
model parameters, design text and any phone guide. GitHub records include
the source commit. A hash of the source identity and app root separates apps.
Keep profile backups private. Local records are ordinary files, and the
credential filter cannot catch every secret in user-entered text.
The app retains previous saves and stops adding records at the per-app limit.
Reopening, comparing, editing an outline and exporting use local processing.

Open a research reference only if you trust its destination. Clicking it opens
the HTTPS address in your default browser, which contacts that site.

**Guided design** starts locally. **Send for planning** uses your selected
provider for a draft and a separate critique and revision. The optional
research step sends the goal and brief first. The draft receives that text,
applicable subject name, design constraints, family choices, research notes
and an optional 192 × 192 artwork image. The critique receives the text,
design rules and draft geometry. The image goes only to the draft request.
Review the text for project details before sending. Building the approved
plan and resuming the previous plan are local actions.

**Send & generate models** uses the selected service. The optional research
step sends the reviewed brief and research instructions. Web queries can include
those details. The design step sends the brief, design rules, any research notes
and, when selected, a 192 × 192 PNG of the artwork. **Send & refine model**
also includes the selected family, measurements, finish and any outline in
the design step. An outline can convey the shape of the selected mark even
when the image is unchecked. Other revisions, notes, thumbnails and source
paths are excluded from that request. **Send render for review**
sends a captured PNG, the editable question and review instructions. Check for
sensitive names and recognizable marks before sending. The OpenAI API requests
set `store` to false. Service terms, account limits and retention policies apply.

ChatGPT through Codex uses the locally installed CLI and its authentication.
Model Scout requests an ephemeral read-only session in a fresh studio folder.
An attached PNG and the design schema can remain in the app data folder under
`studio`. The CLI may keep its own diagnostics. Studio API keys live in process
memory until cleared or the app exits. Studio can use the OpenAI key already set
for cloud identification. Clearing that key inside Studio only changes Studio.

**Start Meshy generation** sends generation settings and either the reviewed
prompt or the displayed PNG. Image mode can send the full 768 × 768 crop,
including any visible names or background left in the frame. A restored
revision or regular emblem uses the 192 × 192 artwork instead.
Checking an existing job sends its task ID. Opening a completed result downloads
a signed GLB from Meshy's asset service. Closing Studio does not cancel a paid job.
Exports can include the project name, relative app folder, revision, relative
artwork name, visible branding, design details and Meshy task ID. Optional
printer, material and settings notes go in the fit test's `design.json`.
Opening a fit test reads its dimensions and setup locally. Notes stay out
of generation and review requests. Review exported files before sharing.
