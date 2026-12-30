import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
import { nextPaint, observeSize, clockStats } from '../src/ui/playback.ts'

// Exercise the scheduler itself. Synthetic timestamps alone do not expose a
// frame request that never calls back.
function host(t) {
  const doc = Object.assign(new EventTarget(), { hidden: false })
  const frames = []
  const env = {
    document: doc,
    requestAnimationFrame: (fn) => frames.push(fn),
    cancelAnimationFrame: () => {
      throw Error('lost token')
    },
  }
  for (const [k, v] of Object.entries(env)) {
    const desc = Object.getOwnPropertyDescriptor(globalThis, k)
    globalThis[k] = v
    t.after(() => {
      if (desc) Object.defineProperty(globalThis, k, desc)
      else delete globalThis[k]
    })
  }
  return { doc, frames }
}

test('a stalled frame request is recovered once, even with a late callback and a broken cancel API', async (t) => {
  const { frames } = host(t)
  let calls = 0
  nextPaint(() => calls++)
  assert.equal(frames.length, 1)
  await sleep(224)
  assert.equal(calls, 1)
  frames[0](220)
  assert.equal(calls, 1)
  const before = clockStats()
  nextPaint(() => calls++)
  await sleep(65)
  assert.equal(calls, 2)
  assert.equal(clockStats().backupTicks, before.backupTicks + 1)
  nextPaint(() => calls++)
  frames.at(-1)(0)
  assert.equal(clockStats().browserTicks, before.browserTicks + 1)
  assert.equal(calls, 3)
})
test('an invisible document waits for visibility, and a cancelled paint never runs', async (t) => {
  const { doc, frames } = host(t)
  doc.hidden = true
  let calls = 0
  nextPaint(() => calls++)
  assert.equal(frames.length, 0)
  doc.hidden = false
  doc.dispatchEvent(new Event('visibilitychange'))
  frames[0](0)
  assert.equal(calls, 1)
  const cancel = nextPaint(() => calls++)
  cancel()
  frames[1](20)
  doc.dispatchEvent(new Event('visibilitychange'))
  await sleep(215)
  assert.equal(calls, 1)
  assert.equal(frames.length, 2)
})
test('a throwing animation frame API still delivers a finite timestamp', async (t) => {
  host(t)
  globalThis.requestAnimationFrame = () => {
    throw Error('unavailable')
  }
  const time = await new Promise((resolve) => nextPaint(resolve))
  assert(Number.isFinite(time))
})
test('a broken size observer uses window resize and unsubscribes on cleanup', (t) => {
  host(t)
  const window = Object.assign(new EventTarget(), { setInterval, clearInterval })
  globalThis.window = window
  globalThis.ResizeObserver = class {
    observe() {
      throw Error('denied')
    }
  }
  t.after(() => {
    delete globalThis.window
    delete globalThis.ResizeObserver
  })
  let count = 0
  const off = observeSize({}, () => count++)
  window.dispatchEvent(new Event('resize'))
  off()
  window.dispatchEvent(new Event('resize'))
  assert.equal(count, 1)
})
