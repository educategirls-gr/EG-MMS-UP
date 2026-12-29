// Someone who has left is taken out of the staff list, but the meetings they
// held stay, and those must keep the block they were in: in Analytics, in the
// District Meetings list and for the people who work in that block now. The
// block is read from the Removed Staff tab. The staff list always wins, so
// someone taken back is read from there. REAL server code, the sheet faked,
// names made up.
//   node scripts/tests/left-officer.test.js
const vm = require('vm');
const { makeFake } = require('./fake-gs');
const A = 'alok.mohan@educategirls.ngo';                                             // the owner
const G = 'gita.gone@educategirls.ngo', B = 'bina.back@educategirls.ngo';            // left; left and taken back
const N = 'nina.now@educategirls.ngo', K = 'kiran.kara@educategirls.ngo', L = 'lata.lead@educategirls.ngo';
const HEAD = ['District', 'Block', 'Employee Name', 'Designation', 'Email', 'Role', 'Zone', 'Additional Districts'];
const LEFT = ['District', 'Block', 'Name', 'Designation', 'Email', 'Role', 'Zone', 'Additional Districts', 'Removed At', 'Removed By', 'Reason'];
const row = (n, o) => { const r = new Array(n).fill(''); Object.keys(o).forEach(k => { r[k] = o[k]; }); return r; };
const con = (id, dist, name, email) => row(36, { 0: id, 1: dist, 2: name, 3: 'Block Program Officer', 4: email, 5: '2026-11-02', 8: 'One-on-One', 9: 'Official ' + id, 10: 'BEO', 11: 'Enrollment', 13: '2026-11-02', 15: 'Discussed.' });
const planned = (id, dist, name, email) => row(25, { 0: id, 1: dist, 2: name, 3: 'Block Program Officer', 4: email, 5: '2027-01-20', 8: 'One-on-One', 9: 'Official ' + id, 10: 'BEO', 11: 'Enrollment', 13: 'Planned' });
const make = (withTab) => {
  const sheets = {
    Employee_DB: [HEAD,
      ['', '', 'Alok Mohan', 'Testing Head', A, 'State', '', ''],
      ['BANDA', '', 'Lata Lead', 'District Program Officer', L, 'District', 'FATEHPUR', ''],
      ['BANDA', 'BABERU', 'Nina Now', 'Program Associate', N, 'Field', 'FATEHPUR', ''],
      ['BANDA', 'KAMASIN', 'Kiran Kara', 'Block Program Officer', K, 'Field', 'FATEHPUR', ''],
      ['BANDA', 'NARAINI', 'Bina Back', 'Impact Associate', B, 'Field', 'FATEHPUR', '']],
    'Plan Meetings': [row(25, { 0: 'Meeting ID' }), planned('P-NINA', 'BANDA', 'Nina Now', N)],
    'Conducted Meetings': [row(36, { 0: 'Meeting ID' }), con('C-GITA', 'BANDA', 'Gita Gone', G), con('C-BINA', 'BANDA', 'Bina Back', B), con('C-KIRAN', 'BANDA', 'Kiran Kara', K)],
    'Postponed Meetings': [['Meeting ID']], 'Cancelled Meetings': [['Meeting ID']] };
  if (withTab) sheets['Removed Staff'] = [LEFT,
    ['BANDA', 'BABERU', 'Gita Gone', 'Impact Associate', ' Gita.Gone@educategirls.ngo', 'Field', 'FATEHPUR', '', '2026-12-29 15:30', A, 'Left the organisation'],
    ['BANDA', 'BISANDA', 'Gita Gone', 'Impact Associate', G, 'Field', 'FATEHPUR', '', '2026-12-29 15:30', A, 'Left the organisation'],
    ['BANDA', 'TINDWARI', 'Bina Back', 'Impact Associate', B, 'Field', 'FATEHPUR', '', '2026-10-01 10:00', A, 'Left']];
  const f = makeFake(sheets, { now: '2026-12-29 16:00' });
  vm.createContext(f.ctx); require('./gs-source').run(f.ctx);
  f.ctx.EMP_refreshMirror();
  return f;
};
let fails = 0, n = 0;
const ok = (label, cond, extra) => { n++; console.log((cond ? 'ok   ' : 'FAIL ') + label + (cond ? '' : '   ' + JSON.stringify(extra))); if (!cond) fails++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const blocks = (f) => { const o = {}; f.ctx.getReportData().meetings.forEach(m => { o[m.meetingId] = m.block; }); return o; };
const inList = (f, id) => (f.ctx.getDistrictAllMeetings('BANDA').filter(m => m.meetingId === id)[0] || {}).officerBlock;
const sees = (f, email) => f.ctx.getBlockAllMeetings({ email: email }).map(m => m.meetingId).sort();

// 1. Analytics
let f = make(true);
ok('Analytics: the meeting of someone who has left keeps its block (the last row, as for everybody)', blocks(f)['C-GITA'] === 'BISANDA', blocks(f));
ok('...someone taken back has the block of the staff list, not the old one', blocks(f)['C-BINA'] === 'NARAINI', blocks(f));
ok('...everybody else as before', blocks(f)['C-KIRAN'] === 'KAMASIN' && blocks(f)['P-NINA'] === 'BABERU', blocks(f));

// 2. District Meetings, Block Meetings and the block view of Analytics
ok('District Meetings: every block they had', inList(f, 'C-GITA') === 'BABERU, BISANDA', inList(f, 'C-GITA'));
ok('...and the staff list for someone taken back', inList(f, 'C-BINA') === 'NARAINI', inList(f, 'C-BINA'));
ok('whoever works in BABERU now still sees the meeting held there', same(sees(f, N), ['C-GITA', 'P-NINA']), sees(f, N));
ok('...and nobody from another block does', same(sees(f, K), ['C-KIRAN']), sees(f, K));
const scoped = JSON.parse(f.ctx.doGet({ parameter: { action: 'getReportData', scoped: '1', token: f.login(N, 'Field') } }).text);
ok('the block view of Analytics shows it too', same((scoped.meetings || []).map(m => m.meetingId).sort(), ['C-GITA', 'P-NINA']), scoped);

// 3. it opens no door: someone who has left stays out
ok('someone who has left is still nobody to the sign-in', !f.ctx.getEmployeeByEmail(G) && !(G in f.ctx.empMirrorRead_()));

// 4. removed in the portal: the block is there at once
f = make(false);
ok('before: Kiran is in the staff list, and no Removed Staff tab is there', blocks(f)['C-KIRAN'] === 'KAMASIN' && !f.sheets['Removed Staff']);
ok('...a meeting of someone unknown has no block, as always', blocks(f)['C-GITA'] === '' && inList(f, 'C-GITA') === '', [blocks(f), inList(f, 'C-GITA')]);
const r = f.ctx.staffRemove({ email: A }, { email: K, reason: 'left' });
ok('Kiran is removed in the Admin page', r.success && r.changed, r);
ok('...and their meeting keeps KAMASIN in Analytics and in the list', blocks(f)['C-KIRAN'] === 'KAMASIN' && inList(f, 'C-KIRAN') === 'KAMASIN', [blocks(f), inList(f, 'C-KIRAN')]);

// 5. the tab cannot be read: everything works as it did, only that block is missing
f = make(true);
const open = f.ctx.SpreadsheetApp.openById;
f.ctx.SpreadsheetApp.openById = () => { const ss = open(); return Object.assign({}, ss, { getSheetByName: (n) => { if (n === 'Removed Staff') throw new Error('Service Spreadsheets timed out'); return ss.getSheetByName(n); } }); };
ok('Removed Staff cannot be read: the report still comes, that block is empty', f.ctx.getReportData().success === true && blocks(f)['C-GITA'] === '' && blocks(f)['C-KIRAN'] === 'KAMASIN', blocks(f));
ok('...and so does the list', inList(f, 'C-KIRAN') === 'KAMASIN' && inList(f, 'C-GITA') === '');
ok('...and nobody is locked out because of it', f.ctx.sheetBreakerTripped_() === false);

console.log(fails ? fails + ' FAILED' : 'all ' + n + ' checks pass');
process.exit(fails ? 1 : 0);
