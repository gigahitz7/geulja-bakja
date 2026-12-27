// 음악 분석: 빠르기(BPM), 박자 위치, 첫 박, 킥과 스네어, 구간별 세기, 하이라이트 50초
// 1) 대역별 스펙트럼 변화량으로 소리의 시작점을 찾고 2) 자기상관으로 BPM을 고르고
// 3) 동적 계획법으로 박자를 따라간 뒤 4) 저음과 화음 변화로 마디의 첫 박을 정한다
const SR = 22050, HOP = 256, FR = SR / HOP, NF = 1024;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

function fftPlan(n) {
  const rev = new Uint16Array(n), bits = Math.log2(n), cos = new Float32Array(n / 2), sin = new Float32Array(n / 2);
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = -Math.sin(2 * Math.PI * i / n); }
  return (re, im) => {
    for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
    for (let s = 2; s <= n; s <<= 1) { const h = s >> 1, st = n / s; for (let i = 0; i < n; i += s) for (let k = 0; k < h; k++) { const c = cos[k * st], d = sin[k * st], a = i + k, b = a + h, x = re[b] * c - im[b] * d, y = re[b] * d + im[b] * c; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; } }
  };
}
async function mono(buf) { const o = new OfflineAudioContext(1, Math.ceil(buf.duration * SR), SR), n = o.createBufferSource(); n.buffer = buf; n.connect(o.destination); n.start(); return (await o.startRendering()).getChannelData(0); }

// 프레임마다 대역 에너지, 변화량, 음계 성분을 뽑는다
async function features(x, tick) {
  const N = Math.max(1, Math.floor((x.length - NF) / HOP)), fft = fftPlan(NF), win = Float32Array.from({ length: NF }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / NF)), nb = 24;
  const edge = Array.from({ length: nb + 1 }, (_, i) => Math.max(1 + i, Math.round(30 * (10500 / 30) ** (i / nb) / SR * NF))); for (let i = 1; i <= nb; i++) edge[i] = Math.max(edge[i], edge[i - 1] + 1);
  const re = new Float32Array(NF), im = new Float32Array(NF), pc = new Int8Array(NF / 2).fill(-1); for (let k = 5; k < 130; k++) pc[k] = ((Math.round(12 * Math.log2(k * SR / NF / 440)) % 12) + 12) % 12;
  const low = new Float32Array(N), hi = new Float32Array(N), on = new Float32Array(N), rms = new Float32Array(N), chroma = new Float32Array(N * 12), bands = new Float32Array(N * 6); let prev = new Float32Array(nb), pp = new Float32Array(nb);
  for (let i = 0; i < N; i++) {
    let e = 0; for (let j = 0; j < NF; j++) { const v = x[i * HOP + j]; re[j] = v * win[j]; im[j] = 0; e += v * v; } rms[i] = Math.sqrt(e / NF); fft(re, im);
    const cur = new Float32Array(nb); let L = 0, H = 0, A = 0;
    for (let b = 0; b < nb; b++) { let s = 0; for (let k = edge[b]; k < edge[b + 1]; k++) { const m = re[k] * re[k] + im[k] * im[k]; s += m; if (pc[k] >= 0) chroma[i * 12 + pc[k]] += Math.sqrt(m); } cur[b] = Math.log(1 + 40 * Math.sqrt(s / (edge[b + 1] - edge[b]))); bands[i * 6 + (b >> 2)] += cur[b]; const d = Math.max(0, cur[b] - Math.max(prev[b], pp[b])); A += d; const f = edge[b] * SR / NF; if (f < 140) L += d; else if (f > 1400) H += d; }
    low[i] = L; hi[i] = H; on[i] = A; pp = prev; prev = cur; if (tick && i % 4000 === 3999) { tick(i / N); await new Promise(r => setTimeout(r)); }
  }
  return { N, low, hi, on, rms, chroma, bands };
}
function flatten(a, sec = .5) { const w = Math.round(FR * sec), n = a.length, c = new Float64Array(n + 1), o = new Float32Array(n); for (let i = 0; i < n; i++) c[i + 1] = c[i] + a[i]; for (let i = 0; i < n; i++) { const p = Math.max(0, i - w), q = Math.min(n, i + w); o[i] = Math.max(0, a[i] - 1.1 * (c[q] - c[p]) / (q - p)); } return o; }
const pct = (a, p) => { const s = Float32Array.from(a).sort(); return s[Math.floor((s.length - 1) * p)] || 0; };

