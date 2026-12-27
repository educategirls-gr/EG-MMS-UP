// Analytics inside the app for a block officer: a Field login
// sees its own block(s) only, by the Block Meetings rule (the official's
// Stakeholder Block, or the block of the officer who holds the meeting), plus
// its own meetings. A District lead still sees every block of its districts,
// a Field row with no block keeps the district view, the open portal is
// unchanged. Through the REAL router (doGet) of the server code, Sheets and the cache
// faked.
//   node scripts/tests/block-scope.test.js
const fs = require('fs'), vm = require('vm');
const src = require('./gs-source').source();

const cache = {}, props = {};
const noop = () => {};
const D  = 'anil.lead@educategirls.ngo';   // District: HARDOI + SITAPUR, BAHRAICH
const F  = 'sita.field@educategirls.ngo';      // Field: SITAPUR, block MISRIKH
const F3 = 'ravi.kumar@educategirls.ngo';        // Field: SITAPUR, blocks BISWAN, LAHARPUR
const F4 = 'noblock@educategirls.ngo';           // Field: SITAPUR, no block in the sheet
const S  = 'state.head@educategirls.ngo';// State
const emp = {
  [D]:  { district: 'HARDOI', districts: ['HARDOI', 'SITAPUR', 'BAHRAICH'], block: '', name: 'Anil Lead', designation: 'District Operation Lead', role: 'District', email: D },
  [F]:  { district: 'SITAPUR', districts: ['SITAPUR'], block: 'MISRIKH', name: 'Sita Field', designation: 'Program Coordinator', role: 'Field', email: F },
  [F3]: { district: 'SITAPUR', districts: ['SITAPUR'], block: 'BISWAN, LAHARPUR', name: 'Ravi Kumar', designation: 'Program Coordinator', role: 'Field', email: F3 },
  [F4]: { district: 'SITAPUR', districts: ['SITAPUR'], block: '', name: 'No Block', designation: 'Program Coordinator', role: 'Field', email: F4 },
  [S]:  { district: '', districts: [], block: '', name: 'State Head', designation: 'SoH', role: 'State', email: S } };
props.EMP_MIRROR_N = '1';
props.EMP_MIRROR_0 = JSON.stringify(emp);
const tok = { [D]: 'tD', [F]: 'tF', [F3]: 'tF3', [F4]: 'tF4', [S]: 'tS' };
Object.keys(tok).forEach(e => { cache['SESSION_' + tok[e]] = JSON.stringify(Object.assign({}, emp[e])); });

const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const plan = (id, dist, email, skBlock) => { const r = new Array(25).fill(''); r[0] = id; r[1] = dist; r[2] = emp[email].name; r[4] = email; r[5] = day(2);
  r[6] = '11:00 AM'; r[8] = 'One-on-One'; r[9] = 'Official ' + id; r[10] = 'BEO'; r[11] = 'Enrollment'; r[13] = 'Planned'; r[23] = skBlock || ''; return r; };
const con = (id, dist, email, skBlock) => { const r = new Array(34).fill(''); r[0] = id; r[1] = dist; r[2] = emp[email].name; r[4] = email; r[5] = day(-3);
  r[8] = 'One-on-One'; r[9] = 'Official ' + id; r[10] = 'ABSA'; r[11] = 'Enrollment'; r[13] = day(-3); r[15] = 'Discussed enrolment.'; r[30] = skBlock || ''; return r; };
