// node tools/check-mission.mts: the plan follows TodoWrite / TaskCreate / TaskUpdate, and usage lines read right.
import assert from 'node:assert/strict'
import { applyPlan, until, usageLines } from '../hooks/mission.ts'

let plan = applyPlan([], 'TodoWrite', { todos: [
  { content: 'Read code', activeForm: 'Reading code', status: 'completed' },
  { content: 'Fix bug', activeForm: 'Fixing bug', status: 'in_progress' },
] })
assert.deepEqual(plan.map(p => [p.id, p.status]), [['1', 'completed'], ['2', 'in_progress']])
assert.equal(applyPlan(plan, 'Read', {}), plan)

plan = applyPlan([], 'TaskCreate', { subject: 'A' })
plan = applyPlan(plan, 'TaskCreate', { subject: 'B', activeForm: 'Doing B' })
plan = applyPlan(plan, 'TaskUpdate', { taskId: '2', status: 'in_progress' })
plan = applyPlan(plan, 'TaskUpdate', { taskId: '1', status: 'deleted' })
assert.deepEqual(plan, [{ id: '2', text: 'B', active: 'Doing B', status: 'in_progress' }])

const now = Date.parse('2026-12-03T10:00:00Z')
assert.equal(until('2026-12-03T12:05:00Z', now), '2h 05m')
assert.equal(until('2026-12-03T10:12:00Z', now), '12m')
assert.equal(until('2026-12-05T13:00:00Z', now), '2d 3h')
assert.equal(until('2026-12-03T09:00:00Z', now), 'now')
assert.deepEqual(usageLines({ context: 42, limits: [{ kind: 'five_hour', percentUsed: 23.5, resetsAt: '2026-12-03T12:05:00Z' }], usd: 1.234 }, now),
  ['Context 42%', '5h limit 23.5% · resets in 2h 05m', 'Cost ~$1.23 (estimate)'])
assert.deepEqual(usageLines({ limits: [] }, now), [])
console.log('mission ok')
