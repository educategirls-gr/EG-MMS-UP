// The REAL conductMeeting out of Code.gs with Sheets, Drive, Docs and the cache
// faked. One save of a meeting at a time (IN_PROGRESS), the guard is always
// released, even when the save fails, and UP keeps its rule against copying the
// note of an earlier meeting (DUPLICATE_NOTE).
//   node scripts/tests/conduct.test.js
const fs = require('fs'), vm = require('vm');
const src = require('./gs-source').source();

function world(opts) {
  opts = opts || {};
  const cache = {};
  const sheets = {
    'Plan Meetings': [['Meeting ID'], ['MTG-T1', 'SITAPUR'], ['MTG-T2', 'SITAPUR'], ['MTG-T3', 'SITAPUR']],
    'Conducted Meetings': [['Meeting ID']] };
  function sheet(rows) {
    const range = (r, c) => ({ getValue: () => (rows[r - 1] || [])[c - 1] || '', setValue: (v) => { (rows[r - 1] = rows[r - 1] || [])[c - 1] = v; },
      getValues: () => rows.slice(r - 1).map(x => [x[c - 1]]), setNumberFormat: () => {} });
    return { getDataRange: () => ({ getValues: () => rows }), getLastRow: () => rows.length,
             getRange: range, appendRow: (a) => rows.push(a) };
  }
  function folder(name) {
    const f = { kids: {}, getFoldersByName: (n) => ({ hasNext: () => !!f.kids[n], next: () => f.kids[n] }),
      createFolder: (n) => (f.kids[n] = folder(n)), setSharing: () => {}, getUrl: () => 'https://drive/' + name,
      createFile: () => ({ setSharing: () => {} }), getName: () => name };
    return f;
  }
  const chain = new Proxy(function () {}, { get: (t, k) => k === 'getId' ? () => 'doc-1' : k === 'getUrl' ? () => 'https://docs/doc-1' : chain, apply: () => chain });
  const noop = () => {};
  const ctx = {
    console, Logger: { log: noop }, MailApp: { sendEmail: noop },
    Session: { getScriptTimeZone: () => 'Asia/Kolkata' },
    Utilities: { base64Decode: (s) => s, newBlob: (b, type, name) => ({ name }), sleep: noop },
    CacheService: { getScriptCache: () => ({ get: (k) => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; },
      remove: (k) => { delete cache[k]; }, removeAll: (ks) => ks.forEach(k => delete cache[k]) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, setProperty: noop }) },
    SpreadsheetApp: { openById: () => { if (opts.sheetDown) throw new Error('Service Spreadsheets timed out'); return { getSheetByName: (n) => sheets[n] ? sheet(sheets[n]) : null }; } },
    DocumentApp: chain,
    DriveApp: { Access: {}, Permission: {}, getFoldersByName: () => ({ hasNext: () => true, next: () => folder('UP') }), getRootFolder: () => { if (opts.during) opts.during(sheets); return folder('root'); }, getFileById: () => ({ setSharing: noop, moveTo: noop }) },
  };
  vm.createContext(ctx);
  require('./gs-source').run(ctx);
  return { ctx, cache, sheets };
}

let fails = 0;
const ok = (label, cond, extra) => { console.log((cond ? 'ok   ' : 'FAIL ') + label + (cond ? '' : '   ' + (extra || ''))); if (!cond) fails++; };
const P = (id, note) => ({ meetingId: id, district: 'SITAPUR', email: 'ravi.field@example.org', employeeName: 'Ravi Field',
                           keyPoints: note, conductDate: '2026-10-02', outcome: 'Courtesy', photos: [], skipMom: false });
const conducted = (w) => w.sheets['Conducted Meetings'].length - 1;
const NOTE = 'Discussed: TEST the same long note written for two different meetings by one officer';

