// Staff Manage page: only the owner and STAFF_ADMINS may list, add, transfer,
// change and remove staff; every action is checked on the server; nobody
// changes their own row; every change is logged; removed rows are kept in
// Removed Staff; a repeat with the same reqId changes nothing. And what is
// different in UP: a person has one row for each block, in one district or two,
// and the last row is the one sign-in reads, so its district is the one their
// meetings are saved under (the main district, chosen on the page); zone leads; blocks that nobody has
// yet; the staff list's own spelling of a district. REAL server code, the sheet
// faked, names made up.
//   node scripts/tests/staff-manage.test.js
const vm = require('vm');
const { makeFake } = require('./fake-gs');
const A = 'alok.mohan@educategirls.ngo', GR = 'gr@educategirls.ngo';          // the owners
const M = 'mina.state@educategirls.ngo', L = 'lata.lead@educategirls.ngo', Z = 'zoya.zone@educategirls.ngo';
const O = 'om.one@educategirls.ngo', T = 'tara.two@educategirls.ngo', N = 'nina.near@educategirls.ngo';
const HEAD = ['District', 'Block', 'Employee Name', 'Designation', 'Email', 'Role', 'Zone', 'Additional Districts'];
const DB = [HEAD,
  ['', '', 'Alok Mohan', 'Testing Head', A, 'State'],
  ['', '', 'Mina State', 'State Impact Officer', M, 'State', '', ''],
  ['', '', 'Zoya Zone', 'Zonal Lead', Z, 'Zone', 'UP ZONE-2', ''],
  ['GONDA', '', 'Lata Lead', 'District Program Officer', L, 'District', 'GONDA', 'BALRAMPUR, KUSHINAGAR'],
  ['KUSHINAGAR', 'KHADDA', 'TARA TWO', 'Program Associate', T, 'Field', 'GONDA', ''],
  ['GONDA', 'WAZIRGANJ', 'Om One', 'Block Program Officer', 'Om.One@educategirls.ngo ', '', 'GONDA'],
  ['MAHRAJGANJ', 'BRIDGEMANGANJ', 'Tara Two', 'Program Associate', T, 'Field', 'GONDA', ''],
  ['MAHRAJGANJ', 'NAUTANWA', 'Nina Near', 'Block Program Officer', N, 'Field', 'GONDA', ''],
  ['MAHRAJGANJ', 'MAHRAJGANJ', 'Tara Two', 'Program Associate', T, 'Field', 'GONDA', '']];
const f = makeFake({ Employee_DB: DB }, { now: '2026-12-27 15:00' });
const { ctx, sheets, props, cache, login, call } = f;
vm.createContext(ctx);
require('./gs-source').run(ctx);

