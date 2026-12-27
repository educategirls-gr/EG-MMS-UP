// The analytics inside the app show the signed-in person's districts only
//: District and Field their district plus additional ones, State
// everything. Through the REAL router (doGet) of the server code, Sheets and the cache
// faked. The open portal, without scoped=1, still answers for the whole state.
//   node scripts/tests/view-scope.test.js
const fs = require('fs'), vm = require('vm');
const src = require('./gs-source').source();

const cache = {}, props = {};
const noop = () => {};
const D  = 'anil.lead@educategirls.ngo';   // District: HARDOI + SITAPUR, BAHRAICH
const F  = 'sita.field@educategirls.ngo';      // Field: SITAPUR
const F2 = 'gopal.field@educategirls.ngo';     // Field: GONDA
const S  = 'state.head@educategirls.ngo';// State
const emp = {
  [D]:  { district: 'HARDOI', districts: ['HARDOI', 'SITAPUR', 'BAHRAICH'], name: 'Anil Lead', designation: 'District Operation Lead', role: 'District', email: D },
  [F]:  { district: 'SITAPUR', districts: ['SITAPUR'], name: 'Sita Field', designation: 'Program Coordinator', role: 'Field', email: F },
  [F2]: { district: 'GONDA', districts: ['GONDA'], name: 'Gopal Field', designation: 'Program Coordinator', role: 'Field', email: F2 },
  [S]:  { district: '', districts: [], name: 'State Head', designation: 'SoH', role: 'State', email: S } };
props.EMP_MIRROR_N = '1';
props.EMP_MIRROR_0 = JSON.stringify(emp);
// signed in: one session per person, as sessionFor_ writes them
const tok = { [D]: 'tD', [F]: 'tF', [F2]: 'tF2', [S]: 'tS' };
Object.keys(tok).forEach(e => { cache['SESSION_' + tok[e]] = JSON.stringify(Object.assign({}, emp[e])); });

const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const plan = (id, dist, email, name, status) => { const r = new Array(25).fill(''); r[0] = id; r[1] = dist; r[2] = name; r[4] = email; r[5] = day(2);
  r[6] = '11:00 AM'; r[8] = 'One-on-One'; r[9] = 'Official ' + id; r[10] = 'BEO'; r[11] = 'Enrollment'; r[13] = status || 'Planned'; return r; };
const sheets = {
  'Employee_DB': [['District','Block','Employee Name','Designation','Email','Role','Zone','Additional Districts'],
    ['HARDOI', '', 'Anil Lead', 'District Operation Lead', D, 'District', '', 'SITAPUR, BAHRAICH'],
    ['SITAPUR', 'MISRIKH', 'Sita Field', 'Program Coordinator', F, 'Field', '', ''],
    ['GONDA', 'WAZIRGANJ', 'Gopal Field', 'Program Coordinator', F2, 'Field', '', ''],
    ['', '', 'State Head', 'SoH', S, 'State', '', '']],
  'Plan Meetings': [new Array(25).fill('h'),
    plan('M-SITAPUR', 'SITAPUR', F, 'Sita Field'),
    plan('M-HARDOI', 'HARDOI', D, 'Anil Lead'),
    plan('M-GONDA', 'GONDA', F2, 'Gopal Field'),
    plan('M-LUCKNOW-D', 'LUCKNOW', D, 'Anil Lead'),     // the lead's own meeting, filed state-level
    plan('M-LUCKNOW-S', 'LUCKNOW', S, 'State Head')],
  'Conducted Meetings': [new Array(33).fill('h')], 'Postponed Meetings': [['Meeting ID']], 'Cancelled Meetings': [['Meeting ID']] };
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
    getProperties: () => Object.assign({}, props), deleteProperty: (k) => { delete props[k]; } }) },
  SpreadsheetApp: { flush: noop, openById: () => ({ getSheetByName: (n) => sheets[n] ? sheet(sheets[n]) : null }) },
  CalendarApp: { getDefaultCalendar: () => ({}) },
};
vm.createContext(ctx);
require('./gs-source').run(ctx);

let fails = 0;
const ok = (label, cond, extra) => { console.log((cond ? 'ok   ' : 'FAIL ') + label + (cond ? '' : '   ' + (extra || ''))); if (!cond) fails++; };
const get = (p) => JSON.parse(ctx.doGet({ parameter: p }).text);
const ids = (r) => (r.meetings || []).map(m => m.meetingId).sort();
const all = ['M-SITAPUR', 'M-LUCKNOW-D', 'M-LUCKNOW-S', 'M-GONDA', 'M-HARDOI'].sort();

