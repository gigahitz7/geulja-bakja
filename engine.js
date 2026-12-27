// 글자박자 엔진: 시간 t 하나로 한 프레임을 그린다. 미리보기와 MP4가 같은 함수를 쓴다.
// 문구를 박자에 배치해 샷 목록을 만들고, 샷마다 moves.js의 움직임 하나를 맡긴다.
import { THEMES } from './themes.js';
import { MOVES, PIC_MOVES, SENTENCE } from './moves.js';

export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, p) => a + (b - a) * p;
export const outX = p => p >= 1 ? 1 : 1 - 2 ** (-10 * clamp(p));
export const inX = p => p <= 0 ? 0 : 2 ** (10 * clamp(p) - 10);
export const out3 = p => 1 - (1 - clamp(p)) ** 3;
export const inOut = p => { p = clamp(p); return p < .5 ? 8 * p ** 4 : 1 - (-2 * p + 2) ** 4 / 2; };
export const over = p => { p = clamp(p) - 1; return 1 + 2.1 * p ** 3 + 1.1 * p ** 2; };
export const hash = (...a) => { let h = 2166136261; for (const x of a) { h ^= Math.round(x * 7919 + 13) | 0; h = Math.imul(h, 16777619); h ^= h >>> 13; } h = Math.imul(h ^ (h >>> 15), 2246822507); return ((h >>> 0) % 100003) / 100003; };
export const split = s => s.trim().split(/\s+/).filter(Boolean);
export function keyIndex(words, key) { if (key) { const i = words.findIndex(w => w.includes(key) || key.includes(w)); if (i >= 0) return i; } let k = 0; words.forEach((w, i) => { if (w.length > words[k].length) k = i; }); return k; }

/* ---------- 글자 모양: 가변 굵기와 실제 획 크기 ---------- */
const EM = 200, mc = document.createElement('canvas').getContext('2d'), cache = new Map();
export const FAM = { sans: ["'Pretendard Variable'", 'sans-serif', -.035], serif: ["'Noto Serif KR Variable'", 'serif', -.04], hahm: ["'Hahmlet Variable'", 'serif', -.045] };
export const css = (f, w, px = EM) => `${Math.round(w)} ${px}px ${FAM[f][0]}, ${FAM[f][1]}`;
export const clearMeasure = () => cache.clear();
// 단위는 글자 크기(em). L, R, A, D는 획이 실제로 닿는 가장자리
export function shape(str, f, w) {
  w = Math.round(clamp(w, f === 'serif' ? 200 : 100, 900) / 20) * 20; const id = f + w + str; let s = cache.get(id); if (s) return s;
  mc.font = css(f, w); mc.textBaseline = 'alphabetic'; mc.textAlign = 'left'; const cs = [...str], tr = FAM[f][2]; let x = 0, L = 1e9, R = -1e9, A = -1e9, D = -1e9; const ch = [];
  for (const c of cs) { const m = mc.measureText(c), a = m.width / EM; ch.push({ c, x, a }); if (c !== ' ') { L = Math.min(L, x - m.actualBoundingBoxLeft / EM); R = Math.max(R, x + m.actualBoundingBoxRight / EM); A = Math.max(A, m.actualBoundingBoxAscent / EM); D = Math.max(D, m.actualBoundingBoxDescent / EM); } x += a + tr; }
  if (R < L) { L = 0; R = x || .3; A = .8; D = .1; } s = { str, f, w, ch, L, R, A, D, W: R - L, H: A + D }; if (cache.size > 6000) cache.clear(); cache.set(id, s); return s;
}
// 획 상자를 (cx, cy, bw, bh)에 꼭 맞춘다. bh를 생략하면 비율을 지킨다. each(i, n) → [dx, dy, 회전, sx, sy, 투명도]
export function put(c, s, cx, cy, bw, bh, o = {}) {
  if (!(Math.abs(bw) > .5)) return; const kx = bw / s.W, ky = bh == null ? kx : bh / s.H; if (!(Math.abs(ky) > 1e-4)) return; const n = s.ch.length, mx = (s.L + s.R) / 2, my = (s.D - s.A) / 2;
  c.save(); c.translate(cx, cy); if (o.rot) c.rotate(o.rot); c.scale(kx / EM, ky / EM); c.font = css(s.f, s.w); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round'; if (o.alpha != null) c.globalAlpha *= o.alpha;
  const fill = o.fill === undefined ? '#fff' : o.fill, lw = o.lw ? o.lw / Math.sqrt(Math.abs(kx * ky)) * EM : 0;
  for (let i = 0; i < n; i++) { const q = s.ch[i]; if (q.c === ' ') continue; const X = (q.x + q.a / 2 - mx) * EM, Y = -my * EM; let e = o.each && o.each(i, n);
    if (e) { if (e[5] <= .004) continue; c.save(); c.translate(X + e[0] * EM, e[1] * EM); if (e[2]) c.rotate(e[2]); c.scale(e[3] || 1e-3, e[4] || 1e-3); if (e[5] < 1) c.globalAlpha *= e[5]; if (fill) { c.fillStyle = fill; c.fillText(q.c, 0, Y); } if (o.stroke) { c.strokeStyle = o.stroke; c.lineWidth = lw; c.strokeText(q.c, 0, Y); } c.restore(); }
    else { if (fill) { c.fillStyle = fill; c.fillText(q.c, X, Y); } if (o.stroke) { c.strokeStyle = o.stroke; c.lineWidth = lw; c.strokeText(q.c, X, Y); } } }
  c.restore();
}
// 단어들을 줄로 묶는다. per: 한 줄의 목표 폭(em)
export function rows(words, f, w, per) { const out = [[]]; let x = 0; words.forEach((q, i) => { const a = shape(q, f, w).W; if (x && x + a * .6 > per) { out.push([]); x = 0; } out[out.length - 1].push(i); x += a + .28; }); return out; }

