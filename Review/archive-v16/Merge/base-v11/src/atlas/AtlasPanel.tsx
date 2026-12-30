import { useEffect, useMemo, useRef, useState } from 'react'
import { Search, X, Focus, Check, MapPinned } from 'lucide-react'
import { type Atlas } from './boundaries'
import { mapTitle, atlasPalette } from '../config/map'
const normalize = (s: string) => s.toLocaleLowerCase().replace(/[^\p{L}\d]/gu, '')
type Props = {
  atlas: Atlas
  selected: number
  hover: number
  select: (i: number) => void
  highlight: (i: number) => void
}
export function AtlasPanel({ atlas, selected, hover, select, highlight }: Props) {
  const [search, find] = useState('')
  const list = useRef<HTMLDivElement>(null)
  const visible = useMemo(
    () =>
      atlas.places
        .map((place, i) => ({ place, i }))
        .filter(({ place }) =>
          normalize(place.name + ' ' + place.sourceName).includes(normalize(search)),
        ),
    [atlas, search],
  )
  useEffect(() => {
    if (selected < 0) return
    if (!list.current?.querySelector('[data-place="' + selected + '"]')) find('')
    const id = requestAnimationFrame(() =>
      list.current
        ?.querySelector('[data-place="' + selected + '"]')
        ?.scrollIntoView?.({ block: 'nearest' }),
    )
    return () => cancelAnimationFrame(id)
  }, [selected])
  return (
    <aside className="side atlasPanel">
      <div className="sideTop">
        <h2>
          {mapTitle}
          <bdi>{atlas.places.length}</bdi>
        </h2>
      </div>
      <label className="search">
        <Search />
        <input
          type="search"
          aria-label="חיפוש לפי שם"
          placeholder="חיפוש לפי שם"
          value={search}
          onChange={(e) => find(e.target.value)}
        />
      </label>
      <div className="scroll places" ref={list} onPointerLeave={() => highlight(-1)}>
        {visible.map(({ place: p, i }) => (
          <div
            key={i}
            data-place={i}
            className={
              'nameRow' + (selected === i ? ' active' : '') + (hover === i ? ' hover' : '')
            }
            onPointerEnter={() => highlight(i)}
          >
            <button
              className="nameButton"
              aria-pressed={selected === i}
              onFocus={() => highlight(i)}
              onBlur={() => highlight(-1)}
              onClick={() => select(i)}
            >
              <i className="swatch" style={{ background: atlasPalette[i % atlasPalette.length] }} />
              <span>
                <strong>{p.name}</strong>
                {p.sourceName && <small dir="auto">{p.sourceName}</small>}
              </span>
              {selected === i ? <Check /> : <Focus />}
            </button>
          </div>
        ))}
        {!visible.length && (
          <div className="empty">
            אין תוצאות לחיפוש<button onClick={() => find('')}>ניקוי החיפוש</button>
          </div>
        )}
      </div>
      {selected >= 0 ? (
        <button className="panelFoot" onClick={() => select(-1)}>
          <X />
          חזרה למפה המלאה
        </button>
      ) : (
        <div className="mapHint">
          <MapPinned />
          בחירת אזור תקרב אליו את המפה
        </div>
      )}
    </aside>
  )
}
