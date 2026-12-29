// ── Staff Manage page (27 Dec 2026, from Rajasthan) ───────────────────────
// A page inside the app where a trusted person adds staff, transfers them
// (district, block), changes their post or role, and removes them, without
// opening the sheet. Only the owner and the emails in Script Property
// STAFF_ADMINS see the page, and every action is checked here again, so
// knowing the link is not enough.
// Every change goes in the Staff Changes tab (who, when, before, after), and a
// removed person's rows are copied to the Removed Staff tab before they go, so
// nothing is lost. Their meetings that were never held go too, with a copy in
// Deleted Meetings; those they held stay (staffPlansOut_). Nobody can change or
// remove their own row. After each
// change the sign-in copy is refreshed and every cache cleared: someone added
// can sign in at once, someone removed is shown "access revoked" on their next
// page load. A transfer reaches a person already signed in at their next
// sign-in, because a session keeps the district it started with.
//
// What differs from Rajasthan:
//   - UP writes one row for every block a person covers, sometimes in two
//     districts. The page shows one person with all their blocks, and a save
//     adds, reuses or deletes that person's own rows only. The LAST row is the
//     one sign-in reads (see empKeep_), and its district is the one their
//     meetings are saved under: the page calls it the main district. New
//     blocks go in before it, so adding a block never changes it by accident;
//     when the blocks are in two districts the page lets it be chosen.
//   - There is a Zone role, and the Zone column. For a zone lead it is the
//     zone; for everyone else it is the unit their district works under, and a
//     new row takes the one its district already has in the sheet.
//   - There is no official list of blocks. A block that nobody has yet can be
//     typed, and is accepted only when the page marks it as new, so a slip is
//     never taken for a block.
//   - District names are spelled as the staff list already spells them
//     (MAHRAJGANJ), because District Meetings matches the name exactly.
//
// Owners: Alok, and gr@ through ADMIN_EMAILS. Only an owner may change or
// remove the row of anyone else who manages staff, and only an owner gives or
// takes the access, from the page (staffSetAccess). At the start nobody but
// the owners has it. The owners are listed in code only, so nobody can make
// themselves one from the app.
var STAFF_OWNERS         = ['alok.mohan@educategirls.ngo'];
var STAFF_ADMINS_DEFAULT = [];
var STAFF_ROLES          = ['Field', 'District', 'Zone', 'State'];
var STAFF_LOG_SHEET      = 'Staff Changes';
var STAFF_REMOVED_SHEET  = 'Removed Staff';
var STAFF_HEAD           = ['District', 'Block', 'Name', 'Designation', 'Email', 'Role', 'Zone', 'Additional Districts'];

function staffAdmins_() {
  var raw = null;
  try { raw = PropertiesService.getScriptProperties().getProperty('STAFF_ADMINS'); } catch (e) {}
  // Once written (to nobody it is '-'), the property is the list; never back to the default.
  var list = raw == null ? STAFF_ADMINS_DEFAULT : raw.split(/[,;\s]+/);
  return list.map(function(x) { return x.toString().trim().toLowerCase(); })
             .filter(function(x, i, a) { return x.indexOf('@') > 0 && a.indexOf(x) === i; });
}
function staffAdminsWrite_(list) {
  PropertiesService.getScriptProperties().setProperty('STAFF_ADMINS', list.length ? list.join(',') : '-');
}
function isStaffOwner_(email) {
  email = (email || '').toString().trim().toLowerCase();
  if (!email) return false;
  return isAdmin_(email) || STAFF_OWNERS.indexOf(email) !== -1;
}
function isStaffAdmin_(email) {
  email = (email || '').toString().trim().toLowerCase();
  if (!email) return false;
  return isStaffOwner_(email) || staffAdmins_().indexOf(email) !== -1;
}
// Why `me` may not change or remove `target`; empty when it may.
function staffGuard_(me, target) {
  if (target === me) return 'You cannot change your own row.';
  if (isStaffOwner_(me)) return '';
  if (isStaffOwner_(target)) return 'This row is protected: only the owner can change it.';
  if (staffAdmins_().indexOf(target) !== -1) return 'This person also manages staff: only the owner can change their row.';
  return '';
}

function staffUp_(s) { return (s == null ? '' : s).toString().trim().toUpperCase().replace(/\s+/g, ' '); }
function staffSplit_(v) {
  var src = Array.isArray(v) ? v : (v || '').toString().split(/[,;]/), out = [];
  src.forEach(function(x) { var s = staffUp_(x); if (s && out.indexOf(s) === -1) out.push(s); });
  return out;
}
function staffRow_(v) {
  return { district: (v[0] || '').toString().trim(), block: (v[1] || '').toString().trim(), name: (v[2] || '').toString().trim(),
           designation: (v[3] || '').toString().trim(), email: (v[4] || '').toString().trim(), role: normalizeRole_(v[5]),
           zone: (v[6] || '').toString().trim(), addl: (v[7] || '').toString().trim() };
}

