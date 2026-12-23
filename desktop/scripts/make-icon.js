// Draws the app icon (the red chip on a dark rounded square) as PNGs for a macOS .iconset.
// Usage: node scripts/make-icon.js <out.iconset> [out.icns]
const fs = require('fs'), path = require('path');
const { PNG } = require('pngjs');
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
function draw(S) {
  const png = new PNG({ width: S, height: S });
  const c = S / 2, edge = 1 / S * 1.2;
  const BG = hex('#141416'), RED = hex(process.env.PN_ICON_COLOR || '#e50914'), W = [255, 255, 255];
  const cov = (d, px) => Math.max(0, Math.min(1, 0.5 - d / px));      // antialiased coverage from signed distance
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x + 0.5) / S, v = (y + 0.5) / S;                       // 0..1
    // rounded square: inset 10%, corner radius 22% (macOS icon grid)
    const m = 0.1, r = 0.18, qx = Math.abs(u - 0.5) - (0.5 - m - r), qy = Math.abs(v - 0.5) - (0.5 - m - r);
    const dBox = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
    const dist = Math.hypot(u - 0.5, v - 0.5);
    let col = [0, 0, 0], a = cov(dBox, edge);
    col = BG;
    const layer = (k, rgb) => { col = col.map((ch, i) => ch * (1 - k) + rgb[i] * k); };
    layer(cov(dist - 0.3, edge), RED);                                  // chip
    // poker-chip edge marks: six white blocks around the rim
    const ang = Math.atan2(v - 0.5, u - 0.5), seg = Math.PI / 3;
    const off = Math.abs(((ang + seg / 2) % seg + seg) % seg - seg / 2) * dist;   // distance from the nearest mark's centre line
    layer(Math.min(cov(dist - 0.3, edge), cov(0.235 - dist, edge), cov(off - 0.042, edge)), W);
    layer(cov(Math.abs(dist - 0.165) - 0.02, edge), W);                  // ring
    layer(cov(dist - 0.06, edge), W);                                   // dot
    const i = (y * S + x) * 4;
    png.data[i] = col[0]; png.data[i + 1] = col[1]; png.data[i + 2] = col[2]; png.data[i + 3] = Math.round(a * 255);
  }
  return PNG.sync.write(png);
}
for (const s of [16, 32, 128, 256, 512]) {
  fs.writeFileSync(path.join(out, `icon_${s}x${s}.png`), draw(s));
  fs.writeFileSync(path.join(out, `icon_${s}x${s}@2x.png`), draw(s * 2));
}
console.log('icon written to', out);

// Also pack them into an .icns file directly (no iconutil needed): header + typed PNG chunks.
if (process.argv[3]) {
  const types = [['ic07', 'icon_128x128.png'], ['ic08', 'icon_256x256.png'], ['ic09', 'icon_512x512.png'], ['ic10', 'icon_512x512@2x.png'],
    ['ic11', 'icon_16x16@2x.png'], ['ic12', 'icon_32x32@2x.png'], ['ic13', 'icon_128x128@2x.png'], ['ic14', 'icon_256x256@2x.png']];
  const chunks = types.map(([t, f]) => { const d = fs.readFileSync(path.join(out, f)); const h = Buffer.alloc(8); h.write(t, 0, 'ascii'); h.writeUInt32BE(d.length + 8, 4); return Buffer.concat([h, d]); });
  const body = Buffer.concat(chunks), head = Buffer.alloc(8); head.write('icns', 0, 'ascii'); head.writeUInt32BE(body.length + 8, 4);
  fs.writeFileSync(process.argv[3], Buffer.concat([head, body]));
  console.log('icns written to', process.argv[3]);
}
