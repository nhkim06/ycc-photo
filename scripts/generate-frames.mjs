/** Rebuild the committed transparent print overlays: npm run frames:generate */
import sharp from 'sharp'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const output = path.join(root, 'public', 'frames')
await mkdir(output, { recursive: true })
const mascot = `data:image/png;base64,${(await readFile(path.join(root, 'public', 'mascot.png'))).toString('base64')}`
const slots = [{ x: 64, y: 150 }, { x: 620, y: 150 }, { x: 64, y: 850 }, { x: 620, y: 850 }]
const holes = slots.map(({ x, y }) => `<rect x="${x}" y="${y}" width="516" height="670" fill="black"/>`).join('')
const definitions = `<defs><mask id="cutouts"><rect width="1200" height="1800" fill="white"/>${holes}</mask><pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="#83aee4" stroke-width="1"/></pattern><pattern id="checks" width="40" height="40" patternUnits="userSpaceOnUse"><rect width="40" height="40" fill="#fff"/><path d="M0 0h20v20H0zM20 20h20v20H20z" fill="#30185c"/></pattern></defs>`
const bird = (x, y, width, height = Math.round(width * 1.052)) => `<image href="${mascot}" x="${x}" y="${y}" width="${width}" height="${height}"/>`
// Keep the hat anchored to the mascot's head when the whole sticker moves/scales.
const christmasBird = (x, y, width) => `<g transform="translate(${x} ${y}) scale(${width / 175})">
  ${bird(0, 0, 175)}
  <path d="M48 33Q59 -21 127 -13Q133 -12 135 -7L125 45Q84 29 48 33Z" fill="#d74b49"/>
  <path d="M47 33Q89 26 131 43" fill="none" stroke="#fff5da" stroke-width="14" stroke-linecap="round"/>
  <circle cx="137" cy="-9" r="10" fill="#fff5da"/>
</g>`
const txt = (x, y, size, content, fill, extra = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${extra}>${content}</text>`
const star = (x, y, r, color, rotation = 0) => `<path d="M0 ${-r}L${r * .27} ${-r * .27}L${r} 0L${r * .27} ${r * .27}L0 ${r}L${-r * .27} ${r * .27}L${-r} 0L${-r * .27} ${-r * .27}Z" fill="${color}" transform="translate(${x} ${y}) rotate(${rotation})"/>`
const snow = (x, y, r, color) => `<g transform="translate(${x} ${y})" stroke="${color}" stroke-width="3" stroke-linecap="round">${[0, 60, 120].map(a => `<path d="M${-r} 0H${r}" transform="rotate(${a})"/>`).join('')}</g>`
const photoBorders = (color, thickness = 2) => slots.map(({ x, y }) => `<rect x="${x - thickness / 2}" y="${y - thickness / 2}" width="${516 + thickness}" height="${670 + thickness}" fill="none" stroke="${color}" stroke-width="${thickness}"/>`).join('')

async function save(id, background, art) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="1800" viewBox="0 0 1200 1800" font-family="Arial, sans-serif">${definitions}<g mask="url(#cutouts)"><rect width="1200" height="1800" fill="${background}"/>${art}</g></svg>`
  await sharp(Buffer.from(svg)).png().withMetadata({ density: 300 }).toFile(path.join(output, `${id}.png`))
  // Keep editable vector sources beside the PNGs; the app renders the PNGs only.
  await writeFile(path.join(output, `${id}.svg`), svg)
  process.stdout.write(`Generated ${id}.png\n`)
}

