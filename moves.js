// 움직임 모음. 좌표 원점은 화면 가운데. S.lb는 샷 안에서 지난 박자, S.sb는 박자마다 꺾이는 값
import { clamp, lerp, outX, inX, out3, inOut, over, hash, shape, put, rows, layer, cover } from './engine.js';
const TAU = Math.PI * 2, F = (S, i) => i === S.key ? S.pal.ac : S.pal.fg, ease = S => S.th.speed === 'flow' ? inOut : outX;
const fit = (s, w, h) => Math.min(w / s.W, h / s.H); // 상자 안에 들어가는 em 크기
const memo = (S, id, fn) => { const m = S.shot.memo ||= {}, k = id + S.W + 'x' + S.H + S.P.theme; return m[k] ||= fn(); };

/* 1. 여정: 단어를 하나의 평면에 이어 붙이고 카메라가 박자마다 다음 단어로 꺾어 들어간다 */
// 여러 배치를 만들어 보고 화면을 가장 잘 채우면서 방향이 꺾이는 것을 고른다
function world(S) {
  let best = null, bv = -1; const N = S.words.length < 3 ? 14 : 48;
  for (let i = 0; i < N; i++) { const w = arrange(S, S.seed * 100 + i), [a, b, c, d] = w.b, k = Math.min(S.W / (c - a), S.H / (d - b)), ink = w.A.reduce((v, q) => v + q.w * q.h, 0) * k * k / (S.W * S.H), turns = w.A.filter((q, j) => j && Math.abs(q.r - w.A[j - 1].r) > .1).length, sizes = Math.min(...w.A.map(q => q.h)) / Math.max(...w.A.map(q => q.h)), tilt = w.A.filter(q => Math.abs(Math.cos(q.r) + 1) < .1).length, v = ink + Math.min(.3, turns * .13) + Math.min(.3, sizes) * .5 - tilt * .25; if (v > bv) { bv = v; best = w; } }
  return best;
}
function arrange(S, seed) {
  const { words, f, w0, w1, key } = S, A = [], box = q => { const v = Math.abs(Math.sin(q.r)) > .5, w = v ? q.h : q.w, h = v ? q.w : q.h; return [q.x - w / 2, q.y - h / 2, q.x + w / 2, q.y + h / 2]; }, clash = q => { const a = box(q); return A.some(p => { const b = box(p); return a[0] < b[2] - 1 && a[2] > b[0] + 1 && a[1] < b[3] - 1 && a[3] > b[1] + 1; }); };
  words.forEach((str, i) => {
    const s = shape(str, f, i === key ? w1 : hash(seed, i, 2) > .45 ? w1 : lerp(w0, w1, .25)); if (!i) { const h = 100; A.push({ s, x: 0, y: 0, r: 0, h, w: h * s.W / s.H }); return; }
    const P = A[i - 1], c = Math.cos(P.r), n = Math.sin(P.r), loc = (lx, ly) => [P.x + lx * c - ly * n, P.y + lx * n + ly * c], g = 9, tries = [];
    const under = (k, al, up) => { let w = P.w * k, h = w * s.H / s.W; const hh = clamp(h, P.h * .42, P.h * 2.1); w *= hh / h; h = hh; const [x, y] = loc(al * (P.w - w) / 2, (up ? -1 : 1) * (P.h / 2 + g + h / 2)); return { s, x, y, r: P.r, w, h }; };
    const side = (k, al) => { const h = P.h * k, w = h * s.W / s.H, [x, y] = loc(P.w / 2 + g * 1.6 + w / 2, al * (P.h - h) / 2); return { s, x, y, r: P.r, w, h }; };
    const turn = (d, k, al) => { const h = P.h * k, w = h * s.W / s.H, [x, y] = loc(P.w / 2 + g + h / 2, d * al * (w - P.h) / 2); return { s, x, y, r: P.r + d * Math.PI / 2, w, h }; };
    const h = hash(seed, i, 9); const all = [() => turn(1, .8, 1), () => under(1, 1), () => side(.55, 1), () => turn(-1, .8, 1), () => under(.62, -1), () => side(1, 1), () => under(1.5, -1), () => side(.55, -1)], st = Math.floor(h * all.length); for (let j = 0; j < all.length; j++) tries.push(all[(st + j) % all.length]());
    let q = tries.find(t => !clash(t)); if (!q) { const bs = A.map(box), x0 = Math.min(...bs.map(b => b[0])), x1 = Math.max(...bs.map(b => b[2])), y1 = Math.max(...bs.map(b => b[3])), w = x1 - x0; q = { s, r: 0, w, h: w * s.H / s.W, x: (x0 + x1) / 2 }; q.y = y1 + g + q.h / 2; } A.push(q);
  });
  const bs = A.map(box), b = [Math.min(...bs.map(q => q[0])), Math.min(...bs.map(q => q[1])), Math.max(...bs.map(q => q[2])), Math.max(...bs.map(q => q[3]))]; return { A, b };
}
function journey(c, S) {
  const { W, H, hits, t, words, len, lt } = S, { A, b } = memo(S, 'w', () => world(S)), n = A.length, E = ease(S);
  const view = q => ({ x: q.x, y: q.y, r: -q.r, z: Math.log(Math.min(W * .8 / q.w, H * .5 / q.h)) }), all = { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, r: 0, z: Math.log(Math.min(W * .86 / (b[2] - b[0]), H * .84 / (b[3] - b[1]))) };
  const pts = A.map((q, i) => ({ t: hits[i] - .06, v: view(q) })), rev = Math.max(hits[n - 1] + Math.min(S.beat, (S.shot.t1 - hits[n - 1]) * .42), S.shot.t1 - Math.max(1.5, S.beat * 2.4)); if (n > 1) pts.push({ t: rev, v: all, rev: 1 });
  let v = pts[0].v; for (let i = 1; i < pts.length; i++) { if (t < pts[i].t) break; const d = Math.min(pts[i].rev ? .75 : .5, ((pts[i + 1]?.t ?? S.shot.t1) - pts[i].t) * .9) * (S.th.speed === 'flow' ? 1.35 : 1), p = E(clamp((t - pts[i].t) / Math.max(.12, d))), a = v, q = pts[i].v; v = { x: lerp(a.x, q.x, p), y: lerp(a.y, q.y, p), r: lerp(a.r, q.r, p), z: lerp(a.z, q.z, p) - (pts[i].rev ? 0 : Math.sin(p * Math.PI) * .16) }; }
  const z = Math.exp(v.z + .06 * lt / len), wob = Math.sin(lt * 1.1 + S.seed) * .018; c.save(); c.scale(z, z); c.rotate(v.r + wob); c.translate(-v.x, -v.y);
  A.forEach((q, i) => { const p = t - hits[i]; if (p < -.05) return; const k = i % 3, m = p + .05; c.save(); c.translate(q.x, q.y); c.rotate(q.r);
    if (k === 0) { c.beginPath(); c.rect(-q.w, -q.h / 2 - 3, q.w * 2, q.h + 6); c.clip(); }
    put(c, q.s, 0, 0, q.w, q.h, { fill: F(S, i), each: m > 1.1 ? null : (j, N) => { const d = m - j * Math.min(.035, .16 / N), e = E(clamp(d / .42)); return k === 0 ? [0, 1.1 * (1 - e), 0, 1, 1, d < 0 ? 0 : 1] : k === 1 ? [-.6 * (1 - e), 0, 0, 1 + 1.4 * (1 - e), 1, clamp(d / .05)] : [0, 0, (1 - e) * .5, Math.max(.01, e), 2 - e, clamp(d / .04)]; } }); c.restore(); });
  c.restore();
}

