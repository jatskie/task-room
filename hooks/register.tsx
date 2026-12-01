import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Room, Sprite } from '../types'
import { assign, doingLine, officeSvg, reportsAfter } from './office'
import { SPRITES } from './sprites'

const PANE = 'task-room'
const room = atom({ plugin: 'task-room', key: 'room' } as const,
  { agents: [], workers: [null, null, null], reports: [], boss: { busy: false, doing: '' } }, { shape: 'room-5' })

// Terminal fallback: zone order = left-to-right in the room.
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

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'task-room', description: 'Show subagents as a top-down room' })
    void $.ui.open({ id: PANE, title: 'Task room' })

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

  on('command.run', { command: 'task-room' }, async $ => {
    await $.ui.open({ id: PANE, title: 'Task room' })
    return { text: 'Task room opened.' }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { agents, workers, reports, boss } = await read($, room)
    const number = new Map(agents.map((a, i) => [a.id, i + 1]))

    if (e.surface !== 'terminal') {
      const { Box, Text, Svg } = $.ui.resolve(e)
      const busy = agents.filter(a => a.status === 'running').length
      return (
        <Box flexDirection="column">
          <Svg
            source={officeSvg(agents, workers, reports, boss, SPRITES, Date.now())}
            alt={`Task room: ${agents.length} agents, ${busy} working. ` + agents.map(a => `${a.description} is ${a.status}`).join('; ')}
          />
          {agents.length === 0 && <Text dimColor>Staff are on break. Spawn an agent to put one to work.</Text>}
        </Box>
      )
    }

    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        <Box flexDirection="row" borderStyle="double" borderDimColor>
          {ZONES.map(zone => {
            const here = agents.filter(a => (zone.has as readonly string[]).includes(a.status))
            return (
              <Box flexDirection="column" flexGrow={1} minHeight={5} paddingX={1}>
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
        {agents.length === 0 && <Text dimColor>Room is empty. Spawn an agent to see it walk in.</Text>}
        {agents.map(a => (
          <Text dimColor={a.status === 'completed'} wrap="truncate-end">
            {number.get(a.id)} {a.description} ({a.type}) · {a.label}
          </Text>
        ))}
      </Box>
    )
  })
}
