// Builds docs/_staff_test.html: the real dashboard talking to the REAL server
// code, which runs inside the page on a pretend sheet (fake-gs.js), so a save
// goes through every check and shows up on reload of the list. Names are made
// up. Nothing reaches the real server, and the real stored session on this
// origin is not read, replaced or removed. docs/_*.html is git-ignored; delete
// it after use.
//   node build-pages.js && node scripts/tests/make-staff-harness.js
//   then open http://localhost:8765/_staff_test.html
//   ...?who=mina   someone the owner gave Staff Manage (no Lists tab)
//   ...?who=om     an ordinary block officer (no menu item)
//   ...?slow=6000  the answer that brings the menu item takes 6 seconds, as on a slow day
//   window.__sheets and window.__props show the pretend sheet.
const fs = require('fs');
const { makeFake } = require('./fake-gs');
const src = fs.readFileSync('docs/dashboard.html', 'utf8');
const server = require('./gs-source').source();

const D = '@educategirls.ngo';
const DB = [['District', 'Block', 'Employee Name', 'Designation', 'Email', 'Role', 'Zone', 'Additional Districts'],
  ['', '', 'Alok Mohan', 'Testing Head', 'alok.mohan' + D, 'State', '', ''],
  ['', '', 'Mina State', 'State Impact Officer', 'mina.state' + D, 'State', '', ''],
  ['', '', 'Zoya Zone', 'Zonal Lead', 'zoya.zone' + D, 'Zone', 'UP ZONE-2', ''],
  ['GONDA', '', 'Lata Lead', 'District Program Officer', 'lata.lead' + D, 'District', 'GONDA', 'BALRAMPUR, KUSHINAGAR'],
  ['KUSHINAGAR', 'KHADDA', 'Tara Two', 'Program Associate', 'tara.two' + D, 'Field', 'GONDA', ''],
  ['GONDA', 'WAZIRGANJ', 'Om One', 'Block Program Officer', 'om.one' + D, 'Field', 'GONDA', ''],
  ['MAHRAJGANJ', 'BRIDGEMANGANJ', 'Tara Two', 'Program Associate', 'tara.two' + D, 'Field', 'GONDA', ''],
  ['MAHRAJGANJ', 'NAUTANWA', 'Nina Near', 'Block Program Officer', 'nina.near' + D, 'Field', 'GONDA', ''],
  ['MAHRAJGANJ', 'MAHRAJGANJ', 'Tara Two', 'Program Associate', 'tara.two' + D, 'Field', 'GONDA', '']];
const col = (head, list) => [[head]].concat(list.map(x => [x]));
// Nina: one meeting held, one planned, one postponed, one not conducted. Removing her takes the last three.
const meet = (n, id, who, status, more) => { const r = new Array(n).fill(''); Object.assign(r, { 0: id, 1: 'MAHRAJGANJ', 2: 'Nina Near', 3: 'Block Program Officer', 4: who + D, 5: '2030-01-20', 9: 'Official', 10: 'BSA', 11: 'Enrollment' }, more || {}); if (status) r[13] = status; return r; };
const SHEETS = { Employee_DB: DB,
  'Stakeholder Type ': col('Stakeholder Type ', ['BSA', 'DIET Principal', 'ABSA', 'CDO', 'Teacher', 'Other']),
  'Meeting Purpose': col('Meeting Purpose', ['Enrollment', 'Learning', 'Review Meeting']),
  'Departments': col('Department', ['Education Department', 'School', 'Other']),
  'Plan Meetings': [new Array(25).fill('h'), meet(25, 'MTG-1', 'nina.near', 'Conducted'), meet(25, 'MTG-2', 'nina.near', 'Planned'), meet(25, 'MTG-3', 'om.one', 'Planned', { 1: 'GONDA', 2: 'Om One' }),
    meet(25, 'MTG-4', 'nina.near', 'Postponed'), meet(25, 'MTG-5', 'nina.near', 'Cancelled')],
  'Conducted Meetings': [new Array(36).fill('h'), meet(36, 'MTG-1', 'nina.near', '2026-11-02')],
  'Cancelled Meetings': [new Array(17).fill('h'), meet(17, 'MTG-5', 'nina.near', '', { 15: 'Officer on leave' })] };

const safe = (s) => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const STUB = `<script>
(function(){
  var who = (/[?&]who=(\\w+)/.exec(location.search) || [])[1] || 'alok';
  var slow = +((/[?&]slow=(\\d+)/.exec(location.search) || [])[1] || 0);
  var WHO = { alok: ['alok.mohan${D}', 'Alok Mohan', 'State'], mina: ['mina.state${D}', 'Mina State', 'State'], om: ['om.one${D}', 'Om One', 'Field'] }[who];
  var FAKE = { name: WHO[1], email: WHO[0], role: WHO[2], designation: 'Test', district: who === 'om' ? 'GONDA' : '', block: who === 'om' ? 'WAZIRGANJ' : '',
               districts: [who === 'om' ? 'GONDA' : ''], token: 'tok-' + WHO[0] };
  var gi = Storage.prototype.getItem, ri = Storage.prototype.removeItem;
  Storage.prototype.getItem = function(k){ return k === 'eg_grm_session' ? JSON.stringify(FAKE) : /^eg_grm_/.test(k) ? null : gi.call(this, k); };
  Storage.prototype.removeItem = function(k){ if (/^eg_grm_/.test(k)) return; return ri.call(this, k); };
  Storage.prototype.setItem = (function(si){ return function(k, v){ if (/^eg_grm_/.test(k)) return; return si.call(this, k, v); }; })(Storage.prototype.setItem);

  var makeFake = ${safe(makeFake.toString())};
  var f = makeFake(${safe(JSON.stringify(SHEETS))}, { now: '2026-12-27 15:00' });
  // The server code, in its own function so its names stay out of the page's.
  var server = new Function('G', 'with (G) {' + ${safe(JSON.stringify(server + '\n;return { apiResponse: apiResponse, EMP_refreshMirror: EMP_refreshMirror };'))} + '}');
  var api = server(f.ctx);
  f.ctx.apiResponse = api.apiResponse;
  api.EMP_refreshMirror();
  if (who === 'mina') f.props.STAFF_ADMINS = WHO[0];
  f.login(WHO[0], WHO[2], { name: WHO[1], district: FAKE.district, districts: FAKE.districts, block: FAKE.block });
  window.__sheets = f.sheets; window.__props = f.props; window.__calls = [];
  window.fetch = function(url, opts) {
    var u = new URL(url, location.href), p = {};
    u.searchParams.forEach(function(v, k) { p[k] = v; });
    var method = (opts && opts.method) || 'GET', text;
    p.token = p.token || FAKE.token;
    window.__calls.push(method + ' ' + p.action);
    try { text = api.apiResponse({ parameter: p, postData: opts && opts.body ? { contents: opts.body } : undefined }, method).text; }
    catch (e) { console.error(e); text = JSON.stringify({ success: false, message: 'TEST PAGE: ' + e.message }); }
    return new Promise(function(res){ setTimeout(function(){ res(new Response(text)); }, p.action === 'getDropdownData' && slow ? slow : 120); });
  };
})();
</script>`;

const out = src.replace('<head>', () => '<head>\n' + STUB);
if (out === src) throw new Error('no <head> found');
fs.writeFileSync('docs/_staff_test.html', out);
console.log('docs/_staff_test.html written');
