// Self-check for staff assignment: `node tools/check-assign.mts`
import assert from 'node:assert'
import { assign } from '../hooks/office.ts'
const A = (id: string, status: string) => ({ id, status, description: id, type: 't', label: '' })

let w = assign([null, null, null], [A('a', 'running'), A('b', 'running')])
assert.deepStrictEqual(w, ['a', 'b', null]) // borrow free staff
w = assign(w, [A('a', 'completed'), A('b', 'running'), A('c', 'pending'), A('d', 'running')])
assert.deepStrictEqual(w, ['c', 'b', 'd']) // finished frees a desk for reuse
w = assign(w, [A('b', 'failed'), A('c', 'running'), A('d', 'running'), A('e', 'running')])
assert.deepStrictEqual(w, ['c', 'b', 'd', 'e']) // hire when all busy; failed keeps its desk
const many = Array.from({ length: 9 }, (_, n) => A('m' + n, 'running'))
assert.strictEqual(assign([], many).length, 8) // never more staff than desks
assert.ok(!assign(['x', ...Array(7).fill(null)], [A('x', 'failed'), ...many.slice(0, 8)]).includes('x')) // failed desk reclaimed when full
console.log('assign ok')

// reportsAfter(): a completed job sends its staff member to report; expires or yields to a new job.
import { reportsAfter, REPORT_MS } from '../hooks/office.ts'
const done = [A('a', 'completed'), A('b', 'running')]
const before = ['a', 'b', null], after = assign(before, done)
let r = reportsAfter(before, after, [], done, 1000)
assert.deepStrictEqual(r.map(x => [x.k, x.id, x.at]), [[0, 'a', 1000]])
assert.strictEqual(reportsAfter(after, after, r, done, 1000 + REPORT_MS).length, 0) // expired
assert.strictEqual(reportsAfter(after, ['c', 'b', null], r, [...done, A('c', 'running')], 2000).length, 0) // re-hired
console.log('reports ok')

// doingLine(): the boss's bubble for Claude's own tool calls.
import { doingLine } from '../hooks/office.ts'
assert.strictEqual(doingLine('Edit', { file_path: String.raw`C:\repo\src\billing.js` }), 'Editing billing.js')
assert.strictEqual(doingLine('Read', { file_path: '/home/u/app/server.js' }), 'Reading server.js')
assert.strictEqual(doingLine('Bash', { command: 'npm test', description: 'Run unit tests' }), 'Run unit tests')
assert.strictEqual(doingLine('Bash', { command: 'ls' }), 'Running a command')
assert.strictEqual(doingLine('mcp__claude_ai_Figma__get_screenshot', {}), 'Using claude_ai_Figma')
console.log('doing ok')
