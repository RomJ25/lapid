# How to merge the working version with this edition

This guide is for the AI or the person who does the merge. You need only Git.
Read all of it once. Then do the steps in order. Do not skip a step.

| Word in this guide | Meaning |
| --- | --- |
| **V11** | Version 11, the common start of both versions. Commit `0980172` |
| **WORKING** | The team's version, built on top of V11. It is in use |
| **EDITION** | This version: the new chart, the torch, תו״ל פריקה. Also built on top of V11 |
| **RESULT** | What you are making: one version with both |

## The rule that decides everything

**Data and logic come from WORKING. Design comes from EDITION.**

- Data and logic: categories, limits, units, texts that the team changed, map areas and names, server, database, where the measurements come from, how often they refresh, default values.
- Design: how screens look and move, the chart, the alert list, the torch, תו״ל פריקה.
- A feature that only WORKING has is **never dropped**. It gets a place in the new design.
- Something that the team **removed** from V11 on purpose stays removed.

## Rules

1. Work only on a new branch. Never use `--force`, `reset --hard`, `clean` or `rebase`.
2. Never copy a whole folder over another folder. Work file by file.
3. Never edit between conflict marks (`<<<<<<<`). Step 3 gives a safer way.
4. Never invent data, text, limits or category names. Copy them from WORKING.
5. Do not use the `.patch` files in `Review/`. They stop at version 21 and do not fit here.
6. Do not tidy or reformat code. Change only what this guide asks for.
7. When you meet something that the guide does not cover, do not guess. Write it in the report under "Questions" and ask the owner.

---

## Step 0 · Is it already done?

```bash
git fetch https://github.com/RomJ25/lapid.git claude/merged-working-version
```

If this works, the merge was already made and tested. Do not do it again. Read `MERGE-REPORT.md` in that branch and go to "Later changes" at the end.
If it prints `couldn't find remote ref`, continue.

## Step 1 · Prepare

Run everything from the folder of WORKING that holds `package.json`.

**1.1** Check that nothing is unsaved.

```bash
git status --short
```

It must print nothing. If it prints files, ask the owner to commit them first.

**1.2** Get both versions and give the three versions names.

```bash
git tag merge/working HEAD
git fetch https://github.com/RomJ25/lapid.git claude/compassionate-curie-n9m7lb
git tag merge/edition FETCH_HEAD
git tag merge/v11 0980172
```

From now on `merge/working` is also your way back. If Git asks who you are in one of the next steps, run `git config user.name "Merge"` and `git config user.email "merge@localhost"`. This is only for this folder.

**1.3** Check that the folders match.

```bash
git show merge/working:package.json | head -3
```

One of the lines must be `"name": "halapid"`. If Git says the path does not exist, the project is in a subfolder. Stop and ask the owner.

**1.4** Check the line endings. Run both commands and compare the number of files.

```bash
git diff --shortstat merge/v11 merge/working
git diff --shortstat --ignore-space-at-eol merge/v11 merge/working
```

- The numbers are close: good, go on.
- The first is much bigger (for example 70 files against 20): WORKING was saved with Windows line endings. Fix it now, or every line will look changed:

```bash
git switch -c merge-lf
printf '* text=auto eol=lf\n' > .gitattributes
git add --renormalize .
git add .gitattributes
git commit -m "Use one kind of line ending"
git tag -f merge/working HEAD
```

**1.5** Save the list of what the team changed. This is your work list and your safety net.

```bash
git diff --stat merge/v11 merge/working
```

Read it. For each file ask: what did the team want here? If most files of V11 are missing or renamed, WORKING was rebuilt and this guide does not fit. Stop and ask.

## Step 2 · Merge

**2.1** Does Git already know the common start?

```bash
git merge-base merge/working merge/edition
```

