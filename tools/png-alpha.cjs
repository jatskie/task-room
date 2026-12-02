// Decode an 8-bit PNG (palette or RGBA) and return {w,h,a(x,y)} alpha accessor.
const fs = require('fs'), zlib = require('zlib')
function decode(file) {
  const b = fs.readFileSync(file); let p = 8, w, h, ct, idat = [], trns = null, plte = null
  while (p < b.length) {
    const len = b.readUInt32BE(p), type = b.toString('ascii', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + len)
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; if (d[8] !== 8) throw file + ' bitdepth ' + d[8] }
    if (type === 'tRNS') trns = d
    if (type === 'PLTE') plte = d
    if (type === 'IDAT') idat.push(d)
    p += 12 + len
  }
  const bpp = { 3: 1, 6: 4, 2: 3, 4: 2, 0: 1 }[ct], raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * bpp
  const out = Buffer.alloc(h * stride)
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1))
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[y * stride + x - bpp] : 0, up = y ? out[(y - 1) * stride + x] : 0, c = y && x >= bpp ? out[(y - 1) * stride + x - bpp] : 0
      let v = src[x]
      if (f === 1) v += a; else if (f === 2) v += up; else if (f === 3) v += (a + up) >> 1
      else if (f === 4) { const pp = a + up - c, pa = Math.abs(pp - a), pb = Math.abs(pp - up), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? up : c }
      out[y * stride + x] = v & 255
    }
  }
  const alpha = (x, y) => ct === 6 ? out[(y * w + x) * 4 + 3] : ct === 4 ? out[(y * w + x) * 2 + 1] : ct === 3 ? (trns && out[y * w + x] < trns.length ? trns[out[y * w + x]] : 255) : 255
  return { w, h, alpha, ct, px: out, plte, trns } // px = unfiltered pixel bytes (palette indices when ct 3)
}
module.exports = decode
if (require.main === module) for (const f of process.argv.slice(2)) {
  const { w, h, alpha } = decode(f), op = (x, y) => alpha(x, y) > 128
  // leftmost/rightmost opaque columns: y range there; bottom row: x range
  const col = x => { const ys = []; for (let y = 0; y < h; y++) if (op(x, y)) ys.push(y); return ys.length ? [ys[0], ys[ys.length - 1]] : null }
  const row = y => { const xs = []; for (let x = 0; x < w; x++) if (op(x, y)) xs.push(x); return xs.length ? [xs[0], xs[xs.length - 1]] : null }
  let bot = h - 1; while (bot > 0 && !row(bot)) bot--
  console.log(require('path').basename(f), w + 'x' + h, 'leftCol', JSON.stringify(col(0)), 'rightCol', JSON.stringify(col(w - 1)), 'top', JSON.stringify(row(0)), 'bottom', bot, JSON.stringify(row(bot)))
}
