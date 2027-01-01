/* Ядро методики. Вход: журнал попыток и правила. Выход: уровень, вердикт, следующее задание.
   Здесь нет экрана, звука, хранения и надписей: вместо фраз ядро отдаёт коды [код, данные], их переводит text/ru.js.
   Состояние навыка меняет только этот файл. */
(function (root) {
  'use strict';
  const C = root.CONTENT, CH = () => root.DSP.CH;
  const DAY = 86400e3;

  // ---------- Состояние ----------
  const fresh = () => ({ n: 0, last: 0, breakAt: 0, days: [], tuned: 0, probaAt: 0, own: {}, ownBpm: 0, ownJit: 0, pairs: {}, play: {}, barre: { lvl: 0, dead: null, tries: 0 }, sing: {}, skills: {}, bad: [] });
  const P = (s, k) => s.pairs[k] || (s.pairs[k] = { best: 0, last: 0, n: 0, stalls: 0 });
  const Y = (s, k) => s.play[k] || (s.play[k] = { bpm: 0, clean: 0, n: 0, jit: 0, top: 0 });
  const G = (s, k) => s.sing[k] || (s.sing[k] = { stage: 0, n: 0 });
  const startBpm = (s, R) => Math.max(R.start.min, Math.min(R.start.max, Math.round((s.ownBpm ? s.ownBpm * R.start.own : R.start.bpm) / 2) * 2));
  const pairsOf = song => { const q = C.SONGS[song].seq, r = []; q.forEach((c, i) => { const k = c + '-' + q[(i + 1) % q.length]; if (!r.includes(k) && !r.includes(k.split('-').reverse().join('-'))) r.push(k); }); return r; };
  const pairKey = (song, a, b) => pairsOf(song).find(k => k === a + '-' + b || k === b + '-' + a) || a + '-' + b;

  // ---------- Навыки ----------
  // Какой навык проверяет задание. Настройка навыком не считается.
  function skillOf(t) {
    return t.type === 'change' ? 'change:' + t.key : t.type === 'pick' ? t.kind === 'barre' ? 'barre:' + t.lvl : 'chord:' + t.chord : t.type === 'strum' ? 'strum:' + t.chord
      : t.type === 'play' ? 'circle:' + t.song : t.type === 'sing' ? `sing:${t.song}:${C.STAGES[t.stage]}` : '';
  }
  // none: не проверен, learning: учится, works: получилось в один день, confirmed: в разные дни, refresh: подтверждён до перерыва
  function skillState(s, id, now, R) {
    const e = s.skills[id]; if (!e || !e.n) return 'none';
    if (e.days.length >= R.confirmDays) { const brk = now - s.last > R.breakDays * DAY ? s.last : s.breakAt; return brk && e.lastOk <= brk ? 'refresh' : 'confirmed'; }
    return e.days.length ? 'works' : 'learning';
  }
  const confirmed = (s, id, R) => { const e = s.skills[id]; return !!e && e.days.length >= R.confirmDays; };
  function skillMap(song) {
    const q = C.SONGS[song].seq, ch = q.filter((c, i) => q.indexOf(c) === i);
    return { chords: ch.map(c => 'chord:' + c), changes: pairsOf(song).map(k => 'change:' + k), song: ['strum:Am', 'circle:' + song], sing: C.STAGES.map(x => `sing:${song}:${x}`), barre: C.BARRE.map((b, i) => 'barre:' + i) };
  }

  // ---------- Задания ----------
  const T = {
    tune: why => ({ type: 'tune', why }),
    change: (R, k, why) => ({ type: 'change', pair: k.split('-'), key: k, sec: R.changeSec, why }),
    play: (s, R, song, why, bpm, bars) => ({ type: 'play', song, seq: C.SONGS[song].seq, bars: bars || R.songBars, bpm: Math.round(bpm || (s.play[song] || {}).bpm || startBpm(s, R)), why }),
    strum: (R, bpm, why) => ({ type: 'strum', chord: 'Am', bpm: Math.round(bpm), sec: R.strumSec, why }),
    check: (ch, why) => ({ type: 'pick', kind: 'chord', chord: ch, fr: CH()[ch], fing: C.FING[ch], base: 1, why }),
    barre: (s, why) => { const b = C.BARRE[s.barre.lvl]; return { type: 'pick', kind: 'barre', lvl: s.barre.lvl, fr: b.fr, fing: b.fing, base: b.base, why }; },
    sing: (s, R, song, why, bpm) => ({ type: 'sing', song, seq: C.SONGS[song].seq, stage: (s.sing[song] || { stage: 0 }).stage, bars: R.songBars, bpm: Math.round(bpm || Math.max(R.sing.minBpm, ((s.play[song] || {}).bpm || startBpm(s, R)) * R.sing.ease)), why })
  };
  const tag = t => t.again || (t.type === 'change' ? 'change:' + t.key : t.type === 'pick' ? 'pick:' + (t.chord || 'barre') : t.type === 'strum' ? 'strum:Am' : t.type);

  // Самая слабая смена: сначала та, где он реально спотыкался в песне. Подтверждённые без сбоев не берём.
  function weakPair(s, song, R, now) {
    const all = pairsOf(song), open = all.filter(k => (s.pairs[k] || {}).stalls || skillState(s, 'change:' + k, now || s.last, R) !== 'confirmed'), ks = open.length ? open : all;
    let best = ks[0], v = 1e9; for (const k of ks) { const p = s.pairs[k], r = p ? (p.last || p.best || 20) - p.stalls * 6 : 18; if (r < v) { v = r; best = k; } } return { key: best, done: !open.length };
  }

  // План занятия. o: {now, day, song, minutes, throat: горло болит}
  function plan(s, R, o) {
    const q = [], song = o.song, long = o.minutes >= 30, w = weakPair(s, song, R, o.now), k = w.key, p = s.pairs[k], y = s.play[song], g = s.sing[song];
    const stale = pairsOf(song).filter(z => skillState(s, 'change:' + z, o.now, R) === 'refresh');
    if (o.now - s.tuned > R.tuneEveryMin * 60e3) q.push(T.tune(['tune']));
    if (stale.length) stale.slice(0, long ? 2 : 1).forEach(z => q.push(T.change(R, z, ['refresh'])));
    else if (!w.done) q.push(T.change(R, k, p && p.stalls ? ['pairStall'] : p ? ['pairSlow', { n: p.last }] : ['pairFirst']));
    const last = C.BARRE.length - 1, bid = 'barre:' + s.barre.lvl, be = s.skills[bid], bState = skillState(s, bid, o.now, R), bDone = s.barre.lvl === last && bState === 'confirmed', bToday = be && be.days.includes(o.day);
    const why = s.barre.dead && s.barre.dead.length ? ['barreDead', { dead: s.barre.dead }] : be && be.days.length ? ['barreWon'] : s.barre.tries ? ['barreSame'] : ['barreFirst'];
    const barre = !bDone && !bToday && (long || (w.done && !stale.length)); if (barre) q.push(T.barre(s, why));
    q.push(T.play(s, R, song, y && y.n ? y.clean ? ['playUp', { top: y.top, bpm: y.bpm }] : ['playSame', { bpm: y.bpm }] : s.ownBpm ? ['playOwn', { own: Math.round(s.ownBpm), bpm: startBpm(s, R) }] : ['playSlow']));
    if (barre && long) q.push(Object.assign(T.barre(s, ['barreAgain']), { second: 1 }));
    if (long && !o.throat) q.push(T.sing(s, R, song, !g || !g.n ? ['singFirst'] : ['singStage', { n: g.stage + 1, of: C.STAGES.length }]));
    return q;
  }
  // Задание из очереди перед показом: темп и ступень могли измениться. null: уже не нужно.
  function freshen(s, R, t, day) {
    if (t.type === 'pick' && t.kind === 'barre') { const e = s.skills['barre:' + s.barre.lvl]; if (t.second && (s.barre.lvl !== t.lvl || e && e.days.includes(day))) return null; return Object.assign({}, t, T.barre(s, t.why)); }
    if (t.type === 'play' && !t.fixed) return Object.assign({}, t, { bpm: (s.play[t.song] || {}).bpm || t.bpm });
    return t;
  }

  // Совет по молчащим струнам баррэ. dead: индексы от 6-й (0) к 1-й (5)
  function barreTip(dead, n, prev, lvl) {
    const d = dead.slice().sort(), same = prev && prev.length && d.length === prev.length && d.every((x, i) => x === prev[i]), held = i => [1, 2].includes(i) || (lvl === 6 && i === 3);
    if (lvl >= 4 && d.every(held)) return 'tipOther';
    if (d.length >= Math.max(3, n - 1)) return 'tipAll';
    if (same) return 'tipSame';
    if (d.includes(5) && d.includes(4)) return 'tipThin';
    if (d.length === 1 && d[0] === 5) return 'tipFirst';
    if (d.length === 1 && d[0] === 0) return 'tipSixth';
    return 'tipJoint';
  }

  // ---------- Одна попытка ----------
  // Меняет s. ctx нужен только живому занятию (что уже вставляли), на состояние не влияет.
  function step(s, a, R, ctx) {
    const t = a.task, r = a.r, done = ctx && ctx.done || [], room = ctx ? (ctx.inserted || 0) < R.insertsMax : false, say = [], ins = [];
    let head = ['ok'], mood = 'ok', ok = null;
    if (s.last && a.at - s.last > R.breakDays * DAY) s.breakAt = s.last;
    s.last = Math.max(s.last, a.at); s.n++;
    if (t.type === 'proba') { probaStep(s, a); return { head: ['ok'], mood: 'ok', say, ins, ok }; }
    if (r.deaf) return { head: [r.deaf === 'none' ? 'deafNone' : 'deafMess'], mood: 'q', say: [[r.deaf === 'none' ? 'closer' : 'quieter']], retry: true, ins, ok };
    const song = t.song || (ctx && ctx.song) || a.song || 'zvezda';

    if (t.type === 'tune') { s.tuned = a.at; head = [r.skipped ? 'tuneSkip' : 'tuneOk']; if (r.skipped) { mood = 'q'; say.push(['tuneSkip']); } return { head, mood, say, ins, ok }; }

    if (t.type === 'change') {
      const p = P(s, t.key), was = p.last, K = R.change; p.n++; p.last = r.cpm; p.best = Math.max(p.best, r.cpm); ok = r.cpm >= K.ok;
      head = ['cpm', { n: r.cpm }]; if (was) say.push([r.cpm > was ? 'wasMore' : r.cpm < was ? 'wasLess' : 'wasSame', { n: was }]);
      const w = t.pair.slice().sort((x, y) => r.miss[y] - r.miss[x])[0], o = t.pair.find(c => c !== w);
      if (r.unsure > r.total * K.unsureShare) say.push(['unsureHits', { n: r.unsure, of: r.total }]);
      if (r.miss[w] >= K.missMin && r.miss[w] >= r.miss[o] * K.missRatio) { say.push(['missing', { ch: w, n: r.miss[w] }]); mood = 'fix'; if (room) ins.push(T.check(w, ['lostMore', { ch: w, other: o }])); }
      else if (r.slowTo && r.slowBy > K.slowBy) say.push(['slowTo', { ch: r.slowTo, by: r.slowBy }]);
      const need = Math.ceil(((s.play[song] || {}).bpm || startBpm(s, R)) / 4);
      say.push(r.cpm >= need * K.reserve ? ['needReserve', { need }] : r.cpm >= need ? ['needJust', { need }] : ['needShort', { need, lack: need - r.cpm }]);
      if (r.cpm >= K.easeAt) p.stalls = Math.max(0, p.stalls - 1);
    }

    if (t.type === 'pick') {
      const dead = r.str.filter(q => q.r === 'dead').map(q => q.i), oth = r.str.filter(q => q.r === 'other').map(q => q.i), un = r.str.filter(q => q.r === '?').map(q => q.i), n = r.str.length;
      ok = !dead.length && !oth.length && un.length <= n * R.pick.unsureShare;
      head = dead.length || oth.length ? ['ringSome', { n: n - dead.length - oth.length - un.length, of: n }] : un.length ? ['ringAlmost'] : ['ringAll']; if (dead.length || oth.length) mood = 'fix';
      if (un.length) say.push(['strUnsure', { str: un }]);
      if (oth.length) say.push([t.kind === 'barre' ? 'strOtherBarre' : 'strOther', { str: oth }]);
      if (t.kind === 'barre') {
        const b = s.barre, prev = b.dead; b.tries++;
        if (ok) b.dead = [];
        else if (dead.length) { b.dead = dead; if (prev && prev.length > dead.length) say.push(['strBetter', { prev, dead }]); else say.push(['strDead', { str: dead }]); say.push([barreTip(dead, n, prev, t.lvl)]); }
      } else if (dead.length) {
        const open = dead.filter(i => t.fr[i] === 0), pr = dead.filter(i => t.fr[i] !== 0);
        say.push(['strDead', { str: dead }]); if (open.length) say.push(['openMuted', { str: open }]); if (pr.length) say.push(['notPressed', { str: pr }]);
      } else if (!oth.length) say.push(['chordFine']);
    }

    if (t.type === 'strum') {
      const K = R.strum; ok = r.part < K.even; head = [ok ? 'even' : r.part < K.almost ? 'evenAlmost' : 'uneven']; mood = r.part < K.almost ? 'ok' : 'fix';
      say.push(['jitter', { ms: Math.round(r.jit), step: Math.round(r.beat * 500) }]); if (Math.abs(r.drift) > K.drift) say.push([r.drift > 0 ? 'faster' : 'slower', { p: Math.round(Math.abs(r.drift)) }]);
    }

    if (t.type === 'play') {
      const K = R.play, y = Y(s, t.song); y.n++; y.jit = r.jit; y.bpm = y.bpm || t.bpm; ok = false;
      const byKey = {}; r.stalls.forEach(g => { const k = pairKey(t.song, g.from, g.to); (byKey[k] = byKey[k] || []).push(g); });
      const wk = Object.keys(byKey).sort((a, b) => byKey[b].length - byKey[a].length || byKey[b][0].lost - byKey[a][0].lost)[0];
      const badBy = {}; r.badSeg.forEach(c => badBy[c] = (badBy[c] || 0) + 1); const bc = Object.keys(badBy).sort((a, b) => badBy[b] - badBy[a])[0];
      for (const k in byKey) P(s, k).stalls = Math.min(K.stallsMax, P(s, k).stalls + 1);
      if (wk) {
        mood = 'fix'; const g = byKey[wk], w = g.slice().sort((a, b) => b.lost - a.lost)[0];
        head = ['stalls', { n: r.stalls.length }]; say.push([g.length > 1 ? 'stallMost' : 'stallOne', { from: w.from, to: w.to, lost: w.lost }]);
        y.clean = 0; if (r.stalls.length > 1) y.bpm = Math.max(K.minBpm, Math.round(t.bpm * K.slower));
        if (room && !done.includes('change:' + wk)) { ins.push(T.change(R, wk, ['lostHere', { lost: w.lost }])); ins.push(T.play(s, R, t.song, ['playAgain', { bpm: y.bpm, from: w.from, to: w.to }])); }
      } else if (badBy[bc] >= K.badTwice) {
        mood = 'fix'; head = ['wrongChord', { ch: bc }]; const lk = r.badSeg.map((c, i) => c === bc ? r.like[i] : 0).filter(Boolean), L = lk.sort((a, b) => lk.filter(q => q === b).length - lk.filter(q => q === a).length)[0];
        say.push(['wrongLike', { n: badBy[bc], ch: L }]); y.clean = 0; if (room && !done.includes('pick:' + bc)) ins.push(T.check(bc, ['circleMiss', { ch: bc, n: badBy[bc] }]));
      } else if (r.part > K.loose) {
        mood = 'fix'; head = ['rhythmLoose']; say.push(['limp', { ms: Math.round(r.jit) }]); if (room && !done.includes('strum:Am')) ins.push(T.strum(R, t.bpm, ['strumOnly']));
      } else {
        head = ['clean']; y.clean++; y.top = Math.max(y.top, t.bpm); ok = t.bpm >= K.okBpm; const cap = Math.max(K.songBpm, s.ownBpm || 0), nb = Math.min(cap, t.bpm + (y.clean > 1 ? K.upAgain : K.up)); if (nb > t.bpm) { y.bpm = nb; say.push(['nextBpm', { bpm: nb, was: t.bpm }]); } else say.push(['bpmEnough']);
      }
      if (Math.abs(r.bpm / t.bpm - 1) > K.offTempo) say.push(['offTempo', { real: Math.round(r.bpm), bpm: t.bpm }]);
      if (r.unsure >= K.unsure) say.push(['barsUnsure', { n: r.unsure, of: r.segs }]);
    }

    let sg = null, lost = false, handOk = false;
    if (t.type === 'sing') {
      const K = R.sing, y = s.play[t.song] || {}, base = y.jit || s.ownJit || 0, hand = r.stops.length; sg = G(s, t.song); sg.n++;
      lost = a.self === 'lost'; const drown = !hand && r.part > K.drownPart && r.jit > Math.max(K.drownJit, base * K.jitRatio); handOk = !drown && hand === 0 && (!base || r.jit < Math.max(K.jit, base * K.jitRatio)); ok = handOk && !lost;
      if (drown) say.push(['drown']); else if (hand) say.push(['handStop', { n: hand, max: Math.max(...r.stops) }]); else if (!handOk) say.push(['handLoose', { ms: Math.round(r.jit), base: Math.round(base) }]); else say.push([r.sure >= K.sure ? 'handFine' : 'handFineish']);
      const again = why => { if (room && !done.includes('sing2')) ins.push(Object.assign(T.sing(s, R, t.song, why, t.bpm * K.slower), { again: 'sing2' })); };
      if (drown) { mood = 'q'; ok = null; head = ['notHeard']; say.push(['stageStay']); }
      else if (ok) head = ['together'];
      else if (handOk) { mood = 'fix'; head = ['handYesVoiceNo']; say.push(['goodOrder']); }
      else if (!lost) { mood = 'fix'; head = ['voiceYesHandNo']; say.push(['notAuto']); again(['sameSlower']); }
      else { mood = 'fix'; head = ['bothNo']; if (sg.stage > 0 && sg.stage === t.stage) { sg.stage--; say.push(['stageDown', { stage: C.STAGES[sg.stage] }]); } else say.push(['slowerNext']); again(['lowerSlower']); }
    }

    // ---------- Учёт навыка: одно правило для всего ----------
    const id = skillOf(t);
    if (id && ok !== null) {
      const e = s.skills[id] || (s.skills[id] = { n: 0, days: [], last: 0, lastOk: 0 }), was = confirmed(s, id, R); e.n++; e.last = a.at;
      if (ok) { e.lastOk = a.at; if (!e.days.includes(a.day)) e.days.push(a.day); }
      const now = confirmed(s, id, R);
      if (ok) {
        if (t.kind === 'barre') {
          if (now && t.lvl === s.barre.lvl && s.barre.lvl < C.BARRE.length - 1) { s.barre.lvl++; s.barre.dead = null; say.push(['barreNext', { lvl: s.barre.lvl }]); }
          else say.push([now ? was ? 'stillFine' : 'confirmedNow' : 'otherDay']);
        } else if (t.type === 'sing') {
          if (now && sg.stage === t.stage && sg.stage < C.STAGES.length - 1) { sg.stage++; say.push(['stageUp', { stage: C.STAGES[sg.stage] }]); }
          else say.push([now ? sg.stage === C.STAGES.length - 1 ? 'stageLast' : 'stillFine' : 'otherDay']);
        } else if (now && !was) say.push(['confirmedNow']); else if (!now) say.push(['otherDay']);
      }
    }
    if (t.type === 'sing') say.push(['noChords']);
    return { head, mood, say, ins, ok };
  }

  function probaStep(s, a) {
    const t = a.task, r = a.r;
    if (t.step === 'tune' && r.ok) s.tuned = a.at;
    if (t.step === 'chord' && r.ok && Array.isArray(r.v) && r.v.length === root.DSP.NN) s.own[t.chord] = r.v;
    if (t.step === 'song' && !r.deaf) { s.ownBpm = r.bpm; s.ownJit = r.jit; }
    if (t.step === 'done') s.probaAt = a.at;
  }

  // ---------- Журнал ----------
  const num = v => typeof v === 'number' && isFinite(v), str = (v, n) => typeof v === 'string' && v.length <= (n || 60), arr = Array.isArray, idx = a => arr(a) && a.every(i => Number.isInteger(i) && i >= 0 && i < 6);
  const STR = ['ring', 'dead', 'other', '?'], known = c => Object.prototype.hasOwnProperty.call(CH(), c);
  // Можно ли верить записи. Проверяем и свои, и пришедшие из файла.
  function valid(a) {
    if (!a || typeof a !== 'object' || !str(a.id, 40) || !/^[\w.-]+$/.test(a.id) || !num(a.at) || a.at < 1.6e12 || a.at > 4e12 || !/^\d{4}-\d\d-\d\d$/.test(a.day) || !a.task || !a.r || typeof a.r !== 'object') return false;
    const t = a.task, r = a.r, song = Object.prototype.hasOwnProperty.call(C.SONGS, t.song); if (a.mark && a.mark !== 'wrong') return false;
    if (r.deaf) return ['none', 'mess'].includes(r.deaf) && ['change', 'play', 'strum', 'sing', 'proba'].includes(t.type);
    switch (t.type) {
      case 'tune': return true;
      case 'change': return arr(t.pair) && t.pair.length === 2 && t.pair.every(known) && t.key === t.pair.join('-') && num(r.cpm) && num(r.total) && num(r.unsure) && !!r.miss && t.pair.every(c => num(r.miss[c]));
      case 'pick': return arr(t.fr) && t.fr.length === 6 && arr(r.str) && r.str.length > 0 && r.str.length <= 6 && idx(r.str.map(q => q && q.i)) && r.str.every(q => STR.includes(q.r)) && (t.kind === 'barre' ? Number.isInteger(t.lvl) && !!C.BARRE[t.lvl] : t.kind === 'chord' && known(t.chord));
      case 'strum': return known(t.chord) && num(t.bpm) && [r.part, r.jit, r.beat, r.drift].every(num);
      case 'play': return song && num(t.bpm) && t.bpm > 0 && [r.bpm, r.jit, r.part, r.unsure, r.segs].every(num) && arr(r.stalls) && r.stalls.every(g => g && known(g.from) && known(g.to) && num(g.lost)) && arr(r.badSeg) && r.badSeg.every(known) && arr(r.like);
      case 'sing': return song && num(t.bpm) && t.bpm > 0 && Number.isInteger(t.stage) && !!C.STAGES[t.stage] && [r.part, r.jit, r.sure].every(num) && arr(r.stops) && r.stops.every(num) && ['kept', 'lost'].includes(a.self);
      case 'proba': return ['tune', 'open', 'muted', 'chord', 'song', 'voice', 'done'].includes(t.step) && (t.step !== 'chord' || known(t.chord)) && (t.step !== 'song' || (num(r.bpm) && num(r.jit)));
    } return false;
  }
  const order = (a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  // Уровень целиком из журнала. Отмеченное «ослышался» не считается, но в журнале остаётся.
  function compute(list, R) {
    const s = fresh(), bad = []; for (const a of list.slice().sort(order)) { if (!valid(a)) { bad.push(a && a.id || '?'); continue; } if (a.mark === 'wrong') continue; step(s, a, R); } s.bad = bad; return s;
  }
  const localDay = (ms, off) => { const d = new Date(ms - (off === undefined ? new Date(ms).getTimezoneOffset() : off) * 60e3); return d.toISOString().slice(0, 10); };

  root.CORE = { fresh, compute, step, plan, freshen, valid, order, skillOf, skillState, skillMap, weakPair, pairsOf, pairKey, startBpm, barreTip, tag, T, localDay };
})(typeof self !== 'undefined' ? self : globalThis);
if (typeof module !== 'undefined') module.exports = globalThis.CORE;
