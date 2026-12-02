// The task room: a small staff run by Claude (the robot at the boss desk).
// Staff member k owns desk k. An agent borrows a free staff member, who works at their desk;
// when the job is done they walk over to report to the boss, then roam the room's three corners.
// The room is drawn by a Scene (the office here, the library in library.ts) on the same 8x8 tile grid,
// so desks, the boss, the roaming ring and the report walk sit at the same tiles in every scene.
// Pure: sprites and the clock come in as arguments so a preview script can call it.
import type { Boss, Report, Sprite } from '../types'

type Img = { w: number; h: number; ax: number; ay: number; uri: string }
type Sheet = Record<string, Img>
export type Workers = (string | null)[] // index = staff member = desk, value = agent id
export type Pt = { x: number; y: number }

/** What a scene draws with: tile -> screen, sprite placement, and the depth-sorted item list. */
export type Ctx = {
  P: (i: number, j: number) => Pt
  /** A sprite whose anchor lands on (x, y), at scale k (the scene's furniture scale by default). */
  put: (name: string, x: number, y: number, k?: number) => string
  /** Adds an item drawn in depth order z (screen y). */
  add: (z: number, svg: string) => void
  /** put + add at tile point (i, j). */
  at: (i: number, j: number, name: string, dx?: number, dy?: number) => void
  /** Marks a sprite as used and returns its id, for hand-placed <use> elements. */
  use: (name: string) => string
}

export type Scene = {
  tw: number // tile half-width on screen
  th: number // tile half-height on screen
  k: number // furniture scale
  ck: number // character scale
  oy: number // headroom above the floor for the back walls
  bg: string
  lamp: string // colour of the glow over occupied desks
  under: (c: Ctx) => string // floor, walls, light: below furniture and people
  over: (c: Ctx) => string // above people, below the bubbles
  props: (c: Ctx) => void // fixed furniture
  /** Draws one desk at station (i, j): where its worker sits, the desk, and the spot its screen/book glows. */
  workstation: (c: Ctx, i: number, j: number) => { seat: Pt; desk: Pt; mon: Pt }
}

const N = 8 // room is N x N tiles
const MIN_STAFF = 3
export const REPORT_MS = 11000 // how long a finished staff member spends walking to + standing at the boss desk

export const STATIONS: [number, number][] = [
  [2, 2], [3, 2], [4, 2], [5, 2],
  [2, 5], [3, 5], [4, 5], [5, 5],
]
const BOSS: [number, number] = [7, 2.65] // boss station, same layout as a staff desk
const VISIT: [number, number] = [7.2, 4.5] // where a reporting staff member stands
const AISLE_J = 4.0 // open row between the two desk rows
const CHARS = ['char_male_a', 'char_female_a', 'char_male_b', 'char_female_b', 'char_male_c', 'char_female_c', 'char_male_d', 'char_female_d']

// Roaming loop through open floor: [i, j, dwell seconds]. Neighbours are joined by clear aisles.
// Corners: back right (office coffee / library lectern), front right (lounge / reading table),
// front left (game corner / display case).
const RING: [number, number, number][] = [
  [6.6, 1.3, 5], [6.3, 2.2, 4],
  [6.3, 4.0, 0], [6.3, 5.6, 5], [7.4, 5.9, 4], [6.3, 5.6, 0], [6.3, 4.0, 0],
  [4.0, 4.0, 2], [1.3, 4.0, 0], [1.4, 5.6, 0], [2.0, 6.3, 5], [1.4, 5.6, 0], [1.3, 4.0, 0],
  [4.0, 4.0, 0], [6.3, 4.0, 0],
]
const SPEED = 45 // px per second

const ACTIVE = ['pending', 'running', 'waiting', 'idle']

/** Who sits where after this poll: keeps current jobs, frees finished ones, borrows or hires for new ones. */
export function assign(workers: Workers, agents: readonly Sprite[]): Workers {
  const byId = new Map(agents.map(a => [a.id, a]))
  const next: Workers = workers.map(id => {
    const a = id ? byId.get(id) : undefined
    return a && (ACTIVE.includes(a.status) || a.status === 'failed') ? id : null
  })
  while (next.length < MIN_STAFF) next.push(null)
  for (const a of agents) {
    if (!ACTIVE.includes(a.status) || next.includes(a.id)) continue
    let k = next.indexOf(null)
    if (k < 0 && next.length < STATIONS.length) k = next.push(null) - 1 // hire
    // ponytail: a failed agent holds its desk (red screen) until the desk is needed again
    if (k < 0) k = next.findIndex(id => byId.get(id!)?.status === 'failed')
    if (k >= 0) next[k] = a.id
  }
  return next
}

