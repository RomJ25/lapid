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
// The torch of public/assets/mark.svg, with the same outline and more depth. Every
// tongue, the heart, the coal and the metal is a part of its own, so each can move
// alone. Nothing is fetched, so it also works offline.
function torchParts(prefix) {
  const ink = (k) => 'url(#' + prefix + k + ')'
  const stops = (list) =>
    list
      .map(
        ([at, c, o]) =>
          `<stop offset="${at}" stop-color="${c}"${o === undefined ? '' : ` stop-opacity="${o}"`}/>`,
      )
      .join('')
  // Shared coordinates hide the seams between tongues that stand together.
  const along = (k, x1, y1, x2, y2, list) =>
    `<linearGradient id="${prefix + k}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops(list)}</linearGradient>`
  const around = (k, cx, cy, r, list, shape = '') =>
    `<radialGradient id="${prefix + k}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${r}" ${shape}>${stops(list)}</radialGradient>`
  const defs =
    along('flame', 32, 1, 23, 51, [
      [0, '#fff6c9'],
      [0.24, '#ffd077'],
      [0.52, '#ff9a42'],
      [0.8, '#fb6a2e'],
      [1, '#db3c1d'],
    ]) +
    along('wing', 12, 16, 20, 51, [
      [0, '#ffc069'],
      [0.3, '#ff9340'],
      [0.68, '#f8622c'],
      [1, '#d2351b'],
    ]) +
    around('deep', 30, 47, 27, [
      [0, '#ff7a2e', 0.75],
      [0.5, '#c23c17', 0.42],
      [1, '#7d1f0f', 0.1],
    ]) +
    along('shine', 30, 10, 22, 40, [
      [0, '#fffbe6', 0.95],
      [0.5, '#fff0bd', 0.8],
      [1, '#ffdf96', 0.35],
    ]) +
    along('drop', 24, 28, 37, 54, [
      [0, '#ff7d3c'],
      [0.42, '#ffa83f'],
      [0.74, '#ffd05c'],
      [1, '#fff0a4'],
    ]) +
    around('heart', 30, 46.5, 12, [
      [0, '#fff6cf', 0.8],
      [0.45, '#ffd67c', 0.35],
      [1, '#ff9c45', 0],
    ]) +
    along('metal', 11, 0, 47, 0, [
      [0, '#4b8595'],
      [0.34, '#e4f8f1'],
      [0.5, '#fbfffd'],
      [0.68, '#c9eee6'],
      [1, '#518a96'],
    ]) +
    along('dusk', 0, 53, 0, 75, [
      [0, '#1b5361', 0],
      [1, '#1b5361', 0.3],
    ]) +
    around(
      'warm',
      29,
      52,
      19,
      [
        [0, '#ffb867', 0.95],
        [0.55, '#ff9149', 0.45],
        [1, '#ff7a33', 0],
      ],
      'gradientTransform="matrix(1 0 0 .42 0 30.2)"',
    ) +
    along('coal', 15, 0, 43, 0, [
      [0, '#7d2a1c'],
      [0.35, '#ff8a45'],
      [0.6, '#ffc072'],
      [1, '#8a2f1d'],
    ])
  // The dark gaps belong to the logo. A deep red stands far behind them.
  const flame = `<g class="torchFlame">
    <path class="torchDeep" fill="${ink('deep')}" d="M33 10C31 20 17 24 16 36C15 44 19 49 24 50.5H37C43 48 45 42 42 36C40 29 36 24 33 10Z"/>
    <g class="torchTongue left"><path fill="${ink('wing')}" d="M16 16C0 27 3 46 19 50C15 45 15 40 18 35L22 33L19 28C15 25 15 20 16 16Z"/><path fill="#ffe0ae" opacity=".34" d="M14.9 18.6C6.2 27 5.2 37.4 11.8 45C9.2 36.4 9.8 27.4 14.9 18.6Z"/></g>
    <g class="torchTongue right"><path fill="${ink('wing')}" d="M35.2 17.6C39.5 25.4 45.8 27.5 44 38C49 34 50 29 49 25C59 41 47 50 36 50C41 41 37 35 32 30C33.6 25.5 34.8 21.5 35.2 17.6Z"/><path fill="#ffe0ae" opacity=".34" d="M49.8 28.500C53.6 38 49 45 41 47.600C47.6 43 50.8 36.8 49.8 28.500Z"/></g>
    <g class="torchTongue tall"><path fill="${ink('flame')}" d="M29 1C31 11 18 17 19 28C18.8 30.6 18 32.6 18 35C18 39 21 41 24 42C21 30 34 28 34 15L35.2 17.8C37.9 11.4 33.9 6.2 29 1Z"/><path fill="${ink('shine')}" d="M30 10C29 20 16 29 22 39C22 28 34 25 34 15Z"/></g>
    <circle class="torchHeart" cx="30" cy="46.5" r="12" fill="${ink('heart')}"/>
    <g class="torchTongue low"><path fill="${ink('drop')}" d="M32 25C34 34 22 37 22 46a8 8 0 0 0 16 0C38 38 31 36 32 25Z"/><path fill="#fffbea" d="M30 39C29 44 25 46 26 49C28 55 37 51 33 45Z"/></g></g>`
  const coal = `<g class="torchCoal"><path fill="${ink('coal')}" d="M17 52.400c2-4 6-3.2 8-5.2 2 1.6 3-1.4 5.4-.4 2 .8 2.4 2.4 5 2.2 2.2 0 4.6 1.2 5.6 3.400Z"/><path fill="#ffe2a6" d="M23.5 51.200l2-2 1.8 1.4-1.6 1.200Zm8.3-.7 1.7-1.5 2.2 1.7-2 1Z"/></g>`
  const metal = 'M11 53c9 2 27 2 36 0l-5 6H16l-5-6Zm7 8h22l-4 5H22l-4-5Zm6 7h10l-5 7-5-7Z'
  const base = `<g class="torchBase"><path fill="${ink('metal')}" d="${metal}"/><path fill="${ink('dusk')}" d="${metal}"/>
    <path class="torchWarm" fill="${ink('warm')}" d="${metal}"/>
    <path fill="none" stroke="#fff" stroke-opacity=".6" stroke-width=".6" stroke-linecap="round" d="M13 53.700c9 1.7 23 1.7 32 0"/></g>`
  return { defs, flame, coal, base }
}
// Sparks belong to a torch that waits, smoke to one that has just gone out.
const sparks = [
  [24, 2.1, 0],
  [33, 1.7, 0.5],
  [28, 2.5, 1.1],
  [37, 1.9, 1.5],
  [21, 2.3, 1.9],
]
function torchMark(id, waiting = false) {
  const { defs, flame, coal, base } = torchParts(id + '-')
  const air = waiting
    ? sparks
        .map(
          ([x, time, delay], i) =>
            `<circle class="torchSparkle" cx="${x}" cy="30" r="${i % 2 ? 1.1 : 1.5}" fill="${i % 2 ? '#ffd28a' : '#ff9c4a'}" style="animation-duration:${time}s;animation-delay:${delay}s;--drift:${i % 2 ? 7 : -6}px"/>`,
        )
        .join('')
    : '<path class="torchSmoke" d="M29 47c-5-6 5-10 0-17s4-10-1-18" stroke="#c4d2d8" stroke-width="2.4" stroke-linecap="round"/>'
  return `<svg viewBox="0 0 58 76" fill="none" aria-hidden="true"><defs>${defs}</defs>${coal}${flame}${base}${air}</svg>`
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