function tempo(o) {
  const n = o.length, max = Math.ceil(60 / 50 * FR * 4), ac = new Float32Array(max + 2); for (let l = 1; l < max + 2 && l < n; l++) { let s = 0; for (let i = 0; i + l < n; i++) s += o[i] * o[i + l]; ac[l] = s / (n - l); }
  const at = l => { const f = Math.floor(l), q = l - f; return (ac[f] || 0) * (1 - q) + (ac[f + 1] || 0) * q; }, near = l => Math.max(at(l - .5), at(l), at(l + .5)), base = pct(ac.subarray(1), .3), sc = [];
  for (let b = 60; b <= 185; b += .25) { const l = 60 / b * FR; sc.push([b, (near(l) - base + .6 * (near(2 * l) - base) + .4 * (near(4 * l) - base) + .15 * (near(l / 2) - base)) * Math.exp(-.5 * (Math.log2(b / 118) / .62) ** 2)]); }
  const top = sc.reduce((a, b) => b[1] > a[1] ? b : a), rival = sc.filter(s => Math.abs(Math.log2(s[0] / top[0])) > .06 && Math.abs(Math.abs(Math.log2(s[0] / top[0])) - 1) > .06).reduce((a, b) => Math.max(a, b[1]), 0);
  return { bpm: top[0], clear: clamp(1 - rival / (top[1] || 1), 0, 1) };
}
function track(o, bpm) {
  const n = o.length, per = 60 / bpm * FR, mx = pct(o, .995) || 1, sc = new Float32Array(n), from = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) { let b = 0, k = -1; for (let j = Math.max(0, Math.round(i - per * 1.4)); j <= i - per * .65; j++) { const v = sc[j] - 9 * Math.log((i - j) / per) ** 2; if (v > b) { b = v; k = j; } } sc[i] = Math.min(1.2, o[i] / mx) + b; from[i] = k; }
  let e = n - 1; for (let i = Math.max(0, Math.floor(n - per)); i < n; i++) if (sc[i] > sc[e]) e = i; const bt = []; for (let i = e; i >= 0; i = from[i]) bt.unshift(i);
  // 흔들림이 작으면 일정한 빠르기로 고르게 편다
  if (bt.length > 8) { const m = bt.length, mx2 = (m - 1) / 2, my = bt.reduce((a, b) => a + b, 0) / m; let a = 0, d = 0; bt.forEach((v, i) => { a += (i - mx2) * (v - my); d += (i - mx2) ** 2; }); a /= d; const fit = bt.map((_, i) => my + a * (i - mx2)), r = Math.sqrt(bt.reduce((q, v, i) => q + (v - fit[i]) ** 2, 0) / m); return { bt: r < .022 * FR ? fit : bt, wob: r / FR * 1000, steady: r < .022 * FR }; }
  return { bt, wob: 0, steady: true };
}
function peaks(a, thr, gap) { const o = [], g = Math.round(gap * FR); for (let i = 2; i < a.length - 2; i++) if (a[i] > thr && a[i] >= a[i - 1] && a[i] > a[i + 1] && a[i] >= a[i - 2] && a[i] >= a[i + 2]) { if (o.length && i - o[o.length - 1] < g) { if (a[i] > a[o[o.length - 1]]) o[o.length - 1] = i; } else o.push(i); } return o; }

