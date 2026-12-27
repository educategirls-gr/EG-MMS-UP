// Admin page, Lists tab: the owners edit the plan form's three
// dropdown lists (Posts / Meeting Purpose / Department) from the app. Checks:
// who may (the owners, and whoever an owner makes an Admin from the Staff tab);
// a tab with anything beside column A is not written; only column A is written; add at the end (before "Other"), at the
// top or after an item; move; remove; "Other" stays in Posts; a list is never
// emptied; duplicates, formulas and stale pages are refused; the app's copy
// (Script Property + cache) changes at once; every change is logged and shown
// on the Lists tab only; a repeated reqId changes nothing; GET cannot write.
// REAL server code, the sheet faked.
//   node scripts/tests/admin-lists.test.js
const vm = require('vm');
const { makeFake } = require('./fake-gs');
const A = 'alok.mohan@educategirls.ngo', GR = 'gr@educategirls.ngo', R = 'mina.state@educategirls.ngo', S = 'sita.field@educategirls.ngo';
const f = makeFake({
  Employee_DB: [['District', 'Block', 'Name', 'Designation', 'Email', 'Role', 'Zone', 'Additional Districts'],
    ['', '', 'Alok Mohan', 'Testing Head', A, 'State', '', ''],
    ['', '', 'Mina State', 'State Impact Officer', R, 'State', '', ''],
    ['SITAPUR', 'BISWAN', 'Sita Field', 'Program Associate', S, 'Field', '', '']],
  // Column B holds something the app never reads; it must come through untouched.
  'Stakeholder Type ': [['Stakeholder Type ', 'Level'],   // UP keeps the posts here, and the name ends in a space
    ['BSA', 'District'], ['DIET Principal', 'District'],
    ['CDO', 'District'], ['Teacher', 'School'], ['Other', '']],
  'Meeting Purpose': [['Purpose'], ['Enrollment'], [''], ['Learning'], ['Other']],
  'Departments': [['Department'], ['Education'], ['Health']],
  'Staff Changes': [['When', 'By', 'Action', 'Email', 'Name', 'Before', 'After', 'Note'],
    ['2026-12-27 12:35', GR, 'Add', S, 'Sita Field', '', 'SITAPUR: BISWAN | Program Associate | Field', '']]
}, { now: '2026-12-27 15:00' });
const { ctx, sheets, props, cache, state } = f;
vm.createContext(ctx);
require('./gs-source').run(ctx);
props.STAFF_ADMINS = R;   // the owner has given Mina Staff Manage

let fails = 0;
const ok = (label, cond, extra) => { console.log((cond ? 'ok   ' : 'FAIL ') + label + (cond ? '' : '   ' + (extra || ''))); if (!cond) fails++; };
const { login, call } = f;
const tA = login(A, 'State'), tR = login(R, 'State'), tS = login(S, 'Field'), tG = login(GR, 'State');
const colA = (n) => sheets[n].slice(1).map(r => (r[0] == null ? '' : r[0]));
const colB = (n) => sheets[n].map(r => r[1]);
const logRows = () => sheets['Staff Changes'].length;
let req = 0;
const change = (token, body) => call('POST', 'adminListChange', token, Object.assign({ reqId: 'r' + (++req) }, body));

// ── who may ──────────────────────────────────────────────────────────
ok('owners may (Alok and gr@)', ctx.listsAllowed_(A) && ctx.listsAllowed_(' ALOK.MOHAN@educategirls.ngo ') && ctx.listsAllowed_(GR));
ok('Mina may not yet, though she has the Staff Manage access', !ctx.listsAllowed_(R) && ctx.isStaffAdmin_(R));
ok('a Field officer may not', !ctx.listsAllowed_(S));