/** Reports still walking/standing: drops expired ones and ones whose staff member got a new job, adds fresh completions. */
export function reportsAfter(old: Workers, next: Workers, reports: readonly Report[], agents: readonly Sprite[], now: number): Report[] {
  const byId = new Map(agents.map(a => [a.id, a]))
  const kept = reports.filter(r => now - r.at < REPORT_MS && next[r.k] === null)
  old.forEach((id, k) => {
    const a = id ? byId.get(id) : undefined
    if (a?.status === 'completed' && next[k] === null) kept.push({ k, id: a.id, text: a.description, at: now })
  })
  return kept
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
export const f1 = (n: number) => n.toFixed(1)

const base = (p: unknown) => String(p ?? '').split(/[\\/]/).pop() || 'a file'

/** A short bubble line for one of Claude's own tool calls: "Editing billing.js", "Running tests", ... */
export function doingLine(tool: string, input: Record<string, unknown>): string {
  const s = (k: string) => (typeof input[k] === 'string' ? (input[k] as string) : '')
  switch (tool) {
    case 'Read': return `Reading ${base(input.file_path)}`
    case 'Edit': case 'NotebookEdit': return `Editing ${base(input.file_path ?? input.notebook_path)}`
    case 'Write': return `Writing ${base(input.file_path)}`
    case 'Bash': case 'PowerShell': return s('description') || 'Running a command'
    case 'Grep': case 'Glob': return `Searching ${s('pattern')}`
    case 'WebSearch': case 'WebFetch': return 'Looking things up online'
    case 'Agent': return `Briefing: ${s('description') || 'a new agent'}`
    case 'Skill': return `Using ${s('skill') || 'a skill'}`
    case 'AskUserQuestion': return '? Waiting for your answer'
    default: return tool.startsWith('mcp__') ? `Using ${tool.split('__')[1] ?? 'a connector'}` : `Using ${tool}`
  }
}

/** A round rug, drawn as a polygon on the floor. */
export const rug = (c: Ctx, ci: number, cj: number, r: number, fill: string) =>
  `<polygon fill="${fill}" points="${Array.from({ length: 28 }, (_, n) => { const t = (n / 28) * Math.PI * 2, p = c.P(ci + r * Math.cos(t), cj + r * Math.sin(t)); return `${f1(p.x)},${f1(p.y)}` }).join(' ')}"/>`

/** The floor as a checker of polygons, plus its front edges. */
export function checkerFloor(c: Ctx, light: string, dark: string, edgeL: string, edgeR: string): string {
  let floor = ''
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const a = c.P(i, j), b = c.P(i + 1, j), d = c.P(i + 1, j + 1), e = c.P(i, j + 1)
      floor += `<polygon points="${a.x},${a.y} ${b.x},${b.y} ${d.x},${d.y} ${e.x},${e.y}" fill="${(i + j) % 2 ? dark : light}"/>`
    }
  const e0 = c.P(0, N), e1 = c.P(N, N), e2 = c.P(N, 0)
  floor += `<polygon points="${e0.x},${e0.y} ${e1.x},${e1.y} ${e1.x},${e1.y + 10} ${e0.x},${e0.y + 10}" fill="${edgeL}"/>`
  floor += `<polygon points="${e1.x},${e1.y} ${e2.x},${e2.y} ${e2.x},${e2.y + 10} ${e1.x},${e1.y + 10}" fill="${edgeR}"/>`
  return floor
}