// 박자를 알고 난 뒤의 분석: 킥, 스네어, 세기, 구간 경계
function detail(F, beats) { // beats: 초
  const low = flatten(F.low, .4), hi = flatten(F.hi, .4), off = NF / 2 / SR, sec = i => i / FR + off, lt = pct(low, .985) * .38, ht = pct(hi, .985) * .42;
  const kick = peaks(low, lt, .11), sn = peaks(hi, ht, .13).filter(i => { let m = 0; for (let j = i - 2; j <= i + 2; j++) m = Math.max(m, low[j] || 0); return m / (lt || 1) < hi[i] / (ht || 1) * 1.6; });
  const fr = t => clamp(Math.round((t - off) * FR), 0, F.N - 1), mean = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += F.rms[i] || 0; return s / Math.max(1, b - a); }, e = beats.map((b, i) => mean(fr(b), Math.max(fr(b) + 4, fr(beats[i + 1] ?? b + .5)))), top = [...e].sort((a, b) => a - b)[Math.floor(e.length * .95)] || 1;
  const str = e.map(v => clamp(v / top, .08, 1)), vec = beats.map((b, i) => { const p = fr(b), q = Math.max(p + 1, fr(beats[i + 1] ?? b + .5)), v = new Float32Array(6); for (let k = p; k < q; k++) for (let j = 0; j < 6; j++) v[j] += (F.bands[k * 6 + j] || 0) / (q - p); return v; });
  const nov = beats.map((_, i) => { if (i % 4 || i < 8 || i > beats.length - 8) return 0; let d = 0; for (let j = 0; j < 6; j++) { let a = 0, b = 0; for (let k = 0; k < 8; k++) { a += vec[i - 1 - k]?.[j] || 0; b += vec[i + k]?.[j] || 0; } d += ((a - b) / 8) ** 2; } return Math.sqrt(d); }), nt = Math.max(...nov) * .45, sect = [0]; nov.forEach((v, i) => { if (v > nt && v >= Math.max(nov[i - 4] || 0, nov[i + 4] || 0) && i - sect[sect.length - 1] >= 8) sect.push(i); });
  return { kick: kick.map(sec), snare: sn.map(sec), str, sect, env: Array.from({ length: 300 }, (_, i) => mean(Math.floor(i * F.N / 300), Math.floor((i + 1) * F.N / 300) + 1) / (pct(F.rms, .98) || 1)).map(v => clamp(v, 0, 1)) };
}

// 이미 박자를 아는 곡의 킥, 스네어, 구간을 구한다
export async function analyzeKnown(buf, beats) { return detail(await features(await mono(buf)), beats); }