// The sheet as people: { email -> { rows: [sheet row numbers], recs: [rows] } }.
function staffPeople_(v) {
  var by = {}, order = [];
  for (var i = 1; i < v.length; i++) {
    var em = (v[i][4] || '').toString().trim().toLowerCase();
    if (!em) continue;
    if (!by[em]) { by[em] = { rows: [], recs: [] }; order.push(em); }
    by[em].rows.push(i + 1);
    by[em].recs.push(staffRow_(v[i]));
  }
  return { by: by, order: order };
}
// One person as the page and the log see them. The last row speaks for the
// person, exactly as it does at sign-in; places lists every row's block.
function staffPerson_(p) {
  var l = p.recs[p.recs.length - 1], places = [], seen = {};
  if (l.role === 'Field') p.recs.forEach(function(r) {
    var d = staffUp_(r.district);
    (staffSplit_(r.block).length ? staffSplit_(r.block) : ['']).forEach(function(b) {
      if (!seen[d + '|' + b]) { seen[d + '|' + b] = 1; places.push({ d: d, b: b }); }
    });
  });
  return { name: l.name, designation: l.designation, email: l.email, role: l.role, district: staffUp_(l.district),
           zone: l.role === 'Zone' ? (findZoneKey_(l.zone) || l.zone) : '', addl: l.role === 'District' ? l.addl : '',
           places: places, rows: p.rows.length };
}
function staffText_(p) {
  if (!p) return '';
  var where;
  if (p.role === 'Field') {
    var ds = [], by = {};
    p.places.forEach(function(x) { if (!by[x.d]) { by[x.d] = []; ds.push(x.d); } by[x.d].push(x.b || '-'); });
    where = ds.map(function(d) { return (d || '-') + (ds.length > 1 && d === p.district ? ' (main)' : '') + ': ' + by[d].join(', '); }).join('; ') || '-';
  } else where = p.role === 'Zone' ? (p.zone || '-') : (p.district || 'State level') + (p.addl ? ' + ' + staffSplit_(p.addl).join(', ') : '');
  return [where, p.designation || '-', p.role || '-'].join(' | ');
}

// Every district the app knows, in the spelling the staff list uses, and the
// blocks staff have in each. Blocks of removed people count too: when the only
// person of a block leaves, the next one is usually added to that same block.
// { list: {DISTRICT: [blocks]}, spell: {norm -> DISTRICT}, unit: {DISTRICT -> Zone column} }
function staffPlaces_(v, ss) {
  var count = {}, blocks = {}, units = {};
  for (var i = 1; i < v.length; i++) {
    var r = staffRow_(v[i]), d = staffUp_(r.district), k = normDist_(d);
    if (!k) continue;
    count[k] = count[k] || {}; count[k][d] = (count[k][d] || 0) + 1;
    blocks[k] = blocks[k] || {};
    staffSplit_(r.block).forEach(function(b) { blocks[k][b] = 1; });
    if (r.zone && r.role !== 'Zone') { units[k] = units[k] || {}; units[k][r.zone] = (units[k][r.zone] || 0) + 1; }
  }
  var bin = ss.getSheetByName(STAFF_REMOVED_SHEET), gone = bin && bin.getLastRow() > 1 ? bin.getRange(2, 1, bin.getLastRow() - 1, 2).getValues() : [];
  gone.forEach(function(g) {
    var k = normDist_(staffUp_(g[0]));
    if (k) { blocks[k] = blocks[k] || {}; staffSplit_(g[1]).forEach(function(b) { blocks[k][b] = 1; }); }
  });
  var most = function(o) { return Object.keys(o || {}).sort(function(a, b) { return o[b] - o[a]; })[0] || ''; };
  var out = { list: {}, spell: {}, unit: {} };
  allDistrictNames_().concat(Object.keys(count).map(function(k) { return most(count[k]); })).forEach(function(name) {
    var k = normDist_(name);
    if (out.spell[k]) return;
    var d = most(count[k]) || staffUp_(name);
    out.spell[k] = d;
    out.list[d] = Object.keys(blocks[k] || {}).sort();
    out.unit[d] = most(units[k]);
  });
  return out;
}

// Checks a record from the page and puts it in the sheet's form.
//   rec: { name, designation, email, role, places: [{d, b, isNew}] and main,
//          the main district (Field), district, addl: [] (District), zone (Zone) }
// old: the person as they are now. A block or district they already have is
// kept even when it would not pass, so changing someone's post never forces a
// change of block.
function staffClean_(r, known, old) {
  r = r || {};
  var out = {
    name:        (r.name || '').toString().trim().replace(/\s+/g, ' '),
    designation: (r.designation || '').toString().trim().replace(/\s+/g, ' '),
    email:       (r.email || '').toString().trim().toLowerCase(),
    role:        normalizeRole_((r.role || '').toString().trim() || 'none'),
    district: '', main: '', addl: '', zone: '', places: []
  };
  if (!out.name) return { error: 'Name is required.' };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(out.email) || out.email.split('@')[1] !== ALLOWED_DOMAIN.toLowerCase())
    return { error: 'Email must be an @' + ALLOWED_DOMAIN + ' address.' };
  if (!out.designation) return { error: 'Designation is required.' };
  // A cell that starts like a formula would be run by the sheet.
  if (/^[=+\-@]/.test(out.name) || /^[=+\-@]/.test(out.designation) || /^[=+\-@]/.test(out.email))
    return { error: 'Name, designation and email cannot start with = + - or @.' };
  if (STAFF_ROLES.indexOf(out.role) === -1) return { error: 'Role must be Field, District, Zone or State.' };
  var spell = function(d) { return known.spell[normDist_(d)] || ''; };

  if (out.role === 'Field') {
    var had = {}, seen = {}, bad = '';
    ((old && old.places) || []).forEach(function(p) { had[p.d + '|' + p.b] = 1; });
    (Array.isArray(r.places) ? r.places : []).forEach(function(p) {
      if (bad || !p) return;
      var d = staffUp_(p.d), b = staffUp_(p.b);
      if (!had[d + '|' + b]) {
        var off = spell(d);
        if (!off) { bad = 'District ' + (d || '(blank)') + ' is not on the list.'; return; }
        d = off;
        if (!b) { bad = 'A block name is missing for ' + d + '.'; return; }
        // Typed with other spacing: it is the block that is already there.
        var tight = b.replace(/[^A-Z0-9]/g, '');
        var same = known.list[d].filter(function(x) { return x.replace(/[^A-Z0-9]/g, '') === tight; })[0];
        if (same) b = same;
        else if (p.isNew !== true) { bad = 'Block ' + b + ' is not in the list for ' + d + '. Add it as a new block if it is right.'; return; }
        else if (!/^[A-Z][A-Z0-9 .()\-]{1,39}$/.test(b)) { bad = 'Block ' + b + ' does not look like a block name.'; return; }
      }
      if (!seen[d + '|' + b]) { seen[d + '|' + b] = 1; out.places.push({ d: d, b: b }); }
    });
    if (bad) return { error: bad };
    if (!out.places.length) return { error: 'Pick at least one block.' };
    [staffUp_(r.main), spell(r.main)].forEach(function(m) {
      if (m && !out.main && out.places.some(function(p) { return p.d === m; })) out.main = m;
    });
  } else if (out.role === 'District') {
    var keep = old && old.role === 'District' ? staffSplit_(old.addl).concat(old.district) : [];
    var one = function(d) { d = staffUp_(d); return keep.indexOf(d) !== -1 ? d : spell(d); };
    if (!staffUp_(r.district)) return { error: 'District is required.' };
    out.district = one(r.district);
    if (!out.district) return { error: 'District ' + staffUp_(r.district) + ' is not on the list.' };
    var addl = [], badA = '';
    staffSplit_(r.addl).forEach(function(x) {
      var d = one(x);
      if (!d) badA = badA || x;
      else if (d !== out.district && addl.indexOf(d) === -1) addl.push(d);
    });
    if (badA) return { error: 'Additional district ' + badA + ' is not on the list.' };
    out.addl = addl.join(', ');
  } else if (out.role === 'Zone') {
    out.zone = findZoneKey_(r.zone);
    if (!out.zone) return { error: 'Pick a zone.' };
  }
  return { rec: out };
}

