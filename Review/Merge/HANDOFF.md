# Halapid · integration brief for a second React branch

The tested donor is release 16. The common baseline for the three-way proposals is the exported release 11. The other team's branch has not been inspected. Its current sources, access controls, domain logic, configuration and local changes take priority where contracts differ.

## Start with a local audit

1. Identify the actual branch, repository root, package manager, dirty files, route structure, entry points and trusted data adapter. Work on a development copy that includes any uncommitted work you intend to keep. If filenames differ, map the roles manually.
2. From the project root, run `node ../Merge/merge-check.mjs . --json`. This reads known paths and prints classifications. The separate kit is assumed to be a sibling named Merge. A full download has the same files in `Review/Merge/`. Node 24 and Git are sufficient for this step. Only use a trusted local checkout.
3. Read `merge-map.json`. Each file includes the action relative to 11, group, per-release SHA-256 and size, release transitions, changed-line counts, direct imports, reverse imports and integration notes. Versions 11 through 15 include the ZIP digest and the source commit against which the bundle was checked. The imports use TypeScript preprocessing. Review runtime assets, JS declarations, DOM selectors, callback semantics and style precedence separately.
4. An exact result covers the known source paths only. For an exact unmodified baseline use just `patches/vN-to-v16.patch` after `git apply --check`. With a fork run `node ../Merge/merge-check.mjs . --stage ../lapid-review`. Use a fresh destination. Read `report.json`, including entries marked `keep-local`, and review every generated proposal. Git may merge two incompatible contracts without reporting a textual conflict.
5. A clean stage may include `review.patch` built from the actual target files. Recheck with `git apply --check ../lapid-review/review.patch`, then apply on the development copy after reviewing the diff. The helper never applies it. Use either this patch, the exact-release patch, or a manual port. Never combine the routes. For a changed fork from a later release, prefer a known shared ancestor in the team's Git history when reconciling edits. Unrecognized modified files created after v11 require manual review.
6. Exit 2 means some decisions are unresolved. Conflict markers in `conflicts/` show target, base and incoming. Only the proposals in `proposed/` passed the textual merge. A local deletion may be a rename. Preserve the destination module and port the relevant behavior. Resolve a locally created file with the same name manually. Exit 1 means the audit failed. Stop using partial output, fix the cause, then run it again with a new directory.

## Integration boundaries

- Preserve the team's authenticated root, routing, access policy, fetch wrapper, telemetry, validation and storage. The donor root calls `useService()` once. Its `Workspace` is the integration point. Adapt the validated service state there. Keep the fixture-only `initial` prop out of the live entry and avoid mounting duplicate collectors.
- The civil atlas and system-health diagnostics are separate features. The clock scopes service measurements. No district has a service severity or incident feed. There are no changes to analytics algorithms, schema, collection cadence or geographic inputs. Color on the map identifies a district.
- The public source ZIP omits site-specific hosting metadata and compiled output. Keep local hosting configuration. Build the Worker and client from source. Avoid copying `dist/server/index.js`, `.openai`, review pages or node_modules between branches.
- The only package changes since 11 are the project version and the two review scripts. The two lockfile version markers mirror the root version. TypeScript's include list adds the preview entry. Preserve the recipient lockfile if its dependency graph diverged. Use its package manager to reconcile local scripts and metadata.
- `groups/01` through `groups/09` refer to the numbered patch prefixes in the kit. They form a disjoint partition of the cumulative v11 diff for review. Individual groups are not release builds. Check `groups[*].importsGroups` and the cross-cutting contracts below before choosing a subset.

## Transfer order and contracts

### 01 and 02 · shared calculations and navigation

The existing `Snapshot` carries `version: 1`, `asOf` and `from` in epoch milliseconds and an array of rows. Each `Row` has UTC hour start `hour`, stable catalog `category`, sample count `checks`, accumulated `total` and hourly `peak`. One row per pair is allowed. Do not bucket again on the client. Zero is a measurement. Omitted hours remain gaps. Local labels use Asia/Jerusalem, including repeated DST hours. Use the existing calendar-aware `windowStart` for up to six months.

Keep `summarize` as the single derivation of `grouped` and `alerts`. Its incident key is `hour + '/' + category`. Resolve selected and preview keys on each new snapshot. Use full precision until display. A single series uses raw peak values. The aggregate uses the largest `100 × peak / limits[0]` in each hour. The comparison view keeps individual normalized tracks. Do not add all category peaks, compare raw units, interpolate a missing hour, or count every line in the histogram.

