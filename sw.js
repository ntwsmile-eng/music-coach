/* Работа без интернета. Файлы версии кладутся в память телефона целиком, новая версия ждёт разрешения.
   У каждого файла сверяется отпечаток: хостинг до десяти минут может отдавать старое вперемешку с новым. */
const VERSION = 'c35571ba', FILES = {"./":"94f23c6e122dea409cb737fcd57344114ade16cac679361c1bdb29cd9d2eedf3","css/app.css":"4580f6f39d962a122d584ef6e045eb20b36fc301472e1f4a347ed751ae985f94","icons/180.png":"a6fe39687bf7953c4d4ff88dcfe8d044e15b2ef67309b1b1d80b6ef9fe114777","icons/192.png":"37eeed4ad790323c7f3c530bffb77ad0a254b01378cf90625cef30ca5600791f","icons/512.png":"af4a17903ab0ef8532ec50ed0bd4ee13a6790d792eaad12c2319ff54b0ac35f5","js/audio/capture.js":"cec652cbf49d83869ed6579f3ff39a26e62f788e505972cf66dc6998ab3fd9ca","js/audio/worklet.js":"3fb8688bda5a185745cd3a45fbc9b0ba275d4a196ba73ec7d6de5f9594d58961","js/core/content.js":"cd848d8adf569494a4660e4b6563c0dbe168d931223dadd998e3caee92062e17","js/core/core.js":"4f313630337d8dd6610d6b8432b32ac03856ee2993ded0eab670ca8472ded29e","js/core/rules.js":"73a3bd9044fe73095945733c0bcc21789c00933ce371931f46f6a191a6402281","js/hearing/dsp.js":"793bba87d5c5f9e81343ff3c5a46a3abd57cc52720fe9a237e31c727df9c1aa5","js/hearing/ear.js":"092bc6dbed712ef42e45e999d6f3126c42f35806073d5f1c86f21f655e4a6a99","js/hearing/takes.js":"6db2c8b42107ac3c1498b37913c1c6369db082bb9f9af98c745417bc821faf06","js/hearing/worker.js":"123665873e873eb2f66dd1db7c0cfb02d4bfa2a7af6d037f8718f200b679b72c","js/store.js":"08cb07b6b2eb0bd9d65b23156a946795154692a4153e0bf4fb535128a51725c0","js/text/ru.js":"c413487e025a4fd995daf54f528d174d824bd84faaca30ade1d7a4251b179e53","js/ui/app.js":"a2882420edd8b84bad86629f0626afae2b622050dd5cecb850682b8a9e2fba1d","js/ui/board.js":"942c61f6d28f33a0730293a6f148a342bcc0ba013b391212675dbd65ff75c8e5","manifest.webmanifest":"cf8a683063c1bc678be69b03f978c1fc24404281e0eaca3db3d9b1e29f573f65","js/version.js":"2d4c1ae870e5bfdff366f01c372cdea606e6eb295066803b6e334796dea46a0c"};
const NAME = 'mc-' + VERSION, hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
async function bring(f) { // адрес с номером версии обходит и память браузера, и память хостинга
  const r = await fetch(`${f}?v=${VERSION}`, { cache: 'reload' }); if (!r.ok) throw Error(`${f} ${r.status}`);
  const b = await r.arrayBuffer(); if (hex(await crypto.subtle.digest('SHA-256', b)) !== FILES[f]) throw Error(`${f}: другая версия`);
  return new Response(b, { status: 200, headers: { 'Content-Type': r.headers.get('Content-Type') || '' } }); // чистый ответ: след перенаправления Safari не примет
}
self.addEventListener('install', e => e.waitUntil((async () => {
  const all = await Promise.all(Object.keys(FILES).map(async f => [f, await bring(f)])), c = await caches.open(NAME); for (const [f, r] of all) await c.put(f, r);
})()));
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('mc-') && k !== NAME) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('message', e => { if (e.data === 'apply') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET' || new URL(q.url).origin !== self.location.origin) return;
  e.respondWith((async () => { const c = await caches.open(NAME), hit = await c.match(q.mode === 'navigate' ? './' : q, { ignoreSearch: true }); return hit || fetch(q); })());
});
