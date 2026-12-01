export type Sprite = {
  id: string
  description: string
  type: string
  status: string
  label: string
}

/** Staff member k finished agent `id` at time `at` and is walking over to report to the boss. */
export type Report = { k: number; id: string; text: string; at: number }

/** workers[k] = id of the agent staff member k is working for (at desk k), or null when free. */
export type Room = { agents: Sprite[]; workers: (string | null)[]; reports: Report[] }

declare module 'claude-code' {
  interface PluginState {
    'task-room': { room: Shaped<Room> }
  }
}