// ── the owner chooses who is an Admin (Staff tab, access level) ──────
const level = (token, email, lv) => call('POST', 'staffSetAccess', token, { email, level: lv, reqId: 'lv' + (++req) });
let lv = level(tR, S, 'admin');
ok('Mina cannot choose the access level of others', lv.message === 'FORBIDDEN' && !('LISTS_ADMINS' in props));
lv = level(tA, R, 'admin');
ok('the owner makes Mina an Admin', lv.success && lv.changed && /Admin/.test(lv.message) && ctx.listsAllowed_(R) && ctx.isStaffAdmin_(R), JSON.stringify(lv));
ok('...kept in Script Property LISTS_ADMINS, and STAFF_ADMINS still has her', props.LISTS_ADMINS === R && props.STAFF_ADMINS.split(',').indexOf(R) !== -1);
let lg = sheets['Staff Changes'][sheets['Staff Changes'].length - 1];
ok('...logged as Access given, Staff Manage to Admin', lg[2] === 'Access given' && lg[5] === 'Staff Manage access' && lg[6] === 'Admin access (Staff + Lists)', JSON.stringify(lg));
ok('...her dropdown data now says canManageLists', (ctx.getEmployeeByEmail = (e) => ({ email: e }), ctx.getDropdownData(R).canManageLists === true));
ok('...and staffList tells the page who the Admins are', call('GET', 'staffList', tA).listAdmins.join() === R);
ok('choosing Admin again changes nothing', level(tA, R, 'admin').changed === false);
lv = level(tA, R, 'staff');
ok('back to Staff Manage: the Lists go, Staff Manage stays', lv.success && lv.changed && !ctx.listsAllowed_(R) && ctx.isStaffAdmin_(R) && props.LISTS_ADMINS === '');
ok('...logged as Access taken', sheets['Staff Changes'][sheets['Staff Changes'].length - 1][2] === 'Access taken');
level(tA, S, 'admin');
ok('a Field officer made Admin gets both', ctx.isStaffAdmin_(S) && ctx.listsAllowed_(S));
lv = call('POST', 'staffSetAccess', tA, { email: S, on: false, reqId: 'lv' + (++req) });
ok('the older "take access" takes Admin away entirely', lv.changed && !ctx.isStaffAdmin_(S) && !ctx.listsAllowed_(S));
props.LISTS_ADMINS = S;
ok('LISTS_ADMINS alone is not enough (an Admin needs the Staff Manage access too)', !ctx.listsAllowed_(S));
props.LISTS_ADMINS = '';
ok('no one outside the staff list can be made Admin', /not in the staff list/.test(level(tA, 'nobody@educategirls.ngo', 'admin').message));
ok('an unknown level is refused', /Unknown access level/.test(level(tA, R, 'king').message));
ok('the owners cannot be changed', /owner always/.test(level(tA, GR, 'none').message));
const logBefore = sheets['Staff Changes'].length;
sheets['Staff Changes'].splice(1);   // start the log afresh for the list checks below
sheets['Staff Changes'].push(['2026-12-27 12:35', GR, 'Add', S, 'Sita Field', '', 'SITAPUR: BISWAN | Program Associate | Field', '']);
ok('(log reset for the checks below)', logBefore > 2);

ctx.getEmployeeByEmail = (e) => ({ email: e });
const ddA = ctx.getDropdownData(A), ddR = ctx.getDropdownData(R), ddS = ctx.getDropdownData(S);
ok('dropdown data: canManageLists for Alok only', ddA.canManageLists === true && ddR.canManageLists === false && ddS.canManageLists === false);
ok('...Mina keeps canManageStaff, so her Staff Manage is unchanged', ddR.canManageStaff === true && ddS.canManageStaff === false);

// ── reading ──────────────────────────────────────────────────────────
// The posts tab has something in column B: it is not written at all.
let get = call('GET', 'adminLists', tA);
ok('a tab with more beside column A is shown but not changeable, with the reason', /column B onwards/.test(get.lists.posts.error) && !get.lists.purposes.error, get.lists.posts.error);
const offSnap = JSON.stringify(sheets['Stakeholder Type ']);
let rb = change(tA, { list: 'posts', op: 'add', text: 'Police' });
ok('...and a change to it is refused, the tab untouched', !rb.success && /column B onwards/.test(rb.message) && JSON.stringify(sheets['Stakeholder Type ']) === offSnap);
sheets['Stakeholder Type '].forEach((row, i) => { if (i > 0 && row.length > 1) row[1] = ''; });   // the team clears column B (the header may stay)
get = call('GET', 'adminLists', tA);
ok('with column B cleared (header left), Posts can be changed', !get.lists.posts.error, get.lists.posts.error);
ok('the owner gets the three lists', get.success && get.order.join() === 'posts,purposes,depts', JSON.stringify(get).slice(0, 200));
ok('Posts come from the "Stakeholder Type " tab, in sheet order', get.lists.posts.items.join('|') === 'BSA|DIET Principal|CDO|Teacher|Other');
ok('blank rows are skipped', get.lists.purposes.items.join('|') === 'Enrollment|Learning|Other');
ok('Departments come from the Departments tab', get.lists.depts.items.join('|') === 'Education|Health' && !get.lists.depts.error);
ok('the old staff log is not shown on the Lists tab', get.log.length === 0);
ok('Mina is refused (back to Staff Manage only)', call('GET', 'adminLists', tR).message === 'FORBIDDEN');
ok('a Field officer is refused', call('GET', 'adminLists', tS).message === 'FORBIDDEN');
const before = logRows();
ok('Mina cannot change a list either', change(tR, { list: 'posts', op: 'add', text: 'X' }).message === 'FORBIDDEN' && logRows() === before);
ok('a change sent as GET changes nothing', !call('GET', 'adminListChange', tA, null).success && colA('Stakeholder Type ').length === 5);