export async function detectTrack(buf, LEN = 50, tick) {
  const F = await features(await mono(buf), tick), o = flatten(F.on), off = NF / 2 / SR;
  // 세고 소리가 자주 터지는 50초를 고른다
  const W = Math.min(F.N, Math.round(LEN * FR)), c = new Float64Array(F.N + 1), rm = pct(F.rms, .95) || 1, om = pct(o, .97) || 1; for (let i = 0; i < F.N; i++) c[i + 1] = c[i] + F.rms[i] / rm + .35 * Math.min(1, o[i] / om);
  let s0 = 0, best = -1; for (let i = 0; i + W <= F.N; i += 20) { const v = c[i + W] - c[i]; if (v > best * 1.003) { best = v; s0 = i; } }
  let { bpm, clear } = tempo(o.subarray(s0, s0 + W)), all = track(o, bpm);
  // 한 박 걸러 소리가 훨씬 약하면 두 배로 잘못 잡은 것이므로 절반으로 내린다
  if (bpm > 124) { const v = [0, 0]; all.bt.forEach((f, i) => { let m = 0; for (let k = Math.round(f) - 2; k <= f + 2; k++) m = Math.max(m, (F.on[k] || 0)); v[i % 2] += m; }); const r = Math.min(...v) / Math.max(...v);  if (r < .53) { bpm /= 2; all = track(o, bpm); } }
  const bt = all.bt.map(f => f / FR + off);
  // 첫 박: 저음 타격 + 화음이 바뀌는 자리
  const fr = t => clamp(Math.round((t - off) * FR), 0, F.N - 1), ch = bt.map((b, i) => { const v = new Float32Array(12); for (let k = fr(b); k < fr(bt[i + 1] ?? b + .5); k++) for (let j = 0; j < 12; j++) v[j] += F.chroma[k * 12 + j]; const n = Math.hypot(...v) || 1; return v.map(q => q / n); }), lm = pct(F.low, .98) || 1, ph = [0, 0, 0, 0], cn = [0, 0, 0, 0];
  bt.forEach((b, i) => { if (!i || b < s0 / FR || b > (s0 + W) / FR) return; let d = 0, l = 0; for (let j = 0; j < 12; j++) d += (ch[i][j] - ch[i - 1][j]) ** 2; for (let k = fr(b) - 2; k <= fr(b) + 3; k++) l = Math.max(l, F.low[k] || 0); ph[i % 4] += Math.min(1, l / lm) + 1.3 * Math.sqrt(d); cn[i % 4]++; });
  const pv = ph.map((v, i) => v / (cn[i] || 1)), p = pv.indexOf(Math.max(...pv)), downs = bt.map((b, i) => [b, i]).filter(([, i]) => i % 4 === p);
  const full = detail(F, bt.slice(p)), bounds = full.sect.map(i => bt[p + i]), want = s0 / FR; let st = downs.reduce((a, [b]) => Math.abs(b - want) < Math.abs(a - want) ? b : a, downs[0]?.[0] ?? 0); const near = bounds.filter(b => Math.abs(b - want) < 6 && b + LEN * .8 < buf.duration); if (near.length) st = near.reduce((a, b) => Math.abs(b - want) < Math.abs(a - want) ? b : a);
  st = clamp(st - .02, 0, Math.max(0, buf.duration - Math.min(LEN, buf.duration))); const down0 = downs.find(([b]) => b >= st - .001) || [st]; st = Math.max(0, down0[0] - .02);
  const dur = Math.min(LEN, buf.duration - st), clip = new AudioBuffer({ numberOfChannels: 2, length: Math.max(1, Math.floor(dur * buf.sampleRate)), sampleRate: buf.sampleRate }), a = Math.floor(st * buf.sampleRate); for (let i = 0; i < 2; i++) clip.copyToChannel(buf.getChannelData(Math.min(i, buf.numberOfChannels - 1)).subarray(a, a + clip.length), i);
  const beats = bt.filter(b => b >= st - .001 && b < st + dur - .35).map(b => b - st), G = await analyzeKnown(clip, beats), real = beats.length > 2 ? 60 * (beats.length - 1) / (beats[beats.length - 1] - beats[0]) : bpm;
  const oc = beats.map(b => { const i = fr(b + st); let m = 0; for (let k = i - 2; k <= i + 2; k++) m = Math.max(m, o[k] || 0); return m; }), hit = oc.filter(v => v > om * .5).length / Math.max(1, oc.length);
  const hook = (() => { let h = 0, bv = -1; for (let i = 0; i + 16 < beats.length; i += 4) { let v = 0; for (let k = 0; k < 16; k++) v += G.str[i + k]; if (v > bv * 1.04) { bv = v; h = i; } } return h; })();
  return { bpm: real, beats, ...G, hook, dur, from: st, buffer: clip, conf: Math.round(100 * clamp(.35 * clear + .5 * hit + (all.steady ? .2 : .05), .05, .99)), steady: all.steady };
}

// 직접 보정: 절반, 두 배, 첫 박 옮기기
export async function retime(t, how, buf) {
  let b = [...t.beats]; if (how === 'half') b = b.filter((_, i) => i % 2 === 0); if (how === 'double') b = b.flatMap((v, i) => i < b.length - 1 ? [v, (v + b[i + 1]) / 2] : [v]); if (how === 'shift') b = b.slice(1);
  if (b.length < 8) return t; const G = await analyzeKnown(buf, b), near = t.beats[t.hook] || 0; let hook = 0; b.forEach((v, i) => { if (i % 4 === 0 && Math.abs(v - near) < Math.abs(b[hook] - near)) hook = i; });
  return { ...t, ...G, beats: b, hook, bpm: how === 'half' ? t.bpm / 2 : how === 'double' ? t.bpm * 2 : t.bpm };
}