const classic = [
  ['black', '#171b25', '#ffffff'], ['gray', '#a7aab4', '#141f48'],
  ['white', '#ffffff', '#141f48'], ['blue', '#1947cf', '#ffffff'], ['pink', '#f4b9d1', '#582b50'],
]
for (const [name, color, ink] of classic) {
  const art = `
    ${name === 'white' ? '<rect x="1" y="1" width="1198" height="1798" fill="none" stroke="#dde1eb" stroke-width="2"/>' : ''}
    ${txt(64, 91, 27, 'YONSEI COMPUTER CLUB', ink, 'letter-spacing="5" font-weight="700"')}
    ${txt(1136, 91, 26, 'OUR MOMENT', ink, 'text-anchor="end" letter-spacing="2"')}
    <path d="M64 1575H1136" stroke="${ink}" stroke-opacity=".3" stroke-width="2"/>
    ${txt(64, 1674, 99, 'YCC', ink, 'font-weight="900" letter-spacing="-6"')}
    ${txt(290, 1630, 28, 'PHOTO', ink, 'font-weight="700" letter-spacing="8"')}
    ${txt(290, 1672, 28, 'BOOTH', ink, 'font-weight="700" letter-spacing="8"')}
    ${txt(64, 1744, 23, 'A LITTLE MOMENT, A FOREVER MEMORY.', ink, 'letter-spacing="2"')}
    ${bird(925, 1587, 160)}
    ${star(894, 1623, 14, ink)}${star(1120, 1711, 13, ink)}
  `
  await save(`classic-${name}`, color, art)
}

await save('computer', '#d6e7ff', `
  <rect width="1200" height="1800" fill="url(#grid)" opacity=".6"/>
  <path d="M22 22H1178V1778H22Z" fill="none" stroke="#142451" stroke-width="4"/>
  <rect x="22" y="22" width="1156" height="84" fill="#1947cf"/>
  <path d="M49 50h24v24H49zM77 50h24v24H77zM49 78h24v11H49zM77 78h24v11H77z" fill="#fff"/>
  ${txt(123, 78, 34, 'ycc_memories.exe', '#fff', 'font-family="monospace" font-weight="700"')}
  <g fill="#d6e7ff" stroke="#142451" stroke-width="3"><rect x="992" y="40" width="47" height="47"/><rect x="1045" y="40" width="47" height="47"/><rect x="1098" y="40" width="47" height="47"/></g>
  <path d="M1004 73h23M1057 51h23v23h-23zM1109 51l24 24m0-24l-24 24" stroke="#142451" stroke-width="4" fill="none"/>
  ${photoBorders('#142451', 6)}
  ${txt(65, 137, 19, '[ 01 / hello ]', '#142451', 'font-family="monospace" font-weight="700"')}
  ${txt(621, 137, 19, '[ 02 / friends ]', '#142451', 'font-family="monospace" font-weight="700"')}
  ${txt(65, 840, 19, '[ 03 / smile ]', '#142451', 'font-family="monospace" font-weight="700"')}
  ${txt(621, 840, 19, '[ 04 / forever ]', '#142451', 'font-family="monospace" font-weight="700"')}
  <rect x="64" y="1561" width="1072" height="178" fill="#142451"/>
  <path d="M64 1561H1136V1739" fill="none" stroke="#fff" stroke-width="4"/>
  ${txt(94, 1620, 26, '&gt; memory.save()', '#a9ffb7', 'font-family="monospace"')}
  ${txt(94, 1685, 53, 'hello, memories_', '#ffffff', 'font-family="monospace" font-weight="700"')}
  ${txt(96, 1721, 17, 'YONSEI COMPUTER CLUB  /  ALL MOMENTS SAVED.', '#a4c1ee', 'font-family="monospace" letter-spacing="1"')}
  ${bird(926, 1554, 167)}
  ${txt(65, 1765, 17, 'SYSTEM STATUS: HAPPY', '#142451', 'font-family="monospace" letter-spacing="2"')}
  ${txt(1135, 1765, 17, '100% COMPLETE', '#142451', 'text-anchor="end" font-family="monospace"')}
`)

