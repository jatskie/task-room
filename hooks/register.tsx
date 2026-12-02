import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Room, Sprite, View } from '../types'
import { LIBRARY } from './library'
import { assign, doingLine, OFFICE, reportsAfter, roomSvg } from './office'
import { SPRITES } from './sprites'

const PANE = 'task-room'
const room = atom({ plugin: 'task-room', key: 'room' } as const,
  { agents: [], workers: [null, null, null], reports: [], boss: { busy: false, doing: '' } }, { shape: 'room-5' })
const view = atom({ plugin: 'task-room', key: 'view' } as const, 'office' as View, { shape: 'view-1' })

// One command per view; all open the same pane.
const VIEWS: Record<View, { command: string; title: string; description: string }> = {
  office: { command: 'task-room', title: 'Task room', description: 'Show subagents as an isometric office' },
  library: { command: 'task-room-library', title: 'Task library', description: 'Show subagents as an isometric library' },
  kanban: { command: 'task-room-kanban', title: 'Task board', description: 'Show subagents as a kanban board' },
}
const AUTO = 'task-room-auto'
const AUTO_KEY = 'autoOpen' // $.store: a View to open at session start, or 'off'. Unset = 'office' (the old default).

// Kanban columns; also the office's terminal fallback.
const ZONES = [
  { name: 'Queued', color: 'gray', has: ['pending'] },
  { name: 'Working', color: 'cyan', has: ['running'] },
  { name: 'Waiting', color: 'yellow', has: ['waiting', 'idle'] },
  { name: 'Done', color: 'green', has: ['completed'] },
  { name: 'Failed', color: 'red', has: ['failed', 'killed'] },
] as const

function setBoss($: EngineInterface, busy: boolean, doing: string) {
  return update($, room, (old: Room) => (old.boss.busy === busy && old.boss.doing === doing ? old : { ...old, boss: { busy, doing } }))
}

async function show($: EngineInterface, v: View) {
  await update($, view, () => v)
  await $.ui.open({ id: PANE, title: VIEWS[v].title })
}

const isView = (s: string): s is View => s in VIEWS

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    for (const v of Object.values(VIEWS)) await $.command.register({ name: v.command, description: v.description })
    await $.command.register({ name: AUTO, description: `Open the task room when a session starts: ${Object.keys(VIEWS).join(' | ')} | off` })

    const auto = String((await $.store.get(AUTO_KEY)) ?? 'office')
    if (isView(auto)) void show($, auto)

    // ponytail: polls $.agent.list() every second; it already carries status + latest progress label.
    $.clock.every(1000, async () => {
      const agents: Sprite[] = (await $.agent.list()).map(a => ({
        id: a.id,
        description: a.description,
        type: a.type,
        status: a.status,
        label: a.label.split('\n')[0] ?? '',
      }))
      await update($, room, (old: Room) => {
        const workers = assign(old.workers, agents)
        const fresh = { ...old, agents, workers, reports: reportsAfter(old.workers, workers, old.reports, agents, Date.now()) }
        return JSON.stringify(old) === JSON.stringify(fresh) ? old : fresh
      })
    })

    return next(e)
  })

  // The boss is Claude's own main loop: busy from turn start to turn end, its bubble naming the current tool.
  // Subagents' turns and tools (e.agentId set) are left to their staff member's bubble.
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) void setBoss($, true, 'Thinking…')
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    if (e.agentId === undefined) void setBoss($, true, doingLine(e.tool, e as unknown as Record<string, unknown>))
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) void setBoss($, false, '')
    return next(e)
  })

  for (const [v, { command, title }] of Object.entries(VIEWS) as [View, (typeof VIEWS)[View]][]) {
    on('command.run', { command }, async $ => {
      await show($, v)
      return { text: `${title} opened.` }
    })
  }

  on('command.run', { command: AUTO }, async ($, e) => {
    const choice = e.args.trim().toLowerCase()
    const options = [...Object.keys(VIEWS), 'off']
    if (!choice) return { text: `Auto-open is ${String((await $.store.get(AUTO_KEY)) ?? 'office')}. Usage: /${AUTO} ${options.join(' | ')}` }
    if (choice === 'on') return { text: `Pick a view: /${AUTO} ${Object.keys(VIEWS).join(' | ')}` }
    if (!options.includes(choice)) return { text: `Unknown option "${choice}". Use one of: ${options.join(', ')}` }
    await $.store.set(AUTO_KEY, choice)
    if (isView(choice)) await show($, choice)
    return { text: choice === 'off' ? 'Task room will no longer open at session start.' : `${VIEWS[choice as View].title} will open at every session start.` }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { agents, workers, reports, boss } = await read($, room)
    const v = await read($, view)

    if (v !== 'kanban' && e.surface !== 'terminal') {
      const { Box, Text, Svg } = $.ui.resolve(e)
      const busy = agents.filter(a => a.status === 'running').length
      return (
        <Box flexDirection="column">
          <Svg
            source={roomSvg(v === 'library' ? LIBRARY : OFFICE, agents, workers, reports, boss, SPRITES, Date.now())}
            alt={`${VIEWS[v].title}: ${agents.length} agents, ${busy} working. ` + agents.map(a => `${a.description} is ${a.status}`).join('; ')}
          />
          {agents.length === 0 && <Text dimColor>Staff are on break. Spawn an agent to put one to work.</Text>}
        </Box>
      )
    }

    // The kanban board (the original task room): one column per status, numbered agents, hover for details.
    const { Box, Text } = $.ui.resolve(e)
    const number = new Map(agents.map((a, i) => [a.id, i + 1]))
    return (
      <Box flexDirection="column">
        <Box flexDirection="row" borderStyle="double" borderDimColor>
          {ZONES.map(zone => {
            const here = agents.filter(a => (zone.has as readonly string[]).includes(a.status))
            return (
              <Box key={zone.name} flexDirection="column" flexGrow={1} minHeight={5} paddingX={1}>
                <Text color={zone.color} bold>{zone.name}</Text>
                <Box flexDirection="row" flexWrap="wrap" columnGap={1}>
                  {here.map(a => (
                    <Box key={a.id} hover={{ backgroundColor: zone.color }}>
                      <Text color={zone.color} bold>{a.status === 'running' ? '◐' : '●'}{number.get(a.id)}</Text>
                      <Box display="none" position="absolute" top={1} left={0}
                        borderStyle="round" backgroundColor="background"
                        hover={{ display: 'flex' }}>
                        <Text>{a.description} · {a.label}</Text>
                      </Box>
                    </Box>
                  ))}
                </Box>
              </Box>
            )
          })}
        </Box>
        {agents.length === 0 && <Text dimColor>Board is empty. Spawn an agent to see it appear.</Text>}
        {agents.map(a => (
          <Text key={a.id} dimColor={a.status === 'completed'} wrap="truncate-end">
            {number.get(a.id)} {a.description} ({a.type}) · {a.label}
          </Text>
        ))}
      </Box>
    )
  })
}
