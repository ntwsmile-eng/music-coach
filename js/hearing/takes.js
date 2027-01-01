/* Из записанного куска звука в результат задания. Чистые функции, проверяются в node. */
(function (root) {
  'use strict';
  const D = root.DSP, OTHER = ['Am', 'C', 'Dm', 'G', 'E', 'A7', 'Em', 'F'];
  function change(x, sr, pair, own, dur) {
    const on = D.onsets(x, sr, { gap: .22 }); if (on.length < 6) return { deaf: 'none', total: on.length };
    const set = pair.concat(OTHER.filter(c => !pair.includes(c) && !(c === 'Em' && pair.includes('G')))), l = D.label(x, sr, on, pair, own), miss = { [pair[0]]: 0, [pair[1]]: 0 }, to = { [pair[0]]: [], [pair[1]]: [] };
    let unsure = 0, clean = 0, prev = null, okN = 0; const marks = [];
    // prev: последний уверенно услышанный аккорд. Неясный удар между двумя верными ничего не портит, неверный обрывает.
    l.forEach(e => {
      if (!e.v) { unsure++; marks.push('?'); return; }
      const want = prev ? pair.find(c => c !== prev.ch) : e.ch, j = D.judge(e.v, e.tone, want, set, own), same = prev && D.judge(e.v, e.tone, prev.ch, set, own);
      if (j.r === 'ok') { okN++; if (prev && !prev.bad) { clean++; to[want].push(e.t - prev.t); } marks.push('ok'); prev = { ch: want, t: e.t }; }
      else if (same && same.r === 'ok') { okN++; marks.push('same'); prev = { ch: prev.ch, t: e.t }; } // тот же аккорд ещё раз: не ошибка
      else if (j.r === '?' || same && same.r === '?') { unsure++; marks.push('?'); }
      else { miss[want]++; marks.push('bad'); if (prev) prev.bad = true; }
    });
    if (okN < on.length * .3) return { deaf: 'mess', total: on.length };
    const a = D.median(to[pair[0]]), b = D.median(to[pair[1]]), slow = a > b ? pair[0] : pair[1];
    return { cpm: Math.round(clean / dur * 60), clean, total: on.length, unsure, miss, slowTo: a && b ? slow : null, slowBy: Math.abs(a - b), marks, t: on.map(o => +o.t.toFixed(2)) };
  }
  function play(x, sr, seq, bpm, own) {
    const on = D.onsets(x, sr); if (on.length < seq.length * 2) return { deaf: 'none', total: on.length };
    const r = D.rhythm(on, bpm ? 60 / bpm : 0); if (!r) return { deaf: 'none', total: on.length };
    const a = D.align(x, sr, r.on, seq, own, { also: OTHER.filter(c => !seq.includes(c)) }); if (!a) return { deaf: 'none', total: on.length };
    if (a.sure < .45 || a.fit < .78 && a.sure < .8 && r.part > .14) return { deaf: 'mess', total: on.length, sure: +a.sure.toFixed(2), bpm: +r.bpm.toFixed(1), jit: +r.jit.toFixed(0) };
    return { bpm: +r.bpm.toFixed(1), beat: r.beat, jit: +r.jit.toFixed(1), part: +r.part.toFixed(3), drift: +r.drift.toFixed(1), total: r.n, segs: a.segs.length, good: a.good, unsure: a.unsure, sure: +a.sure.toFixed(2), fit: +a.fit.toFixed(3),
      stalls: a.gaps.filter(g => g.stall).map(g => ({ from: g.from, to: g.to, lost: +g.lost.toFixed(2), t: +g.t.toFixed(2) })), badSeg: a.segs.filter(s => s.j.r === 'bad').map(s => s.ch), like: a.segs.filter(s => s.j.r === 'bad').map(s => s.j.best),
      line: a.segs.map(s => ({ c: s.ch, a: +s.t0.toFixed(2), b: +s.t1.toFixed(2), r: s.j.r, d: +s.j.d.toFixed(3), n: s.n })), t: r.on.map(o => +o.t.toFixed(2)) };
  }
  function strum(x, sr, bpm) { const on = D.onsets(x, sr), r = on.length > 11 && D.rhythm(on, 60 / bpm); if (!r) return { deaf: 'none', total: on.length }; return { bpm: +r.bpm.toFixed(1), beat: r.beat, jit: +r.jit.toFixed(1), part: r.part, drift: r.drift, total: r.n, t: r.on.map(o => +o.t.toFixed(2)) }; }
  // Пение: слушаем только правую руку, по верхним частотам.
  function sing(x, sr, bpm, seq, own) {
    const on = D.onsets(x, sr, { voice: true }); if (on.length < 10) return { deaf: 'none', total: on.length };
    const r = D.rhythm(on, 60 / bpm); if (!r) return { deaf: 'none', total: on.length };
    const t = r.on.map(o => o.t), stops = []; for (let i = 1; i < t.length; i++) { const g = t[i] - t[i - 1]; if (g > Math.max(1.55 * r.beat, 1.7 * D.quant(t.slice(1).map((v, k) => v - t[k]), .8))) stops.push(+(g - r.beat).toFixed(2)); }
    // Если голос тихий и круг аккордов всё же читается, короткие остановки видно по длине тактов.
    let sure = 0; const a = seq && r.part < .13 && D.align(x, sr, r.on, seq, own, { also: OTHER.filter(c => !seq.includes(c)) });
    if (a) { sure = a.sure; if (a.sure >= .9) a.gaps.filter(g => g.stall && g.lost > .4).forEach(g => { if (!stops.some(s => Math.abs(s - g.lost) < .4)) stops.push(+g.lost.toFixed(2)); }); }
    return { bpm: +r.bpm.toFixed(1), beat: r.beat, jit: +r.jit.toFixed(1), part: r.part, stops, sure: +sure.toFixed(2), total: r.n, t: t.map(v => +v.toFixed(2)) };
  }
  // Образец аккорда с его гитары: несколько ударов подряд. Берём, только если и по теории это тот самый аккорд.
  function sample(x, sr, ch) {
    const on = D.onsets(x, sr, { gap: .25 }); if (on.length < 2) return { ok: false, n: on.length };
    const l = D.label(x, sr, on, OTHER).filter(e => e.v); if (!l.length) return { ok: false, n: 0 };
    const v = D.mean(l.map(e => e.v)), j = D.judge(v, D.median(l.map(e => e.tone)), ch, OTHER);
    return { ok: j.r === 'ok', r: j.r, d: +j.d.toFixed(3), like: j.r === 'ok' ? ch : j.best, n: on.length, tone: +D.median(l.map(e => e.tone)).toFixed(3), each: l.map(e => e.ch + (e.r === '?' ? '?' : '')).join(' '), v: Array.from(v, a => +a.toFixed(3)) };
  }
  root.TAKES = { change, play, strum, sing, sample };
})(typeof window !== 'undefined' ? window : globalThis);
if (typeof module !== 'undefined') module.exports = globalThis.TAKES;
