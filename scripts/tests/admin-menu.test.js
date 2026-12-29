// The Admin / Staff Manage menu item (29 Dec 2026, version 1.56). Who sees it comes
// with getDropdownData, which can take half a minute or be refused altogether, and
// until 1.55 the item stayed hidden all that time. Now the page keeps the last answer
// for that person and shows the item at once; the server's answer corrects it.
// The REAL functions out of docs/dashboard.html, on a page just big enough for them.
//   node scripts/tests/admin-menu.test.js
const fs = require('fs'), vm = require('vm');
const page = fs.readFileSync('docs/dashboard.html', 'utf8').replace(/\r\n/g, '\n');
function between(from, to) {
  const a = page.indexOf(from), b = page.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error('not found in docs/dashboard.html: ' + (a < 0 ? from : to));
  return page.slice(a, b);
}
const code = between('  function stNavKey()', '  function admOpen()') +
             between('  function populateDropdowns(data) {', '  function onPostChange()');
const asking = between('    (function askDropdowns(waits) {', '    // Warm Manage and My Meetings');

let n = 0, bad = 0;
const ok = (what, yes) => { n++; if (!yes) { bad++; console.log('FAIL ' + what); } };

// One visit: a fresh page, on a browser that keeps what `store` holds.
function visit(email, store, opts) {
  opts = opts || {};
  const els = {};
  const el = (id) => els[id] || (els[id] = { id, style: { display: id === 'nav-staff' || id === 'adm-tabs' ? 'none' : '' }, textContent: id === 'nav-staff-label' ? 'Staff Manage' : '',
                                             className: '', classList: { toggle() {} }, addEventListener() {} });
  const refuse = () => { throw new Error('storage is blocked'); };
  const calls = [], timers = [], out = [];
  const box = {
    SESSION: { email }, TOPBAR: {}, _st: { lists: false, tab: 'staff' },
    document: { getElementById: el },
    localStorage: opts.blocked ? { getItem: refuse, setItem: refuse, removeItem: refuse }
      : { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    forceLogout: (m) => out.push(m), refreshBlockOptions() {}, paintMetLine() {}, listStore_() {}, fillPlanLists() {},
    bindPlanDraft() {}, restorePlanDraftOnce() {}, paintPlanCopy() {}, POSTS_KEY: 'p', PURPOSES_KEY: 'q', DEPARTMENTS_KEY: 'd',
    gasFetch: (action, params, good, fail) => calls.push({ action, params, good, fail }),
    setTimeout: (f, ms) => timers.push({ f, ms })
  };
  vm.createContext(box);
  vm.runInContext(code, box);
  box.stNavAtStart();
  return { box, calls, timers, out,
    ask: () => vm.runInContext(asking, box),
    answer: (d) => box.populateDropdowns(d),
    menu: () => (el('nav-staff').style.display === 'none' ? '' : el('nav-staff-label').textContent),
    tabs: () => el('adm-tabs').style.display !== 'none', title: () => (box.TOPBAR.staff || {}).title };
}
const yes = { canManageStaff: true, canManageLists: true }, staff = { canManageStaff: true, canManageLists: false }, no = { canManageStaff: false, canManageLists: false };
const A = 'Alok.Mohan@educategirls.ngo', M = 'mina.state@educategirls.ngo';

// ── an admin ──
const pc = {};
let v = visit(A, pc);
ok('first visit: hidden until the server has answered', v.menu() === '');
v.answer(yes);
ok('...then it is there, called Admin, with the Lists tab', v.menu() === 'Admin' && v.tabs() && v.title() === 'Admin');
v = visit(A, pc);
ok('next visit: there at once, before any answer', v.menu() === 'Admin' && v.tabs() && v.title() === 'Admin' && v.calls.length === 0);
v.answer({ success: false, message: 'The system is being repaired right now.' });
ok('a reply that says nothing about it leaves it alone', v.menu() === 'Admin' && visit(A, pc).menu() === 'Admin');
v.answer(null);
ok('...an empty reply too', v.menu() === 'Admin');
ok('someone else on the same computer does not get it', visit(M, pc).menu() === '');
ok('the same person typed with other capitals does', visit(A.toLowerCase(), pc).menu() === 'Admin');
// The page's own logout(), which takes the sign-in away and must leave this.
pc.eg_grm_token = pc.eg_grm_session = 'signed in';
vm.runInNewContext(between('  function logout() {', '  function forceLogout(') + 'logout();',
  { sessionStorage: { clear() {} }, localStorage: { removeItem: (k) => { delete pc[k]; } }, window: { location: {} } });
ok('signed out and in again: still there at once', !pc.eg_grm_token && !pc.eg_grm_session && visit(A, pc).menu() === 'Admin');

// ── access changed or taken away ──
v.answer(staff);
ok('Admin made Staff Manage: the name and the Lists tab follow', v.menu() === 'Staff Manage' && !v.tabs() && v.title() === 'Staff Manage');
ok('...and on the next visit too', (() => { const w = visit(A, pc); return w.menu() === 'Staff Manage' && !w.tabs(); })());
v.answer(no);
ok('access taken away: gone', v.menu() === '');
ok('...and not remembered', visit(A, pc).menu() === '' && Object.keys(pc).length === 0);
v = visit(A, pc); v.answer(yes); v.box.stShowNav(false);   // what the page does when the server says FORBIDDEN
ok('FORBIDDEN from the server hides and forgets it', v.menu() === '' && visit(A, pc).menu() === '');

// ── everybody else ──
const other = {};
v = visit(M, other); v.answer(no);
ok('no access: never shown, nothing kept', v.menu() === '' && Object.keys(other).length === 0);
v = visit(M, {}, { blocked: true });
ok('a browser that keeps nothing: hidden at first, as before', v.menu() === '');
v.answer(yes);
ok('...and shown when the answer comes', v.menu() === 'Admin');
v = visit(M, {}); v.answer({ error: 'ACCESS_REVOKED' });
ok('a removed person is still signed out', v.out.length === 1 && v.menu() === '');

// ── refused at the front door ──
v = visit(M, {}); v.ask();
ok('the answer is asked for once at the start', v.calls.length === 1 && v.calls[0].action === 'getDropdownData' && v.timers.length === 0);
v.calls[0].fail(); v.timers[0].f(); v.calls[1].fail(); v.timers[1].f();
ok('refused: asked again after 10 and then 30 seconds', v.calls.length === 3 && v.timers.map((t) => t.ms).join() === '10000,30000');
v.calls[2].fail();
ok('...and then left alone', v.timers.length === 2);
v = visit(M, {}); v.ask(); v.calls[0].fail(); v.timers[0].f(); v.calls[1].good(staff);
ok('an answer on the second round still brings the item', v.menu() === 'Staff Manage' && v.timers.length === 1);

// ── the page does call it, before it asks the server ──
const start = page.indexOf('    stNavAtStart();'), asks = page.indexOf('    (function askDropdowns(waits) {');
ok('the page shows the remembered item before it asks', start > 0 && asks > start);

console.log(bad ? bad + ' of ' + n + ' FAILED' : 'all ' + n + ' checks pass');
process.exit(bad ? 1 : 0);
