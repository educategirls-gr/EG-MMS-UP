// A meeting moved or not held stays in step everywhere: the REAL Code.gs, with
// Sheets, Calendar, cache and lock faked. Before Dec 2026 a postponed or
// cancelled meeting stayed on the officer's calendar as first planned, and the
// district, zone and state lists showed a postponed one at its old date.
// (Deleting has its own test, delete-plans.test.js.)
//   node scripts/tests/postpone-cancel.test.js
const fs = require('fs'), vm = require('vm');
const src = require('./gs-source').source();

const cache = {}, props = {};
const noop = () => {};
const D = 'asha.dol@example.org', F = 'ravi.field@example.org', S = 'state.head@example.org';
props.EMP_MIRROR_N = '1';
props.EMP_MIRROR_0 = JSON.stringify({
  [D]: { district: 'SITAPUR', districts: ['SITAPUR'], name: 'Asha Dol', designation: 'District Operation Lead', role: 'District', email: D },
  [F]: { district: 'SITAPUR', districts: ['SITAPUR'], name: 'Ravi Field', designation: 'Program Coordinator', role: 'Field', email: F },
  [S]: { district: '', districts: [], name: 'State Head', designation: 'SoH', role: 'State', email: S } });

const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const row = (id, email, name, status, eventId, date) => { const r = new Array(25).fill(''); r[0] = id; r[1] = 'SITAPUR'; r[2] = name; r[4] = email;
  r[5] = date || day(3); r[6] = '11:00 AM'; r[7] = '1 hr'; r[8] = 'One-on-One'; r[9] = 'Official ' + id; r[10] = 'Chief Block Education Officer/BEO';
  r[11] = 'Enrollment'; r[13] = status; r[22] = eventId || ''; return r; };
const sheets = {
  'Employee_DB': [['District','Block','Employee Name','Designation','Email','Role']],
  'Plan Meetings': [new Array(25).fill('h'),
    row('MTG-A', D, 'Asha Dol', 'Follow-up', 'ev-A'),
    row('MTG-B', F, 'Ravi Field', 'Planned', 'ev-B'),
    row('MTG-C', D, 'Asha Dol', 'Planned', 'ev-C'),
    row('MTG-E', D, 'Asha Dol', 'Planned', 'ev-E'),
    row('MTG-G', D, 'Asha Dol', 'Planned', ''),
    row('MTG-H', D, 'Asha Dol', 'Planned', 'ev-broken', day(5)),
    row('MTG-K', D, 'Asha Dol', 'Conducted', '')],
  'Conducted Meetings': [['Meeting ID']], 'Postponed Meetings': [['Meeting ID']], 'Cancelled Meetings': [['Meeting ID']],
  'Deleted Meetings': [['Meeting ID']] };
function sheet(rows) {
  const cell = (r, c) => ({ getValue: () => (rows[r - 1] || [])[c - 1] === undefined ? '' : rows[r - 1][c - 1],
    setValue: (v) => { while (rows.length < r) rows.push([]); rows[r - 1][c - 1] = v; }, setNumberFormat: noop });
  return { getDataRange: () => ({ getValues: () => rows.map(r => r.slice()) }), getLastRow: () => rows.length,
           getRange: cell, appendRow: (a) => rows.push(a.slice()), deleteRow: (r) => rows.splice(r - 1, 1) };
}
// The calendar: events by id, with what happened to each.
const events = {}, made = [];
const mkEvent = (id, allDay) => (events[id] = { id, allDay, deleted: false, start: null, end: null,
  getId() { return id; }, isAllDayEvent() { return this.allDay; }, deleteEvent() { this.deleted = true; },
  setTime(s, e) { this.start = s; this.end = e; }, setAllDayDate(d) { this.start = d; } });
['ev-A', 'ev-B', 'ev-C', 'ev-E'].forEach(id => mkEvent(id, false));
let calBroken = false;
const ctx = {
  console, Logger: { log: noop }, MailApp: { sendEmail: noop },
  Session: { getScriptTimeZone: () => 'Asia/Kolkata' },
  Utilities: { formatDate: (d) => String(d), sleep: noop },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: noop }) },
  CacheService: { getScriptCache: () => ({ get: (k) => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; }, remove: (k) => { delete cache[k]; },
    removeAll: (ks) => ks.forEach(k => delete cache[k]), putAll: (o) => Object.assign(cache, o),
    getAll: (ks) => { const o = {}; ks.forEach(k => { if (k in cache) o[k] = cache[k]; }); return o; } }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); },
    getProperties: () => Object.assign({}, props), deleteProperty: (k) => { delete props[k]; } }) },
  SpreadsheetApp: { flush: noop, openById: () => ({ getSheetByName: (n) => sheets[n] ? sheet(sheets[n]) : null }) },
  CalendarApp: { getDefaultCalendar: () => ({
    getEventById: (id) => { if (id === 'ev-broken' || calBroken) throw new Error('Calendar is not answering'); return events[id] || null; },
    createEvent: (title, s, e, o) => { const id = 'ev-new-' + made.length; made.push({ title, s, e, o }); return mkEvent(id, false); },
    createAllDayEvent: (title, s, o) => { const id = 'ev-new-' + made.length; made.push({ title, s, o }); return mkEvent(id, true); } }) },
};
vm.createContext(ctx);
require('./gs-source').run(ctx);