- It prints a number that starts with `0980172`: run `git switch -c merge-lapid`.
- It prints another number: the team started from a later version of this repository. That is easier. Run `git tag -f merge/v11 THAT-NUMBER`, then `git switch -c merge-lapid`, and write it in the report.
- It prints nothing (Git also reports exit code 1, and that is fine): record V11 as the start. This makes one commit with exactly the files of WORKING.

```bash
git switch -c merge-lapid $(git commit-tree "merge/working^{tree}" -p merge/working -p merge/v11 -m "Record version 11 as the common start")
git merge-base HEAD merge/edition
```

The last command must now print a number that starts with `0980172`. Without this, Git cannot tell who changed what, and everything becomes a conflict.

**2.2** Merge once, straight to EDITION. Do not go through versions 16, 19 or 21.

```bash
git merge --no-commit --no-ff merge/edition
```

`Automatic merge failed` with a list of conflicts is **normal**. Expect about 15 to 25 files. Do not run `git merge --abort`.

## Step 3 · Decide, file by file

**3.1** List the files that both sides changed. Work only on these. Git has already handled all the others.

```bash
git diff --name-only merge/v11 merge/working | while read -r f; do git diff --quiet merge/v11 merge/edition -- "$f" || echo "$f"; done
```

**3.2** For every file in the list do the same three things:

1. **Start** from the side that the tables below name. This replaces the file and removes its conflict marks:
   `git checkout merge/edition -- PATH` or `git checkout merge/working -- PATH`
2. **See** what the other side changed there:
   `git diff merge/v11 merge/working -- PATH` or `git diff merge/v11 merge/edition -- PATH`
3. **Carry over** each of those changes by hand, in the right place. Then `git add PATH`.
   - Lines with `+` were added: put them in.
   - Lines with `-` and no matching `+` were removed on purpose: if EDITION still has that thing, remove it there too.

Do it also for files that Git merged without a conflict. A merge without a conflict can still be wrong.

### A · Start from EDITION, then add the team's changes

| File | How to add the team's changes |
| --- | --- |
| `src/App.tsx` | See recipe 1 |
| `src/ui/Header.tsx` | Team texts, buttons and tabs. Import the icons they need |
| `src/system/Panels.tsx` | See recipe 2 |
| `src/system/Chart.tsx` | See recipe 3. Never try to join the two versions of this file |
| `src/system/client.ts` | The team's refresh time and their own `get…` functions |
| `src/system/hooks.ts` | The team's own `use…` functions |
| `src/main.tsx` | Keep all eleven style imports in their order. Add the team's own style files **after** `torch.css` |
| `src/atlas/*.tsx`, `src/scene/*` | The team's extra fields and texts. First read danger 3 |
| `src/ui/*`, `src/system/series.ts`, `src/insights/time.ts` | The team's own functions and fixes |
| `scripts/assets.mjs`, `scripts/smoke.mjs` | The team's extra files and checks |

### B · Start from WORKING, then add the small parts of EDITION

| File | What to add |
| --- | --- |
| `src/config/catalog.ts` | See recipe 4 |
| `src/config/map.ts` | Nothing. Keep the team's whole file, colors too. People know the areas by their color |
| `src/system/contract.ts` | See recipe 5 |
| `server/api.ts`, `server/worker.ts`, `server/dev.mjs`, `scripts/start.mjs` | See recipe 6 |
| `package.json`, `package-lock.json` (both, even when only one is in the list) | Keep the team's version number and packages. Add the scripts `review`, `test:review` and `test:analyst` from EDITION |
| `tsconfig.json` | Add `tests/review-entry.tsx` to `include` |

### C · Styles (`src/styles/*.css`)

Git merged it without a conflict: keep what Git made. There is a conflict: start from EDITION and add the team's rules at the end of the same file. If the team changed `.brand img`, the logo is now `.brand .torch`.

### D · Files that EDITION removed

- `src/system/Guide.tsx` and `src/config/communication.ts`: first move the team's changes (danger 5), then delete:
  `git rm -f src/system/Guide.tsx src/config/communication.ts`
