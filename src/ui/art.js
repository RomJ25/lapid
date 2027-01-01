// The launcher and compact filters use the same illustrated artwork.
// Unique local paint IDs allow multiple palettes in the same document.
const appColors = [
  ['#91d9ff', '#2e91ee', '#123795'],
  ['#f1c4ff', '#9761eb', '#45208d'],
  ['#c2f5ba', '#1ab685', '#005945'],
  ['#bcfaff', '#2bcada', '#1063aa'],
  ['#ffd8a9', '#ff8b56', '#c34150'],
  ['#ffb5ca', '#eb6097', '#96237b'],
  ['#ffe9a3', '#f1b640', '#c8751e'],
  ['#aac7ff', '#6675ec', '#352a9f'],
]
const categoryPalette = (i) =>
  i < 0 ? ['#f6ffff', '#d6eeed', '#9bbcd2'] : appColors[i % appColors.length]
const categoryTint = (i) => categoryPalette(i)[0]
// The torch of public/assets/mark.svg, drawn inline so that its flame, coal and
// base can move on their own. Nothing is fetched, so it also works offline.
function torchParts(prefix) {
  const ink = (k) => 'url(#' + prefix + k + ')'
  const stops = (list) =>
    list.map(([at, c]) => `<stop offset="${at}" stop-color="${c}"/>`).join('')
  const defs =
    `<linearGradient id="${prefix}flame" x1=".54" y1="0" x2=".34" y2="1">${stops([
      [0, '#fff6c6'],
      [0.29, '#ffc66b'],
      [0.64, '#ff8338'],
      [1, '#dd3c1c'],
    ])}</linearGradient>` +
    `<linearGradient id="${prefix}tongue" x1="0" y1=".2" x2=".8" y2="1">${stops([
      [0, '#ff5840'],
      [0.61, '#ffc74d'],
      [1, '#fff7ba'],
    ])}</linearGradient>` +
    `<linearGradient id="${prefix}metal">${stops([
      [0, '#508e9d'],
      [0.38, '#f2fff5'],
      [0.65, '#cdf2e9'],
      [1, '#58919b'],
    ])}</linearGradient>` +
    `<linearGradient id="${prefix}coal">${stops([
      [0, '#7d2a1c'],
      [0.35, '#ff8a45'],
      [0.6, '#ffb765'],
      [1, '#8a2f1d'],
    ])}</linearGradient>`
  const flame = `<g class="torchFlame">
    <path fill="${ink('flame')}" d="M29 1c2 10-11 16-10 27-4-3-4-8-3-12C0 27 3 46 19 50c-4-5-4-10-1-15 0 4 3 6 6 7-3-12 10-14 10-27 5 10 12 12 10 23 5-4 6-9 5-13 10 16-2 25-13 25 5-9 1-15-4-20C41 14 35 8 29 1Z"/>
    <path fill="#fff5ca" opacity=".72" d="M30 10c-1 10-14 19-8 29 0-11 12-14 12-24l-4-5Z"/>
    <g class="torchTongue"><path fill="${ink('tongue')}" d="M32 25c2 9-10 12-10 21a8 8 0 0 0 16 0c0-8-7-10-6-21Z"/>
    <path fill="#fff9e0" d="M30 39c-1 5-5 7-4 10 2 6 11 2 7-4l-3-6Z"/></g></g>`
  const coal = `<path class="torchCoal" fill="${ink('coal')}" d="M17 52.4c2-4 6-3.2 8-5.2 2 1.6 3-1.4 5.4-.4 2 .8 2.4 2.4 5 2.2 2.2 0 4.6 1.2 5.6 3.4Z"/>`
  const base = `<path class="torchBase" fill="${ink('metal')}" d="M11 53c9 2 27 2 36 0l-5 6H16l-5-6Zm7 8h22l-4 5H22l-4-5Zm6 7h10l-5 7-5-7Z"/>`
  return { defs, flame, coal, base }
}
function torchMark(id) {
  const { defs, flame, coal, base } = torchParts(id + '-')
  return `<svg viewBox="0 0 58 76" fill="none" aria-hidden="true"><defs>${defs}</defs>${coal}${flame}${base}</svg>`
}
// A family of solid glass marks for categories. Compact instances omit
// fine engraving and the backing plate so the silhouettes stay legible.
function appTile(i, id, compact = false) {
  const [light, mid, deep] = categoryPalette(i),
    prefix = id + '-' + (i + 1) + '-'
  const ink = (k) => 'url(#' + prefix + k + ')'
  const shell =
    'M60 2C84 2 96 2 106 11C116 20 118 32 118 60S116 100 106 109C96 118 84 118 60 118S24 118 14 109C4 100 2 88 2 60S4 20 14 11C24 2 36 2 60 2Z'
  const blend = (k, colors, axis = 'x1=".1" y1="0" x2=".85" y2="1"') =>
    `<linearGradient id="${prefix + k}" ${axis}>${colors.map((v, j) => `<stop offset="${j / (colors.length - 1)}" stop-color="${v}"/>`).join('')}</linearGradient>`
  const line = (d, c, stroke = 1, op = 1) =>
    `<path d="${d}" fill="none" stroke="${c}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" opacity="${op}"/>`
  const plane = (d, col, opacity = 1) => `<path d="${d}" fill="${col}" opacity="${opacity}"/>`
  let defs =
    blend('surface', ['#334858', '#182932', '#101c25']) +
    blend('rim', ['#708697', '#2f4757', '#1a2731', '#526271']) +
    blend('face', ['#f1fffc', light, mid]) +
    blend('side', [light, mid, deep]) +
    blend('shade', [mid, deep, '#0c1b3b']) +
    blend('gloss', ['#ffffff', light, mid, deep], 'x1="0" y1=".4" x2="1" y2=".6"')
  let content = ''
  if (i < 0) {
    // One torch stands for the whole system.
    const torch = torchParts(prefix)
    defs += torch.defs
    content = `<g transform="translate(25.8 15) scale(1.18)">${torch.flame}${torch.base}</g>`
  } else if (i % 4 === 0) {
    for (let n = 2; n >= 0; n--) {
      const top = 'M21 45Q17 43 21 40L55 22Q60 19 65 22L99 40Q103 43 99 45L65 63Q60 66 55 63Z'
      const wall =
        'M19 42Q19 44 22 45L55 63Q60 66 65 63L98 45Q101 43 101 42V49Q101 51 98 52L65 70Q60 73 55 70L22 52Q19 51 19 49Z'
      content += `<g transform="translate(0 ${n * 15 - 1})">${plane(wall, ink('shade'))}${plane(top, ink(n ? 'side' : 'face'))}
        ${line('M20 44L55 63Q60 66 65 63L100 44', light, 1.4, 0.9)}
        ${n ? '' : line('M21 41L56 22Q60 20 65 22L97 39', '#ffffff', 1.1, 0.8)}
        </g>`
    }
    if (!compact) content += plane('M24 42L58 23 60 62Z', '#fff', 0.14)
  } else if (i % 4 === 1) {
    // Offset loops create a single tilted helical volume.
    content = `<g transform="rotate(31 60 60)">`
    for (let j = 0; j < 3; j++) {
      const cy = 39 + j * 21
      content += `<ellipse cx="60" cy="${cy}" rx="34" ry="20" fill="none" stroke="${ink('shade')}" stroke-width="10"/>
        <path d="M26 ${cy}A34 20 0 0 0 94 ${cy}" fill="none" stroke="${ink('gloss')}" stroke-width="10" stroke-linecap="round"/>
        <path d="M22 ${cy}A38 24 0 0 0 98 ${cy}" fill="none" stroke="#e5d3ff" stroke-width="${compact ? 2 : 1.2}" opacity=".88"/>`
    }
    content += '</g>'
  } else if (i % 4 === 2) {
    for (let j = 2; j >= 0; j--) {
      const x = 21 + j * 27,
        y = 68 - j * 17,
        h = 21 + j * 17
      content += `<g transform="translate(${x} ${y})">
        ${plane('M0 0L12 6V' + (h + 6) + 'L0 ' + h + 'Z', ink('side'))}
        ${plane('M12 6L24 0V' + h + 'L12 ' + (h + 6) + 'Z', ink('shade'))}
        ${plane('M0 0L12 -6 24 0 12 6Z', ink('face'))}
        ${line('M0 0L12 6 24 0M12 6V' + (h + 5), light, 1.1, 0.7)}</g>`
    }
  } else if (i % 4 === 3) {
    // An open fold with a different front and reverse material.
    content =
      plane(
        'M17 73Q21 34 40 30Q53 28 61 52L73 77Q83 89 92 45L105 42C96 105 74 113 58 78L45 52Q37 36 31 74Z',
        ink('shade'),
      ) +
      plane('M16 74Q22 37 38 31C50 28 55 35 61 51Q47 29 39 57L31 83Z', ink('face')) +
      plane('M47 42Q53 32 61 51L76 77Q86 102 98 50Q90 99 76 99Q64 98 55 73Z', ink('side')) +
      plane(
        'M70 77L85 35Q87 27 95 30L105 40Q101 40 99 49L86 87Q78 104 70 96Q74 89 70 77Z',
        ink('face'),
      ) +
      line('M17 74Q23 34 40 31M71 76L85 35Q88 27 95 30', '#e5ffff', 1.4, 0.9)
  }
  return `<svg class="appTile" viewBox="0 0 120 120" aria-hidden="true"><defs>${defs}</defs>
    ${compact ? '' : plane(shell, ink('surface')) + line(shell, ink('rim'), 1.4) + line('M15 12Q24 3 47 3H73Q96 3 105 12', '#f3faff', 0.75, 0.33)}
    <g transform="${compact ? 'translate(-16.8 -16.8) scale(1.28)' : 'translate(0 0)'}">${content}</g></svg>`
}

export { appTile, torchMark, categoryTint, categoryPalette }
