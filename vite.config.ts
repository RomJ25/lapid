import { developmentApi } from './server/dev.mjs'
import { defineConfig, type Plugin } from 'vite'
import { readFileSync } from 'node:fs'
import { readAtlas } from './src/atlas/boundaries.ts'
import { mapSource } from './src/config/map.ts'
import react from '@vitejs/plugin-react'

// Validate and project once. Arbitrary GeoJSON properties, feature IDs and
// provider metadata never become part of the production JavaScript bundle.
function civilAtlas(): Plugin {
  return {
    name: 'civil-atlas',
    enforce: 'pre',
    load(id) {
      if (!id.endsWith('/src/config/civil.geojson?atlas')) return
      const path = id.slice(0, -'?atlas'.length)
      this.addWatchFile(path)
      const layer = readAtlas(JSON.parse(readFileSync(path, 'utf8')), mapSource)
      if (layer.skipped) throw Error('Invalid or invisible administrative geometry')
      // Projected raster coordinates are sent to 1/1000 of a source pixel.
      // This avoids shipping 16-digit interpolation noise with every segment.
      return (
        'export default ' +
        JSON.stringify(layer, (_, v) => (typeof v === 'number' ? Number(v.toFixed(3)) : v))
      )
    },
  }
}
export default defineConfig({
  base: './',
  plugins: [civilAtlas(), react(), developmentApi()],
  build: {
    outDir: '.cache/client',
    emptyOutDir: true,
    target: 'es2022',
    modulePreload: false,
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        format: 'iife',
        inlineDynamicImports: true,
        entryFileNames: 'app.js',
        assetFileNames: 'app[extname]',
      },
    },
  },
})
