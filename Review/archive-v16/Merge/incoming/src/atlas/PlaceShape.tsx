import { memo, useId, useMemo } from 'react'
import type { Place } from './boundaries'

// The sidebar uses the same geographic outlines as the relief. Project
// into an icon-sized isometric plate and drop subpixel repeats only here.
export const PlaceShape = memo(function PlaceShape({ place, ink }: { place: Place; ink: string }) {
  const id = 'place' + useId().replace(/\W/g, '')
  const shapes = useMemo(() => {
    const [l, t, r, b] = place.bounds
    const scale = 32 / Math.max(1, r - l + 0.16 * (b - t), 0.84 * (b - t) + 0.12 * (r - l))
    const paths: string[] = []
    for (const poly of place.polygons) {
      let path = ''
      for (const ring of poly) {
        let last = ''
        for (const [x, y] of ring) {
          const u = (x - (l + r) / 2) * scale,
            v = (y - (b + t) / 2) * scale
          const p = (19 + u - 0.16 * v).toFixed(1) + ' ' + (17 + 0.12 * u + 0.84 * v).toFixed(1)
          if (p === last) continue
          path += (last ? 'L' : 'M') + p
          last = p
        }
        path += 'Z'
      }
      paths.push(path)
    }
    return paths
  }, [place])
  return (
    <svg className="placeShape" width="42" height="42" viewBox="0 0 38 39" aria-hidden="true">
      <defs>
        <linearGradient id={id + 'glaze'} x1=".23" y1="0" x2=".68" y2="1">
          <stop stopColor={ink} />
          <stop offset=".55" stopColor={ink} stopOpacity=".74" />
          <stop offset="1" stopColor={ink} stopOpacity=".4" />
        </linearGradient>
        <g id={id} fillRule="evenodd">
          {shapes.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
      </defs>
      <use
        href={'#' + id}
        y="3.3"
        fill="#050e1a"
        stroke={ink}
        strokeOpacity=".6"
        strokeWidth=".7"
      />
      <use href={'#' + id} y="1.8" fill={ink} opacity=".39" />
      <use
        href={'#' + id}
        fill={'url(#' + id + 'glaze)'}
        stroke={ink}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <use
        href={'#' + id}
        fill="none"
        stroke="#fff"
        strokeOpacity=".6"
        strokeWidth=".54"
        strokeLinejoin="round"
      />
    </svg>
  )
})