// ── add ──────────────────────────────────────────────────────────────
const b0 = colB('Stakeholder Type ').join('|');   // header 'Level' and blanks
let r = change(tA, { list: 'posts', op: 'add', text: '  Block   Development Officer (BDO) ' });
ok('add at the end goes just before "Other", spaces tidied', r.success && r.changed &&
   colA('Stakeholder Type ').join('|') === 'BSA|DIET Principal|CDO|Teacher|Block Development Officer (BDO)|Other', JSON.stringify(r));
ok('column B is moved by nothing but its own rows staying put', colB('Stakeholder Type ').slice(0, 5).join('|') === b0.split('|').slice(0, 5).join('|'));
ok("the app's copy changes at once (Script Property and cache)", JSON.parse(props.POSTS_MIRROR).indexOf('Block Development Officer (BDO)') === 4 &&
   JSON.parse(cache.EG_POSTS).length === 6);
ok('...so the plan form gets it at its next load', ctx.getDropdownData(A).stakeholders.indexOf('Block Development Officer (BDO)') === 4);
const last = sheets['Staff Changes'][logRows() - 1];
ok('logged as List: add, by Alok, under Posts', last[1] === A && last[2] === 'List: add' && last[4] === 'Posts' && last[6] === 'Block Development Officer (BDO)', JSON.stringify(last));
let n = logRows();
r = change(tA, { list: 'posts', op: 'add', text: 'block development officer (bdo)' });
ok('the same words in other case are not added twice', r.success && r.changed === false && colA('Stakeholder Type ').length === 6 && logRows() === n);
['=HYPERLINK("x")', '+91', '-x', '@x', '', '   ', 'x'.repeat(101)].forEach(function(t) {
  const rr = change(tA, { list: 'posts', op: 'add', text: t });
  ok('refused: ' + JSON.stringify(t.length > 20 ? t.slice(0, 8) + '...' : t), !rr.success && colA('Stakeholder Type ').length === 6, JSON.stringify(rr));
});
r = change(tA, { list: 'posts', op: 'add', text: 'Village Head', after: 1, expect: 'Teacher' });
ok('add after an item is refused when the page saw a different item there', !r.success && /changed since/.test(r.message) && colA('Stakeholder Type ').length === 6);
r = change(tA, { list: 'posts', op: 'add', text: 'Village Head', after: 1, expect: 'DIET Principal' });
ok('add after an item goes right after it', r.success && colA('Stakeholder Type ')[2] === 'Village Head');
r = change(tA, { list: 'depts', op: 'add', text: 'Women & Child', after: -1 });
ok('add at the top', r.success && colA('Departments').join('|') === 'Women & Child|Education|Health');

// ── repeat ───────────────────────────────────────────────────────────
n = logRows();
const once = call('POST', 'adminListChange', tA, { reqId: 'same-1', list: 'depts', op: 'add', text: 'Revenue' });
const twice = call('POST', 'adminListChange', tA, { reqId: 'same-1', list: 'depts', op: 'add', text: 'Revenue' });
ok('a repeated reqId gets the first answer and adds nothing more', once.success && JSON.stringify(once) === JSON.stringify(twice) &&
   colA('Departments').filter(x => x === 'Revenue').length === 1 && logRows() === n + 1);