const sheets = {
  'Employee_DB': [['District','Block','Employee Name','Designation','Email','Role','Zone','Additional Districts'],
    ['HARDOI', '', 'Anil Lead', 'District Operation Lead', D, 'District', '', 'SITAPUR, BAHRAICH'],
    ['SITAPUR', 'MISRIKH', 'Sita Field', 'Program Coordinator', F, 'Field', '', ''],
    ['SITAPUR', 'BISWAN, LAHARPUR', 'Ravi Kumar', 'Program Coordinator', F3, 'Field', '', ''],
    ['SITAPUR', '', 'No Block', 'Program Coordinator', F4, 'Field', '', ''],
    ['', '', 'State Head', 'SoH', S, 'State', '', '']],
  'Plan Meetings': [new Array(25).fill('h'),
    plan('M-SITA', 'SITAPUR', F, ''),                 // her own, no official's block
    plan('M-RAVI-KG', 'SITAPUR', F3, 'BISWAN'),
    plan('M-LEAD-MISRIKH', 'SITAPUR', D, 'MISRIKH'),         // the lead met an MISRIKH official
    plan('M-LEAD-LAHARPUR', 'SITAPUR', D, 'LAHARPUR'),
    plan('M-RAVI-MISRIKH', 'SITAPUR', F3, ' Misrikh '),      // Ravi met an MISRIKH official (spacing, case)
    plan('M-HARDOI', 'HARDOI', D, '')],
  'Conducted Meetings': [new Array(34).fill('h'),
    con('C-RAVI-MISRIKH', 'SITAPUR', F3, 'MISRIKH'),
    con('C-LEAD-LAHARPUR', 'SITAPUR', D, 'LAHARPUR')],
  'Postponed Meetings': [['Meeting ID']], 'Cancelled Meetings': [['Meeting ID']] };
function sheet(rows) {
  const cell = (r, c) => ({ getValue: () => (rows[r - 1] || [])[c - 1] === undefined ? '' : rows[r - 1][c - 1],
    setValue: (v) => { while (rows.length < r) rows.push([]); rows[r - 1][c - 1] = v; },
    getValues: () => rows.slice(r - 1).map(x => [x[c - 1]]), setNumberFormat: noop });
  return { getDataRange: () => ({ getValues: () => rows.map(r => r.slice()) }), getLastRow: () => rows.length, getMaxColumns: () => 99, insertColumnsAfter: () => {},
           getRange: cell, appendRow: (a) => rows.push(a.slice()) };
}
const ctx = {
  console, Logger: { log: noop }, MailApp: { sendEmail: noop },
  Session: { getScriptTimeZone: () => 'Asia/Kolkata' },
  Utilities: { formatDate: (d) => String(d), sleep: noop },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: noop }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ setMimeType() { return this; }, text: s }) },
  CacheService: { getScriptCache: () => ({ get: (k) => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; }, remove: (k) => { delete cache[k]; },
    removeAll: (ks) => ks.forEach(k => delete cache[k]), putAll: (o) => Object.assign(cache, o),
    getAll: (ks) => { const o = {}; ks.forEach(k => { if (k in cache) o[k] = cache[k]; }); return o; } }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); },
    getProperties: () => Object.assign({}, props), setProperties: (o) => { Object.assign(props, o); }, deleteProperty: (k) => { delete props[k]; } }) },
  SpreadsheetApp: { flush: noop, openById: () => ({ getSheetByName: (n) => sheets[n] ? sheet(sheets[n]) : null }) },
  CalendarApp: { getDefaultCalendar: () => ({}) },
};
vm.createContext(ctx);
require('./gs-source').run(ctx);

let fails = 0;
const ok = (label, cond, extra) => { console.log((cond ? 'ok   ' : 'FAIL ') + label + (cond ? '' : '   ' + (extra || ''))); if (!cond) fails++; };
const get = (p) => JSON.parse(ctx.doGet({ parameter: p }).text);
const ids = (r) => (r.meetings || []).map(m => m.meetingId).sort();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b.slice().sort());
const SITAPUR = ['C-LEAD-LAHARPUR', 'C-RAVI-MISRIKH', 'M-LEAD-MISRIKH', 'M-LEAD-LAHARPUR', 'M-RAVI-MISRIKH', 'M-RAVI-KG', 'M-SITA'];

