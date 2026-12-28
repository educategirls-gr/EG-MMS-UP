// The new year in clay lamps (paintYear in web/shared/scene.js). It is drawn on a part of
// the river that a window may show whole, in part or not at all, so this lays it out at
// many sizes. It must be clear of the words above it, lie on the water and not on the
// stone, and never be cut at the edge. In 1.53 it lay over the logo of the sign-in page
// when a phone was on its side or the window took half a laptop screen.
//   node scripts/tests/new-year.test.js
const fs = require('fs');
const all = fs.readFileSync('web/shared/scene.js', 'utf8').replace(/\r\n/g, '\n');
const code = all.slice(0, all.indexOf('  function paintScene() {'));
let fails = 0;
const ok = (label, cond, extra) => { console.log((cond ? 'ok   ' : 'FAIL ') + label + (cond ? '' : '   ' + JSON.stringify(extra))); if (!cond) fails++; };

const year = (y, m, d) => new Function('Date', code + 'return newYearOnRiver();')(class { getFullYear() { return y; } getMonth() { return m - 1; } getDate() { return d; } });
ok('from Christmas to 15 January, and the year comes from the date',
   year(2026, 12, 24) === 0 && year(2026, 12, 25) === 2027 && year(2026, 12, 31) === 2027 && year(2027, 1, 1) === 2027 && year(2027, 1, 15) === 2027 && year(2027, 1, 16) === 0 && year(2031, 12, 28) === 2032);

// The lamps in px from the top left corner of the picture: x, y and the size k of each one.
// page: 'ghat' the sign-in page, 'top' a header; win: the window's width; w, h: the picture's
// box; lines: [right, bottom] of each line of words on it; words: where the sign-in page's words end
function lamps(page, win, w, h, lines, words) {
  const box = { clientWidth: w, clientHeight: h, innerHTML: '', getBoundingClientRect: () => ({ left: 0, top: 0 }) };
  const document = {
    getElementById: (id) => ({ 'scene-year': box, scene: { clientWidth: w, clientHeight: h, getAttribute: () => page } })[id],
    querySelector: () => (page === 'ghat' ? { getBoundingClientRect: () => ({ bottom: words }) } : null),
    querySelectorAll: () => lines,
    createRange: () => ({ selectNodeContents(e) { this.e = e; }, getBoundingClientRect() { return { right: this.e[0], bottom: this.e[1] }; } })
  };
  new Function('document', 'window', 'Date', code + 'paintYear();')(document, { innerWidth: win }, class { getFullYear() { return 2026; } getMonth() { return 11; } getDate() { return 28; } });
  const [pw, ph] = box.innerHTML.match(/viewBox="0 0 (\d+) (\d+)"/)?.slice(1).map(Number) || [1, 1], wide = pw === 1600, one = Math.max(w / pw, h / ph);
  const left = wide ? w - pw * one : (w - pw * one) / 2, top = wide ? (h - ph * one) / 2 : h - ph * one;
  return [...box.innerHTML.matchAll(/translate\(([-\d.]+) ([-\d.]+)\) scale\(([\d.]+)\)/g)].map((m) => ({ x: left + m[1] * one, y: top + m[2] * one, k: m[3] * one }));
}

// The sign-in page. The stone's edge in the picture (1240 by 1416): from (0, .0125) to (.507, .369), counted from its lower left corner
[[390, 390, 356, 83], [360, 360, 236, 83], [320, 320, 236, 127], [412, 412, 451, 83], [844, 829, 236, 77], [667, 667, 236, 77], [568, 568, 236, 77], [683, 683, 236, 77], [593, 594, 282, 77],
 [900, 885, 236, 77], [768, 768, 578, 77], [880, 880, 640, 77], [1024, 553, 768, 303], [1366, 738, 650, 128], [1366, 738, 768, 303], [1920, 1037, 950, 303], [915, 494, 412, 185]].forEach(([win, w, h, words]) => {
  const l = lamps('ghat', win, w, h, [[402, 54], [334, 70]], words), s = Math.max(w / 1240, h / 1416), W = 1240 * s, H = 1416 * s;
  const stone = (y) => (w - W) / 2 + W * .507 * (1 - (y - (h - H) * (win > 900 ? 1 : .9)) / H - .0125) / (.369 - .0125);
  const gap = Math.min(...l.map((p) => p.y - 6.5 * p.k)) - words, land = Math.min(...l.map((p) => stone(p.y) - p.x - 4 * p.k)), cut = Math.min(...l.map((p) => p.x - 4 * p.k)), low = h - Math.max(...l.map((p) => p.y + 7 * p.k));
  ok('sign-in, window ' + win + ', picture ' + w + ' by ' + h, l.length > 50 && gap >= 10 && land > 0 && cut > 0 && low > 0, { lamps: l.length, gap, land, cut, low });
});

// A header: beside the menu (271 wide), in a window wider than 900. Whole or not there at all; and in the low
// one of Analytics after the line under the title
[[1024, 753, 222], [1100, 829, 222], [1280, 1009, 196], [1366, 1095, 222], [1920, 1649, 222], [1024, 753, 134], [1110, 839, 134], [1366, 1095, 134]].forEach(([win, w, h]) => {
  const lines = h < 150 ? [[250, 66], [382, 92]] : h < 200 ? [[342, 95], [233, 109]] : [[342, 103], [233, 117]], l = lamps('top', win, w, h, lines);
  const cut = Math.min(...l.map((p) => p.x - 4 * p.k)), over = lines.some(([right, bottom]) => l.some((p) => p.x - 4 * p.k < right && p.y - 5 * p.k < bottom));
  ok('header, window ' + win + ', ' + h + ' high: ' + (l.length ? 'whole' : 'no room, not there'), l.length ? l.length > 50 && cut > 0 && !over : win < 1100, { lamps: l.length, cut, over });
});

// A phone on its side: a low header, or a low picture above the sign-in form, both with the wide picture
[['top', 844, 120, 267, 79], ['top', 740, 120, 267, 79], ['top', 667, 120, 267, 79], ['top', 568, 120, 267, 79], ['ghat', 844, 106, 402, 54], ['ghat', 800, 106, 402, 54], ['ghat', 740, 106, 402, 54], ['ghat', 667, 106, 402, 54]].forEach(([page, w, h, right, bottom]) => {
  const l = lamps(page, w, w, h, [[right, bottom], [right - 70, page === 'ghat' ? 70 : 0]], 77), start = Math.min(...l.map((p) => p.x - 4 * p.k)), low = h - Math.max(...l.map((p) => p.y));
  ok('on its side, ' + (page === 'top' ? 'header ' : 'sign-in ') + w + ': ' + (l.length ? 'beside the words' : 'no room, not there'), l.length ? start > right && low > 10 : w < 800, { start, right, low });
});

console.log('\n' + (fails ? fails + ' FAILED' : 'all checks pass'));
process.exit(fails ? 1 : 0);
