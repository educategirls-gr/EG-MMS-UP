// The drafts that come over from the old address, dataimpact.in (web/index/js/02_old_address.js):
// once on each phone, only from that address, only drafts and the language, never over
// something newer, and the old copy is given up only when the new one is safe.
//   node scripts/tests/old-address.test.js
const fs = require('fs'), vm = require('vm');
const code = fs.readFileSync('web/index/js/02_old_address.js', 'utf8');
let fails = 0;
const ok = (label, cond, extra) => { console.log((cond ? 'ok   ' : 'FAIL ') + label + (cond ? '' : '   ' + JSON.stringify(extra))); if (!cond) fails++; };

function open(host, store, full) {
  const w = { store: Object.assign({}, store), frames: [], told: [], hear: null };
  const localStorage = { getItem: (k) => (k in w.store ? w.store[k] : null), setItem: (k, v) => { if (full) throw new Error('no room'); w.store[k] = String(v); } };
  const ctx = { location: { hostname: host }, localStorage, String, Object,
    document: { createElement: () => ({ contentWindow: { postMessage: (m, to) => w.told.push([m, to]) } }), body: { appendChild: (f) => w.frames.push(f) } } };
  ctx.window = { addEventListener: (what, f) => { if (what === 'message') w.hear = f; } };
  vm.createContext(ctx); vm.runInContext(code, ctx);
  w.say = (kept, origin, source) => w.hear({ origin: origin || 'https://dataimpact.in', source: source || w.frames[0].contentWindow, data: { kept } });
  return w;
}

const PLAN = 'eg_plan_draft_demo@educategirls.ngo', MOM = 'eg_draft_demo@educategirls.ngo_MTG-1';
let w = open('up.dataimpact.in');
ok('asks the old address once, unseen', w.frames.length === 1 && w.frames[0].hidden === true && w.frames[0].src === 'https://dataimpact.in/drafts.html', w.frames);
w.say({ [PLAN]: '{"a":1}', [MOM]: '{"b":2}', eg_lang: 'hi', eg_grm_token: 'x', other: 'y' });
ok('drafts and the language are here now', w.store[PLAN] === '{"a":1}' && w.store[MOM] === '{"b":2}' && w.store.eg_lang === 'hi', w.store);
ok('nothing else is taken over, a sign-in least of all', !('eg_grm_token' in w.store) && !('other' in w.store), Object.keys(w.store));
ok('the old address may give up its copy, and only that address is told', w.told.length === 1 && w.told[0][0] === 'moved' && w.told[0][1] === 'https://dataimpact.in', w.told);
ok('the next time nobody is asked', open('up.dataimpact.in', w.store).frames.length === 0);

w = open('up.dataimpact.in', { [MOM]: 'newer' }); w.say({ [MOM]: 'older', [PLAN]: 'p' });
ok('what is already here stays as it is', w.store[MOM] === 'newer' && w.store[PLAN] === 'p', w.store);

w = open('up.dataimpact.in'); w.say({ [PLAN]: 'p' }, 'https://raj.dataimpact.in'); w.say({ [PLAN]: 'p' }, 'http://dataimpact.in'); w.say({ [PLAN]: 'p' }, 'https://dataimpact.in', {});
w.hear({ origin: 'https://dataimpact.in', source: w.frames[0].contentWindow, data: 'hello' }); w.hear({ origin: 'https://dataimpact.in', source: w.frames[0].contentWindow, data: null });
ok('another address, another window or another message: nothing happens', Object.keys(w.store).length === 0 && !w.told.length, [w.store, w.told]);

w = open('up.dataimpact.in', {}, true); w.say({ [PLAN]: 'p' });
ok('no room on the phone: the old address keeps its copy, and is asked again', !w.told.length && !w.store.eg_drafts_moved, w.told);
w = open('up.dataimpact.in'); w.say({});
ok('no drafts there: that is an answer too, and it is not asked again', w.store.eg_drafts_moved === '1');
ok('at any other address the script does nothing', ['dataimpact.in', 'raj.dataimpact.in', 'localhost', '127.0.0.1'].every((h) => open(h).frames.length === 0));

console.log('\n' + (fails ? fails + ' FAILED' : 'all checks pass'));
process.exit(fails ? 1 : 0);