- `public/assets/surface.jpg`: `surface.png` replaces it. Delete it if it is still there.

### E · Tests and README

- Git merged it without a conflict: keep it.
- There is a conflict: start from EDITION and add the team's tests or sections.
- Do **not** change expected numbers in tests to make them fit. You cannot run them. Step 6 explains which tests need a person.

### F · Files that only one side has

- New files of EDITION came in by themselves, also `Review/` and `MERGE.md`. Keep them as they are. Rule 5 says only that you must not run the `.patch` files.
- New files of the team stay as they are. If one of them uses a name that EDITION removed, `merge-check.sh` tells you in step 4.
- `dist/` is the built app. If `git ls-files dist` prints files, the team keeps it in Git, and it still holds the **old** app. Do not edit it. Write in the report that step 6 must build it again before anyone deploys.

### G · Leave alone

`server/hourly.ts`, `server/sqlite.mjs`, `drizzle/`, `src/config/civil.geojson`, `src/atlas/boundaries.ts`, `src/atlas/lexicon.js`, `src/scene/topology.js`, `vite.config.ts`, `index.html`. EDITION did not change them, so the team's version stays by itself. Never rename a category ID. The saved history is stored under it.

---

## Recipes

### Recipe 1 · `App.tsx`

Use only the rows that fit what the team changed.

| The team changed this in V11 | It belongs here in EDITION |
| --- | --- |
| `useState(180)`, the time range at the start | `useState(initial?.minutes ?? 180)`. Change only the number |
| `open('guide')` | `openProcedure()` |
| `<Guide …>` | `<AlertDetails …>`. It is already there |
| `show(p)` when an alert is pressed | `pin(p)` stays in the same category. `focusOn(p)` also changes the category |
| `<CivilMap />` with extra inputs | Keep `folded={folded \|\| !!procedure}` and add theirs |
| A new window | Next to `<AlertDetails …>` at the end |

**A new page of the team** (for example `teams`) needs all five of these. If one is missing, the page opens broken:

1. `Page` in `src/ui/Header.tsx`: add `| 'teams'`.
2. The button inside `<nav className="tabs">`. The button "ניתוח" must then be marked only on its own pages: `aria-pressed={!top && page !== 'teams'}`.
3. In `App.tsx`, next to `launch = page === 'categories'`: add `staff = page === 'teams'`.
4. In the `className` of `<main>` and in the block `{isMap ? … : launch ? … : …}`: add the branch **before** `launch`.
5. The side button: `{!launch && !staff && !procedure && (`.

Keep `go()` exactly as it is in EDITION. It also cleans the selection and closes the procedure.

### Recipe 2 · `Panels.tsx`, the alert list

Team lines inside an open alert go inside `<div className="inlineDetail">`, **after** `<ProcedureButton …>`. Nothing may stand above this button. It is the most important thing on the card.

```tsx
<ProcedureButton open={() => procedure(p)} />
<p className="owner">באחריות צוות {p.def.team}</p>
```

The file draws two kinds of rows, `readings` and alerts. Team lines for an alert go in the second one, `<article className={'event' …`.

### Recipe 3 · `Chart.tsx`, the chart

EDITION split the chart into small files. Find the new home first:

| In V11 `Chart.tsx` | New home |
| --- | --- |
| A fixed line, the limit, the grid, the axis | `Grid` in `src/system/plot/Marks.tsx` |
| The data line and its points | `Curves` in `src/system/plot/Marks.tsx` |
| The box that follows the mouse | `Readout` in `src/system/plot/Marks.tsx` |
| The columns view | `Histogram` in `src/system/plot/Marks.tsx` |
| The line of numbers below the chart | `Statistics` in `src/system/plot/StudyTools.tsx` |
| A table | `ReadingTable` in `src/system/plot/StudyTools.tsx`. It already has a download of its own |
| A button of the team below the chart | `src/system/Chart.tsx`, just before `<Statistics` |
| The window of one hour | `src/system/plot/Inspector.tsx` |
| The title, the category menu, the buttons above | `src/system/Chart.tsx` |
| `L`, `R`, `T`, `B` | `p.left`, `p.right`, `p.head`, `p.bottom` |
| `x(hour)`, `y(value)` | `p.x(hour)`, `p.y(value)` |