/* ---------- 덧그림판과 질감 ---------- */
const pool = [];
export function layer(S, n, fn) { const k = S.k, w = Math.ceil(S.W * k), h = Math.ceil(S.H * k), L = pool[n] ||= document.createElement('canvas'); if (L.width !== w || L.height !== h) { L.width = w; L.height = h; } const x = L.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.clearRect(0, 0, w, h); x.setTransform(k, 0, 0, k, w / 2, h / 2); fn(x); return L; }
let grain = null;
function noise() { if (grain) return grain; const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), d = x.createImageData(256, 256); for (let i = 0; i < d.data.length; i += 4) { const v = hash(i, 1.3) > .5 ? 255 : 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 26 * hash(i, 7.7); } x.putImageData(d, 0, 0); return grain = c; }
export function cover(c, pic, x, y, w, h, zoom = 1) { const im = pic.src, k = Math.max(w / im.width, h / im.height) * zoom, sw = w / k, sh = h / k, [fx, fy] = pic.focus || [.5, .45]; c.drawImage(im, clamp(fx * im.width - sw / 2, 0, im.width - sw), clamp(fy * im.height - sh / 2, 0, im.height - sh), sw, sh, x, y, w, h); }

/* ---------- 시간표 ---------- */
const beatsFor = (n, beat) => Math.max(4, Math.ceil((Math.max(n * Math.max(1, .3 / beat), 1.3 / beat) + 1.4) / 2) * 2);
export function autoLength(scenes, track) { const b = 60 / track.bpm, t = scenes.reduce((a, s) => a + Math.ceil((beatsFor(split(s.text).length, b) + (b < .55 ? 4 : 2)) / 4) * 4, 0); return clamp((t + 1) * b, 9, Math.min(50, track.dur)); }

