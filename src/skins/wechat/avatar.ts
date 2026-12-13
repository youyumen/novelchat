/**
 * 默认头像（设计文档第 5 节）：程序画的风景小图，按人物的 colorIndex 挑，同一个人每次都一样。
 * 旁白"小助手"和你各有一张固定的；"某人"用微信没设头像时的灰色小人。
 * 每张图是一个独立的 SVG，用 data: URL 放进 <img>（渐变的 id 不会互相打架）。
 */

const svg = (body: string): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${body}</svg>`

const sky = (top: string, bottom: string): string =>
  `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs><rect width="100" height="100" fill="url(#s)"/>`

const FLOWERS: [number, number][] = [
  [10, 70], [26, 66], [42, 72], [58, 67], [74, 71], [90, 66],
  [16, 82], [34, 86], [52, 81], [70, 87], [86, 82], [6, 94], [24, 96], [44, 93], [64, 97], [82, 94],
]
const flowers = (c: string[]): string =>
  FLOWERS.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${2.6 + (i % 3) * 0.6}" fill="${c[3 + (i % 3)]}"/>`).join('')

const WINDOWS: [number, number][] = [[3, 68], [3, 78], [14, 54], [14, 66], [24, 70], [33, 44], [37, 56], [33, 68], [48, 62], [57, 40], [61, 52], [57, 64], [77, 58], [81, 70], [90, 56], [92, 76]]
const windows = (color: string): string => WINDOWS.map(([x, y]) => `<rect x="${x}" y="${y}" width="3" height="4" fill="${color}"/>`).join('')

/** 一种风景：基本配色和画法（坐标 0–100） */
interface Scene {
  colors: string[]
  draw: (c: string[]) => string
}

