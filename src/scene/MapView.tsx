import { MotionOptions } from '../ui/MotionOptions'
import { observeSize, nextPaint } from '../ui/playback'
import { noteMap } from '../ui/motion'
import { VectorMap } from './VectorMap'
import { design } from './style'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Plus,
  Minus,
  Layers3,
  Rotate3d,
  Hand,
  ImageDown,
  Check,
  RotateCcw,
  MapPinned,
  Play,
  Square,
  X,
} from 'lucide-react'
import { Director } from './director'
import { defaultSettings, none, type Frame, type Target } from './overlay'
import type { XY } from '../atlas/boundaries'
import { download } from '../ui/common'
import { Torch, useArrival } from '../ui/Torch'
type Props = {
  frame: Frame
  hover: number
  select: (t: Target) => void
  point: (i: number) => void
  source: string
}
export function MapView({ frame, hover, select, point, source }: Props) {
  const host = useRef<HTMLDivElement>(null),
    view = useRef<Director | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  useArrival('map', state === 'ready')
  const [attempt, retry] = useState(0)
  const [touring, setTouring] = useState(false)
  const [open, setOpen] = useState(false),
    [orbit, setOrbit] = useState(false)
  const [settings, setSettings] = useState(defaultSettings)
  const [saving, setSaving] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const latest = useRef({ select, point, orbit, frame })
  latest.current = { select, point, orbit, frame }
  useEffect(() => {
    setState('loading')
    const el = host.current!,
      [background, terrain, ink] = Array.from(el.querySelectorAll('canvas'))
    let alive = true
    setOpen(false)
    setOrbit(false)
    setTouring(false)
    noteMap('מפה וקטורית · טוען תבליט')
    let d: Director
    const fallback = () => {
      if (!alive) return
      d?.destroy()
      noteMap('מפה וקטורית')
      setTouring(false)
      setOpen(false)
      setState('failed')
    }
    try {
      d = new Director({ background, terrain, ink }, latest.current.frame)
      view.current = d
      if (!d.overlay.ctx) {
        fallback()
        return
      }
    } catch {
      fallback()
      return
    }
    d.onFailure = fallback
    d.overlay.controls = () => {
      const stage = el.getBoundingClientRect()
      const own = el.parentElement?.querySelectorAll('.mapNote, .mapActions, .credit') ?? []
      return [...own, ...document.querySelectorAll('.desk > .fold')]
        .map((node) => node.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.right > stage.left && r.left < stage.right)
        .map((r) => ({ x: r.left - stage.left, y: r.top - stage.top, w: r.width, h: r.height }))
    }
    d.onPaint = () => {
      if (!alive || d.dead) return
      noteMap(d.map.missing?.length ? 'תבליט · רקע חלופי' : 'תבליט מלא')
      setState('ready')
    }
    const restored = () => {
      if (alive && d.dead) retry((v) => v + 1)
    }
    const surfaces = [background, terrain, ink]
    for (const canvas of surfaces) {
      canvas.addEventListener('contextlost', fallback)
      canvas.addEventListener('contextrestored', restored)
    }
    d.onTourChange = setTouring
    d.setSettings(settings)
    const size = () => d.resize(el.clientWidth, el.clientHeight)
    const stopObserving = observeSize(el, size)
    let density = window.matchMedia?.('(resolution: ' + (window.devicePixelRatio || 1) + 'dppx)')
    const densityChanged = () => {
      density?.removeEventListener?.('change', densityChanged)
      density = window.matchMedia?.('(resolution: ' + (window.devicePixelRatio || 1) + 'dppx)')
      density?.addEventListener?.('change', densityChanged)
      size()
    }
    density?.addEventListener?.('change', densityChanged)
    size()
    void d.start().catch(fallback)
    void document.fonts?.ready.then(() => {
      if (alive) d.redraw()
    })
    const pos = (ev: PointerEvent | WheelEvent): XY => {
      const r = el.getBoundingClientRect()
      return [ev.clientX - r.left, ev.clientY - r.top]
    }
    const touches = new Map<number, XY>()
    let moved = false,
      origin: XY = [0, 0],
      distance = 0
    function gap() {
      const [a, b] = [...touches.values()]
      return Math.hypot(a[0] - b[0], a[1] - b[1])
    }
    function hoverAt(ev: PointerEvent) {
      const hit = d.point(...pos(ev))
      d.hover(hit)
      ink.style.cursor = hit.index >= 0 ? 'pointer' : 'grab'
      latest.current.point(hit.index)
    }
    function down(ev: PointerEvent) {
      if (ev.button !== 0) return
      ink.setPointerCapture?.(ev.pointerId)
      origin = pos(ev)
      touches.set(ev.pointerId, origin)
      moved = touches.size > 1
      if (moved) distance = gap()
    }
    function move(ev: PointerEvent) {
      const last = touches.get(ev.pointerId)
      if (!last) {
        if (!touches.size) hoverAt(ev)
        return
      }
      const xy = pos(ev)
      if (!moved && Math.hypot(xy[0] - origin[0], xy[1] - origin[1]) < 4) return
      touches.set(ev.pointerId, xy)
      moved = true
      ink.style.cursor = 'grabbing'
      d.hover(none)
      latest.current.point(-1)
      if (touches.size >= 2) {
        const next = gap()
        if (distance > 1) {
          const [a, b] = [...touches.values()]
          d.zoom(next / distance, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])
        }
        distance = next
      } else d.move(xy[0] - last[0], xy[1] - last[1], ev.shiftKey || latest.current.orbit)
    }
    function release(ev: PointerEvent) {
      if (!touches.delete(ev.pointerId)) return
      if (ev.type === 'pointerup' && !moved && touches.size === 0) {
        const hit = d.point(...pos(ev))
        if (hit.index >= 0) latest.current.select(hit)
      }
      if (!touches.size) {
        ink.style.cursor = 'grab'
        d.hover(none)
        latest.current.point(-1)
      }
    }
    const leave = () => {
      if (!touches.size) {
        d.hover(none)
        latest.current.point(-1)
      }
    }
    const wheel = (ev: WheelEvent) => {
      ev.preventDefault()
      d.zoom(Math.exp(Math.max(-0.4, Math.min(0.4, -ev.deltaY * 0.0016))), pos(ev))
    }
    ink.addEventListener('pointerdown', down)
    ink.addEventListener('pointermove', move)
    ink.addEventListener('pointerup', release)
    ink.addEventListener('pointercancel', release)
    ink.addEventListener('lostpointercapture', release)
    ink.addEventListener('pointerleave', leave)
    ink.addEventListener('wheel', wheel, { passive: false })
    return () => {
      alive = false
      stopObserving()
      for (const canvas of surfaces) {
        canvas.removeEventListener('contextlost', fallback)
        canvas.removeEventListener('contextrestored', restored)
      }
      density?.removeEventListener?.('change', densityChanged)
      d.destroy()
      view.current = null
      ink.removeEventListener('pointerdown', down)
      ink.removeEventListener('pointermove', move)
      ink.removeEventListener('pointerup', release)
      ink.removeEventListener('pointercancel', release)
      ink.removeEventListener('lostpointercapture', release)
      ink.removeEventListener('pointerleave', leave)
      ink.removeEventListener('wheel', wheel)
    }
  }, [attempt])
  useEffect(() => {
    view.current?.setFrame(frame)
  }, [frame])
  useEffect(() => {
    view.current?.setSettings(settings)
  }, [settings])
  useEffect(() => {
    const d = view.current
    if (d && d.focus.index !== hover) d.hover({ index: hover })
  }, [hover])
  useEffect(() => {
    setOpen(false)
    setOrbit(false)
  }, [frame.atlas])
  const fit = () => {
    const d = view.current
    if (d && d.loaded) d.animate(d.fitted(), design.flyMs)
  }
  async function image() {
    const d = view.current
    if (!d || saving) return
    setSaving(true)
    setSaveFailed(false)
    try {
      await document.fonts?.ready
      // Give the busy state a paint before preparing the print canvas.
      await new Promise<void>((resolve) => nextPaint(() => nextPaint(() => resolve())))
      if (view.current !== d) return
      const encode = async (compact: boolean) => {
        const canvas = d.image(compact)
        try {
          const blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, 'image/png'),
          )
          if (!blob) throw Error('Image export failed')
          return blob
        } finally {
          canvas.width = canvas.height = 1
        }
      }
      const small = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
      const blob =
        small && small <= 2 ? await encode(true) : await encode(false).catch(() => encode(true))
      if (view.current === d) download(blob, 'Halapid-map.png')
    } catch {
      if (view.current === d) setSaveFailed(true)
    } finally {
      if (view.current === d) setSaving(false)
    }
  }
  const subtitle = frame.atlas.places[frame.selected]?.name
  // The buttons and the credits mount after the first painted frame.
  useLayoutEffect(() => {
    if (state === 'ready') view.current?.redraw()
  }, [state, subtitle])
  return (
    <section
      className="mapStage"
      aria-label="מפת תבליט של רצועת עזה"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setOpen(false)
          if (view.current?.touring) view.current.playTour()
        }
      }}
    >
      <div
        ref={host}
        className="surfaces"
        key={attempt}
        data-ready={state === 'ready'}
        aria-hidden={state !== 'ready'}
        onClick={() => setOpen(false)}
      >
        <canvas />
        <canvas />
        <canvas
          tabIndex={state === 'ready' ? 0 : -1}
          role="img"
          aria-label="מפה תלת־ממדית. חצים להזזה, מקש Shift וחצים לסיבוב, פלוס ומינוס לשינוי המרחק ומקש בית למרכוז"
          onKeyDown={(e) => {
            const d = view.current
            if (!d || e.altKey || e.ctrlKey || e.metaKey) return
            const dx = e.key === 'ArrowLeft' ? 24 : e.key === 'ArrowRight' ? -24 : 0
            const dy = e.key === 'ArrowUp' ? 24 : e.key === 'ArrowDown' ? -24 : 0
            if (dx || dy) {
              e.preventDefault()
              d.move(dx, dy, e.shiftKey || orbit)
            }
            if (e.key === '+' || e.key === '=') d.zoom(1.3, undefined, true)
            if (e.key === '-') d.zoom(0.77, undefined, true)
            if (e.key === 'Home') {
              e.preventDefault()
              fit()
            }
          }}
        />
      </div>
      {state !== 'ready' && (
        <>
          <VectorMap
            frame={frame}
            hover={hover}
            point={point}
            select={select}
            failed={state === 'failed'}
          />
          <div className="loading mapMode glass" role="status">
            {state === 'loading' ? (
              <>
                <Torch state="kindling" waiting="map" />
                טוען תבליט…
              </>
            ) : (
              <>
                <span>מפה וקטורית</span>
                <button className="tool" onClick={() => retry((v) => v + 1)}>
                  <RotateCcw size={15} /> טעינת התבליט מחדש
                </button>
              </>
            )}
          </div>
          {subtitle && (
            <button className="vectorReset glass" onClick={() => select(none)}>
              {subtitle}
              <X size={15} />
            </button>
          )}
        </>
      )}
      {state === 'ready' && (
        <>
          <div className="mapNote" key={subtitle || source}>
            {subtitle ? (
              <button className="focusTitle glass" onClick={() => select(none)}>
                <MapPinned />
                <span>{subtitle}</span>
                <X />
              </button>
            ) : (
              <span className="source glass">
                <i />
                {source}
              </span>
            )}
          </div>
          <div className="mapActions glass">
            <button
              aria-label="התקרבות"
              title="התקרבות"
              onClick={() => view.current?.zoom(1.35, undefined, true)}
            >
              <Plus />
            </button>
            <button
              aria-label="התרחקות"
              title="התרחקות"
              onClick={() => view.current?.zoom(1 / 1.35, undefined, true)}
            >
              <Minus />
            </button>
            <hr />
            <button title="מרכוז המפה" aria-label="מרכוז המפה" onClick={fit}>
              <svg className="compass" viewBox="0 0 36 36" aria-hidden="true">
                <circle
                  cx="18"
                  cy="18"
                  r="15.5"
                  fill="#11232d"
                  stroke="#bbd7df"
                  strokeWidth=".85"
                />
                <circle
                  cx="18"
                  cy="18"
                  r="13.5"
                  fill="none"
                  stroke="#83a0ae"
                  strokeWidth="2"
                  strokeDasharray=".8 3.44"
                />
                <g className="needle">
                  <path d="M18 4 23 20 18 17 13 20Z" fill="#ffae79" />
                  <path d="M18 32 13 20 18 22 23 20Z" fill="#c1eeea" />
                </g>
              </svg>
            </button>
            <button
              title={orbit ? 'מעבר להזזה' : 'סיבוב והטיה בגרירה'}
              disabled={settings.overhead}
              aria-label="סיבוב והטיה בגרירה"
              aria-pressed={orbit}
              onClick={() => setOrbit(!orbit)}
            >
              {orbit ? <Hand /> : <Rotate3d />}
            </button>
            <hr />
            <button
              title="אפשרויות תצוגה"
              aria-label="אפשרויות תצוגה"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              <Layers3 />
            </button>
            <button
              className="mapTour"
              disabled={settings.overhead}
              title={touring ? 'עצירת הסיור' : 'סיור בתלת־ממד'}
              aria-label={touring ? 'עצירת הסיור' : 'סיור בתלת־ממד'}
              aria-pressed={touring}
              onClick={() => {
                setOpen(false)
                setOrbit(false)
                view.current?.playTour()
              }}
            >
              {touring ? <Square fill="currentColor" /> : <Play fill="currentColor" />}
              <span>{touring ? 'עצירה' : 'סיור'}</span>
            </button>
          </div>
          {open && (
            <div className="layerCard glass">
              <h3>תצוגת המפה</h3>
              <div className="projectionMode" role="group" aria-label="זווית התצוגה">
                {[false, true].map((overhead) => (
                  <button
                    key={String(overhead)}
                    aria-pressed={settings.overhead === overhead}
                    onClick={() => {
                      if (settings.overhead === overhead) return
                      setOrbit(false)
                      setSettings({ ...settings, overhead })
                    }}
                  >
                    {overhead ? 'מבט מלמעלה' : 'תבליט תלת־ממדי'}
                  </button>
                ))}
              </div>
              <button
                aria-pressed={settings.labels}
                onClick={() => setSettings({ ...settings, labels: !settings.labels })}
              >
                שמות על המפה{settings.labels && <Check />}
              </button>
              <>
                <button
                  aria-pressed={settings.outlines}
                  onClick={() => setSettings({ ...settings, outlines: !settings.outlines })}
                >
                  קווי גבול{settings.outlines && <Check />}
                </button>
                <label>
                  עוצמת הצבע
                  <input
                    aria-label="עוצמת הצבע"
                    type="range"
                    min="0"
                    max="0.65"
                    step=".01"
                    value={settings.opacity}
                    onChange={(e) => setSettings({ ...settings, opacity: +e.target.value })}
                  />
                </label>
                {!settings.overhead && (
                  <label className="heightControl">
                    <span>
                      הדגשת התבליט <bdi dir="ltr">{settings.heightScale.toFixed(1)}×</bdi>
                    </span>
                    <input
                      type="range"
                      aria-label="הדגשת התבליט"
                      min="0.3"
                      max="1.8"
                      step="0.1"
                      value={settings.heightScale}
                      onChange={(e) =>
                        setSettings({ ...settings, heightScale: Number(e.target.value) })
                      }
                    />
                  </label>
                )}
              </>
              <MotionOptions />
              <button className="saveMap" onClick={image} disabled={saving} aria-busy={saving}>
                {saving ? 'מכין את התמונה…' : 'שמירה ברזולוציה גבוהה'}
                <ImageDown />
              </button>
              {saveFailed && <p role="alert">השמירה נכשלה. נסו שוב.</p>}
              <button
                onClick={() => {
                  setSettings(defaultSettings)
                  setOrbit(false)
                  if (!settings.overhead) fit()
                }}
              >
                איפוס תצוגה
                <RotateCcw />
              </button>
            </div>
          )}
          <div className="credit" dir="ltr">
            EOX · Copernicus 2016–17 · Mapzen · OCHA
          </div>
        </>
      )}
    </section>
  )
}