export function buildTimeline(P) {
  const { track, scenes } = P, th = THEMES[P.theme], beat = 60 / track.bpm, want = Math.min(P.length === 'auto' ? autoLength(scenes, track) : +P.length >= 50 ? track.dur : +P.length, track.dur);
  let from = want > track.dur - 4 ? 0 : Math.max(0, track.hook - 8); while (from > 0 && track.beats[from] + want > track.dur) from = Math.max(0, from - 4);
  const start = Math.max(0, (track.beats[from] || 0) - .02), dur = Math.min(want, track.dur - start), beats = [], str = [];
  track.beats.forEach((b, i) => { if (i >= from && b - start < dur - .15) { beats.push(b - start); str.push(track.str[i] ?? .7); } }); if (!beats.length) beats.push(0), str.push(.7); beats[0] = Math.min(beats[0], .02);
  const inside = a => (a || []).map(v => v - start).filter(v => v >= 0 && v < dur), at = i => i <= 0 ? 0 : i < beats.length ? lerp(beats[Math.floor(i)], beats[Math.floor(i) + 1] ?? dur, i % 1) : dur, B = beats.length, N = scenes.length;
  let unit = 4; while (unit > 1 && Math.floor(B / unit) < N) unit /= 2; const slots = Math.max(N, Math.floor(B / unit)), need = scenes.map(s => beatsFor(split(s.text).length, beat) + 2), sum = need.reduce((a, b) => a + b, 0), got = need.map(n => Math.max(1, Math.floor(n / sum * slots)));
  let left = slots - got.reduce((a, b) => a + b, 0); while (left) { let k = 0, best = -1e9; got.forEach((g, i) => { const v = left > 0 ? need[i] / g : g > 1 ? g / need[i] : -1e8; if (v > best) { best = v; k = i; } }); if (left < 0 && got[k] < 2) break; got[k] += Math.sign(left); left -= Math.sign(left); }
  const shots = [], seen = []; let b = 0;
  const pick = (pool, si, k, words) => { const ok = pool.filter(m => (words.length > 1 || !MOVES[m].many) && (words.length <= (MOVES[m].max || 99))), a = ok.length ? ok : ['weight']; let best = a[0], bv = 1e9; a.forEach((m, i) => { const last = seen.lastIndexOf(m), v = (last < 0 ? 0 : 20 - (seen.length - last)) + hash(si, k, i, P.seed || 0) * 2.5; if (v < bv) { bv = v; best = m; } }); seen.push(best); return best; };
  scenes.forEach((s, si) => {
    const words = split(s.text), last = si === N - 1, end = last ? B : Math.min(B, b + got[si] * unit), total = Math.max(1, end - b), pics = s.pics || []; let main = Math.min(total, beatsFor(words.length, beat)); if (total - main < 2) main = total;
    const mean = str.slice(b, end).reduce((a, v) => a + v, 0) / total, cut = th.speed === 'flow' ? 4 : beat > .52 ? (mean > .62 ? 2 : 4) : mean > .8 && beat > .4 ? 2 : 4, sent = th.moves.filter(m => SENTENCE.includes(m)), rest = th.moves.filter(m => !['journey', 'block'].includes(m)), list = [];
    let r = total - main; const extra = []; while (r > 0 && extra.length < 14) { const n = r < cut + 2 ? r : cut; extra.push(n); r -= n; } if (r > 0) extra[extra.length - 1] += r;
    const chosen = s.move && MOVES[s.move] ? s.move : null, mainMove = chosen && SENTENCE.includes(chosen) && (words.length > 1 || !MOVES[chosen].many) ? (seen.push(chosen), chosen) : pick(sent, si, 0, words);
    extra.forEach((n, k) => { let m = chosen && k === 0 && chosen !== mainMove ? chosen : null; if (!m && pics.length && k % 2 === 0) m = PIC_MOVES[(si + (k >> 1)) % PIC_MOVES.length]; if (m && PIC_MOVES.includes(m) && !pics.length) m = null; if (m) seen.push(m); list.push([m || pick(rest, si, k + 1, words), n]); });
    // 문장은 앞에서 읽히고, 마지막 장면은 문장으로 끝난다
    if (last && list.length) list.push(['block', main]); else if (list.length && si % 3 === 2 && list[0][1] <= 4) list.splice(1, 0, [mainMove, main]); else list.unshift([mainMove, main]);
    let x = b; list.forEach(([move, n], k) => { const e = k === list.length - 1 ? end : x + n, nb = e - x, t0 = at(x), t1 = e >= B ? dur : at(e), room = Math.max(.8, SENTENCE.includes(move) ? nb - (nb > 4 ? 2 : 1.4) : nb), step = Math.min(words.length > room ? room / words.length : 1, 1), pic = pics.length ? pics[k % pics.length] : null;
      shots.push({ move, si, k, idx: shots.length, words, key: keyIndex(words, s.key), hits: words.map((_, i) => i ? at(x + i * step) : t0), t0, t1, b0: x, nb, step, pic: pic && (PIC_MOVES.includes(move) || list.length === 1 || k % 2 === 1) ? pic : null, last: last && k === list.length - 1, str: mean }); x = e; });
    b = end;
  });
  return { start, dur, beats, str, shots, bpm: track.bpm, kick: inside(track.kick), snare: inside(track.snare) };
}