// 1. the open portal, unchanged
ok('open portal: every meeting', JSON.stringify(ids(get({ action: 'getReportData' }))) === JSON.stringify(all));
ok('open portal with a token but no scoped=1: still every meeting', JSON.stringify(ids(get({ action: 'getReportData', token: 'tF' }))) === JSON.stringify(all));

// 2. inside the app
const rD = get({ action: 'getReportData', scoped: '1', token: 'tD' });
ok('District lead: own district, additional districts, own state-level meeting; not GONDA, not State\'s',
   JSON.stringify(ids(rD)) === JSON.stringify(['M-HARDOI', 'M-LUCKNOW-D', 'M-SITAPUR']), JSON.stringify(ids(rD)));
ok('District lead: told which districts', JSON.stringify(rD.scope) === JSON.stringify(['HARDOI', 'SITAPUR', 'BAHRAICH']), JSON.stringify(rD.scope));
ok('PC in SITAPUR (block MISRIKH): nothing outside SITAPUR (block rule: block-scope.test.js)', JSON.stringify(ids(get({ action: 'getReportData', scoped: '1', token: 'tF' }))) === JSON.stringify(['M-SITAPUR']));
ok('PC in GONDA: GONDA only', JSON.stringify(ids(get({ action: 'getReportData', scoped: '1', token: 'tF2' }))) === JSON.stringify(['M-GONDA']));
ok('State: the whole state', JSON.stringify(ids(get({ action: 'getReportData', scoped: '1', token: 'tS' }))) === JSON.stringify(all));
const bad = get({ action: 'getReportData', scoped: '1', token: 'expired' });
ok('scoped=1 with a lapsed sign-in: AUTH_REQUIRED, never the whole state', bad.success === false && bad.message === 'AUTH_REQUIRED' && !bad.meetings, JSON.stringify(bad));

// 3. employees
const eD = get({ action: 'getEmployeeMaster', scoped: '1', token: 'tD' });
ok('District lead: staff of their districts only', JSON.stringify((eD.employees || []).map(e => e.name).sort()) === JSON.stringify(['Anil Lead', 'Sita Field']), JSON.stringify(eD.employees));
ok('open portal: every employee', (get({ action: 'getEmployeeMaster' }).employees || []).length === 4);

// 4. overview numbers
const sD = get({ action: 'getDashboardStats', scoped: '1', token: 'tD' });
ok('District lead overview: 3 meetings, districts SITAPUR, LUCKNOW (own), HARDOI', sD.success && sD.totals.total === 3 &&
   JSON.stringify(sD.districts.map(d => d.name).sort()) === JSON.stringify(['Hardoi', 'Lucknow', 'Sitapur']), JSON.stringify(sD.totals) + JSON.stringify(sD.districts));
const sAll = get({ action: 'getDashboardStats', all: '1' });
ok('open portal overview: all 5', sAll.totals.total === 5, JSON.stringify(sAll.totals));
ok('a scoped overview is never kept in the cache', !Object.keys(cache).some(k => /^stats_anil/.test(k)), Object.keys(cache).filter(k => /^stats_/.test(k)).join(','));

// 5. a PC saves; the lead's overview shows it at once
const sv = ctx.saveMeeting({ email: F, employeeName: 'Sita Field', district: 'SITAPUR', designation: 'Program Coordinator', meetingDate: day(4),
  meetingTime: '10:00 AM', duration: '1 hr', meetingType: 'One-on-One', adhikariName: 'New Official', adhikariPost: 'BEO',
  purpose: 'Enrollment', agenda: 'Block-wise enrolment data for the coming session' });
const sD2 = get({ action: 'getDashboardStats', scoped: '1', token: 'tD' });
ok('PC saves in SITAPUR: the lead\'s overview counts it at once', sv.success && sD2.totals.total === 4, JSON.stringify(sv) + ' ' + JSON.stringify(sD2.totals));
ok('...and the lead\'s meeting list has it', ids(get({ action: 'getReportData', scoped: '1', token: 'tD' })).length === 4);
ok('...and the GONDA PC still does not see it', JSON.stringify(ids(get({ action: 'getReportData', scoped: '1', token: 'tF2' }))) === JSON.stringify(['M-GONDA']));

console.log('\n' + (fails ? fails + ' FAILED' : 'all checks pass'));
process.exit(fails ? 1 : 0);
