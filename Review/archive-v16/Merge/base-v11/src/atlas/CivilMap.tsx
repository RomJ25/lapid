import { useState, useMemo } from 'react'
import atlas from '../config/civil.geojson?atlas'
import { mapSource } from '../config/map'
import { AtlasPanel } from './AtlasPanel'
import { MapView } from '../scene/MapView'
// This module owns only civil geography. The service's status never colors a region.
export function CivilMap() {
  const [selected, set] = useState(-1)
  const [hover, highlight] = useState(-1)
  const frame = useMemo(() => ({ atlas, selected }), [selected])
  const select = (i: number) => {
    set((prev) => (i === prev ? -1 : i))
    highlight(-1)
  }
  return (
    <>
      <MapView
        frame={frame}
        hover={hover}
        source={mapSource}
        point={highlight}
        select={(t) => select(t.index)}
      />
      <AtlasPanel
        atlas={atlas}
        selected={selected}
        hover={hover}
        select={select}
        highlight={highlight}
      />
    </>
  )
}