/* ---------- 한 프레임 ---------- */
const lastAt = (a, t) => { let lo = 0, hi = a.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (a[m] <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
export function state(P, TL, t, k = 1) {
  const { W, H } = P, th = THEMES[P.theme], { beats, str, shots, dur } = TL; t = clamp(t, 0, dur - .0001);
  let shot = shots[0]; for (const s of shots) if (s.t0 <= t + 1e-6) shot = s; const bi = Math.max(0, lastAt(beats, t)), gap = (beats[bi + 1] ?? dur) - beats[bi] || .5, fr = clamp((t - beats[bi]) / gap), ki = lastAt(TL.kick, t), sn = lastAt(TL.snare, t), lt = t - shot.t0, pal = th.pals[(shot.idx + (th.shift || 0)) % th.pals.length];
  const S = { P, TL, th, t, k, W, H, u: Math.min(W, H), tall: H > W * 1.1, shot, words: shot.words, key: shot.key, hits: shot.hits, lt, len: shot.t1 - shot.t0, rem: shot.t1 - t, beat: gap, str: str[bi] ?? .6, pal, f: th.f, w0: th.wt[0], w1: th.wt[1], seed: shot.idx * 17 + shot.si * 5 + 3 };
  S.lb = bi + fr - shot.b0; S.snap = th.speed === 'flow' ? 1 : .55; const e = th.speed === 'flow' ? inOut(fr) : outX(fr / .7); S.sb = Math.floor(S.lb) + e; S.fr = fr;
  S.kick = ki < 0 ? 0 : Math.exp(-(t - TL.kick[ki]) * 9) * S.str; S.snare = sn < 0 ? 0 : Math.exp(-(t - TL.snare[sn]) * 11) * S.str; S.pulse = Math.exp(-fr * gap * 7) * S.str;
  S.since = i => t - shot.hits[i]; S.cur = Math.max(0, lastAt(shot.hits, t + 1e-6)); return S;
}
// 화면이 크게 움직이는 순간인지. 내보낼 때 모션 블러를 넣을 자리를 고른다
export function motion(P, TL, t) { const s = TL.shots.find(q => t >= q.t0 && t < q.t1) || TL.shots[0]; if (THEMES[P.theme].speed === 'flow') return 1; const i = lastAt(TL.beats, t); if ((s.idx && t - s.t0 < .13) || (s.t1 - t < .15 && s.t1 < TL.dur - .1)) return 9; return t - s.t0 < .3 || t - (TL.beats[i] ?? 0) < .16 || MOVES[s.move].blur ? 4 : 1; }

// 모션 블러용 시각 n개. 컷을 넘어 앞뒤 장면이 섞이지 않게 막는다
export function shutter(P, TL, t, span) { const n = motion(P, TL, t), s = TL.shots.find(q => t >= q.t0 && t < q.t1) || TL.shots[0]; return n < 2 ? [t] : Array.from({ length: n }, (_, j) => clamp(t + (j / (n - 1) - .5) * span, s.t0, s.t1 - 1e-4)); }

export function draw(ctx, P, TL, t) {
  const k = ctx.getTransform().a, S = state(P, TL, t, k), { W, H, shot, pal, th, u } = S, M = MOVES[shot.move]; ctx.save();
  ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, W, H);
  { const g = ctx.createRadialGradient(W * (.5 + .22 * Math.sin(S.t * .4)), H * (.45 + .15 * Math.cos(S.t * .31)), 0, W / 2, H / 2, Math.hypot(W, H) * .62); g.addColorStop(0, pal.hi); g.addColorStop(1, pal.bg); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
  // 샷 사이: 나가는 방향과 들어오는 방향을 맞춰 한 번에 휘두른 카메라처럼 잇는다
  const next = TL.shots[shot.idx + 1], flow = th.speed === 'flow', din = flow ? Math.min(.6, S.len * .3) : Math.min(.34, S.len * .35), dout = flow ? Math.min(.35, S.len * .2) : Math.min(.15, S.len * .18), dir = i => Math.floor(hash(i, P.seed || 0, 4.2) * 6); let tx = 0, ty = 0, z = 1, rot = 0, al = 1;
  const apply = (d, q, s) => { const a = flow ? .1 : .75; if (d === 0) tx += s * W * a * q; else if (d === 1) tx -= s * W * a * q; else if (d === 2) ty += s * H * a * q; else if (d === 3) z *= Math.exp((flow ? .12 : 1.1) * q * -s); else if (d === 4) z *= Math.exp((flow ? .12 : 1.1) * q * s); else { rot += s * (flow ? .03 : .7) * q; z *= Math.exp((flow ? .1 : .6) * q * -s); } };
  if (shot.idx && S.lt < din) { const q = 1 - outX(S.lt / din); apply(dir(shot.idx), q, 1); if (flow) al = out3(S.lt / din); } if (next && S.rem < dout) { const q = flow ? 1 - S.rem / dout : inX(1 - S.rem / dout); apply(dir(next.idx), q, -1); if (flow) al = Math.min(al, 1 - q); }
  if (shot.pic && !M.pic) { ctx.save(); ctx.translate(tx * .35, ty * .35); const zz = 1.12 + .05 * S.lt / S.len + .02 * S.kick; cover(ctx, shot.pic, -W * .3, -H * .3, W * 1.6, H * 1.6, zz); ctx.restore(); ctx.save(); ctx.globalAlpha = .62; ctx.fillStyle = '#0c0c0d'; ctx.fillRect(0, 0, W, H); ctx.restore(); S.pal = { ...pal, bg: '#141415', hi: '#141415', fg: '#f4f2ee', ac: th.lite || pal.ac, dim: '#a5a29c' }; }
  // 멈춘 순간이 없도록 카메라가 박자마다 조금씩 자리를 옮긴다
  if (!flow) { const b = Math.floor(S.lb), e = outX(S.fr / .8), n = (i, c) => hash(shot.idx, i, c) - .5, m = c => lerp(n(b - 1, c), n(b, c), e), a = .6 + .6 * S.str; tx += m(1) * u * .05 * a; ty += m(2) * u * .04 * a; rot += m(3) * .035 * a; z *= 1 + (m(4) + .5) * .05 * a; }
  ctx.translate(W / 2 + tx, H / 2 + ty); ctx.rotate(rot + (flow ? 0 : S.snare * .008 * (S.shot.idx % 2 ? 1 : -1))); z *= 1 + th.punch * S.kick; ctx.scale(z, z); if (al < 1) { const L = layer(S, 3, x => M.draw(x, S)); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = al; ctx.drawImage(L, tx * k, ty * k); } else M.draw(ctx, S);
  ctx.restore();
  ctx.save(); const G = noise(), gt = Math.floor(t * 12), gx = hash(gt, 1) * 256 | 0, gy = hash(gt, 2) * 256 | 0; ctx.globalAlpha = th.grain ?? .5; for (let y = -gy; y < H; y += 512) for (let x = -gx; x < W; x += 512) ctx.drawImage(G, x, y, 512, 512); ctx.restore();
  const f = clamp((t - (TL.dur - .5)) / .45); if (f > 0) { ctx.save(); ctx.globalAlpha = f; ctx.fillStyle = th.end || '#0c0c0d'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
}
export const fontsOf = id => { const t = THEMES[id]; return [css(t.f, t.wt[0], 40), css(t.f, t.wt[1], 40)]; };