The unmodified service client calls `/api/v1/snapshot` and then requests deltas with `?since=`. The configured refresh is 60,000 ms and the timeout is 15,000 ms. An update replaces complete affected hourly rows. Keep the last accepted snapshot on failure and show its status. Communications use the independent `/api/v1/communications` contract. Local review fixtures must never replace either endpoint.

### 03 and 06 · chart, list and workspace

Port the entire `src/system/plot` folder with `series.ts`, `Chart.tsx`, `Panels.tsx`, `ui/transition.ts` and `ui/sidebar.ts`. Adapt the following connections in `App.tsx`. The plain URL or router remains the host's responsibility.

- `Workspace → Chart` passes summary, def, start, end, minutes, status, selected, preview, choose, back, details, inspect and link. Undefined def means all categories. `selected` and `preview` are fresh incidents from the current reading index. `link` sends the hovered chart incident back to the list. Clear it on pointer exit and scope changes.
- `Workspace → Feed` passes filtered alerts as items and all in-scope readings in descending time, category display name, range and availability, empty reason, folded state, selected key, highlighted incident, preview, select, pin, drill, inspect, details and guide. The feed receives a category name for display. The chart and query use stable identifiers.
- `select` toggles one row. `pin` leaves the active category unchanged. `drill` invokes `show` to pin and deliberately switch category. Selecting a secondary value in the combined view preserves the hourly maximum line and attaches a separate marker at the selected value. Do not make row selection a filter.
- `inspect(hour)` opens the shared HourInspector. Choosing an item there explicitly enters its category. `details(incident)` opens the Guide using the current key, so a newer snapshot can update or expire it. Close the previous dialog first. The independent guide opens without an incident.
- Keep the chart mounted across category changes to preserve its local zoom. Reset the zoom on clock changes. Filter the list by the entire clock range, independent of local cropping. A selected off-screen hour moves the viewport. The Feed key uses category plus a bell reset counter, never the refresh timestamp.
- The auto tab selects readings when there are measurements and no alerts. A user choice has priority. A valid empty alert list displays zero, absent data displays a dash. Limit the mounted page to 48 rows. Preserve the current page and scroll if the user has paged away from the pinned event. Bell navigation reopens the combined feed at its first page. Keep `workspace-sidebar` unique and the folded subtree inert.

### 04 and 05 · relief and geographic list

Transfer materials, sea, flight, relief.js and relief.d.ts together. Match the image grid to the recipient topology. Preserve `civil.geojson?atlas` processing and its Hebrew name mapping. Do not replace a custom geographic dataset with the donor sample. The palette change in `src/config/map.ts` is optional. Pair the visible district and its icon by the original atlas index, even during search.

Keep the background, terrain and ink canvases in that DOM order. `MapView` owns ResizeObserver and the Director lifecycle. `Director` drives a shared camera and `Overlay` projects boundaries and labels. Extend render settings with `heightScale` and use the same projection for hit testing. Relay `onTourChange` to the UI and clean up animation frames and listeners on disposal. A reduced-motion preference skips the orbit. Keep label boxes clear of controls and switch the list to a bottom sheet at narrow portrait widths.

### 07 · styles and motion

Preserve this cascade in both live and review entries.

```text
base.css → map.css → analysis.css → responsive.css → clock.css
→ finish.css → service.css → workspace.css → plot.css
```

Use RTL for headings and controls and LTR for chart time coordinates and isolated numeric values. Preserve `.desk`, `.side`, `.folded`, `.plotData`, `data-page` and `data-list-row` or update the associated styles, selection code and tests together. The shared icon transfer requires one matching source and destination per category. Use the scene scope for navigation and plot scope for chart changes. Preserve fallback behavior, cancellation and reduced motion. Never key the full workspace by snapshot time.

### 08 and 09 · verification and release

The review pages come from `tests/review-entry.tsx`. They embed illustrative series and local assets. Keep them isolated from `src/main.tsx` and out of deployed static files. If the team uses other bundling conventions, preserve its equivalents and port the same checks.

```sh
npm ci
npm run verify
npm run test:review
git diff --check
git status --short
```

`verify` includes the unit suite, type checking, production build, Worker validation, smoke tests and DOM integration suite. The UI suite consumes `.cache/client` from the production build. Rebuild before running it in isolation. Use `ACCEPTANCE.md` for visual checks in real target browsers, including small screens and motion settings. Confirm local data, permissions, API retries and application routes independently.

## Evidence to return to the owner

List the actual baseline or closest matches, paths ported by group, local decisions preserved, remaining conflicts, successful and failed checks, untested browsers and the rollback commit. Keep output from the private branch local. Prefer reverting a dedicated integration commit for rollback. A clean textual merge alone cannot establish behavioral compatibility.
