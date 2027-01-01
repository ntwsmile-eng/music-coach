/* Рисунок грифа. o: fr, fing, base, barre, nums, name, mark {i: ring|dead|other|?|now} */
(function (root) {
  'use strict';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  root.BOARD = (o = {}) => {
    const W = 330, H = 354, L = 45, R = 285, top = 44, rows = 5, rh = 54, x = i => L + (R - L) * i / 5, base = o.base || 1, y = f => top + (f - base + .5) * rh;
    let g = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.name || '')}">`;
    for (let r = 0; r <= rows; r++) g += `<line x1="${L - 6}" x2="${R + 6}" y1="${top + r * rh}" y2="${top + r * rh}" stroke="${r === 0 && base === 1 ? 'var(--str)' : 'var(--fret)'}" stroke-width="${r === 0 && base === 1 ? 8 : 4}"/>`;
    for (let r = 0; r < rows; r++) if ([3, 5, 7, 9].includes(base + r)) g += `<circle cx="${(L + R) / 2}" cy="${top + (r + .5) * rh}" r="8" fill="var(--fret)"/>`;
    if (base > 1) g += `<text x="${L - 34}" y="${top + rh / 2 + 6}" font-size="17" fill="#fff">${base}</text>`;
    const m = o.mark || {}, C = { ring: 'var(--pearl)', now: '#fff', dead: '#ff9d8f', other: '#ff9d8f', '?': '#ffd9e1' };
    for (let i = 0; i < 6; i++) { const k = m[i], off = o.fr && o.fr[i] === 'x' && k === undefined; g += `<line class="${k === 'now' ? 'hit' : ''}" x1="${x(i)}" x2="${x(i)}" y1="${top - 4}" y2="${top + rows * rh + 14}" stroke="${C[k] || 'var(--str)'}" stroke-width="${(k ? 3 : 1) + (5 - i) * .55}" opacity="${off ? .35 : 1}"${k === 'dead' ? ' stroke-dasharray="7 9"' : ''}/>`; }
    if (o.fr) {
      const b = o.fr.map((f, i) => [f, i]).filter(([f, i]) => f === base && (!o.fing || o.fing[i] === 1)), bar = b.length > 1 && o.barre;
      if (bar) g += `<rect x="${x(b[0][1]) - 15}" y="${y(base) - 15}" width="${x(b[b.length - 1][1]) - x(b[0][1]) + 30}" height="30" rx="15" fill="var(--pearl)"/><text x="${(x(b[0][1]) + x(b[b.length - 1][1])) / 2}" y="${y(base) + 6}" text-anchor="middle" font-size="17" fill="#0c2a26">1</text>`;
      o.fr.forEach((f, i) => { if (f === 'x') { if (!o.barre) g += `<text x="${x(i)}" y="30" text-anchor="middle" font-size="17" fill="#fff" opacity=".75">×</text>`; } else if (f === 0) g += `<circle cx="${x(i)}" cy="25" r="7" fill="none" stroke="#fff" stroke-width="2.5"/>`; else if (!(bar && f === base)) g += `<circle cx="${x(i)}" cy="${y(f)}" r="16" fill="var(--pearl)"/><text x="${x(i)}" y="${y(f) + 6}" text-anchor="middle" font-size="17" fill="#0c2a26">${o.fing && o.fing[i] || ''}</text>`; });
    }
    if (!o.fr || o.nums) for (let i = 0; i < 6; i++) g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle" font-size="15" fill="#fff" opacity="${m[i] === 'now' ? 1 : .75}">${6 - i}</text>`;
    return g + '</svg>';
  };
  root.BOARD.esc = esc;
})(typeof self !== 'undefined' ? self : globalThis);
