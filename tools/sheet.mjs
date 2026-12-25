// 絵の一覧をPNGにする: node tools/sheet.mjs <出力> [倍率] [絞り込み正規表現]
import { build } from 'esbuild';
import zlib from 'node:zlib';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sheet-'));
const entry = process.argv[5] || 'src/render/texgen.ts';
await build({ stdin: { contents: `export * from './${entry}'; export {TEX_NAMES} from './src/world/blocks';`, resolveDir: '.', loader: 'ts' }, bundle: true, format: 'cjs', outfile: tmp + '/t.cjs', logLevel: 'warning' });
const { createRequire } = await import('node:module');
const m = createRequire(import.meta.url)(tmp + '/t.cjs');
const S = +(process.argv[3] || 3), re = new RegExp(process.argv[4] || '.');
const names = (m.SHEET_NAMES || m.TEX_NAMES).filter((n) => !n.includes('#') && re.test(n));
const pics = names.map((n) => m.pic(n));
if (m.missing?.length) console.log('描けていない:', m.missing.join(' '));
const cols = Math.min(names.length, Math.floor(1500 / (16 * S + 4))), rows = Math.ceil(names.length / cols), cw = 16 * S + 4;
const W = cols * cw, H = rows * cw, buf = Buffer.alloc((W * 4 + 1) * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = y * (W * 4 + 1) + 1 + x * 4; const ch = ((x >> 3) + (y >> 3)) & 1 ? 70 : 90; buf[o] = buf[o + 1] = buf[o + 2] = ch; buf[o + 3] = 255; }
pics.forEach((p, i) => { const ox = (i % cols) * cw + 2, oy = ((i / cols) | 0) * cw + 2; for (let y = 0; y < 16 * S; y++) for (let x = 0; x < 16 * S; x++) { const s = (((y / S) | 0) * 16 + ((x / S) | 0)) * 4, a = p.d[s + 3] / 255; const o = (oy + y) * (W * 4 + 1) + 1 + (ox + x) * 4; for (let c = 0; c < 3; c++) buf[o + c] = p.d[s + c] * a + buf[o + c] * (1 - a); } });
const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; return c; });
const crc = (b) => { let c = -1; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8; ih[9] = 6;
fs.writeFileSync(process.argv[2], Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(buf)), chunk('IEND', Buffer.alloc(0))]));
console.log(names.length, '枚', W + 'x' + H);
