# task-room

A Claude Code mod that shows Claude's subagents as a little isometric office, in a pane beside the chat.

![The task room as an office: rows of desks, sunlit windows, a lounge and game corner, and the robot boss saying "All quiet"](docs/office.png)
![The task room as a library: book-lined walls, reading desks, a lectern and the robot boss saying "All quiet"](docs/library.png)
![The task board: kanban columns Queued, Working, Waiting, Done and Failed, empty](docs/kanban.png)

- Each agent borrows a staff member, who sits at their own desk with a speech bubble showing the agent's latest progress line. Pending agents show `…`, agents waiting on you show `?`, failed ones keep a red screen.
- Claude is the boss (the robot at the corner desk). While Claude works on its own, the robot types at a lit screen and its bubble names the current step (`Reading billing.js`, `Run unit tests`, `Searching runDailyBilling`). When an agent finishes, its staff member walks over to report, and the boss's bubble shows `✔ <task>`.
- Free staff roam between the coffee corner, the lounge and the game corner. If everyone is busy, a new staff member is hired (up to 8).
- Sunlight comes in through the left windows.
- Under the room (and the board), mission control lists Claude's plan (its todo list, ticked off as steps finish), each agent's status, token count and full progress line, and the session's usage: context fill, the 5-hour and weekly limits with time to reset, and an estimated cost.
- In a terminal, the pane shows a simpler text version of the room.

Commands:

- `/task-room` opens the isometric office.
- `/task-room-library` opens the same room as a candle-lit isometric library: reading desks, book-lined walls, a lectern, a reading table and a sword display case.
- `/task-room-kanban` opens the kanban board instead (Queued / Working / Waiting / Done / Failed columns; also what a terminal shows for the office).
- `/task-room-auto office|library|kanban|off` picks which view opens when a session starts (default `office`). With no argument it shows the current setting. Saved across sessions.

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
- `hooks/office.ts` draws the room as one SVG (isometric math, depth sorting, SVG animation for walking and bobbing) from a scene: the office is defined there, the library in `hooks/library.ts`. Both use the same tile grid, so desks and walking routes match. It is a pure function, so it can be run outside Claude Code.
- `hooks/sprites.ts` holds the images, embedded as data URIs. Regenerate it after changing `assets/` or `assets/library/` with `node tools/gen-sprites.cjs`.
- Library sprites are kept at half size (`node tools/shrink-library.cjs <pack>/Isometric/<name>.png ...`), because the pane refuses an SVG over 131072 characters. `node tools/check-size.mts` checks both rooms stay under it with every desk busy.
- `node tools/check-assign.mts` checks the staff assignment and report logic.
- `hooks/mission.ts` follows the plan and formats the usage lines; `node tools/check-mission.mts` checks it.

## Credits

Furniture and characters: [Kenney](https://kenney.nl) Furniture Kit, Isometric Miniature Library and Mini Characters, CC0 1.0 (see `assets/LICENSE-*.txt`). Code: MIT (see `LICENSE`).