/* 2. 임팩트: 박자마다 한 단어가 화면을 통째로 차지한다. 등장 방식이 매번 다르다 */
function impact(c, S) {
  const { W, H, words, pal } = S, i = S.cur, p = S.t - S.hits[i], d = (S.hits[i + 1] ?? S.shot.t1) - S.hits[i], inv = i % 2 && !S.shot.pic, fg = inv ? pal.bg : i === S.key ? pal.ac : pal.fg, k = (i + S.seed) % 5; if (inv) { c.fillStyle = pal.fg; c.fillRect(-W * 2, -H * 2, W * 4, H * 4); }
  const drift = 1 + .13 * p / d, s = shape(words[i], S.f, S.w1), e = outX(p / .3), bw = W * .9, nat = bw * s.H / s.W; c.scale(drift, drift);
  if (k === 0) { const h = Math.min(H * .84, Math.max(nat, H * .7)); put(c, s, 0, H * .42 * (1 - e), bw, h * Math.max(.02, e), { fill: fg }); }
  else if (k === 1) { const w = Math.min(bw, H * .62 * s.W / s.H); put(c, s, 0, 0, w, null, { fill: fg, each: (j, n) => { const q = p - j * Math.min(.05, d * .35 / n), v = outX(q / .26); return [0, 0, 0, lerp(.02, 1, v), lerp(2.6, 1, v), q < 0 ? 0 : 1]; } }); }
  else if (k === 2) { const w = Math.min(bw, H * .34 * s.W / s.H), h = w * s.H / s.W, n = 5; for (let j = n; j >= 0; j--) { const y = (j - 0) * h * .62 * outX((p - j * .02) / .45); for (const g of j ? [-1, 1] : [1]) put(c, s, 0, g * y, w, h, { fill: j ? null : fg, stroke: j ? fg : null, lw: S.u * .0022, alpha: j ? .75 - j * .11 : 1 }); } }
  else if (k === 3) { const ww = lerp(S.w0, S.w1, outX(p / (d * .8))), q = shape(words[i], S.f, ww), w = Math.min(bw, H * .7 * q.W / q.H) * lerp(.72, 1, outX(p / (d * .8))); put(c, q, 0, 0, w, null, { fill: fg }); }
  else { const z = lerp(4.5, 1, e), w = Math.min(bw, H * .72 * s.W / s.H); c.rotate((1 - e) * (i % 2 ? .35 : -.35)); put(c, s, 0, 0, w * z, null, { fill: fg, alpha: clamp(p / .06) }); }
}