// 1. meeting list
const rF = get({ action: 'getReportData', scoped: '1', token: 'tF' });
ok('PC in MISRIKH: her own, and every meeting with an MISRIKH official; nothing else of SITAPUR',
   same(ids(rF), ['M-SITA', 'M-LEAD-MISRIKH', 'M-RAVI-MISRIKH', 'C-RAVI-MISRIKH']), JSON.stringify(ids(rF)));
ok('PC in MISRIKH: told which block', JSON.stringify(rF.scopeBlocks) === JSON.stringify(['MISRIKH']), JSON.stringify(rF.scopeBlocks));
const rF3 = get({ action: 'getReportData', scoped: '1', token: 'tF3' });
ok('PC with two blocks: meetings in either, and all his own (an MISRIKH official too)',
   same(ids(rF3), ['M-RAVI-KG', 'M-RAVI-MISRIKH', 'M-LEAD-LAHARPUR', 'C-RAVI-MISRIKH', 'C-LEAD-LAHARPUR']), JSON.stringify(ids(rF3)));
ok('Field with no block in the sheet: the district, as before', same(ids(get({ action: 'getReportData', scoped: '1', token: 'tF4' })), SITAPUR));
const rD = get({ action: 'getReportData', scoped: '1', token: 'tD' });
ok('District lead: every block of the district, and HARDOI', same(ids(rD), SITAPUR.concat(['M-HARDOI'])), JSON.stringify(ids(rD)));
ok('District lead: no block limit given', rD.scopeBlocks === undefined);
ok('State: everything', ids(get({ action: 'getReportData', scoped: '1', token: 'tS' })).length === 8);
ok('open portal: everything', ids(get({ action: 'getReportData' })).length === 8);

// 2. staff
const names = (r) => (r.employees || []).map(e => e.name).sort();
ok('PC in MISRIKH: the staff of MISRIKH only', same(names(get({ action: 'getEmployeeMaster', scoped: '1', token: 'tF' })), ['Sita Field']));
ok('District lead: the staff of all its districts',
   same(names(get({ action: 'getEmployeeMaster', scoped: '1', token: 'tD' })), ['Anil Lead', 'No Block', 'Ravi Kumar', 'Sita Field']));

// 3. overview numbers
const sF = get({ action: 'getDashboardStats', scoped: '1', token: 'tF' });
ok('PC in MISRIKH overview: 3 planned meetings', sF.success && sF.totals.total === 3, JSON.stringify(sF.totals));
ok('PC in MISRIKH recent conducted: only the MISRIKH one',
   same((sF.recentConducted || []).map(m => m.meetingId), ['C-RAVI-MISRIKH']), JSON.stringify(sF.recentConducted));
ok('PC in MISRIKH overview: told which block', JSON.stringify(sF.scopeBlocks) === JSON.stringify(['MISRIKH']));
const sD = get({ action: 'getDashboardStats', scoped: '1', token: 'tD' });
ok('District lead overview: all 6 planned, both conducted', sD.totals.total === 6 && (sD.recentConducted || []).length === 2, JSON.stringify(sD.totals));

// 4. the block comes from the sheet, not from the sign-in
const m2 = JSON.parse(props.EMP_MIRROR_0); m2[F].block = 'LAHARPUR'; props.EMP_MIRROR_0 = JSON.stringify(m2);
Object.keys(cache).filter(k => /^emp_/.test(k)).forEach(k => delete cache[k]);
// LAHARPUR is also Ravi's block, so his meetings come in, and the MISRIKH one of the lead goes
const rMoved = get({ action: 'getReportData', scoped: '1', token: 'tF' });
ok('block changed in Employee_DB: the next view follows it',
   same(ids(rMoved), ['M-SITA', 'M-LEAD-LAHARPUR', 'C-LEAD-LAHARPUR', 'M-RAVI-KG', 'M-RAVI-MISRIKH', 'C-RAVI-MISRIKH']), JSON.stringify(ids(rMoved)));