const SCENES: Scene[] = [
  // 日落山
  {
    colors: ['#f6b26b', '#f9d9a6', '#fff3d6', '#7a5c78', '#4e3b5c'],
    draw: (c) => sky(c[0]!, c[1]!) + `<circle cx="68" cy="40" r="13" fill="${c[2]}"/><path d="M0 78L27 50l20 18 18-14 35 28v18H0z" fill="${c[3]}"/><path d="M0 86l32-14 27 9 41-11v30H0z" fill="${c[4]}"/>`,
  },
  // 海
  {
    colors: ['#7fb7e0', '#cfe6f5', '#3d7fb3', '#bfe0f4', '#ffffff'],
    draw: (c) => sky(c[0]!, c[1]!) + `<circle cx="27" cy="27" r="9" fill="${c[4]}"/><rect y="61" width="100" height="39" fill="${c[2]}"/><path d="M0 68c14-5 23 5 36 0s23-5 36 0 18 2 28 0M0 82c12-4 22 4 34 0s24-4 36 0 20 3 30 0" stroke="${c[3]}" stroke-width="2.5" fill="none"/>`,
  },
  // 夜空
  {
    colors: ['#1f2b4d', '#3f5384', '#f4f1d0', '#ffffff', '#16203a'],
    draw: (c) => sky(c[0]!, c[1]!) + `<circle cx="70" cy="27" r="11" fill="${c[2]}"/><circle cx="20" cy="18" r="1.8" fill="${c[3]}"/><circle cx="41" cy="34" r="1.4" fill="${c[3]}"/><circle cx="12" cy="45" r="1.2" fill="${c[3]}"/><circle cx="52" cy="14" r="1.2" fill="${c[3]}"/><circle cx="88" cy="52" r="1.4" fill="${c[3]}"/><path d="M0 82l23-20 18 14 23-23 36 30v17H0z" fill="${c[4]}"/>`,
  },
  // 山坡
  {
    colors: ['#bfe3c9', '#eaf6e6', '#6fae63', '#4f9150', '#6b4f3a', '#3f7f45'],
    draw: (c) => sky(c[0]!, c[1]!) + `<ellipse cx="27" cy="91" rx="50" ry="27" fill="${c[2]}"/><ellipse cx="82" cy="100" rx="45" ry="30" fill="${c[3]}"/><rect x="70" y="45" width="4.5" height="21" fill="${c[4]}"/><circle cx="72" cy="41" r="11" fill="${c[5]}"/>`,
  },
  // 湖
  {
    colors: ['#9ccbe8', '#e3f1f8', '#5d7f99', '#4f8fb8', '#2f5d44'],
    draw: (c) => sky(c[0]!, c[1]!) + `<path d="M0 60l22-22 16 14 20-24 42 32H0z" fill="${c[2]}"/><rect y="60" width="100" height="40" fill="${c[3]}"/><path d="M8 60l6-18 6 18zM78 60l7-22 7 22zM88 60l5-14 5 14z" fill="${c[4]}"/><path d="M15 72h30M55 80h28M25 88h22" stroke="#ffffff" stroke-opacity=".45" stroke-width="2"/>`,
  },
  // 雪山
  {
    colors: ['#6fa8dc', '#d4e6f5', '#7b8fa6', '#ffffff', '#4a6b52'],
    draw: (c) => sky(c[0]!, c[1]!) + `<path d="M-5 86L38 30l22 26 12-12 33 42z" fill="${c[2]}"/><path d="M38 30l-12 16 6 3 6-6 7 6 5-4zM72 44l-7 7 4 2 3-3 5 4z" fill="${c[3]}"/><path d="M0 84c20-6 40-6 60-2s30 2 40-1v19H0z" fill="${c[4]}"/>`,
  },
  // 花田
  {
    colors: ['#a8d8f0', '#eef8fc', '#7cb862', '#f28cb1', '#fbd34d', '#ffffff'],
    draw: (c) => sky(c[0]!, c[1]!) + `<path d="M0 58c25-6 55-6 100 0v42H0z" fill="${c[2]}"/>` + flowers(c),
  },
  // 城市夜景
  {
    colors: ['#2c2350', '#7a4f8a', '#191530', '#ffd877'],
    draw: (c) => sky(c[0]!, c[1]!) + `<path d="M0 100V62h12V48h10v14h8V38h14v24h6V54h12V34h12v28h8V50h10v50z" fill="${c[2]}"/>` + windows(c[3]!),
  },
  // 沙漠
  {
    colors: ['#f7c873', '#fde9c2', '#fff4dc', '#e3a857', '#c9853d'],
    draw: (c) => sky(c[0]!, c[1]!) + `<circle cx="30" cy="35" r="12" fill="${c[2]}"/><path d="M0 72c25-14 50-14 75-2s20 4 25 2v28H0z" fill="${c[3]}"/><path d="M0 88c30-10 60-12 100-2v14H0z" fill="${c[4]}"/>`,
  },
  // 森林
  {
    colors: ['#c9e4d6', '#f1f8f3', '#2f6b4f', '#3f8a63', '#5a7d3a'],
    draw: (c) => sky(c[0]!, c[1]!) + `<path d="M5 80l13-38 13 38zM60 80l14-44 14 44z" fill="${c[2]}"/><path d="M25 86l15-46 15 46zM78 88l12-34 12 34z" fill="${c[3]}"/><rect y="84" width="100" height="16" fill="${c[4]}"/>`,
  },
  // 海滩
  {
    colors: ['#8fd3f4', '#e8f7fd', '#2f9bd1', '#f3dca5', '#ffffff'],
    draw: (c) => sky(c[0]!, c[1]!) + `<ellipse cx="30" cy="25" rx="14" ry="5" fill="${c[4]}"/><ellipse cx="70" cy="34" rx="10" ry="3.5" fill="${c[4]}"/><rect y="56" width="100" height="22" fill="${c[2]}"/><path d="M0 74c30 6 60-6 100 2v24H0z" fill="${c[3]}"/>`,
  },
  // 樱花
  {
    colors: ['#dcebf7', '#f8fbfe', '#7a5a48', '#f5b5c8', '#f8cdd9'],
    draw: (c) => sky(c[0]!, c[1]!) + `<path d="M-2 70c20-4 32-16 46-28M20 62c6-10 6-18 4-26M34 50c10 0 18 4 24 12" stroke="${c[2]}" stroke-width="3.5" fill="none" stroke-linecap="round"/><circle cx="44" cy="40" r="11" fill="${c[3]}"/><circle cx="24" cy="33" r="9" fill="${c[4]}"/><circle cx="60" cy="60" r="10" fill="${c[3]}"/><circle cx="8" cy="66" r="8" fill="${c[4]}"/><circle cx="58" cy="30" r="7" fill="${c[4]}"/>`,
  },
]

/** 风景的种数 */
export const SCENE_COUNT = SCENES.length

/** 把颜色的色相转 deg 度（白色、灰色不变） */
function shiftHue(hex: string, deg: number): string {
  if (deg === 0) return hex
  const n = parseInt(hex.slice(1), 16)
  const r = ((n >> 16) & 255) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  if (d === 0) return hex
  const s = d / (1 - Math.abs(2 * l - 1))
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  h = (((h * 60 + deg) % 360) + 360) % 360
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  const [r1, g1, b1] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  const to = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0')
  return `#${to(r1)}${to(g1)}${to(b1)}`
}