let fails = 0;
const ok = (label, cond, extra) => { console.log((cond ? 'ok   ' : 'FAIL ') + label + (cond ? '' : '   ' + (extra === undefined ? '' : JSON.stringify(extra)))); if (!cond) fails++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const rowsOf = (e) => DB.slice(1).filter(r => (r[4] || '').toString().trim().toLowerCase() === e);
const places = (e) => rowsOf(e).map(r => r[0] + ':' + r[1]);
const log = () => sheets['Staff Changes'] || [];
const lastLog = () => log()[log().length - 1];
const signIn = (e) => ctx.getEmployeeByEmail(e);
ctx.EMP_refreshMirror();
const tA = login(A, 'State'), tG = login(GR, 'State'), tM = login(M, 'State'), tO = login(O, 'Field'), tL = login(L, 'District');
const T_OLD = signIn(T);

// ── who may ──────────────────────────────────────────────────────────
ok('Alok and gr@ are the owners', ctx.isStaffOwner_(' ALOK.MOHAN@educategirls.ngo ') && ctx.isStaffOwner_(GR) && ctx.STAFF_OWNERS.join() === A);
ok('nobody else has the access at the start', ctx.STAFF_ADMINS_DEFAULT.length === 0 && [M, L, Z, O].every(e => !ctx.isStaffAdmin_(e)));
ok('the menu flags: both for Alok, neither for the others', ctx.getDropdownData(A).canManageStaff === true && ctx.getDropdownData(A).canManageLists === true &&
   [M, L, Z, O].every(e => { const d = ctx.getDropdownData(e); return d.canManageStaff === false && d.canManageLists === false; }));
const d0 = ctx.getDropdownData(O);
ok('...and the plan form still gets everything it got', ['stakeholders', 'purposes', 'departments', 'blocksByDistrict', 'metBefore'].every(k => k in d0));
const snap0 = JSON.stringify(DB);
const NEW = { name: 'Asha  New', email: ' Asha.New@educategirls.ngo ', designation: 'Program Associate', role: 'Field', places: [{ d: 'GONDA', b: 'WAZIRGANJ' }] };
ok('Field, District and State staff are refused', call('GET', 'staffList', tO).message === 'FORBIDDEN' && call('GET', 'staffList', tM).message === 'FORBIDDEN' &&
   call('POST', 'staffSave', tL, { mode: 'add', rec: NEW }).message === 'FORBIDDEN' && call('POST', 'staffRemove', tO, { email: L }).message === 'FORBIDDEN' &&
   call('POST', 'staffSetAccess', tM, { email: M, level: 'admin' }).message === 'FORBIDDEN');
ok('no token: AUTH_REQUIRED', call('GET', 'staffList', '').message === 'AUTH_REQUIRED');
ok('a write sent as GET is refused', ['staffSave', 'staffRemove', 'staffSetAccess', 'adminListChange'].every(a => call('GET', a, tA).message === 'BODY_MISSING'));
ok('...and nothing was written', JSON.stringify(DB) === snap0 && !sheets['Staff Changes']);

// ── the list: one person, all their blocks ───────────────────────────
const list = call('GET', 'staffList', tA), who = (e) => list.staff.find(s => s.email.toLowerCase() === e);
ok('7 people from 9 rows', list.success && list.staff.length === 7 && list.owner === true, list.staff && list.staff.length);
ok('three rows, two districts: one person with three blocks', same(who(T).places, [{ d: 'KUSHINAGAR', b: 'KHADDA' }, { d: 'MAHRAJGANJ', b: 'BRIDGEMANGANJ' }, { d: 'MAHRAJGANJ', b: 'MAHRAJGANJ' }]) && who(T).rows === 3, who(T));
ok('an empty Role is shown as Field, as sign-in treats it', who(O).role === 'Field');
ok('a zone lead has a zone and no district', who(Z).zone === 'UP ZONE-2' && who(Z).district === '' && who(Z).places.length === 0);
ok('districts carry the staff list\'s spelling, once', 'MAHRAJGANJ' in list.districts && !('MAHARAJGANJ' in list.districts) && 'LUCKNOW' in list.districts && 'SITAPUR' in list.districts);
ok('blocks are the ones staff have', same(list.districts.MAHRAJGANJ, ['BRIDGEMANGANJ', 'MAHRAJGANJ', 'NAUTANWA']) && same(list.districts.SITAPUR, []));
ok('the three zones and four roles', list.zones.length === 3 && list.roles.join() === 'Field,District,Zone,State');

// ── add: checks ──────────────────────────────────────────────────────
const add = (rec, reqId) => call('POST', 'staffSave', tA, { mode: 'add', rec: Object.assign({}, NEW, rec), reqId });
const refused = (label, rec, re) => { const r = add(rec); ok('add refused: ' + label, r.success === false && re.test(r.message), r); };
refused('other email domains', { email: 'asha@gmail.com' }, /must be an @educategirls.ngo/);
refused('no name', { name: ' ' }, /Name is required/);
refused('no designation', { designation: '' }, /Designation is required/);
refused('unknown role', { role: 'Boss' }, /Role must be/);
refused('empty role', { role: '' }, /Role must be/);
refused('a name that is a formula', { name: '=IMPORTXML("x")' }, /cannot start with/);
refused('Field without a block', { places: [] }, /at least one block/);
refused('a district that does not exist', { places: [{ d: 'JAIPUR', b: 'AMER' }] }, /not on the list/);
refused('a block nobody has, not marked new', { places: [{ d: 'GONDA', b: 'WAZIRGNJ' }] }, /not in the list for GONDA/);
refused('a new block that is not a name', { places: [{ d: 'GONDA', b: '=1+1', isNew: true }] }, /does not look like/);
refused('District without a district', { role: 'District', district: '' }, /District is required/);
refused('Zone without a zone', { role: 'Zone', zone: 'UP ZONE-9' }, /Pick a zone/);
ok('...none of those wrote anything', JSON.stringify(DB) === snap0 && !sheets['Staff Changes']);

// ── add ──────────────────────────────────────────────────────────────
let r = add({ places: [{ d: 'gonda', b: 'wazir ganj' }, { d: 'MAHARAJGANJ', b: 'Ghughli', isNew: true }] }, 'req-1');
const ASHA = 'asha.new@educategirls.ngo';
ok('add works', r.success && r.changed, r);
ok('one row for each block, tidied, the district in the sheet\'s spelling, the unit filled in', same(rowsOf(ASHA), [
  ['GONDA', 'WAZIRGANJ', 'Asha New', 'Program Associate', ASHA, 'Field', 'GONDA', ''],
  ['MAHRAJGANJ', 'GHUGHLI', 'Asha New', 'Program Associate', ASHA, 'Field', 'GONDA', '']]), rowsOf(ASHA));
ok('she can sign in at once', signIn(ASHA) && signIn(ASHA).role === 'Field' && signIn(ASHA).areas.length === 2, signIn(ASHA));
ok('logged with who, when and what', log().length === 2 && lastLog()[1] === A && lastLog()[2] === 'Add' && lastLog()[6] === 'GONDA: WAZIRGANJ; MAHRAJGANJ (main): GHUGHLI | Program Associate | Field', lastLog());
const n1 = DB.length;
ok('same reqId again: the first answer, nothing more', add({ places: [{ d: 'GONDA', b: 'WAZIRGANJ' }] }, 'req-1').success && DB.length === n1 && log().length === 2);
ok('an email already there: refused, use Edit', /already in the staff list/.test(add({}, 'req-2').message) && DB.length === n1);
r = add({ name: 'Zed Zone', email: 'zed.zone@educategirls.ngo', role: 'Zone', zone: 'up zone 3', designation: 'Zonal Lead' });
ok('a zone lead: only the zone', r.success && same(rowsOf('zed.zone@educategirls.ngo')[0], ['', '', 'Zed Zone', 'Zonal Lead', 'zed.zone@educategirls.ngo', 'Zone', 'UP ZONE-3', '']), rowsOf('zed.zone@educategirls.ngo'));
r = add({ name: 'Dev District', email: 'dev.district@educategirls.ngo', role: 'District', district: 'KUSHINAGAR', addl: ['MAHARAJGANJ', 'KUSHINAGAR', 'GONDA'], designation: 'District Program Officer' });
ok('a district lead: own district dropped from the additional ones', r.success && same(rowsOf('dev.district@educategirls.ngo')[0].slice(0, 2).concat(rowsOf('dev.district@educategirls.ngo')[0].slice(5)), ['KUSHINAGAR', '', 'District', 'GONDA', 'MAHRAJGANJ, GONDA']), rowsOf('dev.district@educategirls.ngo'));

// ── edit: several rows ───────────────────────────────────────────────
const edit = (orig, rec, reqId, tok) => call('POST', 'staffSave', tok || tA, { mode: 'edit', origEmail: orig, rec, reqId });
const others = () => JSON.stringify(DB.filter(x => ![T].includes((x[4] || '').toString().trim().toLowerCase())));
const TARA = { name: 'Tara Two', designation: 'Program Associate', role: 'Field', email: 'x@educategirls.ngo',
  places: [{ d: 'KUSHINAGAR', b: 'KHADDA' }, { d: 'MAHRAJGANJ', b: 'BRIDGEMANGANJ' }, { d: 'MAHRAJGANJ', b: 'MAHRAJGANJ' }] };
const o0 = others(), len0 = DB.length, log0 = log().length;
ok('nothing changed: says so and writes nothing', edit(T, TARA).changed === false && log().length === log0);
r = edit(T, Object.assign({}, TARA, { designation: 'Block Program Officer' }), 'e1');
ok('a new post goes on all three rows', r.success && r.changed && rowsOf(T).length === 3 && rowsOf(T).every(x => x[3] === 'Block Program Officer' && x[4] === T && x[6] === 'GONDA'), rowsOf(T));
ok('...logged as Edit', lastLog()[2] === 'Edit' && /designation/.test(lastLog()[7]));
r = edit(T, Object.assign({}, TARA, { designation: 'Block Program Officer', places: TARA.places.concat({ d: 'GONDA', b: 'WAZIRGANJ' }) }), 'e2');
ok('a block added in a third district: a fourth row', r.success && rowsOf(T).length === 4 && DB.length === len0 + 1, places(T));
ok('...put before the last one, so sign-in still says MAHRAJGANJ', places(T)[3] === 'MAHRAJGANJ:MAHRAJGANJ' && signIn(T).district === T_OLD.district && signIn(T).block === T_OLD.block && signIn(T).areas.length === 4, places(T));
ok('...logged as Transfer, with before and after', lastLog()[2] === 'Transfer' && !/WAZIRGANJ/.test(lastLog()[5]) && /GONDA: WAZIRGANJ/.test(lastLog()[6]), lastLog());
// The main district: whose name goes on every meeting they save.
const TARA4 = Object.assign({}, TARA, { designation: 'Block Program Officer', places: TARA.places.concat({ d: 'GONDA', b: 'WAZIRGANJ' }) });
ok('the main district sent as it is: nothing changed', edit(T, Object.assign({}, TARA4, { main: 'MAHRAJGANJ' })).changed === false);
r = edit(T, Object.assign({}, TARA4, { main: 'KUSHINAGAR' }), 'e2a');
ok('the main district changed: its row goes last and sign-in follows', r.changed && places(T)[3] === 'KUSHINAGAR:KHADDA' && rowsOf(T).length === 4 && signIn(T).district === 'KUSHINAGAR' && signIn(T).areas.length === 4, places(T));
ok('...so a meeting she saves is written under it', ctx.resolveActiveDistrict_({ role: 'Field', district: signIn(T).district, districts: signIn(T).districts }, '') === 'KUSHINAGAR');
ok('...logged, with (main) moved from one to the other', lastLog()[2] === 'Transfer' && /main district/.test(lastLog()[7]) && /MAHRAJGANJ \(main\)/.test(lastLog()[5]) && /KUSHINAGAR \(main\)/.test(lastLog()[6]), lastLog());
r = edit(T, Object.assign({}, TARA4, { main: 'SITAPUR', name: 'Tara T' }), 'e2b');
ok('a main district she has no block in is ignored', r.changed && signIn(T).district === 'KUSHINAGAR' && !/district/.test(lastLog()[7]), lastLog());
r = edit(T, Object.assign({}, TARA4, { main: 'maharajganj' }), 'e2c');
ok('...and back, in the other spelling', r.changed && signIn(T).district === 'MAHRAJGANJ' && rowsOf(T).length === 4, places(T));
r = edit(T, Object.assign({}, TARA, { designation: 'Block Program Officer', places: [{ d: 'KUSHINAGAR', b: 'KHADDA' }] }), 'e3');
ok('down to one block: the other three rows go', r.success && same(places(T), ['KUSHINAGAR:KHADDA']) && DB.length === len0 - 2 && signIn(T).district === 'KUSHINAGAR' && !signIn(T).areas, places(T));
ok('nobody else\'s row was touched in any of this', others() === o0);
r = edit(T, { name: 'Tara Two', designation: 'District Program Officer', role: 'District', district: 'SITAPUR', addl: [] }, 'e4');
ok('promoted to a district nobody is in yet', r.success && same(rowsOf(T), [['SITAPUR', '', 'Tara Two', 'District Program Officer', T, 'District', '', '']]), rowsOf(T));
r = edit(T, { name: 'Tara Two', designation: 'Program Associate', role: 'Field', places: [{ d: 'SITAPUR', b: 'BISWAN', isNew: true }, { d: 'SITAPUR', b: 'REUSA', isNew: true }] }, 'e5');
ok('and back to Field with two new blocks', r.success && same(places(T), ['SITAPUR:BISWAN', 'SITAPUR:REUSA']) && call('GET', 'staffList', tA).districts.SITAPUR.join() === 'BISWAN,REUSA', places(T));

r = edit(L, { name: 'Lata Lead', designation: 'District Program Officer', role: 'District', district: 'GONDA', addl: ['BALRAMPUR', 'KUSHINAGAR'] });
ok('a district lead saved as they are: nothing changed', r.changed === false, r);
r = edit(L, { name: 'Lata Lead', designation: 'District Program Officer', role: 'District', district: 'GONDA', addl: ['BALRAMPUR'] });
ok('an additional district taken away', r.changed && rowsOf(L)[0][7] === 'BALRAMPUR' && signIn(L).districts.join() === 'GONDA,BALRAMPUR');
// Her District and Block cells are merged in the sheet, as on 14 real rows.
const lataRow = DB.find(x => (x[4] || '') === L);
lataRow.merged = true;
r = edit(L, { name: 'Lata Lead', designation: 'District Program Officer', role: 'District', district: 'KUSHINAGAR', addl: [] });
ok('a merged District/Block cell: a district lead is moved and the cell stays merged', r.changed && rowsOf(L)[0][0] === 'KUSHINAGAR' && lataRow.merged === true, rowsOf(L));
r = edit(L, { name: 'Lata Lead', designation: 'Block Program Officer', role: 'Field', places: [{ d: 'KUSHINAGAR', b: 'KHADDA', isNew: true }, { d: 'GONDA', b: 'WAZIRGANJ' }] });
ok('...and made Field, both blocks are really in the sheet', r.changed && same(places(L), ['KUSHINAGAR:KHADDA', 'GONDA:WAZIRGANJ']) && signIn(L).block === 'WAZIRGANJ', places(L));
r = edit(L, { name: 'Lata Lead', designation: 'District Program Officer', role: 'District', district: 'GONDA', addl: ['BALRAMPUR'] });
ok('...and back again: one row', r.changed && rowsOf(L).length === 1 && rowsOf(L)[0][1] === '');
r = edit(O, { name: 'Om One', designation: 'Program Associate', role: 'Field', places: [{ d: 'GONDA', b: 'WAZIRGANJ' }] });
ok('a row with a short end and an untidy email is edited too', r.changed && rowsOf(O).length === 1 && rowsOf(O)[0][3] === 'Program Associate' && rowsOf(O)[0][5] === 'Field' && rowsOf(O)[0][4] === 'Om.One@educategirls.ngo', rowsOf(O));
ok('own row refused', /own row/.test(edit(A, { name: 'Alok Mohan', designation: 'X', role: 'Field', places: [{ d: 'GONDA', b: 'WAZIRGANJ' }] }).message));
ok('someone no longer there', /not in the staff list any more/.test(edit('gone@educategirls.ngo', TARA).message));

// The sheet sorted by hand between the read and the write: refuse, touch nothing.
const realRead = ctx.staffPeople_;
ctx.staffPeople_ = (v) => { const p = realRead(v); const x = DB.splice(3, 1)[0]; DB.push(x); return p; };
const mid = () => JSON.stringify(DB.slice().sort());
const m0 = mid();
r = edit(N, { name: 'Nina Near', designation: 'Changed', role: 'Field', places: [{ d: 'MAHRAJGANJ', b: 'NAUTANWA' }] });
ok('rows moved in the sheet meanwhile: refused, nobody overwritten', r.success === false && /changed while saving/.test(r.message) && mid() === m0, r);
r = call('POST', 'staffRemove', tA, { email: N });
ok('...and a removal too', r.success === false && /changed while removing/.test(r.message) && mid() === m0 && !sheets['Removed Staff'], r);
ctx.staffPeople_ = realRead;

// ── remove ───────────────────────────────────────────────────────────
const rm = (email, reqId, reason, tok) => call('POST', 'staffRemove', tok || tA, { email, reqId, reason });
ok('yourself refused', /cannot remove yourself/.test(rm(A).message) && rowsOf(A).length === 1);
const lenB = DB.length;
r = rm(ASHA, 'x1', '=Left the organisation');
ok('remove takes both rows', r.success && r.changed && rowsOf(ASHA).length === 0 && DB.length === lenB - 2 && /2 rows/.test(r.message), r);
const bin = sheets['Removed Staff'];
ok('...both kept in Removed Staff with when, who and why (never as a formula)', bin.length === 3 && bin[1][1] === 'WAZIRGANJ' && bin[2][1] === 'GHUGHLI' && bin[1][9] === A && bin[2][10] === "'=Left the organisation" && lastLog()[7] === "'=Left the organisation", bin);
ok('...and the sign-in is gone at once', signIn(ASHA) === null && ctx.getDropdownData(ASHA).error === 'ACCESS_REVOKED');
ok('...but her block stays in the list for whoever comes next', call('GET', 'staffList', tA).districts.MAHRAJGANJ.indexOf('GHUGHLI') !== -1);
ok('same reqId again changes nothing', rm(ASHA, 'x1').success && bin.length === 3);
ok('already gone says so', rm(ASHA, 'x2').changed === false && bin.length === 3);

// Sheets not answering: say so at once, write nothing.
cache[ctx.SHEET_TRIP_KEY] = '1';
const s0 = JSON.stringify(sheets);
ok('while the sheet is not answering every action says so and nothing is written', [edit(N, TARA, 'down1'), rm(N, 'down2'), call('GET', 'staffList', tA), call('POST', 'staffSetAccess', tA, { email: N, level: 'staff' })]
   .every(x => x.success === false && /not answering/.test(x.message)) && JSON.stringify(sheets) === s0);
delete cache[ctx.SHEET_TRIP_KEY];

// ── access levels ────────────────────────────────────────────────────
const level = (tok, email, lv) => call('POST', 'staffSetAccess', tok, { email, level: lv });
ok('Alok gives Mina Staff Manage', level(tA, M, 'staff').changed && ctx.isStaffAdmin_(M) && !ctx.listsAllowed_(M) && lastLog()[2] === 'Access given');
ok('Mina sees the list, not as owner', call('GET', 'staffList', tM).owner === false);
ok('Mina can change an ordinary person', edit(N, { name: 'Nina Near', designation: 'Program Associate', role: 'Field', places: [{ d: 'MAHRAJGANJ', b: 'NAUTANWA' }] }, 'm1', tM).changed === true);
ok('Mina cannot touch Alok, gr@ or herself', /protected/.test(edit(A, TARA, 'm2', tM).message) && /protected/.test(rm(GR, 'm3', '', tM).message) && /own row/.test(edit(M, TARA, 'm4', tM).message));
ok('Mina cannot give access', level(tM, N, 'staff').message === 'FORBIDDEN');
level(tA, N, 'staff');
ok('nor change someone else who manages staff', /manages staff/.test(rm(N, 'm5', '', tM).message));
ok('Admin adds the Lists', level(tA, M, 'admin').changed && ctx.listsAllowed_(M));
ok('someone not in the staff list cannot be given it', /not in the staff list/.test(level(tA, 'nobody@educategirls.ngo', 'staff').message));
ok('the owners cannot be changed', /owner always/.test(level(tA, GR, 'none').message));
r = rm(M, 'x3', 'test');
ok('removing Mina takes all her access away', r.success && /access is taken away/.test(r.message) && !ctx.isStaffAdmin_(M) && !ctx.listsAllowed_(M) && call('GET', 'staffList', tM).message === 'FORBIDDEN', r);
ok('the history is shown newest first', call('GET', 'staffList', tA).log[0][2] === 'Remove');

console.log('\n' + (fails ? fails + ' FAILED' : 'all checks pass'));
process.exit(fails ? 1 : 0);