// 5. UP writes one Employee_DB row for each block a person covers. All of them
// count, in both districts, while sign-in keeps the last row as before.
const F5 = 'two.rows@educategirls.ngo', F6 = 'other.block@educategirls.ngo';
sheets['Employee_DB'].push(
  ['HARDOI',  'SANDI',   'Two Rows', 'Program Associate', F5, 'Field', '', ''],
  ['HARDOI',  'BILGRAM', 'Two Rows', 'Program Associate', F5, 'Field', '', ''],
  ['SITAPUR', 'REUSA',   'Two Rows', 'Program Associate', F5, 'Field', '', ''],
  ['HARDOI',  'SANDI',   'Other Block', 'Block Program Officer', F6, 'Field', '', '']);
emp[F5] = { name: 'Two Rows' }; emp[F6] = { name: 'Other Block' };
sheets['Plan Meetings'].push(
  plan('M-SANDI-LEAD', 'HARDOI', D, 'SANDI'), plan('M-REUSA-LEAD', 'SITAPUR', D, 'REUSA'),
  plan('M-F5-OWN', 'HARDOI', F5, ''), plan('M-F6-OWN', 'HARDOI', F6, ''), plan('M-ALIYA-LEAD', 'SITAPUR', D, 'ALIYA'));
Object.keys(cache).filter(k => !/^SESSION_/.test(k)).forEach(k => delete cache[k]);
ctx.EMP_refreshMirror();
const map5 = JSON.parse(Array.from({ length: +props.EMP_MIRROR_N }, (_, i) => props['EMP_MIRROR_' + i]).join(''));
ok('sign-in copy: the last row is still the person\'s district and block',
   map5[F5].district === 'SITAPUR' && map5[F5].block === 'REUSA' && JSON.stringify(map5[F5].districts) === '["SITAPUR"]', JSON.stringify(map5[F5]));
ok('sign-in copy: all three rows kept, one-row staff unchanged', map5[F5].areas.length === 3 && !map5[F6].areas && !map5[F].areas);
cache['SESSION_tF5'] = JSON.stringify(Object.assign({}, map5[F5]));
cache['SESSION_tF6'] = JSON.stringify(Object.assign({}, map5[F6]));
const b5 = get({ action: 'getBlockAllMeetings', token: 'tF5' });
ok('three blocks: Block Meetings covers all of them, in both districts',
   same(ids(b5), ['M-SANDI-LEAD', 'M-REUSA-LEAD', 'M-F5-OWN', 'M-F6-OWN']), JSON.stringify(ids(b5)));
ok('three blocks: named for the page title', JSON.stringify(b5.blocks) === '["SANDI","BILGRAM","REUSA"]', JSON.stringify(b5.blocks));
const b6 = get({ action: 'getBlockAllMeetings', token: 'tF6' });
ok('the officer in SANDI sees the meeting of a colleague who also covers SANDI',
   same(ids(b6), ['M-SANDI-LEAD', 'M-F5-OWN', 'M-F6-OWN']), JSON.stringify(ids(b6)));
ok('three blocks: Analytics shows the same meetings', same(ids(get({ action: 'getReportData', scoped: '1', token: 'tF5' })), ids(b5)));
ok('one block: Analytics shows the same meetings', same(ids(get({ action: 'getReportData', scoped: '1', token: 'tF6' })), ids(b6)));
const s5 = get({ action: 'getDashboardStats', scoped: '1', token: 'tF5' });
ok('three blocks: Overview counts them, and names the blocks', s5.totals.total === 4 && s5.scopeBlocks.length === 3 && s5.scope.length === 2, JSON.stringify([s5.totals, s5.scopeBlocks, s5.scope]));
const dd = get({ action: 'getDropdownData', token: 'tF5' });
const bl = (dd && dd.blocksByDistrict) || {};
ok('plan form: a block is offered even when its officer\'s last row is elsewhere', (bl.HARDOI || []).indexOf('BILGRAM') >= 0, JSON.stringify(bl));

console.log('\n' + (fails ? fails + ' FAILED' : 'all checks pass'));
process.exit(fails ? 1 : 0);
