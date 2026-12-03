// Mission control: Claude's plan and the session's usage, drawn under the room. Pure, so tools/check-mission.mts can run it.
import type { PlanItem, Usage } from '../types'

const str = (v: unknown) => (typeof v === 'string' ? v : '')
const isStatus = (v: unknown): v is PlanItem['status'] => v === 'pending' || v === 'in_progress' || v === 'completed'

/** The plan after one of Claude's own tool calls: TodoWrite replaces it, TaskCreate adds, TaskUpdate edits. Other tools leave it as is. */
export function applyPlan(plan: PlanItem[], tool: string, input: Record<string, unknown>): PlanItem[] {
  if (tool === 'TodoWrite' && Array.isArray(input.todos))
    return input.todos.map((t: Record<string, unknown>, n) => ({
      id: String(n + 1),
      text: str(t.content),
      active: str(t.activeForm),
      status: isStatus(t.status) ? t.status : 'pending',
    }))
  if (tool === 'TaskCreate') {
    // ponytail: guesses the id the tool will hand out (one past the highest); read it from the tool's result if they ever drift.
    const id = String(plan.reduce((m, p) => Math.max(m, Number(p.id) || 0), 0) + 1)
    return [...plan, { id, text: str(input.subject), active: str(input.activeForm), status: 'pending' }]
  }
  if (tool === 'TaskUpdate') {
    const id = String(input.taskId ?? '')
    if (input.status === 'deleted') return plan.filter(p => p.id !== id)
    return plan.map(p => p.id !== id ? p : {
      ...p,
      text: str(input.subject) || p.text,
      active: str(input.activeForm) || p.active,
      status: isStatus(input.status) ? input.status : p.status,
    })
  }
  return plan
}

/** `2h 05m`, `12m`, `now`: the time until an ISO timestamp. */
export function until(iso: string | undefined, now: number): string {
  const ms = iso ? Date.parse(iso) - now : NaN
  if (!(ms > 0)) return 'now'
  const m = Math.ceil(ms / 60000), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60)
  return d ? `${d}d ${h}h` : h ? `${h}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`
}

const WINDOW: Record<string, string> = { five_hour: '5h limit', seven_day: 'Week limit', spend_limit: 'Spend limit' }

/** One line per figure: context fill, each rate-limit window with its reset, the cost estimate. */
export function usageLines(u: Usage, now: number): string[] {
  return [
    ...(u.context === undefined ? [] : [`Context ${u.context}%`]),
    ...u.limits.map(l => `${WINDOW[l.kind] ?? l.kind} ${l.percentUsed}%` + (l.resetsAt ? ` · resets in ${until(l.resetsAt, now)}` : '')),
    ...(u.usd === undefined ? [] : [`Cost ~$${u.usd.toFixed(2)} (estimate)`]),
  ]
}

/** `12.3k`: a token count, short. */
export const tokens = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n))