const christmasStars = [[40, 120, 13], [1150, 132, 10], [25, 460, 13], [1174, 620, 16], [28, 1110, 15], [1176, 1340, 13], [603, 438, 11], [600, 1180, 10], [754, 1603, 19], [841, 1740, 13]]
await save('christmas', '#154d3d', `
  <rect x="19" y="19" width="1162" height="1762" rx="12" fill="none" stroke="#dfbd73" stroke-width="3"/>
  <rect x="30" y="30" width="1140" height="1740" rx="8" fill="none" stroke="#dfbd73" stroke-width="1"/>
  <path d="M36 46Q300 147 600 65Q900 147 1164 46" fill="none" stroke="#d5b26b" stroke-width="3"/>
  ${[90, 240, 395, 560, 720, 880, 1040, 1130].map((x, i) => `<path d="M${x} ${i % 2 ? 85 : 65}v18" stroke="#d5b26b" stroke-width="3"/><ellipse cx="${x}" cy="${i % 2 ? 109 : 89}" rx="9" ry="14" fill="${i % 2 ? '#e65b52' : '#ffe2a5'}"/>`).join('')}
  ${txt(600, 121, 31, 'MERRY &amp; BRIGHT', '#fff5da', 'text-anchor="middle" font-family="Georgia, serif" letter-spacing="6"')}
  ${photoBorders('#e9d4a3', 3)}
  ${christmasStars.map(([x, y, r]) => star(x, y, r, '#e8c578')).join('')}
  ${snow(31, 810, 15, '#fff5da')}${snow(1169, 950, 15, '#fff5da')}${snow(600, 830, 11, '#fff5da')}
  <path d="M72 1571H1128" stroke="#d7b779" stroke-width="2"/>
  ${txt(73, 1637, 49, 'merry little', '#fff5da', 'font-family="Georgia, serif" font-style="italic"')}
  ${txt(69, 1715, 88, 'memories.', '#fff5da', 'font-family="Georgia, serif" font-weight="700" letter-spacing="-3"')}
  ${txt(74, 1753, 20, 'YCC - Photo Booth  •  WITH LOVE', '#e4c783', 'letter-spacing="3"')}
  ${christmasBird(922, 1561, 175)}
  <path d="M843 1657l-20 35h13l-21 32h23v26h13v-26h23l-21-32h13Z" fill="#dfbd73"/>
`)

await save('chaos', '#c7ff48', `
  <path d="M0 0H1200V42H0Z M0 1758H1200V1800H0Z" fill="url(#checks)"/>
  <path d="M18 42v1716m1164-1716v1716" stroke="#30185c" stroke-width="6" stroke-dasharray="18 14"/>
  <g transform="translate(558 94) rotate(-2)"><rect x="-494" y="-35" width="1017" height="66" fill="#fc73ca" stroke="#30185c" stroke-width="3"/>${txt(16, 12, 32, 'NO THOUGHTS. JUST VIBES.', '#30185c', 'font-weight="900" text-anchor="middle" letter-spacing="4"')}</g>
  ${photoBorders('#30185c', 7)}
  ${star(602, 406, 17, '#fc73ca', 18)}${star(29, 1047, 23, '#fc73ca', 14)}${star(1173, 1245, 24, '#a993ff', 12)}
  <path d="M585 815l17-19 16 19-16 19Z" fill="#30185c"/>
  <path d="M585 1218l17-19 16 19-16 19Z" fill="#30185c"/>
  <circle cx="598" cy="616" r="10" fill="#30185c"/>
  <path d="M0 1553L1200 1534V1758H0Z" fill="#30185c"/>
  ${txt(66, 1629, 55, 'WEIRD IS', '#c7ff48', 'font-weight="900" letter-spacing="-1"')}
  ${txt(59, 1723, 107, 'GOOD.', '#c7ff48', 'font-weight="900" font-style="italic" letter-spacing="-5"')}
  <g transform="translate(667 1630) rotate(9)"><ellipse rx="142" ry="58" fill="#fc73ca" stroke="#30185c" stroke-width="4"/>${txt(0, -6, 30, '100%', '#30185c', 'text-anchor="middle" font-weight="900"')}${txt(0, 30, 30, 'CUTE ERROR', '#30185c', 'text-anchor="middle" font-weight="900"')}</g>
  ${bird(943, 1555, 163)}
  ${star(1137, 1600, 26, '#fc73ca', 19)}${star(911, 1725, 22, '#a993ff')}
  ${txt(524, 1730, 20, 'YCC - Photo Booth', '#ffffff', 'font-weight="700" letter-spacing="3"')}
`)
