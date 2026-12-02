export type Sprite = {
  id: string
  description: string
  type: string
  status: string
  label: string
}

/** Staff member k finished agent `id` at time `at` and is walking over to report to the boss. */
export type Report = { k: number; id: string; text: string; at: number }

/** Claude's own main loop: busy during a turn, `doing` = a short line about the current tool call. */
export type Boss = { busy: boolean; doing: string }

/** workers[k] = id of the agent staff member k is working for (at desk k), or null when free. */
export type Room = { agents: Sprite[]; workers: (string | null)[]; reports: Report[]; boss: Boss }

/** Which drawing the pane shows. */
export type View = 'office' | 'library' | 'kanban'

declare module 'claude-code' {
  interface PluginState {
    'task-room': { room: Shaped<Room>; view: Shaped<View> }
  }
}