/* 3. 아코디언: 줄마다 폭은 꽉 차고 높이가 박자를 따라 서로 밀고 당긴다 */
function accordion(c, S) {
  const { W, H, words } = S, R = memo(S, 'a', () => { let r = rows(words, S.f, S.w1, S.tall ? 2.2 : 4.2); return r.length === 1 && words.length === 1 ? [[0], [0], [0]] : r.length === 1 ? words.map((_, i) => [i]) : r; }), n = R.length, L = R.map(r => r.map(i => words[i]).join(' ')), first = R.map(r => r[0]), rep = words.length === 1;
  const act = b => { if (rep) return ((b % n) + n) % n; const t = S.shot.t0 + b * S.beat; let a = 0; first.forEach((i, j) => { if (S.hits[i] <= t + .02) a = j; }); const done = S.hits[words.length - 1] < t - S.beat * .5; return done ? (b % (n + 1)) : a; }, b = Math.floor(S.lb), e = ease(S)(clamp(S.fr / (S.th.speed === 'flow' ? 1 : .6))), wt = (a, j) => a === n ? 1 : j === a ? 1 : .17, end = S.rem < S.beat * 1.1 && S.len > S.beat * 3;
  const raw = L.map((_, j) => { const p = b > 0 ? wt(act(b - 1), j) : j ? .02 : 1, q = end ? 1 : wt(act(b), j); return lerp(p, q, e); }), sum = raw.reduce((a, v) => a + v, 0), hh = H * .92, g = H * .018, use = hh - g * (n - 1); let y = -hh / 2;
  L.forEach((str, j) => { const h = raw[j] / sum * use, i0 = R[j][0], on = rep || S.t >= S.hits[i0] - .03, s = shape(str, S.f, lerp(S.w0 + 150, S.w1, clamp(raw[j]))); if (on && h > 2) put(c, s, 0, y + h / 2, W * .93, h, { fill: R[j].includes(S.key) && (!rep || j === act(b)) ? S.pal.ac : S.pal.fg }); y += h + g; });
}

/* 4. 드럼: 단어가 원통 면에 새겨져 박자마다 한 칸씩 굴러 정면으로 온다 */
function drum(c, S) {
  const { W, H, words } = S, n = words.length, R = H * .56, st = .78, step = Math.max(.25, S.shot.step), pos = Math.min(n - 1 + Math.max(0, (S.lb - (n - 1) * step)) , 1e9), q = S.lb / step, fl = Math.floor(q), e = ease(S)(clamp((q - fl) / .75)), at = fl - 1 + e, cyc = n < 3 ? 3 * n : n, it = [];
  for (let j = Math.floor(at) - 2; j <= at + 3; j++) { const a = (j - at) * st; if (Math.abs(a) > 1.5) continue; it.push([a, ((j % n) + n) % n]); } it.sort((a, b) => Math.abs(b[0]) - Math.abs(a[0])); c.rotate(-.07 + .14 * S.lt / S.len); c.scale(1 + .08 * S.lt / S.len, 1 + .08 * S.lt / S.len);
  for (const [a, i] of it) { const v = Math.cos(a), f = clamp(1 - Math.abs(a) / .6), s = shape(words[i], S.f, lerp(S.w0, S.w1, f)), k = Math.min(fit(s, W * .88, R * .84), H * .7); put(c, s, 0, R * Math.sin(a) * 1.02, s.W * k * lerp(.82, 1, v), s.H * k * v, { fill: f > .5 ? F(S, i) : S.pal.dim, alpha: clamp(v * 1.6) }); }
}