// The rows a person should have in the sheet, in order, as cell values.
function staffRowsFor_(n, email, oldRecs, known) {
  var row = function(d, b, zone) { return [d, b, n.name, n.designation, email, n.role, zone, n.addl]; };
  if (n.role === 'Zone')  return [row('', '', n.zone)];
  if (n.role === 'State') return [row('', '', '')];
  var unitOf = function(d) {   // the row keeps the unit it had; a new district takes its colleagues'
    var o = (oldRecs || []).filter(function(r) { return staffUp_(r.district) === d && r.role !== 'Zone' && r.zone; })[0];
    return o ? o.zone : (known.unit[d] || '');
  };
  if (n.role === 'District') return [row(n.district, '', unitOf(n.district))];
  // Field. Places the person keeps stay in their old order, and new ones go in
  // before the last kept one, so the row sign-in reads is still the same.
  var want = {}, old = {}, kept = [], fresh = [];
  n.places.forEach(function(p) { want[p.d + '|' + p.b] = p; });
  (oldRecs || []).forEach(function(r) {
    var d = staffUp_(r.district);
    (staffSplit_(r.block).length ? staffSplit_(r.block) : ['']).forEach(function(b) {
      var k = d + '|' + b;
      if (want[k] && !old[k]) kept.push(want[k]);
      old[k] = 1;
    });
  });
  n.places.forEach(function(p) { if (!old[p.d + '|' + p.b]) fresh.push(p); });
  var all = kept.length ? kept.slice(0, -1).concat(fresh, kept.slice(-1)) : fresh;
  if (n.main) {   // the main district was chosen: its last block goes to the end
    var at = all.map(function(p) { return p.d; }).lastIndexOf(n.main);
    if (at !== -1) all.push(all.splice(at, 1)[0]);
  }
  return all.map(function(p) { return row(p.d, p.b, unitOf(p.d)); });
}

// Puts a person's rows in the sheet over the ones they have: the same row
// numbers are reused, extra rows are inserted right below, spare ones deleted
// from the bottom up. Refuses when a row is not this person's any more
// (someone sorted or deleted rows in the sheet in the meantime).
function staffPutRows_(sh, rows, values, email) {
  if (!staffRowsAre_(sh, rows, email)) return false;
  var last = rows[rows.length - 1], n = Math.min(rows.length, values.length), i;
  for (i = 0; i < n; i++) staffWrite_(sh, rows[i], [values[i]]);
  if (values.length > rows.length) {
    var more = values.slice(rows.length);
    sh.insertRowsAfter(last, more.length);
    staffWrite_(sh, last + 1, more);
  }
  for (i = rows.length - 1; i >= values.length; i--) sh.deleteRow(rows[i]);
  return true;
}
// Some district rows have their District and Block cells merged into one, and a
// block written there would be lost: the cells are separated first.
function staffWrite_(sh, row, values) {
  var rg = sh.getRange(row, 1, values.length, 8);
  if (values.some(function(v) { return v[1]; })) rg.breakApart();
  rg.setValues(values);
}
function staffRowsAre_(sh, rows, email) {
  SpreadsheetApp.flush();   // so that this reads the sheet as it is now
  return rows.every(function(r) { return (sh.getRange(r, 5).getValue() || '').toString().trim().toLowerCase() === email; });
}