The parts in `plot/` do not know the category. Pass the value in from `Chart.tsx`.

**Example: the team drew a line at `def.target`.** In `Marks.tsx`, add `goal` to the inputs of `Grid` and `goal?: number` to their types. Then put this just before the block that starts with `{!hist && limitY >= head`:

```tsx
{!hist && goal !== undefined && y(goal) >= head && y(goal) <= bottom && (
  <g className="goal">
    <line x1={left} x2={right} y1={y(goal)} y2={y(goal)} stroke="#8ad0ff" strokeDasharray="2 5" />
    <text x={right - 6} y={y(goal) - 5} textAnchor="end">
      יעד {exact(goal)}
    </text>
  </g>
)}
```

In `Chart.tsx`, add `goal={def?.target}` to `<Grid …>`. The two checks with `head` and `bottom` matter: the new chart can zoom, and without them the line is drawn outside the chart. The number has no unit, as everywhere in EDITION: the owner asked for clean values.

### Recipe 4 · `catalog.ts`, the categories

Start from WORKING. Keep every category as it is, letter by letter. Then:

1. Copy from EDITION everything from the line `// Values stand alone on screen.` to the end of the file, and put it at the end.
2. In `unitNote`, write one line for **every** unit that the team uses, and remove units they do not have. A unit without a line shows `undefined` on the screen. If the team's unit is `s`, write `s: 'הערכים בשניות',`. Use the word that the team's own `display()` writes after the number, and begin with `הערכים ב`. List new texts in the report, so that the owner can read them.
3. Keep the team's `display()` only if a file of theirs still uses it: `git grep -n "display("`. EDITION shows values without units, so its own files do not use it.

### Recipe 5 · `contract.ts`, `client.ts`, `hooks.ts`

The old procedure is replaced in all three files:

Everything else that the team has in these files stays: their types, `parse…`, `get…` and `use…` functions.

| Remove | Put in its place, from EDITION |
| --- | --- |
| `Protocol`, `parseProtocol` in `contract.ts` | `Procedure`, `isText`, `parseProcedure`, `procedureFor` |
| `getProtocol` in `client.ts` | `getProcedure`, `ProcedureState`, `READ_EVERY`, `procedureReader` |
| `useProtocol` in `hooks.ts` | `useProcedure` |

Keep the small function `clean` in `contract.ts` if a function of the team uses it. Update the `import` lines at the top of each file.

### Recipe 6 · the server

Start each file from WORKING and add only this.

`server/api.ts`: three additions. Remove the line with `communications` and the import of `communication`.

```ts
import { procedureSource, type ReadProcedure } from './procedure.ts'
```

```ts
  // the LAST input of api(), after all the inputs of the team
  procedure: ReadProcedure = procedureSource(),
```

```ts
  // instead of the line that returns 'not_found'
  const guide = url.pathname === root + 'procedure'
  if (!guide && url.pathname !== root + 'snapshot') return json({ error: 'not_found' }, 404)
  // and after the line with 'cross-site'
  if (guide)
    try {
      return json(await procedure(now))
    } catch {
      return json({ error: 'procedure_unavailable' }, 503)
    }
```

`server/worker.ts`: copy from EDITION the import of `procedureSource`, the line `let source…` with its comment, and the function `procedure`. Add `PROCEDURE_URL?: string` to the type of `env`. Pass `procedure(env.PROCEDURE_URL)` as the last input of `api(…)`.