// ── move ─────────────────────────────────────────────────────────────
r = change(tA, { list: 'depts', op: 'down', at: 0, expect: 'Women & Child' });
ok('move down swaps with the next item', r.success && colA('Departments').join('|') === 'Education|Women & Child|Health|Revenue');
r = change(tA, { list: 'depts', op: 'up', at: 0, expect: 'Education' });
ok('move up at the top changes nothing', r.success && r.changed === false && colA('Departments')[0] === 'Education');
r = change(tA, { list: 'depts', op: 'up', at: 2, expect: 'Revenue' });
ok('a move is refused when the page saw a different item there', !r.success && colA('Departments').join('|') === 'Education|Women & Child|Health|Revenue');
ok('the department copy follows', JSON.parse(props.DEPTS_MIRROR).join('|') === 'Education|Women & Child|Health|Revenue');

// ── remove ───────────────────────────────────────────────────────────
const posts = colA('Stakeholder Type '), oi = posts.indexOf('Other');
r = change(tA, { list: 'posts', op: 'remove', at: oi, expect: 'Other' });
ok('"Other" cannot be removed from Posts', !r.success && /Other/.test(r.message) && colA('Stakeholder Type ').indexOf('Other') !== -1);
r = change(tA, { list: 'posts', op: 'remove', at: 3, expect: 'Teacher' });
ok('remove is refused when the page saw a different item there', !r.success && colA('Stakeholder Type ').indexOf('Teacher') !== -1);
const ti = colA('Stakeholder Type ').indexOf('Teacher');
r = change(tA, { list: 'posts', op: 'remove', at: ti, expect: 'Teacher' });
ok('remove takes the item out of column A', r.success && colA('Stakeholder Type ').indexOf('Teacher') === -1 && /keep it/.test(r.message));
ok('...and out of the copy', JSON.parse(props.POSTS_MIRROR).indexOf('Teacher') === -1);
ok('...the tab keeps its rows (the last one blanked, none deleted)', sheets['Stakeholder Type '].length === 8 && colA('Stakeholder Type ')[6] === '');
const lr = sheets['Staff Changes'][logRows() - 1];
ok('logged as List: remove with the words it had', lr[2] === 'List: remove' && lr[5] === 'Teacher' && lr[4] === 'Posts');
r = change(tA, { list: 'purposes', op: 'remove', at: 2, expect: 'Other' });
ok('"Other" may go from Meeting Purpose (the form adds its own)', r.success && colA('Meeting Purpose').join('|') === 'Enrollment|Learning||');
ok('...and the blank row in the middle closed up', JSON.parse(props.PURPOSES_MIRROR).join('|') === 'Enrollment|Learning');
change(tA, { list: 'purposes', op: 'remove', at: 1, expect: 'Learning' });
r = change(tA, { list: 'purposes', op: 'remove', at: 0, expect: 'Enrollment' });
ok('the last item cannot be removed (a list is never emptied)', !r.success && colA('Meeting Purpose')[0] === 'Enrollment');

// ── a list made by a formula is left alone ───────────────────────────
state.formulaIn = 'Departments';
const g2 = call('GET', 'adminLists', tA);
ok('a formula list shows why it cannot be changed here', /formula/.test(g2.lists.depts.error) && !g2.lists.posts.error);
r = change(tA, { list: 'depts', op: 'add', text: 'Police' });
ok('...and is not written', !r.success && colA('Departments').indexOf('Police') === -1);
state.formulaIn = '';

ok('an unknown list or change is refused', !change(tA, { list: 'staff', op: 'add', text: 'x' }).success && !change(tA, { list: 'posts', op: 'rename', at: 0, expect: 'x' }).success);

// ── the logs stay apart ──────────────────────────────────────────────
const g3 = call('GET', 'adminLists', tA), sl = call('GET', 'staffList', tA);
ok('the Lists tab shows the list changes, newest first', g3.log.length >= 8 && g3.log.every(x => /^List:/.test(x[2])) && g3.log[0][2] === 'List: remove');
ok('Staff Manage shows only staff changes (Mina sees nothing new)', sl.success && sl.log.length === 1 && sl.log[0][2] === 'Add', JSON.stringify(sl.log));

console.log(fails ? '\n' + fails + ' FAILED' : '\nall checks pass');
process.exit(fails ? 1 : 0);