function staffSheet_(ss, name, head) {
  var sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.appendRow(head); }
  return sh;
}
function staffNow_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Kolkata', 'yyyy-MM-dd HH:mm');
}
// Typed text that starts like a formula ("- left the job") stays text.
function staffSafe_(s) { s = (s == null ? '' : s).toString(); return /^[=+\-@]/.test(s) ? "'" + s : s; }
function staffLog_(ss, by, action, rec, before, after, note) {
  staffSheet_(ss, STAFF_LOG_SHEET, ['When', 'By', 'Action', 'Email', 'Name', 'Before', 'After', 'Note'])
    .appendRow([staffNow_(), by, action, rec.email, rec.name, before, after, note].map(staffSafe_));
}
// Sheets stopped answering a moment ago (see the breaker in 02_Cache.gs):
// say so at once instead of hanging. Null when all is well.
function staffDown_() {
  return sheetBreakerTripped_() ? { success: false, message: 'The sheet is not answering right now. Please try again in a few minutes.' } : null;
}
// The last n rows of a tab, newest first; `keep` (optional) picks which rows count.
function staffTail_(ss, name, n, keep) {
  var sh = ss.getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return [];
  var v = sh.getDataRange().getValues(), out = [];
  for (var i = v.length - 1; i >= 1 && out.length < n; i--) {
    var row = v[i].map(function(c) { return c instanceof Date ? Utilities.formatDate(c, 'Asia/Kolkata', 'yyyy-MM-dd HH:mm') : (c == null ? '' : c.toString()); });
    if (!keep || keep(row)) out.push(row);
  }
  return out;
}
function isListLog_(row) { return /^List:/.test(row[2] || ''); }
function staffAfterChange_(emails) {
  try { EMP_refreshMirror(); } catch (e) {}
  try { CACHE_clearAll(); }    catch (e) {}
  // Someone removed is no longer in the copy CACHE_clearAll walks, so their
  // cached record is dropped by name.
  try { cDel.apply(null, (emails || []).map(function(e) { return 'emp_' + e.toLowerCase(); })); } catch (e) {}
}

function staffList(session) {
  var me = (session && session.email || '').toString().trim().toLowerCase();
  if (!isStaffAdmin_(me)) return { success: false, message: 'FORBIDDEN' };
  var down = staffDown_();
  if (down) return down;
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID), sh = ss.getSheetByName(EMPLOYEE_SHEET);
  if (!sh) return { success: false, message: EMPLOYEE_SHEET + ' not found' };
  var v = sh.getDataRange().getValues(), all = staffPeople_(v);
  return { success: true, me: me, staff: all.order.map(function(em) { return staffPerson_(all.by[em]); }),
           districts: staffPlaces_(v, ss).list, zones: Object.keys(ZONE_DISTRICTS), roles: STAFF_ROLES,
           owner: isStaffOwner_(me),
           owners: STAFF_OWNERS.concat(ADMIN_EMAILS).map(function(x) { return x.toLowerCase(); })
                               .filter(function(x, i, a) { return a.indexOf(x) === i; }),
           admins: staffAdmins_(), listAdmins: listsAdmins_(),
           log: staffTail_(ss, STAFF_LOG_SHEET, 30, function(r) { return !isListLog_(r); }),
           removed: staffTail_(ss, STAFF_REMOVED_SHEET, 30) };
}

// Add (mode 'add') or change (mode 'edit', found by origEmail) one person.
// The page sends a reqId and asks again with the same one when a reply is
// lost, so a repeat gets the first answer instead of a second change.
function staffSave(session, body) {
  var me = (session && session.email || '').toString().trim().toLowerCase();
  if (!isStaffAdmin_(me)) return { success: false, message: 'FORBIDDEN' };
  body = body || {};
  var reqId = (body.reqId || '').toString().slice(0, 80), prev = reqId ? cGet('staffreq_' + reqId) : null;
  if (prev) return prev;
  var down = staffDown_();
  if (down) return down;
  var res = withScriptLock_(function() { return staffSaveLocked_(me, body); });
  if (res && res.success && res.changed) staffAfterChange_([res.email]);
  if (reqId && res) cPut('staffreq_' + reqId, res, 1800);
  return res;
}
function staffSaveLocked_(me, body) {
  var mode = body.mode === 'edit' ? 'edit' : 'add';
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID), sh = ss.getSheetByName(EMPLOYEE_SHEET);
  if (!sh) return { success: false, message: EMPLOYEE_SHEET + ' not found' };
  var v = sh.getDataRange().getValues(), by = staffPeople_(v).by, known = staffPlaces_(v, ss);
  if (mode === 'add') {
    var c = staffClean_(body.rec, known, null);
    if (c.error) return { success: false, message: c.error };
    var r = c.rec, add = staffRowsFor_(r, r.email, null, known);
    r.district = add[add.length - 1][0];
    if (by[r.email]) {
      var cur = staffPerson_(by[r.email]);
      if (staffText_(cur) === staffText_(r) && cur.name === r.name) return { success: true, email: r.email, changed: false, message: 'Already in the staff list.' };
      return { success: false, message: r.email + ' is already in the staff list (' + cur.name + ', ' + (cur.district || cur.zone || 'State') + '). Use Edit to change it.' };
    }
    add.forEach(function(row) { sh.appendRow(row); });
    staffLog_(ss, me, 'Add', r, '', staffText_(r), '');
    return { success: true, email: r.email, changed: true, message: r.name + ' added. They can sign in now with "Get a code".' };
  }
  var orig = (body.origEmail || '').toString().trim().toLowerCase();
  if (!orig) return { success: false, message: 'Which person? The email did not arrive.' };
  var guard = staffGuard_(me, orig);
  if (guard) return { success: false, message: guard };
  if (!by[orig]) return { success: false, message: orig + ' is not in the staff list any more (removed or changed by someone else). Refresh the list.' };
  var p = by[orig], old = staffPerson_(p);
  var rec = {}; for (var k in (body.rec || {})) rec[k] = body.rec[k];
  rec.email = orig;   // the email is who the person is; it is not changed here
  var c2 = staffClean_(rec, known, old);
  if (c2.error) return { success: false, message: c2.error };
  var n = c2.rec, rows = staffRowsFor_(n, old.email, p.recs, known), what = [];
  n.district = rows[rows.length - 1][0];
  var where = function(x) { return x.places.map(function(q) { return q.d + '|' + q.b; }).sort().join(); };
  var dists = function(x) {
    var ds = x.role === 'Field' ? x.places.map(function(q) { return q.d; }) : [x.district];
    return ds.filter(function(d, i, a) { return d && a.indexOf(d) === i; }).sort().join();
  };
  if (n.name !== old.name) what.push('name');
  if (dists(n) !== dists(old)) what.push('district');
  else if (n.district !== old.district) what.push('main district');
  if (where(n) !== where(old)) what.push('block');
  if (n.designation !== old.designation) what.push('designation');
  if (n.role !== old.role) what.push('role');
  if (n.zone !== old.zone) what.push('zone');
  if (staffSplit_(n.addl).sort().join() !== staffSplit_(old.addl).sort().join()) what.push('additional districts');
  if (!what.length) return { success: true, email: orig, changed: false, message: 'Nothing changed.' };
  if (!staffPutRows_(sh, p.rows, rows, orig))
    return { success: false, message: 'The staff list changed while saving. Refresh and try again.' };
  var action = what.some(function(w) { return ['district', 'main district', 'block', 'zone'].indexOf(w) !== -1; }) ? 'Transfer' : 'Edit';
  staffLog_(ss, me, action, { email: old.email, name: n.name }, staffText_(old), staffText_(n), 'Changed: ' + what.join(', '));
  return { success: true, email: orig, changed: true, message: n.name + ' updated (' + what.join(', ') + '). It applies from their next sign-in.' };
}

