// Self-check: the pane refuses an Svg source over 131072 characters. `node tools/check-size.mts`
// Worst case = every staff member hired and busy, the boss busy, long bubbles.
import assert from 'node:assert'
import { registerHooks } from 'node:module'

// The hooks import each other without extensions (as the engine's bundler resolves them); let node add `.ts`.
registerHooks({ resolve: (s, c, next) => { try { return next(s, c) } catch { return next(s + '.ts', c) } } })
const { LIBRARY } = await import('../hooks/library.ts')
const { OFFICE, roomSvg, STATIONS } = await import('../hooks/office.ts')
const { SPRITES } = await import('../hooks/sprites.ts')

const agents = STATIONS.map((_, k) => ({ id: `a${k}`, description: 'x'.repeat(60), type: 'general', status: 'running', label: 'y'.repeat(60) }))
const workers = agents.map(a => a.id)
for (const [name, scene] of [['office', OFFICE], ['library', LIBRARY]] as const) {
  const n = roomSvg(scene, agents, workers, [], { busy: true, doing: 'z'.repeat(60) }, SPRITES as never, 0).length
  assert(n <= 131072, `${name} svg is ${n} chars, over the pane's 131072`)
  console.log(name, n, 'chars ok')
}