/* 5. 터널: 글자 윤곽이 겹겹이 다가와 화면을 뚫고 지나간다 */
function tunnel(c, S) {
  const { W, H, words } = S, i = S.shot.step < 1 || words.length > S.shot.nb ? S.key : S.cur, s = shape(words[i], S.f, S.w1), k0 = fit(s, W * .42, H * .26), n = 15, q = S.sb * .8 + S.lb * .2, fr = q % 1;
  for (let j = n; j >= 0; j--) { const d = j + fr - 1, z = 1.27 ** d; if (z * s.W * k0 > W * 9) continue; c.save(); c.rotate(Math.sin(S.lt * .8 + S.seed) * .035 * d); const a = clamp(d < 0 ? 1 + d : 1) * clamp((n - d) / 6); if (j) put(c, s, 0, 0, s.W * k0 * z, null, { fill: null, stroke: j % 3 === 2 ? S.pal.ac : S.pal.fg, lw: S.u * .0016 * (1 + d * .16), alpha: a * .85 }); c.restore(); }
  const p = S.t - S.hits[i], e = over(p / .3); put(c, s, 0, 0, s.W * k0 * lerp(.4, 1, e), null, { fill: F(S, i) });
}

/* 6. 물결: 문장이 가로로 흐르고 화면 전체가 파도처럼 휜다 */
function wave(c, S) {
  const { W, H, words, k } = S, str = words.join(' ') + '  ', n = S.tall ? 9 : 5, rh = H * 1.12 / n, foc = n >> 1;
  const L = layer(S, 0, x => { for (let r = 0; r < n; r++) { const on = r === foc, s = shape(str, S.f, on ? S.w1 : S.w0), h = rh * .82, w = h * s.W / s.H, dir = r % 2 ? 1 : -1, off = ((S.sb * .16 * W + S.lt * W * .05) * dir + r * w * .37) % w; for (let X = -W / 2 - w * 1.5 + off; X < W / 2 + w; X += w + h * .45) put(x, s, X + w / 2, (r - (n - 1) / 2) * rh, w, h, { fill: on ? S.pal.fg : S.pal.dim }); } });
  const cols = 72, sw = W / cols, amp = H * (.05 + .05 * S.str) * (1 + .5 * S.kick), g = Math.ceil(sw * k) / k; for (let j = 0; j < cols; j++) { const a = j / cols * TAU * 1.1 + S.lt * 2.1, y = Math.sin(a) * amp, sy = 1 + .22 * Math.cos(a); c.drawImage(L, j * sw * k, 0, sw * k, H * k, -W / 2 + j * sw, -H * sy / 2 + y, g + .6, H * sy); }
}