// Someone removed takes the meetings they never held with them (Alok, 29 Dec
// 2026): planned, follow-up, postponed and not conducted. A meeting that was held
// stays, so the reports keep it. Every plan row is copied whole to Deleted
// Meetings first. A not conducted meeting also has a row in Cancelled Meetings,
// which the lists read by itself, so that one goes too and its reason is kept in
// the copy. Postponed Meetings is only a history: a row whose plan is gone is
// shown nowhere. The plan rows go last, so when something fails half way the same
// removal done again finds what is left.
function staffPlansOut_(ss, email, by, reason) {
  var out = { gone: 0, held: 0, events: [], moved: false }, sh = ss.getSheetByName(MEETINGS_SHEET);
  if (!sh) return out;
  var d = sh.getDataRange().getValues(), con = ss.getSheetByName(CONDUCTED_SHEET), held = {}, rows = [], going = {}, i, id;
  if (con) con.getRange(1, 1, Math.max(1, con.getLastRow()), 1).getValues().forEach(function(r) { held[staffId_(r)] = 1; });
  for (i = 1; i < d.length; i++) {
    id = staffId_(d[i]);
    if (!id || (d[i][4] || '').toString().trim().toLowerCase() !== email) continue;
    if ((d[i][13] || '').toString().trim() === 'Conducted' || held[id]) { out.held++; continue; }
    rows.push(i + 1);
    going[id] = 1;
  }
  if (!rows.length) return out;
  var xs = ss.getSheetByName(CANCELLED_SHEET), x = xs ? xs.getDataRange().getValues() : [], xRows = [], why = {};
  for (i = 1; i < x.length; i++) {
    id = staffId_(x[i]);
    if (!going[id]) continue;
    xRows.push(i + 1);
    why[id] = (x[i][15] || '').toString().trim();
  }
  var note = 'Officer removed from the staff list' + (reason ? ' (' + reason + ')' : '');
  var mine = rows.map(function(r) { return d[r - 1]; });
  archiveDeleted_(d[0], mine, by, mine.map(function(r) { return note + (why[staffId_(r)] ? '. Not conducted: ' + why[staffId_(r)] : ''); }));
  if (!staffDropRows_(xs, xRows, x) || !staffDropRows_(sh, rows, d)) { out.moved = true; return out; }
  out.gone = rows.length;
  mine.forEach(function(r) { if (r[COL_CAL_EVENT - 1] && r[13] !== 'Cancelled') out.events.push(r[COL_CAL_EVENT - 1]); });
  return out;
}
function staffId_(row) { return ((row && row[0]) || '').toString().trim(); }
// Deletes these rows of a meeting tab from the bottom up, neighbours together,
// but only if each still holds the meeting it held when it was read (`was`).
function staffDropRows_(sh, rows, was) {
  if (!rows.length) return true;
  SpreadsheetApp.flush();
  var now = sh.getRange(1, 1, Math.max(1, sh.getLastRow()), 1).getValues();
  if (!rows.every(function(r) { return staffId_(now[r - 1]) === staffId_(was[r - 1]); })) return false;
  for (var e = rows.length - 1, s; e >= 0; e = s - 1) {
    for (s = e; s > 0 && rows[s - 1] === rows[s] - 1; s--) {}
    sh.deleteRows(rows[s], e - s + 1);
  }
  return true;
}
// What the page says about them after a removal.
function staffPlansText_(m) {
  return (!m.gone ? '' : (m.gone === 1 ? ' 1 meeting that was not held is' : ' ' + m.gone + ' meetings that were not held are') +
                         ' removed too, with a copy in the ' + DELETED_SHEET + ' tab.') +
         (!m.held ? '' : m.held === 1 ? ' The meeting they held stays.' : ' The ' + m.held + ' meetings they held stay.');
}

