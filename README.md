# task-room

A Claude Code mod that shows Claude's subagents as a little isometric office, in a pane beside the chat.

- Each agent borrows a staff member, who sits at their own desk with a speech bubble showing the agent's latest progress line. Pending agents show `…`, agents waiting on you show `?`, failed ones keep a red screen.
- Claude is the boss (the robot at the corner desk). While Claude works on its own, the robot types at a lit screen and its bubble names the current step (`Reading billing.js`, `Run unit tests`, `Searching runDailyBilling`). When an agent finishes, its staff member walks over to report, and the boss's bubble shows `✔ <task>`.
- Free staff roam between the coffee corner, the lounge and the game corner. If everyone is busy, a new staff member is hired (up to 8).
- Sunlight comes in through the left windows.
- In a terminal, the pane shows a simpler text version of the room.

Open it with `/task-room` (it also opens when a session starts).

## Install

At the prompt of a Claude Code terminal session:

```text
/plugin install task-room --marketplace jatskie/task-room
```

Answer `y` to add the marketplace, then pick a scope (user scope loads it in every session).

From a shell:

```bash
claude plugin install task-room --marketplace jatskie/task-room
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `jatskie/task-room`, then Add plugin.

## How it works

- `hooks/register.tsx` polls the session's agent list every second, keeps who-sits-where in session state, and draws the pane.
- `hooks/office.ts` draws the room as one SVG (isometric math, depth sorting, SVG animation for walking and bobbing). It is a pure function, so it can be run outside Claude Code.
- `hooks/sprites.ts` holds the images, embedded as data URIs. Regenerate it after changing `assets/` with `node tools/gen-sprites.cjs`.
- `node tools/check-assign.mts` checks the staff assignment and report logic.

## Credits

Furniture and characters: [Kenney](https://kenney.nl) Furniture Kit and Mini Characters, CC0 1.0 (see `assets/LICENSE-*.txt`). Code: MIT (see `LICENSE`).
