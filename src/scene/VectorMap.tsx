import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Play, Square } from 'lucide-react'
import { atlasPalette, extent, type XY } from '../atlas/boundaries'
import { topology } from './topology.js'
import type { Frame, Target } from './overlay'
import { placeName, type Box, type Slot } from './callouts'
import { reducedMotion, listenMotion } from '../ui/preference'
import { observeSize, nextPaint } from '../ui/playback'
import { flightClock } from './pacing.js'
import { ease } from './flight'

const ring = (points: XY[]) =>
  'M' + points.map((p) => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('L') + 'Z'
const outline = ring(topology.perimeter as XY[])
type Matrix = [number, number, number, number, number, number]
const project = ([x, y]: XY, [a, b, c, d, e, f]: Matrix): XY => [
  a * x + c * y + e,
  b * x + d * y + f,
]
const mix = (a: Matrix, b: Matrix, p: number) => a.map((x, i) => x + (b[i] - x) * p) as Matrix

// A true vector view of the same civil atlas. It is independent of bitmaps,
// Path2D, GPU features and canvas allocations, including the first paint.
export function VectorMap({
  frame,
  hover,
  select,
  point,
  failed,
}: {
  frame: Frame
  hover: number
  select: (v: Target) => void
  point: (n: number) => void
  failed: boolean
}) {
  const uid = 'lite' + useId().replace(/\W/g, '')
  const root = useRef<HTMLDivElement>(null),
    plate = useRef<SVGGElement>(null)
  const names = useRef<SVGGElement>(null)
  const [tour, setTour] = useState(false)
  const [[w, h], size] = useState([880, 570])
  const { atlas, selected } = frame
  const current = useRef<Matrix | null>(null)
  const paths = useMemo(
    () => atlas.places.map((place) => place.polygons.map((p) => p.map(ring).join('')).join('')),
    [atlas],
  )
  useLayoutEffect(() => {
    const node = root.current!
    const sync = () => {
      if (node.clientWidth < 2 || node.clientHeight < 2) return
      size((prev) =>
        prev[0] === node.clientWidth && prev[1] === node.clientHeight
          ? prev
          : [node.clientWidth, node.clientHeight],
      )
    }
    sync()
    return observeSize(node, sync)
  }, [])
  const compact = w < 590
  const depth = Math.max(5, Math.min(22, h * 0.024))
  const camera = useMemo(() => {
    const focus = atlas.places[selected]
    const edge = focus ? focus.polygons.flatMap((p) => p[0]) : (topology.perimeter as XY[])
    const angle = compact ? -0.16 : Math.min(0.44, Math.max(-0.15, 0.13 + (w / h - 1.35) * 0.44))
    const co = Math.cos(angle),
      si = Math.sin(angle),
      tilt = compact ? 0.88 : 0.69
    const rotation: Matrix = [co, si * tilt, -si, co * tilt, 0, 0]
    const [l, t, r, b] = extent(edge.map((pt) => project(pt, rotation)))
    const s = Math.min(
      ((focus ? 0.69 : 0.82) * w) / Math.max(1, r - l),
      ((focus ? 0.61 : 0.72) * h) / Math.max(1, b - t),
    )
    return [
      s * co,
      s * si * tilt,
      -s * si,
      s * co * tilt,
      w * 0.5 - ((l + r) * s) / 2,
      h * 0.46 - ((t + b) * s) / 2,
    ] as Matrix
  }, [atlas, selected, w, h, compact])
  const callouts = useMemo(() => {
    const font = compact ? 14 : Math.min(21, Math.max(16, w * 0.019))
    const slots: Slot[] = []
    const controls: Box[] = [{ x: 0, y: 0, w: failed ? 262 : 158, h: 62 }]
    if (failed) controls.push({ x: 0, y: h - 62, w: 116, h: 62 })
    const items = atlas.places
      .map((p, i) => ({ name: p.name, anchor: project(p.anchor, camera), index: i, size: p.size }))
      .filter((p) => selected < 0 || p.index === selected)
      .sort((a, b) => b.size - a.size)
      .slice(0, 9)
      .sort((a, b) => a.anchor[1] - b.anchor[1])
    const anchors = items.map((item) => item.anchor)
    return items.map(({ name, anchor, index }, rank) => {
      const [x, y] = anchor
      const width = Math.min(w * 0.41, name.length * font * 0.65 + 15)
      const box = placeName(
        w,
        h,
        anchor,
        anchors,
        rank,
        width,
        font * 1.6,
        slots,
        () => -1,
        controls,
      )
      if (!box) return null
      slots.push({ ...box, index })
      const tx = box.x + box.w / 2,
        ty = box.y + box.h / 2
      const tip = tx > x ? box.x : box.x + box.w
      const ink = atlasPalette[index % atlasPalette.length]
      return (
        <g
          key={index}
          onClick={() => select({ index })}
          onPointerEnter={() => point(index)}
          onPointerLeave={() => point(-1)}
        >
          <path
            d={`M${x} ${y} L${tip + (tx > x ? -14 : 14)} ${ty} H${tip}`}
            stroke="#ecfbff"
            strokeOpacity=".82"
            strokeWidth="1.1"
            fill="none"
          />
          <rect
            x={box.x}
            y={box.y}
            width={box.w}
            height={box.h}
            rx={font * 0.36}
            fill="#061a28"
            fillOpacity=".90"
            stroke="#97d4df"
            strokeOpacity=".2"
          />
          <circle cx={x} cy={y} r={5.6} stroke="#fff" strokeWidth="1.35" fill="#092734" />
          <circle cx={x} cy={y} r={3} fill={ink} />
          <circle cx={tip} cy={ty} r={2.7} fill={ink} />
          <text
            x={tx}
            y={ty + font * 0.34}
            textAnchor="middle"
            fill="#f4fafb"
            fontWeight="700"
            fontSize={font}
            direction="rtl"
          >
            {name}
          </text>
        </g>
      )
    })
  }, [camera, w, h, atlas, selected, compact, point, select, failed])
  useLayoutEffect(() => {
    setTour(false)
  }, [selected])
  useLayoutEffect(() => {
    const start = current.current || camera
    let cancel = () => {}
    const draw = (mat: Matrix, alpha: number) => {
      current.current = mat
      plate.current?.setAttribute('transform', 'matrix(' + mat.join(' ') + ')')
      names.current?.setAttribute('opacity', String(alpha))
      if (names.current) names.current.style.pointerEvents = alpha > 0.8 ? 'auto' : 'none'
    }
    const finish = () => {
      cancel()
      draw(camera, 1)
      if (tour) setTour(false)
    }
    if (reducedMotion() || (!tour && start === camera)) {
      finish()
      return
    }
    const clock = flightClock(tour ? 5450 : 510)
    const tick = (now: number) => {
      const p = clock(now)
      if (p >= 1 || reducedMotion()) {
        finish()
        return
      }
      const t = ease(p)
      if (tour) {
        const angle = 0.15 * Math.sin(t * Math.PI * 2)
        const z = 1 + 0.125 * Math.sin(t * Math.PI)
        const a = z * Math.cos(angle),
          b = z * Math.sin(angle),
          cx = w * 0.5,
          cy = h * 0.46
        const [i, j, k, l, x, y] = mix(start, camera, Math.min(1, p * 5))
        draw(
          [
            i * a - j * b,
            i * b + j * a,
            k * a - l * b,
            k * b + l * a,
            cx + (x - cx) * a - (y - cy) * b,
            cy + (x - cx) * b + (y - cy) * a,
          ],
          1 - Math.min(1, Math.min(p, 1 - p) * 11),
        )
      } else draw(mix(start, camera, t), Math.max(0, 2 * t - 1))
      cancel = nextPaint(tick)
    }
    if (!tour) draw(start, 0)
    cancel = nextPaint(tick)
    const off = listenMotion(() => {
      if (reducedMotion()) finish()
    })
    return () => {
      cancel()
      off()
    }
  }, [camera, tour, w, h])
  return (
    <div ref={root} className="vectorMap">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        xmlnsXlink="http://www.w3.org/1999/xlink"
        role="group"
        aria-label="מפת המחוזות בתצוגה וקטורית"
      >
        <defs>
          <path id={uid + 'edge'} d={outline} />
          <linearGradient id={uid + 'wall'} x1="0" x2="1" y1="0" y2="1">
            <stop stopColor="#5593a5" />
            <stop offset=".52" stopColor="#133648" />
            <stop offset="1" stopColor="#507283" />
          </linearGradient>
          <pattern
            id={uid + 'tide'}
            patternUnits="userSpaceOnUse"
            width="55"
            height="17"
            patternTransform="rotate(-28)"
          >
            <path d="M0 0 H55" stroke="#ade5ed" opacity=".13" />
          </pattern>
          {atlasPalette.map((ink, i) => (
            <linearGradient key={i} id={uid + 'ink' + i} x1=".13" x2=".8" y1="0" y2="1">
              <stop stopColor={ink} stopOpacity=".88" />
              <stop offset=".56" stopColor={ink} stopOpacity=".63" />
              <stop offset="1" stopColor={ink} stopOpacity=".4" />
            </linearGradient>
          ))}
        </defs>
        <rect width={w} height={h} fill={`url(#${uid}tide)`} />
        <g ref={plate}>
          {Array.from({ length: 9 }, (_, i) => (
            <use
              key={i}
              href={'#' + uid + 'edge'}
              xlinkHref={'#' + uid + 'edge'}
              transform={`translate(0 ${(depth * (9 - i)) / 9 / Math.hypot(camera[2], camera[3])})`}
              fill={`url(#${uid}wall)`}
              stroke={i === 0 ? '#76ccd7' : 'none'}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <use href={'#' + uid + 'edge'} xlinkHref={'#' + uid + 'edge'} fill="#172e38" />
          {paths.map((d, i) => (
            <path
              key={i}
              d={d}
              fillRule="evenodd"
              data-vector-area={i}
              role="button"
              tabIndex={failed ? 0 : -1}
              aria-label={atlas.places[i].name}
              aria-pressed={selected === i}
              fill={`url(#${uid}ink${i % atlasPalette.length})`}
              stroke={hover === i || selected === i ? '#ffe0a2' : '#ecf8f8'}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              strokeWidth={hover === i || selected === i ? 2.4 : 1}
              opacity={selected < 0 || selected === i ? 1 : 0.52}
              onClick={() => select({ index: i })}
              onPointerEnter={() => point(i)}
              onPointerLeave={() => point(-1)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  select({ index: i })
                }
              }}
            />
          ))}
        </g>
        <g ref={names}>{callouts}</g>
      </svg>
      {failed && (
        <button
          className="mapTour vectorTour tool"
          onClick={() => setTour(!tour)}
          aria-pressed={tour}
        >
          {tour ? <Square size={14} /> : <Play size={14} />} {tour ? 'עצירה' : 'סיור'}
        </button>
      )}
    </div>
  )
}
