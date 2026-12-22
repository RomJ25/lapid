import { useEffect, useState, useMemo } from 'react'
import atlas from '../config/civil.geojson?atlas'
import { mapSource } from '../config/map'
import { AtlasPanel } from './AtlasPanel'
import { MapView } from '../scene/MapView'
// This module owns only civil geography. The service's status never colors a region.
export function CivilMap({ folded = false }: { folded?: boolean }) {
  const [selected, set] = useState(-1)
  const [hover, highlight] = useState(-1)
  useEffect(() => {
    if (folded) highlight(-1)
  }, [folded])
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
        folded={folded}
        atlas={atlas}
        selected={selected}
        hover={hover}
        select={select}
        highlight={highlight}
      />
    </>
  )
}
