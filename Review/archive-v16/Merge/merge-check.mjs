#!/usr/bin/env node
// Node built-ins only. The target is strictly an input, never a destination.
// A stage contains proposals for review. No source file in the target is written.
import {
  readFileSync as read,
  writeFileSync as write,
  lstatSync as stat,
  realpathSync as real,
  mkdirSync as mkdir,
} from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { dirname, basename, join, resolve, relative, isAbsolute, sep } from 'node:path'
import { spawnSync } from 'node:child_process'

const kit = real(dirname(fileURLToPath(import.meta.url)))
const args = process.argv.slice(2)
const usage = 'node merge-check.mjs TARGET [--stage NEW-SIBLING-DIRECTORY] [--json]'
const sha = (b) => createHash('sha256').update(b).digest('hex')
const fail = (message) => {
  throw Error(message)
}
const within = (root, p) => {
  const rel = relative(root, p)
  return !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep)
}
const checkPath = (file) => {
  if (
    typeof file !== 'string' ||
    !file ||
    /[:\\\x00-\x1f]/.test(file) ||
    file
      .split('/')
      .some((part) => !part || part === '..' || part === '.' || part.toLowerCase() === '.git')
  )
    fail('Unsafe manifest entry')
}
function local(root, path) {
  let full = root
  const parts = path.split('/')
  for (const [index, part] of parts.entries()) {
    full = join(full, part)
    const st = stat(full, { throwIfNoEntry: false })
    if (!st) return { missing: true }
    if (st.isSymbolicLink()) return { blocked: 'symlink' }
    if (index < parts.length - 1 ? !st.isDirectory() : !st.isFile())
      return { blocked: 'not-regular' }
    if (st.isFile() && st.size > 64 * 1024 * 1024) return { blocked: 'oversize' }
  }
  const bytes = read(full)
  return { bytes, hash: sha(bytes) }
}
function reference(dir, path, hash) {
  const found = local(kit, dir + '/' + path)
  if (!hash || found.hash !== hash) fail('Kit integrity check failed for ' + dir + '/' + path)
  return found.bytes
}
function stageWrite(out, path, bytes) {
  const location = join(out, path)
  if (!within(out, location)) fail('Destination outside stage')
  mkdir(dirname(location), { recursive: true })
  write(location, bytes, { flag: 'wx' })
}
function propose(path, target, root) {
  if (target.includes(0) || !new TextDecoder('utf-8', { fatal: false }).decode(target).length)
    return { manual: 'binary-or-empty' }
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(target)
  } catch {
    return { manual: 'not-utf8' }
  }
  const merge = spawnSync(
    'git',
    [
      'merge-file',
      '--stdout',
      '--diff3',
      '-L',
      'TARGET',
      '-L',
      'BASE v11',
      '-L',
      'INCOMING v16',
      '--',
      join(root, path),
      join(kit, 'base-v11', path),
      join(kit, 'incoming', path),
    ],
    { maxBuffer: 16 * 1024 * 1024, windowsHide: true, cwd: kit },
  )
  if (local(root, path).hash !== sha(target))
    fail('Input changed during audit. Re-run on a stable copy.')
  if (merge.error || merge.status === null || merge.status > 127)
    return { manual: 'git-merge-file-unavailable-or-failed' }
  const conflict =
    merge.status !== 0 || /^(<{7}|\|{7}|={7}|>{7})(?: |$)/m.test(merge.stdout.toString())
  return { data: merge.stdout, conflict }
}
// Strip machine-specific paths from Git's diff headers. Only emit a combined
// patch after Git can check it against this exact tree, without modifying it.
function makePatch(out, target, records) {
  const parts = []
  for (const r of records) {
    if (!r.proposal || r.targetSha256 === r.proposalSha256) continue
    const input = local(target, r.path)
    if (
      input.blocked ||
      (input.hash ?? null) !== r.targetSha256 ||
      local(out, r.proposal).hash !== r.proposalSha256
    )
      fail('File changed during staging. Re-run the audit.')
    const left = r.targetSha256 ? join(target, r.path) : '/dev/null'
    const result = spawnSync(
      'git',
      [
        'diff',
        '--no-index',
        '--no-ext-diff',
        '--no-textconv',
        '--no-color',
        '--unified=3',
        '--',
        left,
        join(out, r.proposal),
      ],
      { cwd: out, maxBuffer: 32 * 1024 * 1024, windowsHide: true },
    )
    const pos = result.stdout?.indexOf('\n@@ ')
    if (result.status !== 1 || pos === undefined || pos < 0)
      return { error: 'git-diff-unavailable' }
    const before = r.targetSha256 ? 'a/' + r.path : '/dev/null'
    parts.push(
      Buffer.from(
        'diff --git a/' +
          r.path +
          ' b/' +
          r.path +
          '\n' +
          (r.targetSha256 ? '' : 'new file mode 100644\n') +
          '--- ' +
          before +
          '\n+++ b/' +
          r.path +
          '\n',
      ),
    )
    parts.push(result.stdout.subarray(pos + 1))
  }
  if (!parts.length) return undefined
  const bytes = Buffer.concat(parts)
  const dryRun = spawnSync('git', ['apply', '--no-index', '--check', '--whitespace=nowarn', '-'], {
    input: bytes,
    cwd: target,
    windowsHide: true,
  })
  if (dryRun.status !== 0) return { error: 'git-apply-check-failed' }
  stageWrite(out, 'review.patch', bytes)
  return { path: 'review.patch', sha256: sha(bytes) }
}
function main() {
  if (args[0] === '--help') {
    console.log(usage)
    return
  }
  const targetArg = args.shift()
  let out,
    json = false
  if (!targetArg || targetArg.startsWith('--')) fail(usage)
  const target = real(targetArg)
  if (!stat(target).isDirectory()) fail('TARGET must be a directory')
  while (args.length) {
    const flag = args.shift()
    if (flag === '--json') {
      json = true
      continue
    }
    if (flag !== '--stage' || out || !args[0] || args[0].startsWith('--')) fail(usage)
    const dest = resolve(args.shift())
    out = join(real(dirname(dest)), basename(dest))
    if (within(target, out) || within(kit, out) || stat(out, { throwIfNoEntry: false }))
      fail('Use a new directory outside the project and merge kit. Its parent must exist.')
  }
  if (!local(target, 'package.json').hash || !local(target, 'src/App.tsx').hash)
    fail('Expected package.json and src/App.tsx under TARGET. Pass the Halapid project root.')
  const spec = JSON.parse(read(join(kit, 'merge-map.json'), 'utf8'))
  if (
    spec.from !== 11 ||
    spec.to !== 16 ||
    !Array.isArray(spec.files) ||
    spec.files.length !== spec.versions['16'].files
  )
    fail('Invalid kit format')
  const seen = new Set()
  for (const f of spec.files) {
    checkPath(f.path)
    if (seen.has(f.path.toLowerCase())) fail('Duplicate manifest path')
    seen.add(f.path.toLowerCase())
    if (f.action === 'keep') continue
    if (f.sha256['11']) reference('base-v11', f.path, f.sha256['11'])
    reference('incoming', f.path, f.sha256['16'])
  }
  if (out) mkdir(out)
  const report = {
    from: 11,
    to: 16,
    mode: out ? 'stage' : 'audit',
    matched: {},
    totals: {},
    manual: 0,
    records: [],
  }
  for (const v of Object.keys(spec.versions)) report.matched[v] = 0
  for (const file of spec.files) {
    const { path, action, group } = file
    const src = local(target, path)
    const upstream = file.sha256['16']
    const old = file.sha256['11']
    const known = Object.keys(file.sha256).filter((v) => src.hash && src.hash === file.sha256[v])
    for (const v of known) report.matched[v]++
    let status,
      reason,
      proposal,
      manual = false,
      conflict = false
    if (src.blocked) {
      status = 'unsafe-path'
      reason = src.blocked
      manual = true
    } else if (action === 'keep') {
      status = src.missing
        ? 'missing-dependency'
        : src.hash === upstream
          ? 'unchanged'
          : 'keep-local'
      manual = !!src.missing
    } else if (src.hash === upstream) status = 'already-current'
    else if (src.missing && old) {
      status = 'locally-deleted'
      manual = true
    } else if (src.missing || known.length) {
      status = src.missing ? 'add' : known.includes('11') ? 'update' : 'known-intermediate'
      proposal = reference('incoming', path, upstream)
    } else if (!old) {
      status = 'name-collision'
      manual = true
    } else {
      const result = propose(path, src.bytes, target)
      conflict = !!result.conflict
      manual = conflict || !!result.manual
      status = conflict ? 'conflict' : result.manual ? 'manual' : 'merged-review'
      reason = result.manual
      proposal = result.data
    }
    if (manual) report.manual++
    report.totals[status] = (report.totals[status] || 0) + 1
    const record = {
      path,
      group,
      action,
      status,
      manual,
      reason,
      known,
      targetSha256: src.hash ?? null,
    }
    if (proposal) {
      record.proposalSha256 = sha(proposal)
      if (out) {
        record.proposal = (conflict ? 'conflicts/' : 'proposed/') + path
        stageWrite(out, record.proposal, proposal)
      }
    }
    report.records.push(record)
  }
  report.exact = Object.entries(report.matched)
    .filter(
      ([v, n]) =>
        report.manual === 0 &&
        n === spec.versions[v].files &&
        report.records.every((r) => !r.targetSha256 || r.known.includes(v)),
    )
    .map(([v]) => v)
  if (out && !report.manual) report.patch = makePatch(out, target, report.records)
  const body = JSON.stringify(report, null, 2) + '\n'
  if (out) stageWrite(out, 'report.json', body)
  if (json) process.stdout.write(body)
  else {
    console.log('Known paths only. Exact source matches:', report.exact.join(', ') || 'none')
    for (const [name, total] of Object.entries(report.totals)) console.log(name.padEnd(22), total)
    for (const r of report.records)
      if (r.manual || r.status === 'merged-review' || r.status === 'keep-local')
        console.log(r.status.padEnd(22), r.path, r.reason || '')
    console.log('Manual decisions:', report.manual)
    if (report.patch?.path) console.log('Checked against this working copy:', report.patch.path)
    if (report.patch?.error) console.log('Review proposals individually:', report.patch.error)
    console.log(
      out
        ? 'Review proposed/, conflicts/ and report.json in ' + out
        : 'Read-only audit. Use --stage with a new external directory to inspect proposals.',
    )
    console.log(
      'No changes made to the target. Review all integrations and run both verification commands.',
    )
  }
  if (report.manual) process.exitCode = 2
}
try {
  main()
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
