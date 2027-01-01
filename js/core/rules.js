/* Пороги методики. Меняешь порог, меняй и id: он пишется в каждую попытку, а уровень всегда пересчитывается из журнала.
   Все пороги освоения: наше предположение, не результат исследований. */
(function (root) {
  'use strict';
  root.RULES = {
    id: '2027-01-01.1',
    confirmDays: 2,          // навык подтверждён после удач в стольких разных днях
    breakDays: 14,           // перерыв, после которого подтверждённое надо освежить
    tuneEveryMin: 90,        // как часто просить настройку
    change: { ok: 24, unsureShare: .3, missMin: 3, missRatio: 1.5, slowBy: .35, reserve: 1.4, easeAt: 24 }, // 24 смены в минуту хватает на темп 96 по такту на аккорд
    pick: { unsureShare: 1 / 3 },
    strum: { even: .11, almost: .19, drift: 5 },
    play: { okBpm: 84, minBpm: 46, slower: .9, songBpm: 96, up: 4, upAgain: 6, loose: .2, badTwice: 2, offTempo: .06, unsure: 3, stallsMax: 3 },
    sing: { ease: .92, slower: .85, minBpm: 50, jit: 45, jitRatio: 1.8, drownPart: .13, drownJit: 60, sure: .9 },
    start: { bpm: 66, min: 50, max: 90, own: .85 },
    insertsMax: 3, songBars: 12, longBars: 48, changeSec: 45, strumSec: 24
  };
})(typeof self !== 'undefined' ? self : globalThis);
if (typeof module !== 'undefined') module.exports = globalThis.RULES;