function staffRemove(session, body) {
  var me = (session && session.email || '').toString().trim().toLowerCase();
  if (!isStaffAdmin_(me)) return { success: false, message: 'FORBIDDEN' };
  body = body || {};
  var email = (body.email || '').toString().trim().toLowerCase();
  var reason = (body.reason || '').toString().trim().replace(/\s+/g, ' ').slice(0, 300);
  if (!email) return { success: false, message: 'Which person? The email did not arrive.' };
  if (email === me) return { success: false, message: 'You cannot remove yourself.' };
  var guard = staffGuard_(me, email);
  if (guard) return { success: false, message: guard };
  var reqId = (body.reqId || '').toString().slice(0, 80), prev = reqId ? cGet('staffreq_' + reqId) : null;
  if (prev) return prev;
  var down = staffDown_();
  if (down) return down;
  var m = null, cleared = false;
  var res = withScriptLock_(function() {
    var ss = SpreadsheetApp.openById(SPREADSHEET_ID), sh = ss.getSheetByName(EMPLOYEE_SHEET);
    if (!sh) return { success: false, message: EMPLOYEE_SHEET + ' not found' };
    var v = sh.getDataRange().getValues(), p = staffPeople_(v).by[email];
    if (!p) return { success: true, email: email, changed: false, message: email + ' is not in the staff list (already removed).' };
    // Read again just before writing: the rows are deleted only if they are still this person's.
    if (!staffRowsAre_(sh, p.rows, email))
      return { success: false, message: 'The staff list changed while removing. Refresh and try again.' };
    // Their meetings first: if that fails they are still in the list, and it can be done again.
    var o = staffPerson_(p);
    cleared = true;
    try { m = staffPlansOut_(ss, email, me, reason); }
    catch (e) { return { success: false, message: o.name + ' is not removed yet: their meetings could not be cleared (' + e.message + '). Please try again.' }; }
    if (m.moved) return { success: false, message: 'The meetings changed while removing. Refresh and try again.' };
    if (!staffRowsAre_(sh, p.rows, email))
      return { success: false, message: 'The staff list changed while removing. Refresh and try again.' };
    // The copies are kept first, so nothing is lost even if the delete fails.
    var bin = staffSheet_(ss, STAFF_REMOVED_SHEET, STAFF_HEAD.concat(['Removed At', 'Removed By', 'Reason']));
    p.rows.forEach(function(row) {
      var cur = v[row - 1].slice(0, 8);
      while (cur.length < 8) cur.push('');
      bin.appendRow(cur.concat([staffNow_(), me, staffSafe_(reason)]));
    });
    for (var i = p.rows.length - 1; i >= 0; i--) sh.deleteRow(p.rows[i]);
    var msg = o.name + ' removed. ' + (p.rows.length > 1 ? 'Their ' + p.rows.length + ' rows are' : 'Their row is') +
              ' kept in the ' + STAFF_REMOVED_SHEET + ' tab.' + staffPlansText_(m);
    staffLog_(ss, me, 'Remove', o, staffText_(o), '',
              [reason, m.gone ? m.gone + ' meeting' + (m.gone === 1 ? '' : 's') + ' not held removed too' : ''].filter(String).join('. '));
    // Someone removed loses the Staff Manage access too, so adding them back later does not bring it back.
    var admins = staffAdmins_();
    if (admins.indexOf(email) !== -1) {
      staffAdminsWrite_(admins.filter(function(x) { return x !== email; }));
      msg += ' Their Staff Manage access is taken away too.';
    }
    var la = listsAdmins_();
    if (la.indexOf(email) !== -1) listsAdminsWrite_(la.filter(function(x) { return x !== email; }));
    return { success: true, email: email, changed: true, message: msg };
  });
  if (cleared) staffAfterChange_([email]);
  if (res && res.changed) m.events.forEach(calEventDrop_);   // after the lock: the calendar is slow
  if (reqId && res) cPut('staffreq_' + reqId, res, 1800);
  return res;
}

// Owner only: choose what a person may do here. Three levels:
//   none   nothing
//   staff  Staff Manage: add, transfer, remove staff (Script Property STAFF_ADMINS)
//   admin  the whole Admin page: Staff and the plan form's Lists (also in LISTS_ADMINS)
// body.level picks one; the older { on: true|false } still works (on gives
// Staff Manage, keeping Admin if they have it; off takes everything). The
// person must be in the staff list to be given any. Logged in Staff Changes.
// A page already open notices at its next load; the server refuses at once.
var ACCESS_TEXT = { none: '', staff: 'Staff Manage access', admin: 'Admin access (Staff + Lists)' };
function accessLevel_(email) {
  if (staffAdmins_().indexOf(email) === -1) return 'none';
  return listsAdmins_().indexOf(email) !== -1 ? 'admin' : 'staff';
}
function staffSetAccess(session, body) {
  var me = (session && session.email || '').toString().trim().toLowerCase();
  if (!isStaffOwner_(me)) return { success: false, message: 'FORBIDDEN' };
  body = body || {};
  var email = (body.email || '').toString().trim().toLowerCase(), on = body.on === true || body.on === 'true';
  if (!email) return { success: false, message: 'Which person? The email did not arrive.' };
  if (email === me || isStaffOwner_(email)) return { success: false, message: 'The owner always has this access.' };
  var down = staffDown_();
  if (down) return down;
  return withScriptLock_(function() {
    var ss = SpreadsheetApp.openById(SPREADSHEET_ID), sh = ss.getSheetByName(EMPLOYEE_SHEET);
    if (!sh) return { success: false, message: EMPLOYEE_SHEET + ' not found' };
    var p = staffPeople_(sh.getDataRange().getValues()).by[email], who = p ? staffPerson_(p) : null;
    var cur = accessLevel_(email), name = who ? who.name : email;
    var level = body.level != null && body.level !== '' ? body.level.toString() : (on ? (cur === 'none' ? 'staff' : cur) : 'none');
    if (!ACCESS_TEXT.hasOwnProperty(level)) return { success: false, message: 'Unknown access level.' };
    if (level !== 'none' && !who) return { success: false, message: email + ' is not in the staff list. Add them first.' };
    if (level === cur) return { success: true, changed: false, email: email,
                                message: name + (level === 'none' ? ' does not have Staff Manage access.' : ' already has ' + ACCESS_TEXT[level] + '.') };
    var staff = staffAdmins_().filter(function(x) { return x !== email; });
    var lists = listsAdmins_().filter(function(x) { return x !== email; });
    if (level !== 'none') staff.push(email);
    if (level === 'admin') lists.push(email);
    staffAdminsWrite_(staff);
    listsAdminsWrite_(lists);
    var rank = { none: 0, staff: 1, admin: 2 };
    staffLog_(ss, me, rank[level] > rank[cur] ? 'Access given' : 'Access taken', { email: email, name: who ? who.name : '' },
              ACCESS_TEXT[cur], ACCESS_TEXT[level], '');
    return { success: true, changed: true, email: email,
             message: level === 'none'  ? name + ' can no longer use Staff Manage.'
                    : level === 'staff' ? name + ' can now use Staff Manage (after a page refresh).'
                    :                     name + ' is now an Admin: Staff and Lists (after a page refresh).' };
  });
}

