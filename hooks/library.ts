// The library: Kenney Isometric Miniature Library, candle-lit, on the same tile grid as the office.
// Kenney's library sprites share a 256x512 canvas (kept at half size, 128x256: the pane caps an SVG at
// 128K characters) with a floor tile 128px wide centred at (64, 223.5); gen-sprites anchors them there,
// so `at(i + 0.5, j + 0.5, name)` stands one in the middle of tile (i, j).
// Suffixes = facing: _E faces +i (down-right), _S faces +j (down-left).
import { checkerFloor, f1, rug } from './office'
import type { Ctx, Scene } from './office'

const L = 1.125 // furniture scale: sprite tile half-width 64px -> 72px
const N = 8
const CANDLES: [number, number][] = [[0.6, 0.6], [5.5, 0.55], [0.6, 3.5]]

export const LIBRARY: Scene = {
  tw: 64 * L,
  th: 32 * L,
  k: L,
  ck: 1.05,
  oy: 170,
  bg: '#17110e',
  lamp: '#ffc067',

  under: (c: Ctx) => {
    const { P, put } = c
    let floor = checkerFloor(c, '#e9d4a7', '#dcc392', '#9c8155', '#836a43')
    floor += rug(c, 6.85, 6.85, 1.1, '#6e2a26') + rug(c, 6.85, 6.85, 0.9, '#b8863e') + rug(c, 1.2, 6.6, 1.0, '#6e2a26') + rug(c, 1.2, 6.6, 0.8, '#b8863e')
    // A runner down the aisle between the two rows of reading desks.
    for (let i = 1; i < 6; i++) { const p = P(i + 0.5, 4.0); floor += put('lib_floorCarpet_S', p.x, p.y) }

    // Book-lined walls: left wall (i = 0, a doorway at j = 4) and right wall (j = 0), back to front.
    const walls: { z: number; svg: string }[] = []
    for (let j = 0; j < N; j++) { const p = P(0.5, j + 0.5); walls.push({ z: j, svg: put(j === 4 ? 'lib_wallDoorway_E' : 'lib_wallBooks_E', p.x, p.y) }) }
    for (let i = 0; i < N; i++) { const p = P(i + 0.5, 0.5); walls.push({ z: i, svg: put('lib_wallBooks_S', p.x, p.y) }) }
    walls.sort((a, b) => a.z - b.z)
    return floor + walls.map(w => w.svg).join('')
  },

  // Candle light pooling around the stands.
  over: (c: Ctx) =>
    `<g style="mix-blend-mode:screen">${CANDLES.map(([i, j]) => { const p = c.P(i, j); return `<circle cx="${f1(p.x)}" cy="${f1(p.y - 40)}" r="70" fill="url(#lamp)"><animate attributeName="opacity" values="0.8;1;0.85;1;0.8" dur="3.1s" repeatCount="indefinite"/></circle>` }).join('')}</g>`,

  props: (c: Ctx) => {
    const { at } = c
    // Back right: a lectern and a display case (the office's coffee corner).
    at(6.6, 0.75, 'lib_bookStand_S'); at(7.5, 0.6, 'lib_displayCaseBooks_S')
    // Front right: a reading table with chairs (the lounge).
    at(6.9, 6.9, 'lib_longTableChairs_E')
    // Front left: the sword display case (the game corner).
    at(0.55, 6.6, 'lib_displayCaseSword_E')
    // A ladder bookcase against the left wall, and candle stands.
    // ponytail: few distinct sprites on purpose; each one adds ~3-11K chars toward the pane's 128K SVG cap (tools/check-size.mts).
    at(0.55, 5.6, 'lib_bookcaseWideBooksLadder_E')
    for (const [i, j] of CANDLES) at(i, j, 'lib_candleStand_E')
  },

  // A reading desk: chair behind a long table, facing the viewer.
  workstation: (c: Ctx, i: number, j: number) => {
    const { P, add, put } = c
    const seat = P(i + 0.5, j + 0.4)
    const desk = P(i + 0.5, j + 1.0)
    add(seat.y - 1, put('lib_libraryChair_S', seat.x, seat.y))
    add(desk.y, put('lib_longTableDecorated_S', desk.x, desk.y))
    return { seat, desk, mon: { x: desk.x - 4, y: desk.y - 12 } }
  },
}
