/* Экран и ход занятия. Слух в hearing, правила в core, надписи в text, звук в audio, хранение в store.js. */
(async () => {
  'use strict';
  const D = window.DSP, CO = window.CORE, C = window.CONTENT, R = window.RULES, X = window.TEXT, U = X.ui, EAR = window.EAR, esc = window.BOARD.esc;
  const $ = s => document.querySelector(s), panel = $('#panel'), live = $('#live'), wait = ms => new Promise(r => setTimeout(r, ms));
  const board = (o = {}) => { $('#board').innerHTML = window.BOARD(Object.assign({ name: U.board }, o)); };
  const chordBoard = c => board({ fr: D.CH[c], fing: C.FING[c], base: 1, name: U.chord(c) });
  const say = (big, sub, extra) => { live.innerHTML = (big ? `<div class="big">${big}</div>` : '') + (sub ? `<div class="sub">${sub}</div>` : '') + (extra || ''); };
  const view = h => { panel.innerHTML = h; note(); try { scrollTo(0, 0); } catch { } };
  const on = (id, f) => { const e = $('#' + id); if (e) e.onclick = f; };
  const btn = (id, txt, cls) => `<button id="${id}"${cls ? ` class="${cls}"` : ''}>${esc(txt)}</button>`;
  const p = (t, cls) => t ? `<p${cls ? ` class="${cls}"` : ''}>${esc(t)}</p>` : '', li = (a, b) => `<li><span>${esc(a)}</span><span>${esc(b)}</span></li>`;
  document.title = U.app; $('#name').textContent = U.app; $('#mic').lastChild.textContent = U.listening;

  // ---------- Журнал и уровень ----------
  let store, list = [], S = CO.fresh(), Q = null, CFG = { song: 'zvezda', click: true, minutes: 30, probaSkip: false, copyAt: 0 }, failed = false, hurt = 'no', run = 0, cur = null, onBreak = null, fresh = null;
  const now = () => Date.now(), today = () => CO.localDay(now()), uid = () => now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  const note = () => { const n = $('#savenote'); if (n) n.textContent = store && !store.real ? U.noSave : failed ? U.saveFail : ''; };
  const write = async w => { try { await w; failed = false; } catch (e) { console.error(e); failed = true; } note(); };
  const saveCfg = () => write(store.set('settings', CFG)), saveQ = () => write(store.set('session', Q));
  const own = () => { const o = {}; for (const k in S.own) o[k] = Float32Array.from(S.own[k]); return Object.keys(o).length ? o : null; };
  const env = () => ({ sr: M.sr, via: M.via, floor: M.floor, wake: M.locked, ua: navigator.userAgent });
  const slimTask = t => { const o = {}; for (const k of ['type', 'kind', 'key', 'pair', 'song', 'seq', 'bpm', 'bars', 'sec', 'lvl', 'fr', 'chord', 'stage', 'step', 'second']) if (t[k] !== undefined) o[k] = t[k]; return o; };
  const attempt = (t, r, self) => ({ v: 1, id: uid(), at: now(), day: today(), sid: Q ? Q.sid : '', app: window.APP.version, rules: R.id, song: CFG.song, task: slimTask(t), r, self: self || '', mark: '', env: env() });

  // ---------- Микрофон ----------
  const M = window.CAPTURE.mic({ state: v => { $('#mic').hidden = !v; }, lost: () => broke(U.lost) });
  function broke(why) { run++; if (M.on) M.stop(); if (onBreak) onBreak(why); }
  addEventListener('pagehide', () => { if (M.on) M.stop(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && M.on) broke(U.hidden); });
  async function mic(back) {
    say('', U.micAsk);
    try { await M.start(); say('', ''); return true; }
    catch (e) { const n = e && e.name; say('', ''); view(`<h1>${esc(n === 'NotFoundError' ? U.micNone : n === 'Silent' ? U.micSilent : U.micNo)}</h1><ol>${U.micHow.map(x => `<li>${esc(x)}</li>`).join('')}</ol><div class="foot">${btn('re', U.again)}${btn('home', U.home, 'link')}</div>`); on('re', () => back()); on('home', home); return false; }
  }
  async function hush(id) { // короткая тишина: меряем фон комнаты
    say(U.quiet, U.quietSub); M.reset(); await wait(1100); if (id !== run) return; const f = D.noise(M.get(.15), M.sr); M.floor = M.floor ? Math.min(f, M.floor * 2) : f; // струны могли ещё звенеть: берём меньшее
  }
  const stopBtn = (txt = U.stop) => { panel.querySelector('.foot').innerHTML = btn('stop', txt, 'ghost'); };

  // ---------- Главная ----------
  const installed = () => navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  const needCopy = () => { const n = list.filter(a => a.at > CFG.copyAt && a.task.type !== 'proba').length; return n >= 10 && now() - (CFG.copyAt || (list[0] || {}).at || now()) > 7 * 86400e3; };
  const top = () => (fresh ? `<div class="bar">${p(U.update)}${btn('upd', U.updateGo, 'ghost')}</div>` : '') + (!installed() && /iPhone|iPad|Android/.test(navigator.userAgent) ? p(U.install, 'why') : '');
  const bindTop = () => on('upd', () => { if (fresh) fresh.postMessage('apply'); });
  function home() {
    cur = null; onBreak = null; run++; if (M.on) M.stop(); board(); say('', '');
    if (!S.probaAt && !CFG.probaSkip && !S.n) {
      view(`${top()}<h1>${esc(U.probaTitle)}</h1>${p(U.probaLead)}<ul>${U.probaHow.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p class="dim" id="savenote"></p><div class="foot">${btn('go', U.probaGo)}${btn('skip', U.probaSkip, 'link')}${btn('data', U.data, 'link')}${p(U.privacy, 'dim')}</div>`);
      bindTop(); on('go', () => proba()); on('skip', () => { CFG.probaSkip = true; saveCfg(); home(); }); on('data', data); return;
    }
    const g = S.sing[CFG.song], y = S.play[CFG.song], k = CO.weakPair(S, CFG.song, R, now()).key, pr = S.pairs[k], off = Math.floor((now() - S.last) / 86400e3), keep = Q && now() - Q.at < 12 * 3600e3 && (Q.cur || Q.queue.length), other = Object.keys(C.SONGS).find(x => x !== CFG.song), seg = (name, v, opts) => `<div class="seg" role="group" aria-label="${esc(name)}">${opts.map(([a, b]) => `<button data-${v[0]}="${a}" aria-pressed="${String(v[1]) === String(a)}">${esc(b)}</button>`).join('')}</div>`;
    view(`${top()}<h1>${esc(S.n ? U.homeNext : U.homeFirst)}</h1>${S.last && off >= R.breakDays ? p(U.pause(off), 'why') : ''}<ul class="steps">${li(U.rowChange(k), U.rowChangeV(pr && pr.last))}${li(U.rowSong(CFG.song), U.rowSongV(y && y.bpm || CO.startBpm(S, R)))}${li(U.rowBarre, U.barre(S.barre.lvl))}${li(U.rowSing, U.low(U.stage(C.STAGES[g ? g.stage : 0])))}</ul>
      <h2>${esc(U.time)}</h2>${seg(U.time, ['min', CFG.minutes], [[10, U.time10], [30, U.time30]])}<h2>${esc(U.hurt)}</h2>${seg(U.hurt, ['hurt', hurt], [['no', U.hurtNo], ['hand', U.hurtHand], ['throat', U.hurtThroat]])}${hurt === 'hand' ? p(U.handRest, 'warm') : hurt === 'throat' ? p(U.throatRest, 'dim') : ''}
      <label class="opt" for="ck"><input type="checkbox" id="ck" ${CFG.click ? 'checked' : ''}>${esc(U.clicks)}</label>${needCopy() ? p(U.dOld, 'warm') : ''}<p class="dim" id="savenote"></p>
      <div class="foot">${hurt === 'hand' ? '' : keep ? btn('cont', U.resume) + btn('go', U.drop, 'ghost') : btn('go', U.begin)}${btn('song', U.other(other), 'ghost')}${btn('skills', U.skills, 'link')}${btn('data', U.data, 'link')}</div>`);
    bindTop(); $('#ck').onchange = e => { CFG.click = e.target.checked; saveCfg(); };
    panel.querySelectorAll('.seg button').forEach(b => { b.onclick = () => { if (b.dataset.min) { CFG.minutes = +b.dataset.min; saveCfg(); } else hurt = b.dataset.hurt; home(); }; });
    on('go', begin); on('cont', () => { const t = Q.cur; if (t) { Q.cur = null; Q.queue.unshift(t); } next(); }); on('song', () => { CFG.song = other; Q = null; saveQ(); saveCfg(); home(); }); on('skills', skills); on('data', data);
  }
  function begin() { Q = { sid: uid(), at: now(), song: CFG.song, done: [], inserted: 0, cur: null, queue: CO.plan(S, R, { now: now(), day: today(), song: CFG.song, minutes: CFG.minutes, throat: hurt === 'throat' }) }; next(); }
  function next() { let t = null; while (Q.queue.length && !t) t = CO.freshen(S, R, Q.queue.shift(), today()); if (!t) return finish(); Q.cur = t; saveQ(); intro(t); }
  const draw = t => { if (t.type === 'tune') board(); else if (t.type === 'pick') board({ fr: t.fr, fing: t.fing, base: t.base, barre: t.kind === 'barre', nums: true, name: X.title(t) }); else chordBoard(t.pair ? t.pair[0] : t.chord || t.seq[0]); };
  function intro(t, warn) {
    cur = t; onBreak = why => intro(t, why); run++; draw(t); say(t.bpm ? `${t.bpm}<small>${esc(U.bpmUnit)}</small>` : '', '');
    view(`<h1>${esc(X.title(t))}</h1>${p(X.why(t.why), 'why')}${p(warn, 'warm')}${p(X.how(t))}<p class="dim" id="savenote"></p><div class="foot">${btn('go', U.start)}${t.type === 'play' && t.bars < R.longBars ? btn('long', U.longer, 'link') : ''}${btn('skip', U.skip, 'link')}${btn('end', U.end, 'link')}</div>`);
    on('go', () => start(t)); on('long', () => start(Object.assign({}, t, { bars: R.longBars }))); on('skip', next); on('end', finish);
  }
  async function start(t) {
    const id = ++run; if (!await mic(() => intro(t)) || id !== run) return; if (!panel.querySelector('.foot')) return; stopBtn(); let stopped = false; on('stop', () => { stopped = true; });
    const st = () => stopped || id !== run; let r;
    try { if (t.type === 'tune') r = await tune(st); else { await hush(id); if (id !== run) return; r = t.type === 'pick' ? await pick(t, st) : t.type === 'change' ? await change(t, st) : await beat(t, st); } }
    catch (e) { console.error(e); if (id === run) intro(t, U.broke); return; }
    if (id !== run) return; if (r === null) return intro(t);
    if (t.type === 'sing' && !r.deaf) return askSelf(t, r); result(t, r);
  }

  // ---------- Задания ----------
  async function tune(st) {
    const mark = {}, hold = {}; let want = -1, quiet = 0, last = -1; board({ mark });
    panel.querySelector('.foot').insertAdjacentHTML('afterbegin', `<p class="dim">${esc(U.tuneHard)} <span id="pickstr"></span></p>`);
    $('#pickstr').innerHTML = [0, 1, 2, 3, 4, 5].map(i => `<button class="link num" data-i="${i}">${6 - i}</button>`).join(''); $('#pickstr').onclick = e => { if (e.target.dataset.i) want = +e.target.dataset.i; };
    while (!st()) {
      await wait(110); const n = M.now(); if (n < .2) continue; const x = M.get(n - .14), q = D.pitch(x, 0, M.sr, 6000);
      if (q.c < .86 || D.rms(x, 0, x.length) < 2e-4) { if (++quiet === 8) say('', U.pluck); continue; } quiet = 0;
      const m = D.f2m(q.f); let i = want; if (i < 0) { i = 0; D.OPEN.forEach((o, k) => { if (Math.abs(m - o) < Math.abs(m - D.OPEN[i])) i = k; }); }
      let c = (m - D.OPEN[i]) * 100; if (want >= 0 && Math.abs(c) > 900) c -= Math.round(c / 1200) * 1200;
      if (want < 0 && Math.abs(c) > 260) { say('?', U.far); continue; }
      const good = Math.abs(c) < 7; hold[i] = Math.max(0, (hold[i] || 0) + (good ? 1 : -1)); if (hold[i] >= 3 && mark[i] !== 'ring') { mark[i] = 'ring'; if (want === i) want = -1; }
      if (last !== i || hold[i] === 3) { board({ mark: Object.assign({}, mark, mark[i] === 'ring' ? {} : { [i]: 'now' }) }); last = i; }
      say(U.stringN(i), good ? U.exact : c < 0 ? U.flat(Math.round(-c)) : U.sharp(Math.round(c)), `<div class="needle"><i style="left:${50 + Math.max(-50, Math.min(50, c))}%"></i></div>`);
      if (Object.keys(mark).length === 6) { await wait(500); return { ok: true }; }
      if (M.now() > 60) M.reset();
    }
    return { skipped: true, n: Object.keys(mark).length };
  }
  async function pick(t, st, quick) { // по одной струне: ждём щипок, через полсекунды решаем, идём дальше
    const todo = t.fr.map((f, i) => i).filter(i => t.fr[i] !== 'x'), mark = {}, out = [], again = {}, show = () => board({ fr: t.fr, fing: t.fing, base: t.base, barre: t.kind === 'barre', nums: true, mark, name: t.type ? X.title(t) : U.board }); let from = M.now();
    for (let k = 0; k < todo.length; k++) {
      const i = todo[k], want = D.OPEN[i] + t.fr[i]; mark[i] = 'now'; show(); say(U.stringN(i), k ? U.pickNext : U.pickFirst); let r = null; const t0 = M.now();
      while (!r) {
        await wait(90); if (st()) return null; const n = M.now(); if (n - t0 > 25) { r = { r: '?', why: 'wait' }; break; }
        const a = Math.max(from, n - 2.4), x = M.get(a, n), o = D.onsets(x, M.sr, { floor: M.floor, gap: .2 }).filter(q => q.t + a > from + .05)[0];
        if (o && x.length / M.sr - o.t > .5) { r = D.ring(x, M.sr, o.t - .004, want); from = a + o.t + .3; }
      }
      if (r.r === '?' && !r.why && !again[i]) { again[i] = 1; say(U.stringN(i), U.pickAgain); k--; await wait(500); from = M.now(); continue; }
      mark[i] = r.r; out.push(Object.assign({ i }, r)); say(r.r === 'ring' ? U.ring : r.r === 'dead' ? U.dead : r.r === 'other' ? U.wrongNote : U.unsure, U.stringN(i)); show(); await wait(350); from = M.now();
    }
    if (!quick) say('', U.shake); return { str: out };
  }
  async function change(t, st) {
    for (const n of [3, 2, 1]) { say(n, U.prepare(t.pair[0])); await wait(800); if (st()) return null; }
    const a = M.now(), end = a + t.sec; let shown = -1;
    while (!st() && M.now() < end) { await wait(250); const left = Math.ceil(end - M.now()), x = M.get(Math.max(a, M.now() - 6)), n = D.onsets(x, M.sr, { gap: .22, floor: M.floor }).length; if (left !== shown) { shown = left; say(U.leftS(left), t.pair.join(' ↔ ') + (n ? '' : U.stillQuiet)); chordBoard(t.pair[(t.sec - left >> 2) % 2]); } }
    const e = Math.min(M.now(), end); if (e - a < 12) return null; say('', U.count); return EAR.take('change', M.get(a, e), M.sr, t.pair, own(), e - a);
  }
  async function beat(t, st) { // круг песни, ровный бой или пение: отсчёт четыре, потом такты
    const B = 60 / t.bpm, bars = t.bars || Math.round(t.sec / B / 4), low = t.type === 'sing', seq = t.seq || [t.chord], t0 = performance.now() + 250, total = 4 + bars * 4; let a = 0;
    for (let i = 0; i < total; i++) {
      const at = t0 + i * B * 1000; if (i < 4 || CFG.click) M.tick((at - performance.now()) / 1000, i % 4 === 0, low);
      while (performance.now() < at) { await wait(Math.max(4, Math.min(40, at - performance.now()))); if (st()) break; } if (st()) break;
      const bar = Math.floor(i / 4) - 1, c = seq[Math.max(0, bar) % seq.length], nx = seq[(Math.max(0, bar) + 1) % seq.length]; if (i === 4) a = Math.max(0, M.now() - .35);
      if (i % 4 === 0) chordBoard(c);
      say(i < 4 ? String(i + 1) : c + (i % 4 > 1 && seq.length > 1 && i < total - 4 ? `<small>${esc(U.next(nx))}</small>` : ''), i < 4 ? U.prepare(seq[0]) : '', `<div class="beats">${[0, 1, 2, 3].map(q => `<i class="${q === i % 4 ? 'on' : ''}"></i>`).join('')}</div>`);
    }
    if (!st()) await wait(B * 1000 + 350); const e = M.now(); if (!a || e - a < B * 16) return null;
    say('', U.parse); const x = M.get(a, e);
    return t.type === 'play' ? EAR.take('play', x, M.sr, seq, t.bpm, own()) : t.type === 'sing' ? EAR.take('sing', x, M.sr, t.bpm, seq, own()) : EAR.take('strum', x, M.sr, t.bpm);
  }

  // ---------- Результат ----------
  function askSelf(t, r) { say('', ''); onBreak = () => { }; view(`<h1>${esc(U.voiceQ)}</h1>${p(U.voiceP)}<div class="foot">${btn('a', U.kept)}${btn('b', U.lostV, 'ghost')}</div>`); on('a', () => result(t, r, 'kept')); on('b', () => result(t, r, 'lost')); }
  function tape(r) {
    if (!r.t || !r.t.length) return ''; const end = r.t[r.t.length - 1] + .5, x = v => (100 * v / end).toFixed(2) + '%'; let h = '';
    (r.line || []).forEach((s, i, l) => { const e = l[i + 1] ? l[i + 1].a : end; h += `<div class="${s.r === 'bad' ? 'bad' : s.r === '?' ? 'un' : ''}" style="left:${x(s.a)};width:${x(e - s.a)}">${esc(s.c)}</div>`; });
    (r.stalls || []).forEach(g => { h += `<div class="gap" style="left:${x(g.t + .1)};width:${x(Math.max(.4, g.lost))}"></div>`; }); r.t.forEach(v => { h += `<i style="left:${x(v)}"></i>`; });
    return `<div class="reel"><div class="tape" style="width:${Math.max(100, Math.round(end / 50 * 100))}%" role="img" aria-label="${esc(U.tape)}">${h}</div></div>${p(U.tapeNote(!!r.line), 'dim')}`;
  }
  function result(t, r, self) {
    const a = attempt(t, r, self), before = JSON.stringify(Q), v = CO.step(S, a, R, { inserted: Q.inserted, done: Q.done, song: CFG.song }); list.push(a); Q.cur = null; Q.done.push(CO.tag(t));
    if (v.retry) Q.queue.unshift(Object.assign({}, t, { why: ['retry'] })); else if (v.ins.length) { Q.inserted++; Q.queue = v.ins.concat(v.ins.some(i => i.type === 'play') ? Q.queue.filter(z => z.type !== 'play') : Q.queue); }
    write(store.add(a, 'session', Q)); onBreak = () => { }; // результат уже записан, погасший экран ничему не мешает
    const then = () => { for (const q of Q.queue) { const z = CO.freshen(S, R, q, today()); if (z) return z; } return null; }, nx = then();
    if (t.type === 'pick') { const mark = {}; r.str.forEach(s => mark[s.i] = s.r); board({ fr: t.fr, fing: t.fing, base: t.base, barre: t.kind === 'barre', nums: true, mark, name: X.title(t) }); } say('', '');
    view(`<h1>${esc(X.head(v.head))}</h1>${tape(r)}${r.str ? `<div class="str">${[0, 1, 2, 3, 4, 5].map(i => { const s = r.str.find(q => q.i === i); return `<div class="${s && s.r !== '?' ? s.r : ''}">${6 - i}<br>${s ? esc(U.cell[s.r]) : '·'}</div>`; }).join('')}</div>` : ''}<div id="words">${v.say.map(x => p(X.say(x))).join('')}</div><p class="dim" id="savenote"></p><div class="foot"><p class="why" id="then">${nx ? esc(U.then(X.title(nx))) : ''}</p>${btn('go', nx ? U.go : U.finish)}${r.deaf || t.type === 'tune' ? '' : btn('wrong', U.wrong, 'link')}</div>`);
    on('go', next);
    on('wrong', () => { a.mark = 'wrong'; S = CO.compute(list, R); Q = JSON.parse(before); Q.cur = null; Q.done.push(CO.tag(t)); write(store.add(a, 'session', Q)); $('#wrong').remove(); panel.querySelector('h1').textContent = U.wrongH; $('#words').innerHTML = p(U.wrongP); const z = then(); $('#then').textContent = z ? U.then(X.title(z)) : ''; $('#go').textContent = z ? U.go : U.finish; });
  }
  function finish() {
    cur = null; onBreak = null; run++; if (M.on) M.stop(); board(); say('', ''); const real = Q ? list.filter(a => a.sid === Q.sid && a.mark !== 'wrong' && !a.r.deaf && a.task.type !== 'proba') : []; Q = null; saveQ();
    const k = CO.weakPair(S, CFG.song, R, now()).key, pr = S.pairs[k], b = S.barre, first = b.dead && b.dead.length && CFG.minutes >= 30 ? U.nextBarre(b.dead) : pr && pr.stalls ? U.nextStall(k) : U.nextPair(k, pr && pr.last);
    view(`<h1>${esc(real.length ? U.doneH : U.doneH0)}</h1>${real.length ? `<ul class="steps">${real.map(a => li(X.label(a.task), X.head(CO.step(CO.fresh(), a, R).head))).join('')}</ul><h2>${esc(U.nextTime)}</h2>${p(first)}` : p(U.done0)}<p class="dim" id="savenote"></p><div class="foot">${btn('go', U.home)}</div>`); on('go', home);
    if (real.length && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
  }

  // ---------- Что уже умею ----------
  function skills() {
    const map = CO.skillMap(CFG.song); onBreak = null; board(); say('', '');
    view(`<h1>${esc(U.sTitle)}</h1>${p(U.sLead)}<ul class="steps">${li(U.sSongs, U.sSongsV)}</ul><h2>${esc(U.rowSong(CFG.song))}</h2>${Object.keys(map).map(g => `<h2>${esc(U.sGroups[g])}</h2>${g === 'sing' ? p(U.sSing, 'dim') : ''}<ul class="steps">${map[g].map(id => { const s = CO.skillState(S, id, now(), R), e = S.skills[id]; return `<li class="${s}"><span>${esc(X.skill(id))}</span><span>${esc(U.state[s])}${e && e.days.length ? ` <small>${esc(U.days(e.days.slice(0, R.confirmDays)))}</small>` : ''}</span></li>`; }).join('')}</ul>`).join('')}<div class="foot">${btn('go', U.home)}</div>`); on('go', home);
  }

  // ---------- Копия и настройки ----------
  async function data(msg) {
    onBreak = null; board(); say('', ''); const sw = navigator.serviceWorker, keep = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted().catch(() => null) : null;
    view(`<h1>${esc(U.dTitle)}</h1>${typeof msg === 'string' ? p(msg, 'why') : ''}${fresh ? btn('upd', U.updateGo) : ''}${p(U.dLead(list.length))}${p(CFG.copyAt ? U.dLast(new Date(CFG.copyAt).toLocaleDateString(X.lang)) : U.dNever, 'dim')}${keep === null ? '' : p(keep ? U.dKeep.yes : U.dKeep.no, 'dim')}<p class="dim" id="savenote"></p>${btn('save', U.dSave)}${btn('load', U.dLoad, 'ghost')}<input type="file" id="file" accept=".json,.txt,application/json,text/plain" hidden>${btn('proba', U.dProba, 'ghost')}${btn('check', U.dCheck, 'ghost')}${p(U.dVersion(window.APP.version) + '. ' + (sw && sw.controller ? U.dOfflineOk : U.dOfflineNo), 'dim')}${p(U.privacy, 'dim')}<div class="foot">${btn('go', U.home, 'link')}</div>`);
    bindTop(); on('go', home); on('proba', () => proba()); on('load', () => $('#file').click()); on('save', copy); on('check', async () => { try { data(U[await lookUp()]); } catch { data(U.dOffline); } });
    $('#file').onchange = async e => { const f = e.target.files[0]; if (!f) return; let t = ''; try { t = await f.text(); } catch { } restore(t); };
  }
  async function lookUp() { // ждём, чем кончится скачивание: новая версия может ещё раскладываться по хостингу
    const g = await navigator.serviceWorker.getRegistration(); await g.update(); const w = g.installing;
    if (w) for (let i = 0; i < 300 && w.state === 'installing'; i++) await wait(100);
    if (g.waiting) { fresh = g.waiting; return 'update'; } return w && w.state !== 'activated' && w.state !== 'activating' ? 'dLater' : 'dFresh';
  }
  async function copy() {
    const at = now(), txt = window.STORE.pack(list, CFG, window.APP.version, R.id, at), name = `${U.fileName}-${today()}`; let ok = false;
    const files = [new File([txt], name + '.json', { type: 'application/json' }), new File([txt], name + '.txt', { type: 'text/plain' })], f = navigator.canShare && files.find(x => navigator.canShare({ files: [x] }));
    try { if (f) await navigator.share({ files: [f] }); else { const a = document.createElement('a'); a.href = URL.createObjectURL(files[0]); a.download = files[0].name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60e3); } ok = true; } catch (e) { if (e && e.name === 'AbortError') return; }
    if (ok) { CFG.copyAt = at; saveCfg(); } data(ok ? U.dSaved : U.dFail);
  }
  async function restore(txt) {
    const r = window.STORE.unpack(txt, list, CO.valid); if (r.err) return data(U.dErr[r.err]); const empty = !list.length;
    try { await store.addAll(r.put); list = await store.all(); } catch { return data(U.saveFail); }
    if (empty && r.settings) { const z = r.settings; if (C.SONGS[z.song]) CFG.song = z.song; if ([10, 30].includes(z.minutes)) CFG.minutes = z.minutes; CFG.click = z.click !== false; CFG.probaSkip = !!z.probaSkip; saveCfg(); }
    S = CO.compute(list, R); data(U.dRestored(r));
  }

  // ---------- Проба: знакомство с его гитарой ----------
  async function proba() {
    const id = ++run; onBreak = why => { board(); say('', ''); view(`<h1>${esc(U.probaTitle)}</h1>${p(why, 'warm')}<div class="foot">${btn('go', U.probaGo)}${btn('home', U.home, 'link')}</div>`); on('go', () => proba()); on('home', home); };
    if (!await mic(proba) || id !== run) return; let stopped = false; const st = () => stopped || id !== run, gone = () => id !== run;
    const rec = (step, r, chord) => { const a = attempt({ type: 'proba', step, chord }, r); list.push(a); CO.step(S, a, R); return write(store.add(a)); };
    const step = (n, [h, t]) => new Promise(res => { say('', ''); view(`${p(U.step(n, 6), 'why')}<h1>${esc(h)}</h1>${p(t)}<p class="dim" id="savenote"></p><div class="foot">${btn('go', U.ready)}${btn('stop', U.probaStop, 'link')}</div>`); on('go', () => { M.ctx.resume(); stopBtn(U.go); stopped = false; on('stop', () => { stopped = true; }); res(!gone()); }); on('stop', () => { home(); res(false); }); });
    board(); if (!await step(1, U.p1)) return; const tn = await tune(st); if (gone()) return; rec('tune', tn);
    if (!await step(2, U.p2)) return; await hush(id); const op = await pick({ fr: [0, 0, 0, 0, 0, 0], base: 1 }, st, true); if (gone()) return; rec('open', { floor: M.floor, str: op && op.str });
    board(); if (!await step(3, U.p3)) return;
    { await hush(id); M.reset(); const a = M.now(); while (!st() && M.now() - a < 14) { say(U.leftS(Math.max(0, Math.ceil(14 - (M.now() - a)))), U.muted); await wait(200); } if (gone()) return; const x = M.get(a), o = D.onsets(x, M.sr, { gap: .25, floor: M.floor }); rec('muted', { str: o.slice(0, 8).map((q, i) => D.ring(x, M.sr, q.t - .004, D.OPEN[Math.min(i, 5)])) }); }
    chordBoard('Am'); if (!await step(4, U.p4)) return; const got = {};
    for (const c of C.PROBA) {
      let skip = false; panel.querySelector('.foot').innerHTML = btn('dont', U.dontKnow, 'ghost'); on('dont', () => { skip = true; }); chordBoard(c);
      for (const n of [4, 3, 2, 1]) { say(c, U.fingers(n)); for (let i = 0; i < 9 && !skip; i++) await wait(100); if (gone()) return; }
      M.reset(); const a = M.now(); while (!skip && M.now() - a < 6.5 && !gone()) { say(c, U.four(Math.ceil(6.5 - (M.now() - a)))); await wait(200); } if (gone()) return;
      if (skip) { got[c] = { skip: true }; rec('chord', got[c], c); continue; }
      const s = got[c] = window.TAKES.sample(M.get(a), M.sr, c); rec('chord', s, c); say(c, s.ok ? U.stored : s.n < 2 ? U.storedSoft : U.storedQ); await wait(700);
    }
    const Z = C.SONGS.zvezda.seq, free = async (k, voice) => {
      M.reset(); const a = M.now(); while (!st() && M.now() - a < 40) { say(U.leftS(Math.ceil(40 - (M.now() - a))), Z.join(' → ')); await wait(200); } if (gone()) return null; say('', U.parse); await wait(30);
      const x = M.get(a), r = voice ? window.TAKES.sing(x, M.sr, S.ownBpm || 70, Z, own()) : window.TAKES.play(x, M.sr, Z, 0, own()), raw = {}; // кривые ударов и ноты нужны, чтобы настроить слух, звука в них нет
      for (const [n, o] of [['all', {}], ['hi', { voice: true }]]) { const q = D.onsets(x, M.sr, Object.assign({ curve: true }, o)); raw[n] = { t: q.map(e => +e.t.toFixed(3)), s: q.map(e => +e.s.toFixed(2)), c: Array.from(q.curve || []).map((v, i, l) => i % 2 ? null : Math.round(100 * Math.max(v, l[i + 1] || 0))).filter(v => v !== null) }; }
      raw.notes = D.onsets(x, M.sr).slice(0, 90).map((o, i, l) => { const e = D.notes(x, M.sr, o.t + .025, Math.min(l[i + 1] ? l[i + 1].t : 99, o.t + .42)); return e ? Array.from(e.v, v => Math.round(v * 99)).join(',') : ''; });
      rec(k, Object.assign({}, r, { raw, len: x.length / M.sr })); return r;
    };
    chordBoard('Am'); if (!await step(5, U.p5)) return; const pr = await free('song'); if (!pr) return;
    if (!await step(6, U.p6)) return; const vo = await free('voice', true); if (!vo) return;
    await rec('done', {}); M.stop(); onBreak = null; board(); say('', ''); const cs = Object.keys(got), okc = cs.filter(c => got[c].ok), no = cs.filter(c => !got[c].ok && !got[c].skip), dont = cs.filter(c => got[c].skip);
    view(`<h1>${esc(U.pDone)}</h1><ul class="steps">${li(U.pKnow, okc.join(', ') || U.pNone)}${no.length ? li(U.pDoubt, no.join(', ')) : ''}${dont.length ? li(U.pForgot, dont.join(', ')) : ''}${li(U.pTempo, pr.deaf ? U.pDeaf : U.pTempoV(Math.round(pr.bpm)))}${li(U.pStalls, pr.deaf ? U.pDeaf : pr.stalls.length)}</ul>${p(U.pSend)}<p class="dim" id="savenote"></p><div class="foot">${btn('go', U.toHome)}${btn('save', U.dSave, 'ghost')}</div>`); on('go', home); on('save', copy);
  }

  // ---------- Запуск ----------
  board(); try { store = await window.STORE.open(indexedDB); } catch (e) { console.error(e); store = window.STORE.memory(); }
  try { list = (await store.all()).sort(CO.order); CFG = Object.assign(CFG, await store.get('settings')); if (!C.SONGS[CFG.song]) CFG.song = 'zvezda'; Q = await store.get('session') || null; } catch (e) { console.error(e); failed = true; }
  S = CO.compute(list, R); home();

  // Обновление ждёт на главной и никогда не прерывает занятие
  if (navigator.serviceWorker) try {
    const had = !!navigator.serviceWorker.controller; let once = false; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !once) { once = true; location.reload(); } });
    const g = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }), ready = () => { if (g.waiting && navigator.serviceWorker.controller) { fresh = g.waiting; if (!cur && !M.on && $('#cont, #begin, #song')) home(); } };
    ready(); g.addEventListener('updatefound', () => { const w = g.installing; if (w) w.addEventListener('statechange', ready); });
  } catch (e) { console.error(e); }
})();
