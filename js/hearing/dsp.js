/* Слух тренажёра: чистые функции над массивом звука. Работают и в браузере, и в node (для проверок). */
(function (root) {
  'use strict';
  const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const LO = 40, HI = 84, NN = HI - LO + 1; // E2..C6
  const OPEN = [40, 45, 50, 55, 59, 64];    // струны с 6-й по 1-ю
  const f2m = f => 69 + 12 * Math.log2(f / 440);
  const m2f = m => 440 * Math.pow(2, (m - 69) / 12);
  const median = a => { if (!a.length) return 0; const b = Array.from(a).sort((x, y) => x - y), n = b.length; return n % 2 ? b[n >> 1] : (b[n / 2 - 1] + b[n / 2]) / 2; };
  const quant = (a, q) => { if (!a.length) return 0; const b = Array.from(a).sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(q * b.length))]; };

  // ---------- БПФ ----------
  const tw = {};
  function fft(re, im) {
    const n = re.length;
    let t = tw[n];
    if (!t) {
      const c = new Float64Array(n / 2), s = new Float64Array(n / 2), rev = new Uint32Array(n), b = Math.log2(n);
      for (let i = 0; i < n / 2; i++) { c[i] = Math.cos(2 * Math.PI * i / n); s[i] = -Math.sin(2 * Math.PI * i / n); }
      for (let i = 0; i < n; i++) { let r = 0; for (let j = 0; j < b; j++) if (i & (1 << j)) r |= 1 << (b - 1 - j); rev[i] = r; }
      const w = new Float64Array(n); for (let i = 0; i < n; i++) w[i] = .5 - .5 * Math.cos(2 * Math.PI * i / n);
      t = tw[n] = { c, s, rev, w };
    }
    for (let i = 0; i < n; i++) { const j = t.rev[i]; if (j > i) { let a = re[i]; re[i] = re[j]; re[j] = a; a = im[i]; im[i] = im[j]; im[j] = a; } }
    for (let len = 2; len <= n; len <<= 1) {
      const h = len >> 1, st = n / len;
      for (let i = 0; i < n; i += len) for (let j = 0, k = 0; j < h; j++, k += st) {
        const a = i + j, b = a + h, xr = re[b] * t.c[k] - im[b] * t.s[k], xi = re[b] * t.s[k] + im[b] * t.c[k];
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
      }
    }
  }
  function mags(x, at, len, n) { // модуль спектра куска x[at..at+len), дополненного нулями до n
    const re = new Float64Array(n), im = new Float64Array(n);
    fft(new Float64Array(2), new Float64Array(2));
    for (let i = 0; i < len; i++) { const v = x[at + i] || 0; re[i] = v * (.5 - .5 * Math.cos(2 * Math.PI * i / len)); }
    fft(re, im);
    const m = new Float32Array(n / 2);
    for (let i = 0; i < n / 2; i++) m[i] = Math.hypot(re[i], im[i]) * 4 / len;
    return m;
  }
  function rms(x, a, b) { a = Math.max(0, a | 0); b = Math.min(x.length, b | 0); let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return b > a ? Math.sqrt(s / (b - a)) : 0; }

  // ---------- Удары по струнам ----------
  // Возвращает [{t, s, l}]: время в секундах, сила, громкость; у массива есть weak: слышное слабо.
  // Без голоса слушаем 300..9000 Гц с вырезом вокруг 4200 (там щелчок метронома).
  // С голосом (opt.voice) только 2500..9000: у гласных там почти ничего нет, а у удара по струнам есть.
  function onsets(x, sr, opt) {
    opt = opt || {};
    const hop = Math.round(sr * .005), N = sr > 60000 ? 1024 : 512, lag = 3, bin = f => Math.round(f * N / sr);
    const bands = opt.bands || (opt.voice ? [[2500, 9000]] : [[300, 3700], [4700, 9000]]), idx = [];
    for (const [a, b] of bands) for (let i = bin(a); i < bin(b); i++) idx.push(i);
    const nf = Math.floor((x.length - N) / hop), none = Object.assign([], { weak: [] }); if (nf < 40) return none;
    const S = [], lev = new Float32Array(nf);
    for (let f = 0; f < nf; f++) { const m = mags(x, f * hop, N, N); let e = 0; for (const i of idx) e += m[i] * m[i]; lev[f] = Math.sqrt(e); S.push(m); }
    const floor = Math.max(quant(lev, .03), opt.floor || 0, 1e-6), loud = Math.max(quant(lev, .97), .5 * quant(lev, .995)); // второе: короткие глухие щипки среди тишины
    if (loud < (opt.minLoud || 3e-5) || loud < floor * 2) return none;
    const C = 1 / Math.max(floor / Math.sqrt(idx.length) * 1.5, loud / 3000);
    for (const m of S) for (let i = 0; i < m.length; i++) m[i] = Math.log(1 + C * m[i]);
    const fl = new Float32Array(nf);
    for (let f = lag; f < nf; f++) { const p = S[f - lag], q = S[f]; let s = 0; for (const i of idx) { const d = q[i] - Math.max(p[i], p[i - 1], p[i + 1]); if (d > 0) s += d; } fl[f] = s / idx.length; }
    const top = quant(fl, .985), out = [], gap = opt.gap || .1, K = opt.k || .25, M = opt.m || 1.5, W = opt.w || 50;
    for (let f = lag; f < nf - 1; f++) {
      if (fl[f] < fl[f - 1] || fl[f] <= fl[f + 1]) continue;
      const th = quant(fl.subarray(Math.max(0, f - W), Math.min(nf, f + W)), .5) * M;
      if (fl[f] < th + top * K * .45 || fl[f] < .04) continue;
      let after = 0; for (let j = f; j < Math.min(nf, f + 8); j++) after = Math.max(after, lev[j]);
      if (after < Math.max(floor * 1.6, loud * .03)) continue;
      const t = (f * hop + N * .5) / sr, weak = fl[f] < th + top * K, last = out[out.length - 1];
      if (last && t - last.t < gap) { if (fl[f] > last.s) { last.s = fl[f]; last.weak = last.weak && weak; if (t - last.t0 < .04) last.t = t; } continue; }
      out.push({ t, t0: t, s: fl[f], l: after, weak });
    }
    const all = out.map(o => ({ t: o.t, s: o.s, l: o.l, weak: o.weak })), main = all.filter(o => !o.weak);
    main.weak = all.filter(o => o.weak); if (opt.curve) main.curve = fl; return main;
  }

  // ---------- Высота одной ноты ----------
  function pitch(x, at, sr, len) { // {f, c}: частота и уверенность 0..1 (нормированная автокорреляция)
    const n = Math.min(len || 4096, x.length - at); if (n < 1500) return { f: 0, c: 0 };
    const size = 1 << Math.ceil(Math.log2(n * 2)), re = new Float64Array(size), im = new Float64Array(size);
    let mean = 0; for (let i = 0; i < n; i++) mean += x[at + i]; mean /= n;
    for (let i = 0; i < n; i++) re[i] = x[at + i] - mean;
    const sq = new Float64Array(n + 1); for (let i = 0; i < n; i++) sq[i + 1] = sq[i] + re[i] * re[i];
    if (sq[n] / n < 1e-9) return { f: 0, c: 0 };
    fft(re, im);
    for (let i = 0; i < size; i++) { re[i] = re[i] * re[i] + im[i] * im[i]; im[i] = 0; }
    fft(re, im);
    const min = Math.floor(sr / 1100), max = Math.min(Math.ceil(sr / 68), n >> 1), q = new Float32Array(max + 2);
    for (let k = 0; k <= max + 1; k++) { const e = sq[n - k] + (sq[n] - sq[k]); q[k] = e > 0 ? 2 * re[k] / size / e : 0; }
    let k = 1; while (k < max && q[k] > 0) k++;
    k = Math.max(k, min);
    let best = 0; const pk = [];
    for (let i = k; i <= max; i++) if (q[i] > q[i - 1] && q[i] >= q[i + 1] && q[i] > 0) { pk.push(i); best = Math.max(best, q[i]); }
    if (!pk.length) return { f: 0, c: 0 };
    const p = pk.find(i => q[i] >= best * .93), a = q[p - 1], b = q[p], c = q[p + 1], d = a - 2 * b + c;
    return { f: sr / (p + (d ? .5 * (a - c) / d : 0)), c: Math.max(0, Math.min(1, b)) };
  }

  // Одна струна после щипка в момент t (сек): звенит, глухая, прижато не то или непонятно.
  // Сравниваем спектр через 0,32 с со спектром до щипка: уже звучащие соседние струны вычитаются.
  function ring(x, sr, t, want) {
    const L = Math.round(.13 * sr), N = 16384, hz = sr / N, at = Math.round(t * sr);
    if (at + .46 * sr > x.length) return { r: '?', why: 'short' };
    const B = mags(x, Math.max(0, at - L - Math.round(.012 * sr)), L, N), A = mags(x, at + Math.round(.03 * sr), L, N), Z = mags(x, at + Math.round(.32 * sr), L, N);
    const W = [1, 1, .8, .6, .5], pk = (d, f) => { let v = 0; for (let i = Math.floor(f * .982 / hz), b = Math.ceil(f * 1.018 / hz); i <= b; i++) if (d[i] > v) v = d[i]; return v; };
    const sal = (d, m) => { let q = 0; for (let k = 1; k <= 5; k++) q += W[k - 1] * pk(d, m2f(m) * k); return q; };
    const dz = Z.map((v, i) => Math.max(0, v - B[i] * .9)), da = A.map((v, i) => Math.max(0, v - B[i])), tr = rms(x, at, at + .02 * sr) || 1e-9;
    const late = sal(dz, want) / tr, keep = sal(dz, want) / (sal(da, want) || 1e-9);
    let bo = 0, bm = 0; for (let m = want - 7; m <= want + 7; m++) if (m !== want) { const q = sal(dz, m); if (q > bo) { bo = q; bm = m; } }
    bo /= tr; const vs = late / (bo || 1e-9);
    let r = '?';
    if (late > (want > 62 ? .12 : .3) && vs > (late > .3 ? 1.05 : 1.5) && keep > .22) r = 'ring'; // первая струна затухает быстрее
    else if (late < .13 && bo < .22 && (vs < 1.2 || late < .04)) r = 'dead';
    else if (bo > .3 && vs < .62) r = 'other';
    return { r, late: +late.toFixed(3), keep: +keep.toFixed(2), vs: +vs.toFixed(2), got: r === 'other' ? bm : want };
  }
  // Громкость фона в тех же единицах, в которых её меряет onsets
  function noise(x, sr) { const N = sr > 60000 ? 1024 : 512, l = []; for (let a = 0; a + N < x.length; a += N) { const m = mags(x, a, N, N); let e = 0; for (let i = Math.round(300 * N / sr); i < 9000 * N / sr; i++) e += m[i] * m[i]; l.push(Math.sqrt(e)); } return quant(l, .35); }

  // ---------- Аккорды ----------
  const CH = {
    Am: ['x', 0, 2, 2, 1, 0], C: ['x', 3, 2, 0, 1, 0], Dm: ['x', 'x', 0, 2, 3, 1], G: [3, 2, 0, 0, 0, 3], E: [0, 2, 2, 1, 0, 0],
    A7: ['x', 0, 2, 0, 2, 0], Em: [0, 2, 2, 0, 0, 0], F: [1, 3, 3, 2, 1, 1], D: ['x', 'x', 0, 2, 3, 2], A: ['x', 0, 2, 2, 2, 0], open: [0, 0, 0, 0, 0, 0]
  };
  const midis = fr => fr.map((f, i) => f === 'x' ? null : OPEN[i] + f);
  function norm(v) { let s = 0; for (const a of v) s += a * a; s = Math.sqrt(s) || 1; return Float32Array.from(v, a => a / s); }
  function template(fr) {
    const v = new Float32Array(NN);
    midis(fr).forEach(m => { if (m === null) return; for (let h = 1; h <= 8; h++) { const n = Math.round(m + 12 * Math.log2(h)) - LO; if (n >= 0 && n < NN) v[n] += Math.pow(.62, h - 1) * (h === 1 && m < 46 ? .6 : 1); } });
    return norm(v.map(Math.sqrt));
  }
  const TPL = {}; for (const k in CH) TPL[k] = template(CH[k]);
  // Вектор нот отрезка: насколько громко звучит каждый полутон от E2 до C6.
  function notes(x, sr, t0, t1, cents) {
    const a = Math.max(0, Math.round(t0 * sr)), len = Math.min(Math.round(t1 * sr), x.length, a + 16384) - a;
    if (len < sr * .09) return null;
    const N = 32768, m = mags(x, a, len, N), hz = sr / N, v = new Float32Array(NN), k = Math.pow(2, (cents || 0) / 1200);
    let all = 0, tone = 0;
    for (let n = 0; n < NN; n++) { const f = m2f(LO + n) * k, i0 = Math.floor(f * .9825 / hz), i1 = Math.ceil(f * 1.0175 / hz); let b = 0; for (let i = i0; i <= i1; i++) if (m[i] > b) b = m[i]; v[n] = b; }
    // пик, который на самом деле склон соседнего полутона, приглушаем
    const w = Float32Array.from(v, (b, n) => b < .55 * Math.max(v[n - 1] || 0, v[n + 1] || 0) ? b * .35 : b);
    const i0 = Math.round(75 / hz), i1 = Math.round(1100 / hz), part = m.slice(i0, i1), md = median(part), pk = quant(part, .985);
    all = pk > 0 ? md / pk : 1; tone = 1 - all;
    return { v: norm(w.map(b => Math.sqrt(b))), tone, l: rms(x, a, a + len) };
  }
  const chroma = v => { const c = new Float32Array(12); for (let i = 0; i < NN; i++) c[(i + LO) % 12] += v[i] * v[i]; return norm(c.map(Math.sqrt)); };
  const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
  // Насколько вектор похож на каждый аккорд. own: образцы, снятые с его собственной гитары.
  function scores(v, set, own) {
    const c = chroma(v), r = {};
    for (const k of set) {
      let s = .5 * dot(v, TPL[k]) + .5 * dot(c, chroma(TPL[k]));
      if (own && own[k]) s = .35 * s + .65 * (.5 * dot(v, own[k]) + .5 * dot(c, chroma(own[k])));
      r[k] = s;
    }
    return r;
  }
  // Вердикт про ожидаемый аккорд. 'ok' | 'bad' | '?' и на что похоже.
  function judge(v, tone, want, set, own) {
    const r = scores(v, set, own); let best = null;
    for (const k of set) if (k !== want && (!best || r[k] > r[best])) best = k;
    const d = r[want] - r[best];
    if (tone < .9) return { r: '?', d, best, s: r[want] };
    return { r: d > .012 ? 'ok' : d < -.05 ? 'bad' : '?', d, best, s: r[want] };
  }
  const cache = new Map();
  const mean = list => { const v = new Float32Array(NN); list.forEach(a => { for (let i = 0; i < NN; i++) v[i] += a[i]; }); return norm(v); };

  // ---------- Ритм ----------
  // Оценка по промежуткам между ударами: общая задержка телефона здесь ни на что не влияет.
  function rhythm(on, target) { // target: длительность доли, сек, или 0 если темп свой
    const r = rhythm1(on, target); if (!r) return r;
    // Тихие удары, попавшие в сетку, возвращаем: иначе слабый удар вверх выглядел бы заминкой. Лишние призвуки убираем.
    const h = r.beat / 2, add = [];
    for (let i = 1; i < on.length; i++) { let t = on[i - 1].t; if (on[i].t - t < 1.5 * h) continue; for (const w of on.weak || []) if (w.t > t + .6 * h && w.t < on[i].t - .6 * h) { const g = Math.round((w.t - t) / h); if (g > 0 && Math.abs(w.t - t - g * h) < .24 * h) { add.push(w); t = w.t; } } }
    let l = on.concat(add).sort((a, b) => a.t - b.t);
    l = l.filter((o, i) => { const p = l[i - 1], n = l[i + 1]; const near = q => q && Math.abs(q.t - o.t) < .4 * h && q.s > o.s * 1.3; return !(near(p) || near(n)); });
    const z = rhythm1(l, target) || r; z.on = l; return z;
  }
  function rhythm1(on, target) {
    const t = on.map(o => o.t), d = []; for (let i = 1; i < t.length; i++) d.push(t[i] - t[i - 1]);
    if (d.length < 6) return null;
    const pairs = d.slice(); for (let i = 1; i < d.length; i++) pairs.push(d[i] + d[i - 1]);
    let P = 0, best = -9; const a = target ? target * .7 : .4, b = target ? target * 1.35 : 1.1;
    for (let p = a; p <= b; p *= 1.004) {
      let s = 0, n = 0; for (const i of pairs) if (i < 2.6 * p) { s += Math.cos(4 * Math.PI * i / p); n++; }
      if (!n) continue; s /= Math.sqrt(n * pairs.length);
      const m = median(d) / p; s -= target ? Math.abs(Math.log2(p / target)) * .35 : Math.abs(Math.log2(p / .62)) * .12 + (m < .4 ? .3 : 0);
      if (s > best) { best = s; P = p; }
    }
    const e = [], stalls = [], typ = quant(d, .8);
    d.forEach((i, k) => { const g = Math.max(1, Math.round(i / (P / 2))); if (i > Math.max(1.45 * typ, 1.42 * P, typ + .3 * P)) stalls.push({ i: k, t: t[k], extra: i - Math.max(median(d), P / 2) }); else e.push(i - g * P / 2); });
    const jit = 1.4826 * median(e.map(Math.abs)) / Math.SQRT2;
    // Плывёт ли темп: медиана местной доли в первой и последней трети
    const beat = (l) => { const z = l.filter(i => i < 1.4 * P).map(i => i / Math.max(1, Math.round(i / (P / 2))) * 2); return z.length > 3 ? median(z) : 0; };
    const n3 = Math.floor(d.length / 3), b1 = beat(d.slice(0, n3)), b2 = beat(d.slice(-n3));
    const drift = b1 && b2 ? (b1 / b2 - 1) * 100 : 0;
    return { beat: P, bpm: 60 / P, jit: jit * 1000, part: jit / (P / 2), stalls, drift, n: t.length, fit: best };
  }

  // ---------- Разбор песни ----------
  // Раскладывает удары по кругу аккордов: остаться на том же или перейти к следующему.
  function align(x, sr, on, seq, own, opt) {
    opt = opt || {};
    const set = Array.from(new Set(seq.concat(opt.also || []))), end = x.length / sr, f = [];
    on.forEach((o, i) => { const e = Math.min(i + 1 < on.length ? on[i + 1].t - .012 : end, o.t + .42), n = notes(x, sr, o.t + .025, e, opt.cents); f.push(n ? { n, s: scores(n.v, set, own), t: o.t } : null); });
    const ok = f.filter(Boolean); if (ok.length < seq.length) return null;
    const per = opt.per || Math.max(1, ok.length / Math.max(seq.length, 1)), L = seq.length, M = Math.min(ok.length, 400);
    // состояние = номер аккорда в непрерывной последовательности
    const T = ok.length; let dp = [new Float64Array(M).fill(-1e9)], bk = [];
    const em = (i, k) => { const s = ok[i].s, w = seq[k % L]; let m = 0; for (const c of set) m += s[c]; return (s[w] - m / set.length) * 12 * Math.min(1, ok[i].n.tone); };
    dp[0][0] = em(0, 0);
    for (let i = 1; i < T; i++) {
      const cur = new Float64Array(M).fill(-1e9), b = new Uint8Array(M), pr = dp[i - 1];
      for (let k = 0; k <= Math.min(i, M - 1); k++) { const st = pr[k], mv = k ? pr[k - 1] - (seq[k % L] === seq[(k - 1) % L] ? .1 : .55) : -1e9; b[k] = mv > st ? 1 : 0; cur[k] = Math.max(st, mv) + em(i, k); }
      dp.push(cur); bk.push(b);
    }
    let k = 0; for (let j = 1; j < M; j++) if (dp[T - 1][j] > dp[T - 1][k]) k = j;
    const lab = new Array(T); for (let i = T - 1; i >= 0; i--) { lab[i] = k; if (i && bk[i - 1][k]) k--; }
    const segs = []; ok.forEach((o, i) => { let s = segs[segs.length - 1]; if (!s || s.k !== lab[i]) segs.push(s = { k: lab[i], ch: seq[lab[i] % L], t0: o.t, t1: o.t, v: [], tone: [] }); s.t1 = o.t; s.v.push(o.n.v); s.tone.push(o.n.tone); });
    segs.forEach(s => { s.n = s.v.length; s.j = judge(mean(s.v), median(s.tone), s.ch, set, own); s.vec = mean(s.v); delete s.v; });
    const gaps = []; for (let i = 1; i < segs.length; i++) gaps.push({ from: segs[i - 1].ch, to: segs[i].ch, t: segs[i - 1].t1, gap: segs[i].t0 - segs[i - 1].t1 });
    // Сколько времени потеряно на каждом переходе: длина такта минус обычная длина такта
    const dur = []; for (let i = 1; i < segs.length; i++) dur.push(segs[i].t0 - segs[i - 1].t0);
    const base = median(dur), usual = median(gaps.map(g => g.gap));
    gaps.forEach((g, i) => { const lost = dur[i] - base; g.lost = Math.min(lost, g.gap - usual); g.stall = i > 0 && lost > Math.max(.28, .1 * base) && g.gap > usual + .22; });
    const fit = median(ok.map(o => Math.max(...set.map(c => o.s[c]))));
    const good = segs.filter(s => s.j.r === 'ok').length, bad = segs.filter(s => s.j.r === 'bad').length;
    return { segs, gaps, base, fit, good, bad, unsure: segs.length - good - bad, sure: segs.length ? good / segs.length : 0 };
  }

  // Удары по одному с подписью аккорда (для перестановок и для пробы)
  function label(x, sr, on, set, own, cents) {
    const end = x.length / sr;
    return on.map((o, i) => { const n = notes(x, sr, o.t + .025, Math.min(i + 1 < on.length ? on[i + 1].t - .012 : end, o.t + .42), cents); if (!n) return { t: o.t, r: '?' }; const s = scores(n.v, set, own), k = set.slice().sort((a, b) => s[b] - s[a]); return { t: o.t, ch: k[0], next: k[1], d: s[k[0]] - s[k[1]], tone: n.tone, v: n.v, r: n.tone < .9 || s[k[0]] - s[k[1]] < .012 ? '?' : 'ok' }; });
  }

  root.DSP = { NAMES, OPEN, CH, LO, NN, f2m, m2f, median, quant, rms, mags, noise, onsets, pitch, ring, notes, scores, judge, mean, rhythm, align, label, midis };
})(typeof window !== 'undefined' ? window : globalThis);
if (typeof module !== 'undefined') module.exports = globalThis.DSP;