export function roomSvg(scene: Scene, agents: readonly Sprite[], workers: Workers, reports: readonly Report[], boss: Boss, S: Sheet, nowMs: number): string {
  const { tw: TW, th: TH, ck: CK } = scene
  const OX = N * TW + 20, OY = scene.oy
  const P = (i: number, j: number) => ({ x: OX + (i - j) * TW, y: OY + (i + j) * TH })
  const items: { z: number; svg: string }[] = []
  const walkers: string[] = []
  const bubbles: string[] = []
  const used = new Set<string>()
  const byId = new Map(agents.map(a => [a.id, a]))

  const use = (name: string) => (used.add(name), name)
  // Places a sprite so its anchor (front corner / feet / tile centre) lands on screen point (x, y).
  const put = (name: string, x: number, y: number, k = scene.k) => {
    const s = S[name]!
    return `<use href="#${use(name)}" transform="translate(${f1(x - s.ax * k)} ${f1(y - s.ay * k)}) scale(${k})"/>`
  }
  const add = (z: number, svg: string) => items.push({ z, svg })
  const at = (i: number, j: number, name: string, dx = 0, dy = 0) => { const p = P(i, j); add(p.y, put(name, p.x + dx, p.y + dy)) }
  const c: Ctx = { P, put, add, at, use }

  const bubble = (x: number, y: number, text: string, tone: 'plain' | 'wait' | 'fail' | 'idle' | 'boss') => {
    const t = esc(cut(text, 30))
    const w = Math.max(40, t.length * 7.4 + 18)
    const fill = { fail: '#ffe1dc', wait: '#fff4c2', idle: '#e6e6ee', plain: '#fbfbf7', boss: '#dff3ff' }[tone]
    const stroke = tone === 'fail' ? '#b3261e' : tone === 'boss' ? '#1f5f8b' : '#2b2b33'
    bubbles.push(
      `<g transform="translate(${f1(x - w / 2)} ${f1(y - 34)})">` +
        `<animateTransform attributeName="transform" type="translate" additive="sum" values="0 0;0 -2;0 0" dur="2.4s" repeatCount="indefinite"/>` +
        `<rect width="${w.toFixed(0)}" height="24" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="2"/>` +
        `<path d="M${(w / 2 - 6).toFixed(0)} 23 l6 8 l6 -8" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/>` +
        `<rect x="${(w / 2 - 5).toFixed(0)}" y="21" width="10" height="3" fill="${fill}"/>` +
        `<text x="${(w / 2).toFixed(0)}" y="16.5" text-anchor="middle" font-family="Consolas, 'Courier New', monospace" font-size="12.5" font-weight="700" fill="#1d1d24">${t}</text></g>`,
    )
  }

  // A staff member walking a path of [i, j, dwell] points; `loop` repeats it, else they stop at the end.
  // `elapsed` = seconds already walked, so a redraw resumes where they were instead of restarting.
  const walker = (k: number, path: [number, number, number][], loop: boolean, elapsed: number) => {
    const pts = path.map(([i, j, dwell]) => ({ ...P(i, j), dwell }))
    const stops: { x: number; y: number; t: number; face: number }[] = []
    let t = 0
    pts.forEach((p, n) => {
      const q = pts[n + 1] ?? (loop ? pts[0]! : p)
      const face = q.x > p.x ? -1 : 1 // sprites face left; mirror when walking right
      if (p.dwell) { stops.push({ x: p.x, y: p.y, t, face: stops.at(-1)?.face ?? face }); t += p.dwell }
      stops.push({ x: p.x, y: p.y, t, face })
      if (q !== p) t += Math.hypot(q.x - p.x, q.y - p.y) / SPEED
    })
    if (loop) stops.push({ ...stops[0]!, t })
    const period = Math.max(t, 0.1)
    const name = use(CHARS[k]!), s = S[name]!
    // A one-shot walk that already finished: browsers drop animations that ended before load, so stand still.
    if (!loop && elapsed >= period) {
      const end = stops.at(-1)!
      walkers.push(`<use href="#${name}" transform="translate(${f1(end.x)} ${f1(end.y)}) scale(${end.face} 1) translate(${f1(-s.ax * CK)} ${f1(-s.ay * CK)}) scale(${CK})"/>`)
      return
    }
    const begin = loop ? -(elapsed % period) : -elapsed
    const anim = `dur="${f1(period)}s" begin="${f1(begin)}s" ${loop ? 'repeatCount="indefinite"' : 'fill="freeze"'} keyTimes="${stops.map(s => (s.t / period).toFixed(4)).join(';')}"`
    walkers.push(
      `<g><animateMotion ${anim} values="${stops.map(s => `${f1(s.x)},${f1(s.y)}`).join(';')}" calcMode="linear"/>` +
        `<g><animateTransform attributeName="transform" type="scale" ${anim} values="${stops.map(s => `${s.face} 1`).join(';')}" calcMode="discrete"/>` +
        `<g><animateTransform attributeName="transform" type="translate" values="0 0;0 -2;0 0" dur="0.45s" repeatCount="indefinite"/>` +
        `<use href="#${name}" transform="translate(${f1(-s.ax * CK)} ${f1(-s.ay * CK)}) scale(${CK})"/></g></g></g>`,
    )
  }

  const under = scene.under(c)
  scene.props(c)

  // Staff desks, and the staff member who owns each one when they're working.
  const seated = new Map<number, Sprite>()
  workers.forEach((id, k) => { const a = id ? byId.get(id) : undefined; if (a) seated.set(k, a) })
  STATIONS.slice(0, Math.max(workers.length, 4)).forEach(([i, j], k) => {
    const a = seated.get(k)
    const { seat, desk, mon } = scene.workstation(c, i, j)
    if (!a) return
    const bad = a.status === 'failed'
    const glow = bad ? '#ff3b2f' : a.status === 'running' ? '#7dffb0' : '#ffd36b'
    add(desk.y + 2, `<ellipse cx="${f1(mon.x + 4)}" cy="${f1(mon.y - 14)}" rx="14" ry="10" fill="${glow}" opacity="0.35"><animate attributeName="opacity" values="0.2;0.45;0.2" dur="${bad ? 0.8 : 2.2}s" repeatCount="indefinite"/></ellipse>`)
    const bob = a.status === 'running'
      ? `<animateTransform attributeName="transform" type="translate" additive="sum" values="0 0;0 -1.5;0 0" dur="${(0.5 + k / 10).toFixed(1)}s" repeatCount="indefinite"/>`
      : ''
    add(seat.y, `<g>${bob}${put(CHARS[k]!, seat.x, seat.y, CK)}</g>`)
    const [text, tone] =
      a.status === 'running' ? [a.label || a.description, 'plain'] as const
      : a.status === 'failed' ? [`✖ ${a.label || a.description}`, 'fail'] as const
      : a.status === 'pending' ? [`… ${a.description}`, 'idle'] as const
      : [`? ${a.description}`, 'wait'] as const
    bubble(seat.x, seat.y - 64, text, tone)
  })

  // The boss: Claude, at the corner desk. Works at a lit desk while its own turn runs; else manages the staff.
  const desk = scene.workstation(c, ...BOSS)
  const managing = seated.size
  const working = boss.busy || managing > 0
  if (boss.busy) add(desk.desk.y + 2, `<ellipse cx="${f1(desk.mon.x + 4)}" cy="${f1(desk.mon.y - 14)}" rx="14" ry="10" fill="#7fd3ff" opacity="0.4"><animate attributeName="opacity" values="0.25;0.5;0.25" dur="1.6s" repeatCount="indefinite"/></ellipse>`)
  add(desk.seat.y, `<g><animateTransform attributeName="transform" type="translate" additive="sum" values="0 0;0 -1.5;0 0" dur="${boss.busy ? 0.35 : working ? 0.6 : 3}s" repeatCount="indefinite"/>${put('char_robot', desk.seat.x, desk.seat.y, CK)}</g>`)
  const latest = [...reports].sort((a, b) => b.at - a.at)[0]
  bubble(desk.seat.x, desk.seat.y - 64,
    latest ? `✔ ${latest.text}`
    : boss.busy ? boss.doing || 'Working…'
    : managing ? `Managing ${managing} agent${managing > 1 ? 's' : ''}`
    : '☕ All quiet', 'boss')

  // Free staff: reporting ones walk desk -> aisle -> boss; the rest roam the ring, phased by the clock.
  const reporting = new Map(reports.map(r => [r.k, r]))
  const now = nowMs / 1000
  workers.forEach((_, k) => {
    if (seated.has(k)) return
    const r = reporting.get(k)
    if (r) {
      const [i, j] = STATIONS[k]!
      walker(k, [[i + 0.5, j + 0.35, 0], [i + 0.5, AISLE_J, 0], [VISIT[0], AISLE_J, 0], [...VISIT, 0]], false, (nowMs - r.at) / 1000)
    } else walker(k, RING, true, now + (k * 97) / STATIONS.length)
  })

  items.sort((a, b) => a.z - b.z)

  // Lamp glows over occupied desks (and the boss's) + a warm vignette.
  const glowAt = (i: number, j: number) => { const p = P(i + 0.5, j + 0.9); return `<circle cx="${f1(p.x)}" cy="${f1(p.y - 30)}" r="90" fill="url(#lamp)"/>` }
  const glows = [...seated.keys()].map(k => glowAt(...STATIONS[k]!)).join('') + glowAt(...BOSS)
  const over = scene.over(c)

  const W = OX * 2, H = OY + 2 * N * TH + 40
  const defs = [...used].map(n => `<image id="${n}" href="${S[n]!.uri}" width="${S[n]!.w}" height="${S[n]!.h}"/>`).join('')
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" width="${W.toFixed(0)}" height="${H.toFixed(0)}">` +
    `<defs>${defs}` +
    `<linearGradient id="shaft" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3c4" stop-opacity="0.75"/><stop offset="1" stop-color="#fff3c4" stop-opacity="0.12"/></linearGradient>` +
    `<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>` +
    `<radialGradient id="lamp"><stop offset="0" stop-color="${scene.lamp}" stop-opacity="0.45"/><stop offset="1" stop-color="${scene.lamp}" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="vig" cx="0.5" cy="0.55" r="0.75"><stop offset="0.55" stop-color="#1a1020" stop-opacity="0"/><stop offset="1" stop-color="#1a1020" stop-opacity="0.55"/></radialGradient>` +
    `<filter id="dusk" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0.16 0 0 0 0.04  0 0.17 0 0 0.05  0 0 0.3 0 0.12  0 0 0 1 0"/></filter>` +
    `<clipPath id="floorclip"><polygon points="${P(0, 0).x},${P(0, 0).y - 40} ${P(N, 0).x},${P(N, 0).y} ${P(N, N).x},${P(N, N).y} ${P(0, N).x},${P(0, N).y}"/></clipPath>` +
    `</defs>` +
    `<rect width="100%" height="100%" fill="${scene.bg}"/>` +
    under +
    items.map(i => i.svg).join('') +
    walkers.join('') +
    over +
    `<g style="mix-blend-mode:screen">${glows}</g>` +
    `<rect width="100%" height="100%" fill="url(#vig)" pointer-events="none"/>` +
    bubbles.join('') +
    `</svg>`
  )
}

