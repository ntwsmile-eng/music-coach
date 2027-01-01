/* Учебный материал: песни, аппликатуры, ступени. Только данные, без правил и без надписей. */
(function (root) {
  'use strict';
  const FING = { Am: [0, 0, 2, 3, 1, 0], C: [0, 3, 2, 0, 1, 0], Dm: [0, 0, 0, 2, 3, 1], G: [2, 1, 0, 0, 0, 3], E: [0, 2, 3, 1, 0, 0], A7: [0, 0, 2, 0, 3, 0] };
  // Аккорды сверены: mychords.net и ultimate-guitar («Звезда»), akkords.pro и guitarflow.ru («Демобилизация»)
  const SONGS = {
    zvezda: { name: 'Звезда по имени Солнце', seq: ['Am', 'C', 'Dm', 'G'] },
    demob: { name: 'Демобилизация', seq: ['Dm', 'Am', 'E', 'Am'] }
  };
  // Баррэ: с 5-го лада, от двух струн к шести, потом полные аккорды. Индекс 0 = шестая струна.
  const BARRE = [
    { fr: ['x', 'x', 'x', 'x', 5, 5], base: 5 },
    { fr: ['x', 'x', 'x', 5, 5, 5], base: 5 },
    { fr: ['x', 'x', 5, 5, 5, 5], base: 5 },
    { fr: [5, 5, 5, 5, 5, 5], base: 5 },
    { fr: [5, 7, 7, 5, 5, 5], base: 5, fing: [1, 3, 4, 1, 1, 1] },
    { fr: [3, 5, 5, 3, 3, 3], base: 3, fing: [1, 3, 4, 1, 1, 1] },
    { fr: [1, 3, 3, 2, 1, 1], base: 1, fing: [1, 3, 4, 2, 1, 1] }
  ];
  const STAGES = ['count', 'hum', 'say', 'l1', 'l2', 'all'];
  const PROBA = ['Am', 'C', 'Dm', 'G', 'E', 'A7'];
  root.CONTENT = { FING, SONGS, BARRE, STAGES, PROBA };
})(typeof self !== 'undefined' ? self : globalThis);
if (typeof module !== 'undefined') module.exports = globalThis.CONTENT;