// ── Admin page: Lists ─────────────────────────────────────────────────────
// The three dropdown lists of the plan form, edited from the app instead of
// the sheet: Posts (the "Stakeholder Type " tab, which in UP holds the posts),
// Meeting Purpose (Meeting Purpose tab) and Department (Departments tab). Each
// is column A under its header, read by 07_Dropdowns.gs. Only column A is
// written; any other column is left exactly as it is. A change goes into the app's copy at once, so the
// form shows it at its next load instead of after the hourly refresh.
// Removing an item only takes it out of the dropdown: meetings already saved
// keep the words they were saved with, and the reports go on showing them.
// There is no rename on purpose: a renamed post splits one post into two in
// the reports, old meetings under the old words and new ones under the new.
// "Other" stays in Posts, because the form opens its "type the post" box from it.
// A tab with anything outside column A is not written at all (the app cannot
// tell whether those cells belong to the items), and says so.
// Each change is logged in Staff Changes as "List: ..." (shown on the Lists
// tab only). Who may: the owners, and anyone an owner has made an Admin from
// the Staff tab (access level "admin", Script Property LISTS_ADMINS). At the
// start that is nobody but the owners.
var ADMIN_LISTS = {
  posts:    { label: 'Posts',           tab: 'Stakeholder Type', save: function(l) { return postsWrite_(l); },    keepOther: true },
  purposes: { label: 'Meeting Purpose', tab: 'Meeting Purpose',  save: function(l) { return purposesWrite_(l); } },
  depts:    { label: 'Department',      tab: 'Departments',      save: function(l) { return deptsWrite_(l); } }
};
var LIST_ITEM_MAX = 100;

function listsAdmins_() {
  var raw = '';
  try { raw = PropertiesService.getScriptProperties().getProperty('LISTS_ADMINS') || ''; } catch (e) {}
  return raw.split(/[,;\s]+/).map(function(x) { return x.trim().toLowerCase(); })
            .filter(function(x, i, a) { return x.indexOf('@') > 0 && a.indexOf(x) === i; });
}
function listsAdminsWrite_(list) {
  PropertiesService.getScriptProperties().setProperty('LISTS_ADMINS', list.join(','));
}
// An Admin needs the Staff Manage access too: taking that away takes the Lists with it.
function listsAllowed_(email) {
  email = (email || '').toString().trim().toLowerCase();
  if (!email) return false;
  if (isStaffOwner_(email)) return true;
  return staffAdmins_().indexOf(email) !== -1 && listsAdmins_().indexOf(email) !== -1;
}

// The tab, found by name with spaces and case ignored (Stakeholder Type has a space at the end).
function listsSheet_(ss, tab) {
  var ws = ss.getSheetByName(tab);
  if (!ws) ws = ss.getSheets().filter(function(s) { return s.getName().trim().toLowerCase() === tab.toLowerCase(); })[0];
  return ws || null;
}
// Column A under the header: the items in order (blanks skipped), how many
// rows it spans, and whether any of it is a formula (then it is not written).
function listsRead_(ws) {
  var last = ws.getLastRow();
  if (last < 2) return { items: [], rows: 0, formula: false };
  var rng = ws.getRange(2, 1, last - 1, 1), vals = rng.getValues(), f = rng.getFormulas(), items = [];
  vals.forEach(function(r) { var s = (r[0] == null ? '' : r[0]).toString().trim(); if (s) items.push(s); });
  // Anything written beside the items (column B onwards, under the header)?
  var others = false, cols = ws.getLastColumn ? ws.getLastColumn() : 1;
  if (cols > 1) {
    others = ws.getRange(2, 2, last - 1, cols - 1).getValues().some(function(r) {
      return r.some(function(c) { return c !== '' && c != null; });
    });
  }
  return { items: items, rows: last - 1, formula: f.some(function(r) { return !!r[0]; }), others: others };
}
function listsBlocked_(r, tab) {
  if (r.formula) return 'This list is made by a formula in the sheet; change it in the sheet.';
  if (r.others) return 'The ' + tab + ' tab has more written beside the list (column B onwards), so it is not changed from here, to keep those cells with their items. Change it in the sheet, or clear those columns.';
  return '';
}
// Writes the items back into column A from row 2, blanking any rows left over.
// Gaps between items close up; nothing outside column A is touched.
function listsWrite_(ws, rows, items) {
  var n = Math.max(rows, items.length), out = [];
  for (var i = 0; i < n; i++) out.push([i < items.length ? items[i] : '']);
  if (n) ws.getRange(2, 1, n, 1).setValues(out);
}
function listClean_(t) { return (t == null ? '' : t).toString().trim().replace(/\s+/g, ' '); }

