// When someone is removed in the Admin page, their meetings that were never
// held go with them: planned, follow-up, postponed and not conducted. What was
// held stays. Every row is copied whole to Deleted Meetings first, nobody
// else's row is touched, and a removal that fails half way can be done again.
// And saves that take long (a conduct with photos, a calendar event) still
// write on the right plan row when rows above it went in the meantime.
// REAL server code, the sheet faked, names made up.
//   node scripts/tests/remove-plans.test.js
const vm = require('vm');
const { makeFake } = require('./fake-gs');
const A = 'alok.mohan@educategirls.ngo', N = 'nina.near@educategirls.ngo', O = 'om.one@educategirls.ngo';
const H = 'hema.held@educategirls.ngo', Q = 'quiet.quill@educategirls.ngo';
const HEAD = ['District', 'Block', 'Employee Name', 'Designation', 'Email', 'Role', 'Zone', 'Additional Districts'];
const row = (n, o) => { const r = new Array(n).fill(''); Object.keys(o).forEach(k => { r[k] = o[k]; }); return r; };
const plan = (id, email, status, more) => row(25, Object.assign({ 0: id, 1: 'BANDA', 2: 'Officer', 3: 'Block Program Officer', 4: email, 5: '2030-01-20', 6: '11:00', 8: 'One-on-One',
  9: 'Official ' + id, 10: 'BEO', 11: 'Enrollment', 12: '=agenda like a formula', 13: status }, more || {}));