let fails = 0;
const ok = (label, cond, extra) => { console.log((cond ? 'ok   ' : 'FAIL ') + label + (cond ? '' : '   ' + (extra || ''))); if (!cond) fails++; };
const P = sheets['Plan Meetings'];
const ids = () => P.slice(1).map(r => r[0]);

// 1. the lists are read once, so they sit in the cache, as on the live site
const before = ctx.getMyMeetings(D).map(m => m.meetingId);
const distBefore = ctx.getDistrictAllMeetings('SITAPUR').map(m => m.meetingId);
ok('setup: the follow-up is in Manage Meetings and the district list', before.includes('MTG-A') && distBefore.includes('MTG-A'), JSON.stringify([before, distBefore]));

// 2. not held: the event goes
const c1 = ctx.cancelMeeting({ meetingId: 'MTG-C', email: D, reason: 'Official on leave' });
ok('cancelled meeting: off the calendar', c1.success === true && events['ev-C'].deleted === true, JSON.stringify(c1));

// 3. postponed: the event moves to the new day, same time and length
const nd = day(10);
const p1 = ctx.postponeMeeting({ meetingId: 'MTG-E', email: D, newDate: nd, originalDate: day(3), reason: 'Clash', district: 'SITAPUR',
  employeeName: 'Asha Dol', adhikariName: 'Official MTG-E', adhikariPost: 'BEO', purpose: 'Enrollment' });
const ev = events['ev-E'];
const want = new Date(nd + 'T11:00:00');
ok('postponed meeting: event moved to the new day at 11:00 for an hour',
   p1.success === true && ev.start && ev.start.getFullYear() === want.getFullYear() && ev.start.getMonth() === want.getMonth() &&
   ev.start.getDate() === want.getDate() && ev.start.getHours() === 11 && (ev.end - ev.start) === 3600000,
   JSON.stringify({ p1, start: ev.start && ev.start.toString(), end: ev.end && ev.end.toString() }));
ok('postponing the same meeting to the same day again changes nothing', ctx.postponeMeeting({ meetingId: 'MTG-E', email: D, newDate: nd, originalDate: day(3) }).already === true);

// the district, zone and state lists show it once, at its new date
const MN = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const ndLabel = parseInt(nd.slice(8), 10) + ' ' + MN[parseInt(nd.slice(5, 7), 10) - 1] + ' ' + nd.slice(0, 4);
const inDist = ctx.getDistrictAllMeetings('SITAPUR').filter(m => m.meetingId === 'MTG-E');
ok('district list: the postponed meeting once, at its new date, saying it was moved',
   inDist.length === 1 && inDist[0].status === 'Postponed' && inDist[0].date === ndLabel && /Postponed from/.test(inDist[0].reason), JSON.stringify(inDist));
const inState = ctx.getStateAllMeetings().filter(m => m.meetingId === 'MTG-E');
ok('state list: the same, once, at its new date', inState.length === 1 && inState[0].date === ndLabel, JSON.stringify(inState));
const inZone = ctx.getZoneAllMeetings('UP ZONE-3').filter(m => m.meetingId === 'MTG-E');
ok('zone list: the same, once, at its new date', inZone.length === 1 && inZone[0].date === ndLabel, JSON.stringify(inZone));
ok('every kind is listed: planned, follow-up, postponed, cancelled',
   ['Planned', 'Postponed', 'Cancelled'].every(s => ctx.getStateAllMeetings().some(m => m.status === s)), JSON.stringify(ctx.getStateAllMeetings().map(m => m.meetingId + ':' + m.status)));

// 4. postponed before it ever had an event: the hourly sync makes one at the new day
ctx.postponeMeeting({ meetingId: 'MTG-G', email: D, newDate: nd, originalDate: day(3), district: 'SITAPUR' });
const s1 = ctx.syncCalendarEvents('live', 20);
const g = P.filter(r => r[0] === 'MTG-G')[0];
ok('sync: the postponed meeting gets an event at its new day', made.length === 1 && made[0].s.getDate() === want.getDate() && /^ev-new-/.test(g[22]),
   JSON.stringify({ made: made.map(m => m.title + ' ' + m.s), details: s1.details }));

// 5. a calendar error never stops the save
const c2 = ctx.cancelMeeting({ meetingId: 'MTG-H', email: D, reason: 'Clash' });
ok('calendar not answering: the meeting is still marked not held', c2.success === true && P.filter(r => r[0] === 'MTG-H')[0][13] === 'Cancelled', JSON.stringify(c2));

// 6. a postponed plan removed from the plan sheet later is not pending any more
const count = (id) => ctx.getReportData().meetings.filter(m => m.meetingId === id && m.status === 'Postponed').length;
const asked = (id) => ctx.askAllMeetings_().filter(m => m.id === id).length;
ok('portal and chatbot: a postponed meeting is counted once', count('MTG-G') === 1 && asked('MTG-G') === 1);
P.splice(P.findIndex(r => r[0] === 'MTG-G'), 1);
ctx.CACHE_clearAll();
ok('portal and chatbot: gone once its plan row is gone', count('MTG-G') === 0 && asked('MTG-G') === 0 && count('MTG-E') === 1);

console.log('\n' + (fails ? fails + ' FAILED' : 'all checks pass'));
process.exit(fails ? 1 : 0);
