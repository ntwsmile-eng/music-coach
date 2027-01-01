/* Разбор записи в отдельном потоке, чтобы экран не замирал на длинной песне. */
importScripts('dsp.js', 'takes.js');
onmessage = e => { const { id, fn, args } = e.data; try { postMessage({ id, r: fn === 'ping' ? 1 : self.TAKES[fn](...args) }); } catch (x) { postMessage({ id, err: String(x && x.message || x) }); } };