const con = (id, email) => row(36, { 0: id, 1: 'BANDA', 2: 'Officer', 4: email, 5: '2026-11-02', 9: 'Official ' + id, 10: 'BEO', 11: 'Enrollment', 13: '2026-11-02', 15: 'Discussed.' });
const can = (id, email, why) => row(17, { 0: id, 1: 'BANDA', 2: 'Officer', 4: email, 5: '2026-11-02', 9: 'Official ' + id, 10: 'BEO', 11: 'Enrollment', 15: why, 16: '2/11/2026' });
const make = (change) => {
  const sheets = {
    Employee_DB: [HEAD,
      ['', '', 'Alok Mohan', 'Testing Head', A, 'State', '', ''],
      ['BANDA', 'BABERU', 'Nina Near', 'Block Program Officer', N, 'Field', 'FATEHPUR', ''],
      ['BANDA', 'KAMASIN', 'Om One', 'Block Program Officer', O, 'Field', 'FATEHPUR', ''],
      ['BANDA', 'BISANDA', 'Nina Near', 'Block Program Officer', N, 'Field', 'FATEHPUR', ''],
      ['BANDA', 'NARAINI', 'Hema Held', 'Impact Associate', H, 'Field', 'FATEHPUR', ''],
      ['BANDA', 'TINDWARI', 'Quiet Quill', 'Impact Associate', Q, 'Field', 'FATEHPUR', '']],
    'Plan Meetings': [new Array(25).fill('h'),
      plan('N-CON', N, 'Conducted'), plan('N-PLAN', ' Nina.Near@educategirls.ngo ', 'Planned', { 22: 'ev-plan' }), plan('N-FOL', N, 'Follow-up'),
      plan('O-PLAN', O, 'Planned', { 22: 'ev-om' }), plan('N-POST', N, 'Postponed', { 22: 'ev-post' }), plan('O-CAN', O, 'Cancelled'),
      plan('H-CON', H, 'Conducted'), plan('N-CAN', N, 'Cancelled', { 22: 'ev-can' }), plan('N-BLANK', N, ''),
      plan('N-HELD', N, 'Planned'),                         // held, only its status was never written
      plan('O-CON', O, 'Conducted'), plan('', N, 'Planned')],  // a row without a meeting id is nobody's
    'Conducted Meetings': [new Array(36).fill('h'), con('N-CON', N), con('O-CON', O), con('N-HELD', N), con('H-CON', H)],
    'Postponed Meetings': [new Array(11).fill('h'), ['N-POST', 'BANDA', 'Nina Near', N, 'Official', 'BEO', 'Enrollment', '2026-11-01', '2030-01-20', 'Officer busy', '1/11/2026']],
    'Cancelled Meetings': [new Array(17).fill('h'), can('N-CAN', N, 'Officer on leave'), can('O-CAN', O, 'Strike'), can('N-CAN', N, 'Officer on leave')] };  // written twice, as a few real ones are
  if (change) change(sheets);
  const f = makeFake(sheets, { now: '2026-12-29 17:00' });
  vm.createContext(f.ctx); require('./gs-source').run(f.ctx);
  f.ctx.EMP_refreshMirror();
  Object.assign(f.state.events, { 'ev-plan': 'Nina', 'ev-post': 'Nina', 'ev-om': 'Om' });
  f.token = f.login(A, 'State');
  f.rm = (email, more) => f.call('POST', 'staffRemove', f.token, Object.assign({ email: email, reason: 'Left the organisation' }, more || {}));
  f.ids = (name) => f.sheets[name].slice(1).map(r => r[0]).join();
  f.staff = (email) => f.sheets.Employee_DB.filter(r => r[4] === email).length;
  return f;
};
let fails = 0, n = 0;
const ok = (label, cond, extra) => { n++; console.log((cond ? 'ok   ' : 'FAIL ') + label + (cond ? '' : '   ' + JSON.stringify(extra))); if (!cond) fails++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const of = (f, name, who) => f.sheets[name].filter(r => String(r[4]).trim().toLowerCase() === who);
const LEFT_IN_PLAN = 'N-CON,O-PLAN,O-CAN,H-CON,N-HELD,O-CON,';

// 1. removed: what was never held goes, what was held stays
let f = make();
const om = JSON.stringify(of(f, 'Plan Meetings', O)), held = JSON.stringify([f.sheets['Conducted Meetings'], f.sheets['Postponed Meetings']]);
const whole = {}; f.sheets['Plan Meetings'].forEach(r => { whole[r[0]] = r.slice(); });
let r = f.rm(N, { reqId: 'r1' });
ok('the person is removed', r.success && r.changed && f.staff(N) === 0 && f.sheets['Removed Staff'].length === 3, r);
ok('planned, follow-up, postponed, not conducted and blank ones are gone; the held ones stay, in their order', f.ids('Plan Meetings') === LEFT_IN_PLAN, f.ids('Plan Meetings'));
ok('...a meeting in Conducted Meetings counts as held even when its plan row says Planned', /N-HELD/.test(f.ids('Plan Meetings')));
ok('the rows of everybody else are untouched', JSON.stringify(of(f, 'Plan Meetings', O)) === om);
ok('Conducted Meetings and the postponed history are untouched', JSON.stringify([f.sheets['Conducted Meetings'], f.sheets['Postponed Meetings']]) === held);
ok('Cancelled Meetings: theirs is gone, both copies of it, and Om\'s stays', f.ids('Cancelled Meetings') === 'O-CAN', f.ids('Cancelled Meetings'));
const bin = f.sheets['Deleted Meetings'] || [[]];
ok('Deleted Meetings has the five, whole', bin.length === 6 && bin.slice(1).every(x => same(x.slice(3), whole[x[3]].map(v => v === '=agenda like a formula' ? "'" + v : v))) &&
   bin.slice(1).map(x => x[3]).sort().join() === 'N-BLANK,N-CAN,N-FOL,N-PLAN,N-POST', bin);
ok('...with who removed them and why', bin.slice(1).every(x => x[1] === A && /^Officer removed from the staff list \(Left the organisation\)/.test(x[2])), bin.map(x => x.slice(0, 4)));
ok('...and why the not conducted one was not held, which only Cancelled Meetings had', /Not conducted: Officer on leave$/.test((bin.find(x => x[3] === 'N-CAN') || [])[2]) && !/Not conducted/.test((bin.find(x => x[3] === 'N-PLAN') || [])[2]));
ok('their calendar events are taken down, Om\'s stays', same(f.state.events, { 'ev-om': 'Om' }), f.state.events);
ok('the answer says what went and what stays', /Their 2 rows are kept in the Removed Staff tab\. 5 meetings that were not held are removed too, with a copy in the Deleted Meetings tab\. The 2 meetings they held stay\./.test(r.message), r.message);
const log = f.sheets['Staff Changes'];
ok('...and so does the history', log[log.length - 1][2] === 'Remove' && log[log.length - 1][7] === 'Left the organisation. 5 meetings not held removed too', log[log.length - 1]);
const rep = f.ctx.getReportData().meetings;
ok('Analytics shows only their held ones, in their block, and all of Om\'s', rep.map(m => m.meetingId + ':' + m.status + ':' + m.block).sort().join() ===
   'H-CON:Conducted:NARAINI,N-CON:Conducted:BISANDA,N-HELD:Conducted:BISANDA,O-CAN:Cancelled:KAMASIN,O-CON:Conducted:KAMASIN,O-PLAN:Planned:KAMASIN', rep.map(m => m.meetingId + ':' + m.status + ':' + m.block));
ok('District Meetings too', [...new Set(f.ctx.getDistrictAllMeetings('BANDA').map(m => m.meetingId).filter(id => /^N-/.test(id)))].sort().join() === 'N-CON,N-HELD', f.ctx.getDistrictAllMeetings('BANDA').map(m => m.meetingId));
const snap = JSON.stringify(f.sheets);
ok('the same request again (a lost answer) changes nothing', same(f.rm(N, { reqId: 'r1' }), r) && f.rm(N, { reqId: 'r2' }).changed === false && JSON.stringify(f.sheets) === snap);

// 2. nothing to clear
r = f.rm(H);
ok('someone with held meetings only: all of them stay, nothing is copied', r.success && f.ids('Plan Meetings') === LEFT_IN_PLAN && f.sheets['Deleted Meetings'].length === 6 && /tab\. The meeting they held stays\.$/.test(r.message), r.message);
r = f.rm(Q);
ok('someone with no meetings: the answer as it always was', r.success && r.message === 'Quiet Quill removed. Their row is kept in the Removed Staff tab.', r.message);
f = make(s => { delete s['Plan Meetings']; delete s['Conducted Meetings']; delete s['Cancelled Meetings']; });
ok('no meeting tabs at all: still removed', f.rm(N).success === true && f.staff(N) === 0);
f = make(s => { s['Plan Meetings'] = s['Plan Meetings'].filter(x => !/^N-(CON|HELD|FOL|POST|CAN|BLANK)$/.test(x[0])); delete s['Conducted Meetings']; });
ok('one meeting: said in the singular', /1 meeting that was not held is removed too/.test(f.rm(N).message) && !/they held/.test(f.sheets['Staff Changes'][1][7]));

// 3. the sheet moved between reading and deleting: nobody else's meeting is lost
const everyId = (x) => (x.ids('Plan Meetings') + ',' + (x.sheets['Deleted Meetings'] || [[]]).slice(1).map(y => y[3]).join()).split(',');
f = make();
let real = f.ctx.archiveDeleted_;
f.ctx.archiveDeleted_ = function () { const out = real.apply(null, arguments); const p = f.sheets['Plan Meetings']; p.splice(1, 0, p.pop()); return out; };
const before = f.ids('Plan Meetings').split(',').sort().join();
r = f.rm(N);
ok('plan rows moved meanwhile: refused, no plan row deleted, the person still there', r.success === false && /changed while removing/.test(r.message) && f.ids('Plan Meetings').split(',').sort().join() === before && f.staff(N) === 2 && !f.sheets['Removed Staff'], r);
f.ctx.archiveDeleted_ = real;
r = f.rm(N);
ok('...done again: finished', r.success && f.staff(N) === 0 && of(f, 'Plan Meetings', N).map(x => x[0]).sort().join() === ',N-CON,N-HELD' && f.ids('Cancelled Meetings') === 'O-CAN' && JSON.stringify(of(f, 'Plan Meetings', O)) === om, f.ids('Plan Meetings'));
f = make();
real = f.ctx.staffPlansOut_;
f.ctx.staffPlansOut_ = function () { const out = real.apply(null, arguments); const p = f.sheets.Employee_DB; p.splice(1, 0, p.pop()); return out; };
r = f.rm(N);
ok('the staff list sorted by hand while the meetings went: nobody else is removed', r.success === false && /staff list changed/.test(r.message) && f.sheets.Employee_DB.length === 7 && !f.sheets['Removed Staff'], r);
f.ctx.staffPlansOut_ = real;
ok('...done again: finished', f.rm(N).success && f.staff(N) === 0 && f.sheets.Employee_DB.length === 5);

// 4. an error half way: said plainly, the person stays in the list, and once more finishes it
f = make();
const open = f.ctx.SpreadsheetApp.openById;
let broken = true;
f.ctx.SpreadsheetApp.openById = () => { const ss = open(); return Object.assign({}, ss, { getSheetByName: (name) => { const sh = ss.getSheetByName(name);
  if (sh && name === 'Plan Meetings' && broken) sh.deleteRows = () => { throw new Error('Service Spreadsheets failed'); }; return sh; } }); };
r = f.rm(N);
ok('the plan sheet fails: not removed yet, and the answer says so', r.success === false && /Nina Near is not removed yet/.test(r.message) && /Service Spreadsheets failed/.test(r.message) && f.staff(N) === 2 && !f.sheets['Removed Staff'], r);
broken = false;
r = f.rm(N);
ok('...once more: all done, every row that went has a copy, the first reason kept', r.success && f.ids('Plan Meetings') === LEFT_IN_PLAN && f.staff(N) === 0 &&
   ['N-PLAN', 'N-FOL', 'N-POST', 'N-CAN', 'N-BLANK'].every(id => everyId(f).indexOf(id) !== -1) && f.sheets['Deleted Meetings'].some(x => x[3] === 'N-CAN' && /Officer on leave/.test(x[2])), r);

// 5. a slow save writes on its own row, wherever that is by then
f = make();
const status = (id) => (f.sheets['Plan Meetings'].find(x => x[0] === id) || [])[13];
const evOf = (id) => (f.sheets['Plan Meetings'].find(x => x[0] === id) || [])[22];
f.sheets['Plan Meetings'].forEach(x => { if (x[0] !== 'O-PLAN') x[22] = x[22] || 'has one'; else x[22] = ''; });
f.state.onEvent = () => { f.sheets['Plan Meetings'].splice(1, 2); };          // two rows above it go while the event is made
f.ctx.syncCalendarEvents('live', 5);
ok('calendar: the event id lands on its own meeting', /^new-/.test(evOf('O-PLAN')) && evOf('N-POST') === 'ev-post' && evOf('O-CAN') === 'has one', f.sheets['Plan Meetings'].map(x => [x[0], x[22]]));
f = make();
f.sheets['Plan Meetings'].forEach(x => { if (x[0] !== 'O-PLAN') x[22] = x[22] || 'has one'; else x[22] = ''; });
f.state.onEvent = () => { const p = f.sheets['Plan Meetings']; p.splice(p.findIndex(x => x[0] === 'O-PLAN'), 1); };
f.ctx.syncCalendarEvents('live', 5);
ok('calendar: the plan itself went meanwhile, so its event goes too and no other row is written', !Object.keys(f.state.events).some(k => /^new-/.test(k)) && !f.sheets['Plan Meetings'].some(x => /^new-/.test(x[22])), f.state.events);

console.log(fails ? fails + ' FAILED' : 'all ' + n + ' checks pass');
process.exit(fails ? 1 : 0);
