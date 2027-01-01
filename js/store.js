/* Хранение на телефоне (IndexedDB), копия в файл и обратно. Ни одного обращения к сети. */
(function (root) {
  'use strict';
  const NAME = 'music-coach', KIND = 'music-coach', FORMAT = 1;
  // Переходы между версиями хранилища. Новая версия добавляет шаг в конец, старые не меняются.
  const STEPS = [db => { db.createObjectStore('attempts', { keyPath: 'id' }); db.createObjectStore('kv', { keyPath: 'k' }); }];
  const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const done = t => new Promise((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error || Error('abort')); });
  const plain = v => JSON.parse(JSON.stringify(v));
  async function open(idb, steps = STEPS) {
    const db = await new Promise((ok, no) => { const r = idb.open(NAME, steps.length); r.onupgradeneeded = e => { for (let i = e.oldVersion; i < steps.length; i++) steps[i](r.result, r.transaction); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(Error('blocked')); });
    db.onversionchange = () => db.close();
    const rw = async f => { const t = db.transaction(['attempts', 'kv'], 'readwrite', { durability: 'strict' }); const p = done(t); f(t.objectStore('attempts'), t.objectStore('kv')); return p; };
    return {
      real: true, close: () => db.close(),
      all: () => req(db.transaction('attempts').objectStore('attempts').getAll()),
      get: async k => { const v = await req(db.transaction('kv').objectStore('kv').get(k)); return v && v.v; },
      set: (k, v) => rw((a, kv) => { v === null ? kv.delete(k) : kv.put({ k, v: plain(v) }); }),
      add: (x, k, v) => rw((a, kv) => { a.put(plain(x)); if (k) kv.put({ k, v: plain(v) }); }), // попытка и место в занятии пишутся одним действием
      addAll: l => rw(a => l.forEach(x => a.put(plain(x))))
    };
  }
  function memory() { const A = new Map(), K = new Map(); return { real: false, close() { }, all: async () => [...A.values()].map(plain), get: async k => K.has(k) ? plain(K.get(k)) : undefined, set: async (k, v) => { v === null ? K.delete(k) : K.set(k, v); }, add: async (x, k, v) => { A.set(x.id, plain(x)); if (k) K.set(k, v); }, addAll: async l => l.forEach(x => A.set(x.id, plain(x))) }; }

  const pack = (attempts, settings, app, rules, at) => JSON.stringify({ kind: KIND, format: FORMAT, app, rules, madeAt: at, settings, attempts });
  // Разбирает файл и говорит, что добавить. Сам ничего не пишет.
  function unpack(text, have, valid) {
    let o; try { o = JSON.parse(text); } catch { return { err: 'broken' }; }
    if (!o || o.kind !== KIND) return { err: 'notOurs' }; if (!(o.format >= 1)) return { err: 'broken' }; if (o.format > FORMAT) return { err: 'newer' }; if (!Array.isArray(o.attempts)) return { err: 'broken' };
    const old = new Map(have.map(a => [a.id, a])), put = [], seen = new Set(); let added = 0, same = 0, bad = 0;
    for (const a of o.attempts) {
      if (!valid(a)) { bad++; continue; } if (seen.has(a.id)) continue; seen.add(a.id);
      const h = old.get(a.id); if (!h) { added++; put.push(a); } else { same++; if (a.mark === 'wrong' && h.mark !== 'wrong') put.push(Object.assign({}, h, { mark: 'wrong' })); }
    }
    return { put, added, same, bad, settings: o.settings && typeof o.settings === 'object' ? o.settings : null };
  }
  root.STORE = { open, memory, pack, unpack, STEPS, NAME, FORMAT };
})(typeof self !== 'undefined' ? self : globalThis);
if (typeof module !== 'undefined') module.exports = globalThis.STORE;