function adminLists(session) {
  var me = (session && session.email || '').toString().trim().toLowerCase();
  if (!listsAllowed_(me)) return { success: false, message: 'FORBIDDEN' };
  var down = staffDown_();
  if (down) return down;
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID), lists = {};
  Object.keys(ADMIN_LISTS).forEach(function(k) {
    var c = ADMIN_LISTS[k], ws = listsSheet_(ss, c.tab);
    if (!ws) { lists[k] = { label: c.label, tab: c.tab, items: [], error: 'The ' + c.tab + ' tab is not in the sheet.' }; return; }
    var r = listsRead_(ws);
    lists[k] = { label: c.label, tab: c.tab, items: r.items, keepOther: !!c.keepOther, error: listsBlocked_(r, c.tab) };
  });
  return { success: true, lists: lists, order: Object.keys(ADMIN_LISTS),
           log: staffTail_(ss, STAFF_LOG_SHEET, 30, isListLog_) };
}

// One change to one list. body: { list, op: add|remove|up|down, text (add),
// after (add: -1 the top, a number after that item, absent the end, which
// means just before "Other" when the list ends with it), at + expect (the
// item's place and words as the page saw them; refused if the list has moved
// on since), reqId (a repeat gets the first answer) }.
function adminListChange(session, body) {
  var me = (session && session.email || '').toString().trim().toLowerCase();
  if (!listsAllowed_(me)) return { success: false, message: 'FORBIDDEN' };
  body = body || {};
  var reqId = (body.reqId || '').toString().slice(0, 80), prev = reqId ? cGet('listreq_' + reqId) : null;
  if (prev) return prev;
  var res = withScriptLock_(function() { return adminListChangeLocked_(me, body); });
  if (reqId && res) cPut('listreq_' + reqId, res, 1800);
  return res;
}
function adminListChangeLocked_(me, body) {
  var key = (body.list || '').toString(), c = ADMIN_LISTS[key], op = (body.op || '').toString();
  if (!c) return { success: false, message: 'Which list? It did not arrive.' };
  if (['add', 'remove', 'up', 'down'].indexOf(op) === -1) return { success: false, message: 'Unknown change.' };
  var down = staffDown_();
  if (down) return down;
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID), ws = listsSheet_(ss, c.tab);
  if (!ws) return { success: false, message: 'The ' + c.tab + ' tab is not in the sheet.' };
  var r = listsRead_(ws), items = r.items.slice(), blocked = listsBlocked_(r, c.tab);
  if (blocked) return { success: false, message: blocked };
  var isOther = function(s) { return /^other$/i.test(s); };
  var log = function(action, before, after, note) {
    staffLog_(ss, me, action, { email: '', name: c.label }, before, after, note || '');
  };
  var stale = { success: false, message: 'The list has changed since you opened it. Refresh and try again.' };

  if (op === 'add') {
    var t = listClean_(body.text);
    if (!t) return { success: false, message: 'Type the new item first.' };
    if (t.length > LIST_ITEM_MAX) return { success: false, message: 'Too long: keep it under ' + LIST_ITEM_MAX + ' letters.' };
    if (/^[=+\-@]/.test(t)) return { success: false, message: 'It cannot start with = + - or @.' };
    var dup = items.filter(function(x) { return x.toLowerCase() === t.toLowerCase(); })[0];
    if (dup) return { success: true, changed: false, message: '"' + dup + '" is already in ' + c.label + '.' };
    var pos;
    if (body.after === -1 || body.after === '-1') pos = 0;
    else if (body.after == null || body.after === '') pos = (items.length && isOther(items[items.length - 1])) ? items.length - 1 : items.length;
    else {
      var a = parseInt(body.after, 10);
      if (isNaN(a) || a < 0 || a >= items.length || items[a] !== (body.expect || '').toString()) return stale;
      pos = a + 1;
    }
    items.splice(pos, 0, t);
    listsWrite_(ws, r.rows, items);
    c.save(uniqList_(items));
    log('List: add', '', t, 'Position ' + (pos + 1) + ' of ' + items.length);
    return { success: true, changed: true, message: '"' + t + '" added to ' + c.label + '. The form shows it from its next load.' };
  }

  var at = parseInt(body.at, 10), want = (body.expect || '').toString();
  if (isNaN(at) || at < 0 || at >= items.length || items[at] !== want) return stale;

  if (op === 'remove') {
    if (c.keepOther && isOther(want)) return { success: false, message: '"Other" stays: it opens the box where people type a post that is not in the list.' };
    if (items.length <= 1) return { success: false, message: 'The list cannot be left empty.' };
    items.splice(at, 1);
    listsWrite_(ws, r.rows, items);
    c.save(uniqList_(items));
    log('List: remove', want, '', (body.reason ? listClean_(body.reason).slice(0, 300) : ''));
    return { success: true, changed: true, message: '"' + want + '" removed from ' + c.label + '. Meetings already saved keep it as they are.' };
  }

  var to = op === 'up' ? at - 1 : at + 1;
  if (to < 0 || to >= items.length) return { success: true, changed: false, message: '"' + want + '" is already at the ' + (op === 'up' ? 'top.' : 'bottom.') };
  items[at] = items[to]; items[to] = want;
  listsWrite_(ws, r.rows, items);
  c.save(uniqList_(items));
  log('List: move', want, 'Position ' + (to + 1), 'Was ' + (at + 1));
  return { success: true, changed: true, message: '"' + want + '" moved ' + op + '.' };
}
