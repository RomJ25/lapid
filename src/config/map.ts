// Replace civil.geojson in this directory. Geometry, label placement and list length are derived from it.
export const mapTitle = 'מחוזות הרצועה'
export const mapSource = 'גבולות אזרחיים'
export const atlasPalette = [
  '#ffa76c',
  '#f57875',
  '#6fdbbe',
  '#ffd578',
  '#60cee8',
  '#bcacee',
  '#89d6a1',
]

if (
  !mapTitle.trim() ||
  !mapSource.trim() ||
  atlasPalette.length === 0 ||
  atlasPalette.some((color) => !/^#[a-f\d]{6}$/i.test(color))
)
  throw Error('Set the map titles and at least one RGB hex color in src/config/map.ts.')