`server/dev.mjs`: copy the import and `const procedure = procedureSource(process.env.PROCEDURE_URL)`. Pass `procedure` as the last input of `api(…)`.

`scripts/start.mjs`: copy the block that reads and checks `PROCEDURE_URL`. Add `PROCEDURE_URL` to the settings in `service.fetch(request, { DB: store, … })`.

**The order of the inputs of `api()` must be the same in every file that calls it, tests too.** If both sides added an input, the team's comes first and `procedure` is last. Then `tests/procedure.test.mjs` line 14 must pass one `undefined` for each input of the team: `health, at, undefined, read)`.

---

## Dangers

| # | What can go wrong | How you notice | What to do |
| --- | --- | --- | --- |
| 1 | **The team's categories are replaced by the sample ones.** Their saved history is then hidden | `merge-check.sh` says the category list differs | Recipe 4 |
| 2 | **No conflict, but broken.** A file of the team uses a name that EDITION removed: `display`, `useProtocol`, `parseProtocol`, `Protocol`, `getProtocol`, `Guide`, `communication`, `normalize` | `merge-check.sh` names the file and the word | Use the new name, or keep the small function |
| 3 | **The map's parts are mixed.** The four images, `topology.js`, the numbers `crop` in `boundaries.ts` and the code in `src/scene` fit only each other. `relief.png` has a new size and a new format | Nothing crashes. The map turns into a flat drawing | See below |
| 4 | **A category does not fit the chart.** The chart needs three rising limits, higher is worse, one row per hour and category | A category where a low value is bad. The alerts are right if the team's own `level()` handles it, but the chart paints the wrong side of the limit | Keep the team's `level()`. Do not turn the numbers around. Tell the owner |
| 5 | **The team's procedure text is lost** with `communication.ts` | `merge-check.sh` lists each line of it | See below |
| 6 | **The inputs of `api()` are in a different order** | No error. The procedure is always the sample, or the team's source is silent | Recipe 6 |
| 7 | **Styles load in a different order.** Later files correct earlier ones | Strange sizes and colors | The order in `src/main.tsx` of EDITION, team files last |
| 8 | **An alert every hour in the category `client`** ("משקל הממשק"). It measures the app itself. The limit is 512 KiB and EDITION is about 580 | One new alert each hour after the merge | It is a true measurement. Do not change the limit. Tell the owner |
| 9 | **Something that the team removed is back**, for example outside links on a closed network | `merge-check.sh` lists it under "Removed in the WORKING version, back" | Remove it in the new file too |
| 10 | **A database from a newer version** | The server says `Database is newer than the checkout` | The team added a file to `drizzle/` and it is missing. Bring it back |

**Danger 3, the map.** Look at what the team changed:

- Only `civil.geojson`, `map.ts`, `lexicon.js`, or texts: nothing special. The new engine draws their areas.
- One of the images, `topology.js`, or `crop`: **stop and ask the owner.** Until they answer, keep the team's whole map and take only the rest of EDITION: start `src/scene/`, `src/atlas/`, `public/assets/` and `scripts/assets.mjs` from WORKING. Never mix.

**Danger 5, the procedure text.** Run `git diff merge/v11 merge/working -- src/config/communication.ts src/system/Guide.tsx`.

- It prints nothing: delete both files.
- The team changed the steps: copy **all** the steps, as they are in WORKING, into `sampleProcedure` in `src/config/procedure.ts`, numbered `1.`, `2.`, `3.` Nothing is lost, and the app shows them until `PROCEDURE_URL` is set. The app marks this text "נוסח לדוגמה". Tell the owner that the text should move to the real source.
  - If the team changed `priority` too, add its four lines after the steps, under a line `לפי חומרה:`. Begin each of them with `- `.
  - `revision`, `title` and `summary` have no place any more. If the team changed them, write the old values in the report.
- The team added a row to the alert window in `Guide.tsx`: add it to the list inside `<dl>` in `src/system/AlertDetails.tsx`.

---

