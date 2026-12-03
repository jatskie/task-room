export type Sprite = {
  id: string
  description: string
  type: string
  status: string
  label: string
  /** Tokens the agent has used so far. */
  tokens: number
}

/** Staff member k finished agent `id` at time `at` and is walking over to report to the boss. */
export type Report = { k: number; id: string; text: string; at: number }

/** Claude's own main loop: busy during a turn, `doing` = a short line about the current tool call. */
export type Boss = { busy: boolean; doing: string }

/** workers[k] = id of the agent staff member k is working for (at desk k), or null when free. */
export type Room = { agents: Sprite[]; workers: (string | null)[]; reports: Report[]; boss: Boss }

/** One step of Claude's plan (TodoWrite, or TaskCreate/TaskUpdate). `active` = the -ing form shown while in progress. */
export type PlanItem = { id: string; text: string; active: string; status: 'pending' | 'in_progress' | 'completed' }

/** The session's figures: context fill %, rate-limit windows, cost estimate in USD. */
export type Usage = { context?: number; limits: { kind: string; percentUsed: number; resetsAt?: string }[]; usd?: number }

/** Which drawing the pane shows. */
export type View = 'office' | 'library' | 'kanban'

declare module 'claude-code' {
  interface PluginState {
    'task-room': { room: Shaped<Room>; view: Shaped<View>; plan: Shaped<PlanItem[]>; usage: Shaped<Usage> }
  }
}