/* 7. 흩어짐: 글자가 깊은 곳에서 날아와 제자리에 꽂히고, 끝에는 화면 밖으로 터진다 */
function scatter(c, S) {
  const { W, H, words } = S, B = memo(S, 'b', () => lines(S, words, W * .86, H * .74, S.w1, S.tall ? 2.6 : 5)), out = S.shot.last ? 0 : inX(clamp(1 - S.rem / .42)); let g = 0; c.scale(1 + .08 * S.lt / S.len, 1 + .08 * S.lt / S.len); c.rotate(.03 * Math.sin(S.lt * .9 + S.seed));
  for (const q of B) { const p0 = S.t - S.hits[q.i] + .22, id = q.i; put(c, q.s, q.x, q.y, q.w, q.h, { fill: F(S, q.i), each: (j, n) => { const a = hash(S.seed, id, j) * TAU, r = 1.5 + 3 * hash(S.seed, id, j, 5), p = p0 - j * .02, e = (S.th.speed === 'flow' ? out3 : outX)(clamp(p / .4)), m = (1 - e) + out * 1.6, z = Math.exp((hash(id, j, 8) > .5 ? 1.5 : -1.4) * (1 - e) + 1.3 * out); return [Math.cos(a) * r * m, Math.sin(a) * r * m, (hash(id, j, 3) - .5) * 5 * m, z, z, p < 0 ? 0 : clamp(p / .1) * (1 - out * .5)]; } }); g++; }
}
// 줄 단위로 크기를 맞춘 문장 묶음
function lines(S, words, bw, bh, wt, per, gap = .2, same) {
  const R = rows(words, S.f, wt, per), sh = R.map(r => r.map(i => shape(words[i], S.f, wt))), wid = sh.map(r => r.reduce((a, s) => a + s.W, 0) + .3 * (r.length - 1)), mx = Math.max(...wid), ks = wid.map(w => same ? bw / mx : Math.min(bw / w, bw / mx * 1.9)), hs = R.map((r, j) => Math.max(...sh[j].map(s => s.H)) * ks[j]), G = same ? .32 * bw / mx : S.u * .03, tot = hs.reduce((a, b) => a + b, 0) + G * (R.length - 1), z = Math.min(1, bh / tot), o = []; let y = -tot * z / 2;
  R.forEach((r, j) => { let x = -wid[j] * ks[j] * z / 2; r.forEach((i, q) => { const s = sh[j][q], w = s.W * ks[j] * z, h = s.H * ks[j] * z; o.push({ i, s, x: x + w / 2, y: y + hs[j] * z / 2, w, h, line: j, x0: x }); x += w + .3 * ks[j] * z; }); y += (hs[j] + G) * z; }); return o;
}

/* 8. 굵기 파도: 가변 글꼴의 굵기가 글자마다 박자를 타고 지나간다 */
function weight(c, S) {
  const { W, H, words, f, w0, w1 } = S, R = memo(S, 'g', () => rows(words, f, 500, S.tall ? 2.3 : 3.8)), n = R.length, tr = -.03; let id = 0; const L = R.map(r => { const o = []; r.forEach((i, j) => { if (j) o.push([' ', i, 0]); [...words[i]].forEach((ch, q) => { const p = S.t - S.hits[i], d = Math.sin((S.sb + S.lb) * .5 * Math.PI - id * .55) * .5 + .5; id++; o.push([ch, i, clamp(p / .12) * lerp(w0, w1, clamp(d * .85 + .4 * S.kick)), p - q * .03]); }); }); return o; });
  const M = L.map(o => { let x = 0; const a = o.map(([ch, i, w]) => { if (ch === ' ') { x += .26; return null; } const s = shape(ch, f, Math.max(w0, w)), sx = lerp(.86, 1.12, clamp((w - w0) / (w1 - w0))), q = { s, x: x + s.ch[0].a * sx / 2, sx, w: s.ch[0].a * sx }; x += q.w + tr; return q; }); return { a, w: x }; }), mw = memo(S, 'gm', () => Math.max(...R.map(r => shape(r.map(i => words[i]).join(' '), f, w1).W * 1.14))), z = Math.min(W * .88 / mw, H * .8 / (n * 1.06)); c.scale(1 + .06 * S.lt / S.len, 1 + .06 * S.lt / S.len);
  M.forEach((m, j) => { let q = 0; m.a.forEach((g, t) => { if (!g) return; const [ch, i, w, p] = L[j][t]; if (p < 0) return; const e = over(p / .3), h = g.s.H * z; put(c, g.s, (g.x - m.w / 2) * z, ((j - (n - 1) / 2) * 1.06 + .5 * (1 - e) + ((g.s.D - g.s.A) / 2 + .37)) * z, g.s.W * g.sx * z, h * clamp(e, .05, 1.3), { fill: F(S, i) }); }); });
}