let w = world();
let r1 = w.ctx.conductMeeting(P('MTG-T1', NOTE));
ok('a meeting is saved', r1.success === true && conducted(w) === 1, JSON.stringify(r1));
let r2 = w.ctx.conductMeeting(P('MTG-T2', NOTE));
ok('the same note on another meeting is still refused in UP (DUPLICATE_NOTE)', r2.message === 'DUPLICATE_NOTE' && conducted(w) === 1, JSON.stringify(r2));
ok('...and its guard is released, so a corrected note can be saved at once', !('conducting_MTG-T2' in w.cache) &&
   w.ctx.conductMeeting(P('MTG-T2', NOTE + ', written again for this one')).success === true);
ok('plan rows are marked Conducted', w.sheets['Plan Meetings'].slice(1, 3).every(r => r[13] === 'Conducted'));
ok('the guard is released after each save', Object.keys(w.cache).filter(k => /^conducting_/.test(k)).length === 0, Object.keys(w.cache).join());

w = world();
w.cache['conducting_MTG-T1'] = '1';                      // a save of this meeting is still running
let r = w.ctx.conductMeeting(P('MTG-T1', NOTE));
ok('a second save while the first runs gets IN_PROGRESS and writes nothing', r.success === false && r.message === 'IN_PROGRESS' && conducted(w) === 0, JSON.stringify(r));
ok('...and leaves the first save\'s guard in place', w.cache['conducting_MTG-T1'] === '1');
ok('another meeting is not held up by it', w.ctx.conductMeeting(P('MTG-T2', NOTE)).success === true);

w = world();
w.ctx.conductMeeting(P('MTG-T1', NOTE));
r = w.ctx.conductMeeting(P('MTG-T1', NOTE));
ok('the same meeting, same note, saved again: told it is already saved (ALREADY_CONDUCTED), not that the note was copied', r.message === 'ALREADY_CONDUCTED' && conducted(w) === 1, JSON.stringify(r));

w = world({ sheetDown: true });
r = w.ctx.conductMeeting(P('MTG-T1', NOTE));
ok('a failing save reports the failure', r.success === false && /timed out/.test(r.message || ''), JSON.stringify(r));
ok('...and still releases the guard', !('conducting_MTG-T1' in w.cache));

// The photos take up to a minute. A plan above this one deleted in that time
// moves its row up: the status must still land on this meeting, on no other.
let gone = 0;
w = world({ during: (sheets) => { if (!gone++) sheets['Plan Meetings'].splice(1, 1); } });      // MTG-T1 goes
r = w.ctx.conductMeeting(Object.assign(P('MTG-T2', NOTE), { photos: [{ data: 'x', type: 'image/jpeg' }] }));
const st = (id) => (w.sheets['Plan Meetings'].find(x => x[0] === id) || [])[13];
ok('a plan above it is deleted while the photos upload: Conducted lands on this meeting', r.success === true && gone > 0 && st('MTG-T2') === 'Conducted', JSON.stringify(w.sheets['Plan Meetings']));
ok('...and not on the next one', !st('MTG-T3'), st('MTG-T3'));
gone = 0;
w = world({ during: (sheets) => { if (!gone++) sheets['Plan Meetings'].splice(2, 1); } });      // MTG-T2 itself goes
r = w.ctx.conductMeeting(Object.assign(P('MTG-T2', NOTE), { photos: [{ data: 'x', type: 'image/jpeg' }] }));
ok('its own plan row is gone by then: the meeting is saved, no other plan is marked', r.success === true && conducted(w) === 1 && !st('MTG-T1') && !st('MTG-T3'), JSON.stringify(w.sheets['Plan Meetings']));

// The page: a lost reply is looked up before anyone is told it failed.
const page = fs.readFileSync('docs/dashboard.html', 'utf8');
ok('page: a lost reply is checked before saying "Could not save"', /setTimeout\(function\(\) \{ checkConductLanded\(m, btn, 2\); \}, 8000\)/.test(page) && /res\.message === 'IN_PROGRESS'/.test(page));
console.log('\n' + (fails ? fails + ' FAILED' : 'all checks pass'));
process.exit(fails ? 1 : 0);