/**
 * 第 colorIndex 个人物的风景头像（SVG 文字）：先按 colorIndex 挑风景，再按它是第几轮换配色
 * （色相依次转 0、+20、-20、+40、-40……度）。同一个 colorIndex 永远一样。
 */
export function sceneryAvatar(colorIndex: number): string {
  const i = Math.max(0, Math.floor(colorIndex))
  const scene = SCENES[i % SCENES.length]!
  const round = Math.floor(i / SCENES.length)
  const shift = round === 0 ? 0 : (round % 2 === 1 ? 1 : -1) * Math.ceil(round / 2) * 20
  return svg(scene.draw(scene.colors.map((c) => shiftHue(c, shift))))
}

/** 旁白"小助手"：海边的灯塔 */
export const NARRATOR_SVG = svg(
  sky('#89c4e8', '#e6f4fb') +
    '<rect y="66" width="100" height="34" fill="#3a86c0"/><path d="M58 70l4-42h10l4 42z" fill="#ffffff"/><path d="M59.3 56h15.4l.6 7H58.7zM61 40h12l.5 6h-13z" fill="#e2574c"/><path d="M60 28h14l-7-7z" fill="#e2574c"/><path d="M48 72c8-6 30-6 40 0z" fill="#5b5b5b"/>',
)

/** 你：日出时水上的小船 */
export const MY_SVG = svg(
  sky('#f7a98b', '#fde2c4') +
    '<circle cx="50" cy="58" r="16" fill="#fff1d0"/><rect y="62" width="100" height="38" fill="#5e7fa8"/><path d="M20 72h60M30 82h40M40 92h20" stroke="#fde2c4" stroke-opacity=".5" stroke-width="2"/><path d="M38 66h24l-4 6H42z" fill="#3b3b4f"/><path d="M50 66V48l9 14z" fill="#ffffff"/>',
)

/** "某人"：微信没设头像时的灰色小人 */
export const SOMEONE_SVG = svg(
  '<rect width="100" height="100" fill="#d8d8d8"/><circle cx="50" cy="39" r="18" fill="#ffffff"/><path d="M16 100c3-20 17-32 34-32s31 12 34 32z" fill="#ffffff"/>',
)

/** SVG 文字 → 可以放进 <img src> 的地址 */
export const avatarUrl = (svgText: string): string => `data:image/svg+xml,${encodeURIComponent(svgText)}`

export const MY_AVATAR = avatarUrl(MY_SVG)
export const NARRATOR_AVATAR = avatarUrl(NARRATOR_SVG)
export const SOMEONE_AVATAR = avatarUrl(SOMEONE_SVG)

const cache = new Map<number, string>()

/** 人物头像的地址：旁白用灯塔，其他按 colorIndex 挑风景 */
export function characterAvatar(c: { isNarrator: boolean; colorIndex: number }): string {
  if (c.isNarrator) return NARRATOR_AVATAR
  let url = cache.get(c.colorIndex)
  if (url === undefined) {
    url = avatarUrl(sceneryAvatar(c.colorIndex))
    cache.set(c.colorIndex, url)
  }
  return url
}

/** 群头像九宫格的列数：1 到 4 个两列，5 到 9 个三列（照微信） */
export const groupColumns = (count: number): number => (count <= 4 ? 2 : 3)

/** 群头像每一行几个：最上面一行放余数（居中），下面都是满的。比如 3 个是 [1, 2]，7 个是 [1, 3, 3] */
export function groupRows(count: number): number[] {
  const n = Math.min(Math.max(count, 0), 9)
  if (n === 0) return []
  const cols = groupColumns(n)
  const first = n % cols || cols
  const rows = [first]
  for (let left = n - first; left > 0; left -= cols) rows.push(cols)
  return rows
}

/**
 * 群头像里的头像地址：你、然后是成员（旁白和读到过的人物，按出场顺序），最多 9 个。
 * me、srcOf：换过头像时传换过的（useAvatarSrc），不传就是程序画的
 */
export function groupAvatarSrcs<T extends { isNarrator: boolean; colorIndex: number }>(
  members: T[],
  me: string = MY_AVATAR,
  srcOf: (c: T) => string = characterAvatar,
): string[] {
  return [me, ...members.slice(0, 8).map(srcOf)]
}