/* 9. 절단: 글자를 가로로 잘라 어긋냈다가 박자에 맞춰 붙인다 */
function slices(c, S) {
  const { W, H, words, k } = S, one = words.length > S.shot.nb, i = one ? S.key : S.cur, p = S.t - S.hits[i], s = shape(words[i], S.f, S.w1), w = Math.min(W * .9, H * .7 * s.W / s.H), h = Math.min(H * .8, Math.max(w * s.H / s.W, H * .46)), n = 8;
  const L = layer(S, 0, x => put(x, s, 0, 0, w, h, { fill: F(S, i) })), b = Math.floor(S.lb * 2), e = outX((S.lb * 2 - b) / .7), am = (x, j) => { const r = (hash(S.seed, x, j) - .5); return (x % 2 ? .06 : 1) * r * W * .55; }; c.scale(1 + .05 * p, 1 + .05 * p);
  for (let j = 0; j < n; j++) { const y = H * j / n, dx = lerp(b ? am(b - 1, j) : (j % 2 ? 1 : -1) * W, S.rem < S.beat * .5 && S.shot.last ? 0 : am(b, j), e); c.drawImage(L, 0, Math.floor(y * k), W * k, Math.ceil(H / n * k), -W / 2 + dx, -H / 2 + Math.floor(y * k) / k, W, Math.ceil(H / n * k) / k); }
}

/* 10. 고리: 문장이 원을 따라 돌고 가운데 단어가 숨 쉰다 */
function ring(c, S) {
  const { W, H, u, words } = S, str = words.join(' ') + '   ', s = shape(words[S.key], S.f, lerp(S.w0, S.w1, .35 + .65 * S.pulse));
  for (const [R, sz, d, wt] of [[S.tall ? .46 : .43, .09, 1, .5], [S.tall ? .74 : .66, .15, -1, 1], [S.tall ? 1.05 : .95, .22, 1, .15]]) { const r = u * R, e = out3((S.lt - R * .3) / .5), rot = (S.sb * .22 + S.lt * .12) * d + R * 5, z = shape(str, S.f, lerp(S.w0, S.w1, wt)), em = u * sz, len = z.ch.reduce((a, q) => a + q.a - .02, 0) * em, rep = Math.max(1, Math.round(TAU * r / len)), kk = TAU * r / (len * rep); for (let m = 0; m < rep; m++) { let x = 0; for (const q of z.ch) { const a = (m * len + (x + q.a / 2) * em) * kk / r + rot; x += q.a - .02; if (q.c === ' ') continue; const X = Math.sin(a) * r * lerp(1.5, 1, e), Y = -Math.cos(a) * r * lerp(1.5, 1, e); if (Math.abs(X) > W * .62 || Math.abs(Y) > H * .62) continue; const g = shape(q.c, S.f, z.w); put(c, g, X, Y, g.W * em, null, { rot: a, fill: wt === 1 ? S.pal.fg : S.pal.dim, alpha: e }); } } }
  const kz = fit(s, u * .6, u * .3) * over(S.lt / .35); put(c, s, 0, 0, s.W * kz, null, { fill: S.pal.ac });
}

/* 11. 기둥: 문장을 감은 원통 여러 줄이 엇갈려 돈다 */
function cylinder(c, S) {
  const { W, H, words } = S, str = words.join(' ') + '  ', n = S.tall ? 7 : 4, rh = H * .98 / n, R = W * (S.tall ? .56 : .46); c.rotate(-.07 + .03 * Math.sin(S.lt * .7));
  for (const back of [1, 0]) for (let r = 0; r < n; r++) { const s = shape(str, S.f, r % 2 ? S.w1 : lerp(S.w0, S.w1, .6)), em = rh * .92 / s.H, d = r % 2 ? 1 : -1, len = s.ch.reduce((a, q) => a + q.a - .03, 0) * em, rep = Math.max(1, Math.round(TAU * R / len)), kk = TAU * R / (len * rep), rot = (S.sb * .3 + S.lt * .18) * d + r, inn = out3((S.lt - r * .05) / .4);
    for (let m = 0; m < rep; m++) { let x = 0; for (const q of s.ch) { const a = ((m * len + (x + q.a / 2) * em) * kk / R + rot) % TAU; x += q.a - .03; if (q.c === ' ') continue; const z = Math.cos(a); if ((z < 0) !== !!back) continue; const g = shape(q.c, S.f, s.w), y = (r - (n - 1) / 2) * rh; put(c, g, Math.sin(a) * R, y, g.W * em * kk * z, g.H * em * (1 + .1 * z) * inn, { fill: back ? S.pal.dim : S.pal.fg, alpha: back ? .28 : clamp(.25 + z * 1.4) }); } } }
}

