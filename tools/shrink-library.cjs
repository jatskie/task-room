// Halves palette PNGs from Kenney's Isometric Miniature Library (256x512 -> 128x256) into assets/library/,
// staying a palette PNG: each 2x2 block is averaged (alpha-weighted) and mapped to the nearest colour of the
// sprite's own palette. The pane refuses an SVG over 131072 characters, and the room shows these at ~0.56x.
// Usage: node tools/shrink-library.cjs <pack>/Isometric/wallBooks_E.png ...   then: node tools/gen-sprites.cjs
const fs = require('fs'), path = require('path'), zlib = require('zlib'), decode = require('./png-alpha.cjs')
const out = path.join(__dirname, '..', 'assets', 'library')
fs.mkdirSync(out, { recursive: true })

const chunk = (type, data) => {
  const len = Buffer.alloc(4), crc = Buffer.alloc(4), td = Buffer.concat([Buffer.from(type, 'ascii'), data])
  len.writeUInt32BE(data.length); crc.writeUInt32BE(zlib.crc32(td))
  return Buffer.concat([len, td, crc])
}

for (const file of process.argv.slice(2)) {
  const { w, h, ct, px, plte, trns } = decode(file)
  if (ct !== 3) throw new Error(`${file}: expected a palette PNG, got colour type ${ct}`)
  const n = plte.length / 3
  const pal = Array.from({ length: n }, (_, i) => [plte[i * 3], plte[i * 3 + 1], plte[i * 3 + 2], trns && i < trns.length ? trns[i] : 255])
  const W = w >> 1, H = h >> 1, idx = Buffer.alloc(H * (W + 1)) // each row: filter byte 0 + indices
  const cache = new Map()
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0, a = 0
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const c = pal[px[(y * 2 + dy) * w + x * 2 + dx]]
        r += c[0] * c[3]; g += c[1] * c[3]; b += c[2] * c[3]; a += c[3]
      }
      const t = a ? [r / a, g / a, b / a, a / 4] : [0, 0, 0, 0]
      const key = t.map(Math.round).join()
      let best = cache.get(key)
      if (best === undefined) {
        let d = Infinity
        pal.forEach((p, i) => {
          const e = (p[3] - t[3]) ** 2 * 2 + ((p[0] - t[0]) ** 2 + (p[1] - t[1]) ** 2 + (p[2] - t[2]) ** 2) * (t[3] / 255)
          if (e < d) { d = e; best = i }
        })
        cache.set(key, best)
      }
      idx[y * (W + 1) + 1 + x] = best
    }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 3
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('PLTE', plte), ...(trns ? [chunk('tRNS', trns)] : []),
    chunk('IDAT', zlib.deflateSync(idx, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ])
  fs.writeFileSync(path.join(out, path.basename(file)), png)
}