// ---- The office: Kenney Furniture Kit, dusk light through the left windows. ----

const K = 0.6 // furniture scale (Kenney renders are big)

export const OFFICE: Scene = {
  tw: 104 * K, // tile half-width, measured from Kenney's floorFull
  th: 74 * K, // tile half-height
  k: K,
  ck: 1.35, // character scale (their renders are small)
  oy: 150,
  bg: '#14121c',
  lamp: '#ffd27a',

  under: c => {
    const { P } = c
    let floor = checkerFloor(c, '#efc283', '#e2ad6c', '#9a6435', '#7d4f29')
    // Round rugs: lounge and game corner.
    floor += rug(c, 6.85, 6.85, 1.1, '#b5523b') + rug(c, 6.85, 6.85, 0.88, '#c9694d') + rug(c, 1.2, 6.6, 1.0, '#3f6f8f') + rug(c, 1.2, 6.6, 0.8, '#4f86a8')

    // Back walls, tinted dusk-blue by a filter.
    let walls = ''
    for (let j = 0; j < N; j++) {
      const p = P(0, j + 1), name = c.use(j % 3 === 1 ? 'wallWindow_SE' : 'wall_SE')
      walls += `<use href="#${name}" transform="translate(${f1(p.x)} ${f1(p.y - 208 * K)}) scale(${K})"/>`
    }
    for (let i = 0; i < N; i++) {
      const p = P(i, 0), name = c.use(i % 3 === 1 ? 'wallWindow_SW' : 'wall_SW')
      walls += `<use href="#${name}" transform="translate(${f1(p.x - 1)} ${f1(p.y - 139 * K)}) scale(${K})"/>`
    }

    // Sunlight. Glass corners measured from Kenney's wallWindow sprites: the pane spans 0.365..0.60 of a
    // wall tile and 27..59px above the floor. Sun comes through the left wall: each glass corner
    // (along-wall t, height h) lands on the floor at i = h*SUN_IN, j = t + h*SUN_SIDE.
    const SUN_IN = 1 / 22, SUN_SIDE = -1 / 90
    const pane = (t: number) => [[t + 0.60, 27], [t + 0.60, 59], [t + 0.365, 59], [t + 0.365, 27]] as const
    const pts = (ps: Pt[]) => ps.map(p => `${f1(p.x)},${f1(p.y)}`).join(' ')
    let glass = '', patches = ''
    for (let w = 1; w < N; w += 3) {
      const g = pane(w).map(([t, h]) => ({ x: P(0, t).x, y: P(0, t).y - h })) // on the left wall
      const f = pane(w).map(([t, h]) => P(h * SUN_IN, t + h * SUN_SIDE)) // where that corner's ray hits the floor
      glass += `<polygon points="${pts(g)}" fill="#ffe7a6"/>`
      patches += `<polygon points="${pts(f)}"/>`
      // Right wall windows: same pane mirrored, dimmer (no direct sun).
      const r = pane(w).map(([t, h]) => { const p = P(1 - t + w * 2, 0); return { x: p.x, y: p.y - h } })
      glass += `<polygon points="${pts(r)}" fill="#f6c77a" opacity="0.55"/>`
    }
    const light = `<g fill="#fff2bf" opacity="0.8" filter="url(#soft)">${patches}</g>`
    return `<g filter="url(#dusk)">${walls}</g>${glass}${floor}<g clip-path="url(#floorclip)">${light}</g>`
  },

  // Light shafts from the left windows, over the people.
  over: c => {
    const { P } = c
    const SUN_IN = 1 / 22, SUN_SIDE = -1 / 90
    const pane = (t: number) => [[t + 0.60, 27], [t + 0.60, 59], [t + 0.365, 59], [t + 0.365, 27]] as const
    const pts = (ps: Pt[]) => ps.map(p => `${f1(p.x)},${f1(p.y)}`).join(' ')
    let shafts = ''
    for (let w = 1; w < N; w += 3) {
      const g = pane(w).map(([t, h]) => ({ x: P(0, t).x, y: P(0, t).y - h }))
      const f = pane(w).map(([t, h]) => P(h * SUN_IN, t + h * SUN_SIDE))
      // Shaft: top edge of the pane to the far edge of its patch, plus the near sides.
      shafts += `<polygon points="${pts([g[1]!, g[2]!, f[2]!, f[1]!])}"/><polygon points="${pts([g[0]!, g[1]!, f[1]!, f[0]!])}"/>`
    }
    return `<g fill="url(#shaft)" style="mix-blend-mode:screen" filter="url(#soft)">${shafts}</g>`
  },

  // (Kenney suffixes = facing: SE down-right, SW down-left, NE up-left, NW up-right.)
  props: c => {
    const { at, add, put, P } = c
    at(2.3, 0.2, 'bookcaseOpen_SW'); at(4.3, 0.2, 'bookcaseOpen_SW')
    at(0.4, 0.4, 'pottedPlant_SE'); at(5.6, 0.3, 'pottedPlant_SE'); at(0.4, 4.6, 'pottedPlant_SE')
    // Coffee corner on the right wall.
    at(7.3, 0.35, 'kitchenCabinet_SW')
    { const p = P(7.3, 0.35); add(p.y + 1, put('kitchenCoffeeMachine_SW', p.x - 6, p.y - 44)) }
    // Lounge: sofa facing the coffee table, armchair opposite.
    at(6.0, 7.3, 'loungeSofa_SE'); at(7.0, 7.1, 'tableCoffee_SE'); at(7.95, 7.2, 'loungeChair_NE')
    // Game corner: TV against the left wall, armchair facing it.
    at(0.3, 6.6, 'cabinetTelevision_SE')
    { const p = P(0.3, 6.6); add(p.y + 1, put('televisionModern_SE', p.x + 4, p.y - 40)) }
    at(1.4, 6.5, 'loungeChair_NE')
  },

  // A desk with chair, monitor and lamp.
  workstation: (c, i, j) => {
    const { P, add, put } = c
    const seat = P(i + 0.5, j + 0.35)
    const desk = P(i + 0.5, j + 1.05)
    add(seat.y - 1, put('chairDesk_SW', seat.x + 4, seat.y + 6))
    add(desk.y, put('desk_SW', desk.x, desk.y))
    const mon = { x: desk.x + 6, y: desk.y - 38 }
    add(desk.y + 1, put('computerScreen_NW', mon.x, mon.y))
    add(desk.y + 1, put('lampSquareTable_SW', desk.x - 26, desk.y - 26))
    return { seat, desk, mon }
  },
}
