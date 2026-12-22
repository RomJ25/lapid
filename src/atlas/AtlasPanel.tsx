import { useEffect, useMemo, useRef, useState } from 'react'
import { Search, X, Focus, Check, MapPinned } from 'lucide-react'
import { type Atlas } from './boundaries'
import { PlaceShape } from './PlaceShape'
import { mapTitle, atlasPalette } from '../config/map'
import { nameKey, navigateRows } from '../ui/sidebar'
type Props = {
  folded: boolean
  atlas: Atlas
  selected: number
  hover: number
  select: (i: number) => void
  highlight: (i: number) => void
}
export function AtlasPanel({ folded, atlas, selected, hover, select, highlight }: Props) {
  const [search, find] = useState('')
  const list = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const query = nameKey(search)
  const places = useMemo(
    () =>
      atlas.places.map((place, i) => ({
        place,
        i,
        names: [nameKey(place.name), nameKey(place.sourceName ?? '')],
      })),
    [atlas],
  )
  const visible = useMemo(
    () =>
      query ? places.filter(({ names }) => names.some((name) => name.includes(query))) : places,
    [places, query],
  )
  function reset() {
    find('')
    highlight(-1)
    input.current?.focus()
  }
  const count = visible.length
  const total = atlas.places.length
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
    <aside
      className="side atlasPanel"
      id="workspace-sidebar"
      inert={folded}
      aria-labelledby="atlas-title"
    >
      <div className="sideTop">
        <h2 id="atlas-title">{mapTitle}</h2>
      </div>
      <div className="search">
        <Search />
        <input
          ref={input}
          type="search"
          aria-label="חיפוש לפי שם"
          aria-controls="district-list"
          placeholder="חיפוש מחוז"
          value={search}
          onChange={(e) => {
            highlight(-1)
            find(e.target.value)
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Escape' && search) {
              e.preventDefault()
              reset()
            }
            if (e.key === 'ArrowDown' && count) {
              e.preventDefault()
              list.current?.querySelector<HTMLButtonElement>('.nameButton')?.focus()
            }
            if (e.key === 'Enter' && count === 1) {
              e.preventDefault()
              if (visible[0].i !== selected) select(visible[0].i)
            }
          }}
        />
        {search && (
          <button className="clearSearch" aria-label="ניקוי החיפוש" onClick={reset}>
            <X />
          </button>
        )}
        <span className="resultCount" role="status" aria-atomic="true">
          <span className="sideSr">
            {count} מתוך {total} מחוזות
          </span>
          <bdi aria-hidden="true" dir="ltr">
            {query ? count + ' / ' + total : total}
          </bdi>
        </span>
      </div>
      <div
        className="scroll places"
        id="district-list"
        ref={list}
        onKeyDown={navigateRows}
        onPointerLeave={() => highlight(-1)}
      >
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
              data-list-row=""
              aria-pressed={selected === i}
              onFocus={() => highlight(i)}
              onBlur={() => highlight(-1)}
              onClick={() => select(i)}
            >
              <PlaceShape place={p} ink={atlasPalette[i % atlasPalette.length]} />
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
            לא נמצאו מחוזות מתאימים<button onClick={reset}>ניקוי החיפוש</button>
          </div>
        )}
      </div>
      {selected >= 0 ? (
        <button
          className="panelFoot"
          onClick={() => {
            find('')
            select(-1)
          }}
        >
          <X />
          חזרה למפה המלאה
          <bdi>{atlas.places[selected]?.name}</bdi>
        </button>
      ) : (
        <div className="mapHint">
          <MapPinned />
          בחרו מחוז כדי להתקרב אליו
        </div>
      )}
    </aside>
  )
}
