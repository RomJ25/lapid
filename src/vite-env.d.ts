/// <reference types="vite/client" />
declare module '*.geojson?atlas' {
  const layer: import('./atlas/boundaries').Atlas
  export default layer
}