## Step 4 · Check without building

```bash
git add -A
sh scripts/merge-check.sh
```

It changes nothing. It prints:

- **STOP** lines. Each is a mistake. Fix it and run again until it says `0 STOP`. If you are sure that a STOP is wrong, write it in the report under "Questions" with the reason.
- **EXPLAIN** lines. One side added this line and the RESULT does not have it. Go over **every** line from WORKING, added and removed. There are only three good reasons:
  1. The same thing is there, written a little differently. Say where.
  2. EDITION does the same thing in another way. Say where.
  3. It moved to another file. Say where.

  "It did not fit" and "not needed" are not reasons. Go back and give it a place, or ask.

Then read your own work once more: `git diff --cached merge/working -- src server scripts`. Look for a feature of the team that disappeared.

## Step 5 · Report, commit, push

Write `MERGE-REPORT.md`:

```markdown
# Merge report
## What came from each side
| File | Started from | Added |
## Lines of WORKING that are not in the result
| Line | Reason and the new place |
## Questions for the owner
## Not checked
Nothing was built or run. Step 6 of MERGE.md is still open.
```

Be honest in it. Do not write that the app works. You did not run it.

```bash
git add -A
git commit -m "Merge the working version with the new edition"
git push -u origin merge-lapid
```

If Git does not know `origin`, look at `git remote -v` and use the name that it prints. If it prints nothing, leave the branch here and tell the owner.

Do not merge into the main branch and do not deploy before step 6 is done.

## Step 6 · For a person, or a computer with Node 22.13 or newer

Make a copy of the database first: `.cache/service.sqlite`. EDITION did not change the database, so the history stays.

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run test:ui
```

`typecheck` and `build` must pass. In the tests, some numbers belong to the sample data of V11. They fail when the team changed these values, and that is not a broken app:

| The test expects | If the team changed it |
| --- | --- |
| The first category has the limits 250, 700, 2000 | Use the numbers of their first category |
| The app opens on 3 hours | Choose 3 hours at the start of the test |
| A refresh every 60 seconds | Use their time. The procedure is read every 30 seconds. If the team's time is also 30, the test helper in `tests/ui.integration.mjs` must take the first timer as the refresh and the second as the procedure |
| A certain number or order of categories | Use theirs |

Change the expected number only when one of these is the clear reason. Anything else is a real mistake. To be sure, put the sample values back in a copy: then all tests must pass.

Then look at the screens, with WORKING open next to the RESULT on a copy of the same database:

1. The number on each category is the same in both.
2. Each category shows its name, its unit and its limit.
3. Press an alert. The button תו״ל פריקה is directly below it. Press it. The text opens beside the chart.
4. The map is in relief and not flat, and the team's area names are on it.
5. Every page and button that the team added still works.
6. The same on a phone.

## Undo

Before the commit: `git merge --abort`. After it, the team's version is untouched at `merge/working`:

```bash
git switch -c back-to-working merge/working
```

If the merge is already in a shared branch, undo it with one new commit: `git revert -m 1 <the merge commit>`. The database needs no change.

## Later changes

Best: from now on the team works on the RESULT and not on the old version. Then there is nothing to merge.

If someone still changed the old version after the merge, bring only the new changes:

```bash
git diff --stat merge/working THE-NEW-COMMIT
git switch RESULT-BRANCH
git merge --no-commit --no-ff THE-NEW-COMMIT
```

If step 1.4 changed the line endings, add `-X renormalize` to the merge.

- Data, server and new files usually merge without a conflict.
- A conflict in a file of table A: keep the file of the RESULT with `git checkout HEAD -- PATH`, see what is new with `git diff merge/working THE-NEW-COMMIT -- PATH`, and carry it over by hand with the recipes.

Then move the tag with `git tag -f merge/working THE-NEW-COMMIT` and do steps 4 to 6 again. For a newer EDITION do the same with the tag `merge/edition`.