/* 12. 가름: 위아래로 갈라진 글자가 반대로 미끄러지다 맞물리며 다음 단어로 바뀐다 */
function splitter(c, S) {
  const { W, H, words } = S, i = S.cur, p = S.t - S.hits[i], d = (S.hits[i + 1] ?? S.shot.t1) - S.hits[i], a = outX(p / Math.min(.4, d * .7)), z = i < words.length - 1 ? inX(clamp(1 - (d - p) / Math.min(.16, d * .3))) : 0, s = shape(words[i], S.f, S.w1), w = Math.min(W * .92, H * .74 * s.W / s.H), h = clamp(w * s.H / s.W, H * .5, H * .8);
  for (const up of [1, -1]) { c.save(); c.beginPath(); c.rect(-W * 2, up > 0 ? -H * 2 : 0, W * 4, H * 2); c.clip(); put(c, s, up * W * (1.05 * (1 - a) - 1.05 * z) + up * (S.fr - .5) * W * .012, 0, w, h, { fill: F(S, i) }); c.restore(); }
}

/* 13. 문장 묶음: 줄이 차례로 밀려 들어와 한 덩어리로 맞춰진다 */
function block(c, S) {
  const { W, H, words } = S, B = memo(S, 'k', () => lines(S, words, W * .88, H * .8, S.w1, S.tall ? 2.4 : 4.6)), E = ease(S), z = 1 + .07 * S.lt / S.len; c.scale(z, z);
  for (const q of B) { const p = S.t - S.hits[q.i] + .04; if (p < 0) continue; const e = E(clamp(p / (S.th.speed === 'flow' ? .9 : .45))); c.save(); c.beginPath(); c.rect(-W, q.y - q.h / 2 - 2, W * 2, q.h + 4); c.clip(); const s = shape(words[q.i], S.f, lerp(S.w0, S.w1, e)); put(c, s, q.x + (q.line % 2 ? -1 : 1) * W * .5 * (1 - e), q.y, q.w * lerp(1.5, 1, e), q.h, { fill: F(S, q.i), alpha: clamp(p / .1) }); c.restore(); }
}

/* 14. 숨: 가는 글자가 하나씩 떠올라 천천히 굵어지고 자간이 모인다 */
function swell(c, S) {
  const { W, H, words } = S, B = memo(S, 's', () => lines(S, words, W * (S.tall ? .8 : .72), H * .6, S.w1, S.tall ? 3 : 6, .2, true)), z = 1 + .09 * S.lt / S.len; c.scale(z, z);
  for (const q of B) { const p = S.t - S.hits[q.i]; if (p < 0) continue; const s = shape(words[q.i], S.f, lerp(S.w0, S.w1, inOut(clamp(p / (S.beat * 3))))), sp = .5 * (1 - out3(p / 1.4)); put(c, s, q.x, q.y, q.w, q.h, { fill: F(S, q.i), each: (j, n) => { const e = out3((p - j * .09) / .9); return [(j - (n - 1) / 2) * sp * .5, .25 * (1 - e), 0, 1, 1, e]; } }); }
}

