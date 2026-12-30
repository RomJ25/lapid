// Generate a self-contained engineering fixture with the real React workspace
// and controlled service inputs. Nothing in this output is deployed.
import { build } from 'vite'
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const dir = 'public/assets/'
const mime = {
  jpg: 'image/jpeg',
  png: 'image/png',
  svg: 'image/svg+xml',
  ttf: 'font/ttf',
  woff2: 'font/woff2',
}
const assets = Object.fromEntries(
  readdirSync(dir).map((name) => [
    name,
    'data:' +
      mime[name.split('.').at(-1)] +
      ';base64,' +
      readFileSync(dir + name).toString('base64'),
  ]),
)
const images = Object.fromEntries(
  Object.entries(assets).filter(([, value]) => value.startsWith('data:image/')),
)
const result = await build({
  plugins: [
    {
      name: 'review-assets',
      enforce: 'pre',
      load(id) {
        if (id.replaceAll('\\', '/').endsWith('/src/scene/style.ts')) {
          return (
            'export {design} from "./style.ts?original";const images=' +
            JSON.stringify(images) +
            ';export const asset=(name)=>images[name]'
          )
        }
      },
    },
  ],
  build: {
    write: false,
    copyPublicDir: false,
    rollupOptions: { input: resolve('tests/review-entry.tsx') },
  },
})
const js = result.output.find((x) => x.type === 'chunk' && x.isEntry).code
const css = result.output
  .find((x) => x.fileName.endsWith('.css'))
  .source.replace(/url\(["']?(?:\.?\/)?assets\/([^)'"]+)["']?\)/g, (_, name) => {
    assert(assets[name], name)
    return 'url("' + assets[name] + '")'
  })
assert(!css.includes('url(/assets/'))
assert(js.includes('data:image/jpeg;base64,'))
const file = `<!doctype html>
<html lang="he" dir="rtl"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; connect-src 'none'">
<title>הלפיד · בדיקת הגרף · נתונים להמחשה</title>
<style>${css}
body {margin:0;background:#0a1825}
 .reviewFlag{padding:0 var(--shell-edge);display:flex;gap:14px;align-items:center;height:40px;color:#b3cbd4;background:#0c202c;border-bottom:1px solid #284150;font-size:14px;position:relative}
.reviewFlag>span:first-child{white-space:nowrap}
.reviewFlag>span:first-child:before{display:inline-block;content:'';width:6px;height:6px;background:#ffc27a;box-shadow:0 0 0 4px #ffc27a12;margin-inline-end:11px;border-radius:50%;vertical-align:middle}
#scene{color:#deedf3;margin-inline-start:auto}
#stageIndex{font:500 12px Inter,sans-serif;color:#81dcd7;font-variant-numeric:tabular-nums;white-space:nowrap}
#stageIndex:empty{display:none}
#progress{height:2px;position:absolute;inset:auto 0 -1px;transform:scaleX(0);transform-origin:right;background:linear-gradient(90deg,#80eee0,#47adbc);transition:transform .5s var(--ease);pointer-events:none}
#replay{border:1px solid #79c8c83d;border-radius:9px;padding:3px 12px;font-size:14px;color:#bef5ec;min-height:29px;background:#468a8c20;gap:8px;margin-inline-start:auto}
#replay:before{content:'';background:currentColor;clip-path:polygon(10% 0,100% 50%,10% 100%);width:10px;height:11px}
#replay:hover,#replay[aria-pressed=true]{background:#1c474e;border-color:#7ad2cf78}
#replay[aria-pressed=true]:before{clip-path:inset(1px round 2px)}
#replay:focus-visible{outline-offset:0}
#root,.shell{height:calc(100vh - 40px);height:calc(100dvh - 40px)} .network.connected{display:none}
@media (max-width:670px){.reviewFlag{gap:7px;font-size:13px;padding:0 14px}#scene,.flagLong{display:none}#replay{font-size:13px;padding-inline:7px}#stageIndex{margin-inline-start:auto}}
@media (max-width:350px){#stageIndex{display:none}}
:root[data-motion-level="still"] #replay,:root[data-motion-level="still"] .flagLong{display:none}:root[data-motion-level="still"] .reviewFlag:after{content:'הפחתת תנועה פעילה';margin-inline-start:auto}
</style></head>
<body><div class="reviewFlag"><span><span class="flagLong">תצוגה מקומית · </span>נתונים להמחשה בלבד</span><span id="scene" role="status"></span><bdi id="stageIndex" dir="ltr" aria-hidden="true"></bdi><i id="progress" aria-hidden="true"></i><button id="replay" type="button" aria-pressed="false">הדגמת המעברים</button></div><div id="root"></div>
<script>${js.replace(/<\/script/gi, '<\\/script')}</script></body></html>`
mkdirSync('artifacts', { recursive: true })
writeFileSync('artifacts/Graph-Review.html', file)
const atlas = file
  .replace('<html lang="he"', '<html data-entry="atlas" lang="he"')
  .replace('הלפיד · בדיקת הגרף · נתונים להמחשה', 'הלפיד · תבליט רצועת עזה')
  .replace('נתונים להמחשה בלבד</span>', 'מדדי המערכת להמחשה</span>')
  .replace(
    '</style></head>',
    'body:has(.mapStage) .reviewFlag{display:none} body:has(.mapStage) :is(#root,.shell){height:100dvh}</style></head>',
  )
assert(atlas.includes('data-entry="atlas"'))
writeFileSync('artifacts/Atlas-Review.html', atlas)
console.log('Standalone Atlas-Review.html and Graph-Review.html written to artifacts/')
