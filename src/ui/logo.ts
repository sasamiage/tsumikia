// 題のロゴとアプリの絵。積み木を並べて文字の形にする(絵のファイルは使わない)
const L: string[][] = [
  ['.......##', '##..##.##', '##..##.##', '##..##.##', '.......##', '......##.', '.....###.', '..####...', '..##.....'], // ツ
  ['.#####...', '....####.', '.........', '..####...', '....####.', '.........', '.####....', '...#####.', '......##.'], // ミ
  ['...##....', '...##....', '.########'.slice(0, 9), '...##....', '....##...', '#########', '....##...', '.....##..', '.....##..'], // キ
  ['#########', '#########', '.......##', '...##.##.', '...####..', '...##....', '...##....', '..##.....', '.##......'], // ア
];
export const COL = [['#f0694f', '#d9452f', '#9c2a1c'], ['#f6d078', '#e0a63c', '#a9731c'], ['#6fa8e8', '#3f74c0', '#264a86'], ['#7cc98a', '#4f9a5c', '#2f6a3c']];
const cube = (x: CanvasRenderingContext2D, X: number, Y: number, S: number, c: string[], sh = 0) => {
  const b = Math.max(1, S * 0.14); x.fillStyle = c[1]; x.fillRect(X, Y, S, S); x.fillStyle = c[0]; x.fillRect(X, Y, S, b); x.fillRect(X, Y, b, S); x.fillStyle = c[2]; x.fillRect(X, Y + S - b, S, b); x.fillRect(X + S - b, Y, b, S);
  x.fillStyle = c[0]; x.beginPath(); x.moveTo(X, Y + S); x.lineTo(X + b, Y + S - b); x.lineTo(X, Y + S - b); x.fill(); x.beginPath(); x.moveTo(X + S, Y); x.lineTo(X + S - b, Y + b); x.lineTo(X + S - b, Y); x.fill();
  if (sh) { x.fillStyle = `rgba(20,10,20,${sh})`; x.fillRect(X, Y, S, S); }
};
export function logo(S = 20): HTMLCanvasElement {
  const c = document.createElement('canvas'), D = S * 0.55, gap = S * 1.1, W = 4 * 9 * S + 3 * gap + D + S * 0.6, H = 9 * S + D + S * 1.6; c.width = Math.ceil(W); c.height = Math.ceil(H); const x = c.getContext('2d');
  L.forEach((g, k) => {
    const C = COL[k], ox = S * 0.3 + k * (9 * S + gap), oy = S * 0.3 + [0, 0.7, 0.1, 0.9][k] * S, on = (i: number, j: number) => !!g[j] && g[j][i] === '#';
    // 奥ゆき(右下へ伸ばす)
    for (let q = Math.ceil(D); q > 0; q--) for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) if (on(i, j) && (!on(i + 1, j) || !on(i, j + 1) || !on(i + 1, j + 1))) { x.fillStyle = '#2a1420'; x.fillRect(ox + i * S + q, oy + j * S + q, S, S); }
    for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) if (on(i, j)) cube(x, ox + i * S, oy + j * S, S, C, ((i * 7 + j * 5 + k) % 5) * 0.022);
  });
  return c;
}
/** アプリの絵: 積み木3つ(朱・金・藍) */
export function icon(N = 512, round = true, pad = 0, part = ''): HTMLCanvasElement { // part: 'bg' 地だけ / 'fg' 積み木だけ
  const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), R = N * 0.22; x.save();
  if (round) { x.beginPath(); x.moveTo(R, 0); x.arcTo(N, 0, N, N, R); x.arcTo(N, N, 0, N, R); x.arcTo(0, N, 0, 0, R); x.arcTo(0, 0, N, 0, R); x.closePath(); x.clip(); }
  if (part !== 'fg') { const g = x.createLinearGradient(0, 0, 0, N); g.addColorStop(0, '#f9e3b4'); g.addColorStop(0.55, '#f0c0a0'); g.addColorStop(1, '#c87f78'); x.fillStyle = g; x.fillRect(0, 0, N, N); x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.arc(N * 0.5, N * (pad + 0.42 * (1 - pad * 2)), N * 0.3 * (1 - pad * 2), 0, 7); x.fill(); } if (part === 'bg') { x.restore(); return c; }
  const k = (N * (1 - pad * 2)) / 512, X0 = N * pad, iso = (cx: number, cy: number, s: number, C: string[]) => {
    const X = X0 + cx * k, Y = X0 + cy * k, w = s * k, h = s * 0.5 * k, q = (p: number[][], f: string) => { x.fillStyle = f; x.beginPath(); p.forEach((v, i) => (i ? x.lineTo(v[0], v[1]) : x.moveTo(v[0], v[1]))); x.closePath(); x.fill(); };
    const T = [X, Y - h * 2], Rr = [X + w, Y - h], Bt = [X, Y], Lf = [X - w, Y - h], d = w * 1.12; q([T, Rr, Bt, Lf], C[0]); q([Lf, Bt, [X, Y + d], [X - w, Y - h + d]], C[1]); q([Bt, Rr, [X + w, Y - h + d], [X, Y + d]], C[2]);
    x.strokeStyle = 'rgba(255,255,255,.45)'; x.lineWidth = Math.max(1, 5 * k); x.lineJoin = 'round'; x.beginPath(); x.moveTo(Lf[0], Lf[1]); x.lineTo(Bt[0], Bt[1]); x.lineTo(Rr[0], Rr[1]); x.moveTo(Bt[0], Bt[1]); x.lineTo(X, Y + d); x.stroke();
  };
  x.fillStyle = 'rgba(80,30,40,.22)'; x.beginPath(); x.ellipse(X0 + 256 * k, X0 + 428 * k, 190 * k, 46 * k, 0, 0, 7); x.fill(); iso(166, 330, 86, COL[2]); iso(346, 330, 86, COL[1]); iso(256, 188, 86, COL[0]); x.restore(); return c;
}