/* 그림 1. 창: 글자 모양 창으로 그림이 보이다가, 카메라가 글자 안으로 들어간다 */
function windowIn(c, S) {
  const { W, H, words, shot, k } = S, s = shape(words[S.key], S.f, 900), e = outX(S.lt / .5), w = Math.min(W * .94, H * .86 * s.W / s.H), h = S.tall ? Math.max(w * s.H / s.W, H * .34) : clamp(w * s.H / s.W, H * .55, H * .9), go = inX(clamp(1 - (S.rem - .05) / Math.min(1, S.len * .4))), z = lerp(1.35, 1, e) * Math.exp(4.2 * go), ch = s.ch[Math.floor(s.ch.length / 2)], ox = (ch.x + ch.a * .32 - (s.L + s.R) / 2) / s.W * w * go;
  const L = layer(S, 1, x => { x.save(); x.scale(z, z); put(x, s, -ox, 0, w, h, { fill: '#fff' }); x.restore(); if (go > .72) { x.globalAlpha = clamp((go - .72) / .2); x.fillStyle = '#fff'; x.fillRect(-W, -H, W * 2, H * 2); x.globalAlpha = 1; } x.globalCompositeOperation = 'source-in'; cover(x, shot.pic, -W / 2, -H / 2, W, H, 1.18 - .1 * S.lt / S.len + .03 * S.kick); }); c.drawImage(L, -W / 2, -H / 2, W, H);
}
/* 그림 2. 띠: 그림이 세로 띠로 박자마다 꽂히고, 글자가 띠 사이를 가로지른다 */
function strips(c, S) {
  const { W, H, words, shot, k } = S, n = S.tall ? 4 : 6, L = layer(S, 1, x => cover(x, shot.pic, -W / 2, -H / 2, W, H, 1.14 - .06 * S.lt / S.len)), sw = W / n, i = words.length > shot.nb ? S.key : S.cur, s = shape(words[i], S.f, S.w1), p = S.t - S.hits[i];
  for (let j = 0; j < n; j++) { const e = outX((S.lt - j * S.beat * .13) / .4), dy = (j % 2 ? 1 : -1) * H * (1 - e) + (j % 2 ? 1 : -1) * H * .02 * Math.sin(S.sb * Math.PI / 2); c.drawImage(L, Math.floor(j * sw * k), 0, Math.ceil(sw * k), H * k, -W / 2 + j * sw, -H / 2 + dy, sw + .6, H); }
  const e = outX(p / .3), w = Math.min(W * .92, H * .6 * s.W / s.H), X = (i % 2 ? 1 : -1) * W * (1 - e); const T = x => put(x, s, X, 0, w, null, { fill: '#fff' }); c.save(); c.globalCompositeOperation = 'difference'; T(c); c.restore();
}
/* 그림 3. 틈: 그림이 가는 틈에서 열리며 글자를 좌우로 밀어낸다 */
function aperture(c, S) {
  const { W, H, words, shot } = S, e = (S.th.speed === 'flow' ? inOut : outX)(clamp((S.lt - S.beat * .5) / (S.beat * 1.1))), o = inX(clamp(1 - S.rem / .3)), vert = S.tall, f = lerp(.004, vert ? .5 : .46, e) + (1.1 - .46) * o, half = Math.ceil(words.length / 2), G = [words.slice(0, half).join(' '), words.slice(half).join(' ')];
  const w = vert ? W : W * f, h = vert ? H * f : H; c.save(); c.beginPath(); c.rect(-w / 2, -h / 2, w, h); c.clip(); cover(c, shot.pic, -W / 2, -H / 2, W, H, 1.2 - .12 * e); c.restore();
  G.forEach((str, j) => { if (!str) return; const s = shape(str, S.f, S.w1), g = j ? 1 : -1, sp = (vert ? H : W) * (1 - f) / 2; if (sp < 8) return; if (vert) { const kk = fit(s, W * .88, H * .17); put(c, s, 0, g * (h / 2 + sp / 2), s.W * kk, null, { fill: S.pal.fg }); } else { const kk = Math.min(H * .84 / s.W, W * .2 / s.H, sp * .8 / s.H); c.save(); c.translate(g * (w / 2 + sp / 2), 0); c.rotate(g * Math.PI / 2 * 1); put(c, s, 0, 0, s.W * kk, null, { fill: S.pal.fg }); c.restore(); } });
}

export const MOVES = {
  journey: { draw: journey, label: '카메라 여정', many: 1 }, accordion: { draw: accordion, label: '아코디언' }, impact: { draw: impact, label: '한 단어씩 임팩트', many: 1, max: 8 }, drum: { draw: drum, label: '굴러가는 드럼', many: 1 },
  weight: { draw: weight, label: '굵기 파도' }, scatter: { draw: scatter, label: '흩어짐과 모임', blur: 1 }, block: { draw: block, label: '맞물리는 문장' }, swell: { draw: swell, label: '천천히 굵어지기' },
  slices: { draw: slices, label: '절단', blur: 1 }, splitter: { draw: splitter, label: '위아래 가름', max: 8 }, tunnel: { draw: tunnel, label: '터널', blur: 1 }, wave: { draw: wave, label: '물결' }, ring: { draw: ring, label: '회전 고리' }, cylinder: { draw: cylinder, label: '도는 기둥' },
  window: { draw: windowIn, label: '글자 창', pic: 1 }, strips: { draw: strips, label: '그림 띠', pic: 1 }, aperture: { draw: aperture, label: '열리는 틈', pic: 1 },
};
export const PIC_MOVES = ['window', 'strips', 'aperture'];
// 문장 전체를 순서대로 읽을 수 있는 움직임
export const SENTENCE = ['journey', 'accordion', 'impact', 'drum', 'weight', 'scatter', 'block', 'swell'];
