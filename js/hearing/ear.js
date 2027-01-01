/* Вызов разбора: в отдельном потоке, а если его нет, прямо здесь. Результат один и тот же. */
(function (root) {
  'use strict';
  let w = null, n = 0; const wait = new Map();
  const off = () => { w = null; for (const [, p] of wait) p.no(Error('worker')); wait.clear(); };
  const call = (fn, args) => new Promise((ok, no) => { const id = ++n; wait.set(id, { ok, no }); w.postMessage({ id, fn, args }); });
  try { if (root.Worker) { w = new Worker('js/hearing/worker.js'); w.onmessage = e => { const p = wait.get(e.data.id); if (!p) return; wait.delete(e.data.id); e.data.err ? p.no(Error(e.data.err)) : p.ok(e.data.r); }; w.onerror = off; } } catch { w = null; }
  async function take(fn, ...args) {
    if (w) try { return await call(fn, args); } catch (e) { if (w) throw e; } // поток не поднялся: считаем здесь
    await new Promise(r => setTimeout(r, 30)); return root.TAKES[fn](...args);
  }
  root.EAR = { take, get apart() { return !!w; } };
})(typeof self !== 'undefined' ? self : globalThis);
