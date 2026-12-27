// ── Employee master, with a copy that does not depend on Sheets ──────────
// Signing in has to know who you are, which meant opening the employee sheet.
// On the evening of 17 Sep 2026 the Sheets service began timing out on this
// document, every OTP request hung for its full six minutes, and nobody could
// sign in at all. A trimmed copy of the master now lives in Script Properties,
// which has nothing to do with Sheets, and the sign-in path reads that. The
// Sheet is opened only to refresh the copy: hourly from calendarJob, and on
// demand from EMP_refreshMirror(). Run that after adding or changing anyone.
var EMP_MIRROR_N     = 'EMP_MIRROR_N';
var EMP_MIRROR_AT    = 'EMP_MIRROR_AT';
var EMP_MIRROR_CHUNK = 8000;            // Script Properties hold 9KB per value

function empMirrorWrite_(map) {
  try {
    var s = JSON.stringify(map), out = {}, parts = 0;
    for (var i = 0; i < s.length; i += EMP_MIRROR_CHUNK) {
      out['EMP_MIRROR_' + parts] = s.slice(i, i + EMP_MIRROR_CHUNK);
      parts++;
    }
    out[EMP_MIRROR_N]  = String(parts);
    out[EMP_MIRROR_AT] = new Date().toISOString();
    PropertiesService.getScriptProperties().setProperties(out);
    return parts;
  } catch (e) { return 0; }
}

function empMirrorRead_() {
  try {
    var all = PropertiesService.getScriptProperties().getProperties();
    var n = parseInt(all[EMP_MIRROR_N], 10);
    if (!n) return null;
    var s = '';
    for (var i = 0; i < n; i++) {
      if (all['EMP_MIRROR_' + i] == null) return null;   // a half written copy is no copy
      s += all['EMP_MIRROR_' + i];
    }
    return JSON.parse(s);
  } catch (e) { return null; }
}

// Someone who covers several blocks has one row for each. The last row stays
// the person's own district and block, as it always was: sign-in, the profile
// and the plan form read that. "areas" lists all their rows as [district,
// block] pairs, and is there only when there is more than one row.
// Block Meetings and the block view of Analytics read areas.
function empKeep_(map, em, rec) {
  var old = map[em];
  if (old) {
    var areas = (old.areas || [[old.district, old.block]]).slice();
    if (!areas.some(function(a) { return a[0] === rec.district && a[1] === rec.block; })) areas.push([rec.district, rec.block]);
    if (areas.length > 1) rec.areas = areas;
  }
  map[em] = rec;
}
// Every block of a person, comma separated, each once.
function empBlocks_(e) {
  if (!e) return '';
  if (!e.areas) return (e.block || '').toString();
  var seen = {}, out = [];
  e.areas.forEach(function(a) {
    (a[1] || '').toString().split(',').forEach(function(b) {
      b = b.trim();
      if (b && !seen[b.toUpperCase()]) { seen[b.toUpperCase()] = 1; out.push(b); }
    });
  });
  return out.join(', ');
}
// Every district a person has a row in or an additional charge of.
function empDistricts_(e) {
  if (!e) return [];
  var seen = {}, out = [];
  var ds = ((e.districts && e.districts.length) ? e.districts : [e.district]).slice();
  (e.areas || []).forEach(function(a) { ds.push(a[0]); });
  ds.forEach(function(d) {
    d = (d || '').toString().trim();
    if (d && !seen[d.toUpperCase()]) { seen[d.toUpperCase()] = 1; out.push(d); }
  });
  return out;
}

// The one place that opens the employee sheet. Returns null when Sheets will not
// answer, so callers can fall back instead of treating an outage as "no staff".
function empReadFromSheet_() {
  if (sheetBreakerTripped_()) return null;
  try {
    var sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(EMPLOYEE_SHEET);
    if (!sheet) return null;
    var data = sheet.getDataRange().getValues(), map = {};
    for (var i = 1; i < data.length; i++) {
      var em = data[i][4] ? data[i][4].toString().trim().toLowerCase() : '';
      if (!em) continue;
      var primaryDist = (data[i][0] || '').toString().trim();
      // Col H = "Additional Districts", extra charge, comma or semicolon separated
      var districts = [primaryDist];
      (data[i][7] || '').toString().split(/[,;]/).forEach(function(x) {
        var d = x.toString().trim();
        if (d && districts.map(function(z){ return z.toLowerCase(); }).indexOf(d.toLowerCase()) === -1) districts.push(d);
      });
      empKeep_(map, em, {
        district:    primaryDist,
        districts:   districts,
        block:       (data[i][1] || '').toString().trim(),
        name:        (data[i][2] || '').toString().trim(),
        designation: (data[i][3] || '').toString().trim(),
        email:       (data[i][4] || '').toString().trim(),
        role:        normalizeRole_(data[i][5]),
        zone:        (data[i][6] || '').toString().trim()
      });
    }
    return map;
  } catch (e) { sheetBreakerTrip_(); return null; }
}

// Editor helper: take a fresh copy of the employee master. One attempt only,
// because a Sheets timeout eats the whole six minutes an execution is allowed.
// If it says the service will not answer, just run it again in a minute.
function EMP_refreshMirror() {
  var map = empReadFromSheet_();
  if (!map) {
    Logger.log('Could not read the employee sheet - the Sheets service is not answering. Run this again in a minute.');
    return 0;
  }
  var people = 0;
  for (var k in map) people++;
  var chunks = empMirrorWrite_(map);
  Logger.log('Employee copy refreshed: ' + people + ' people, ' + chunks + ' chunk(s). Sign-in no longer needs the Sheet.');
  return people;
}

// Editor helper, read only: what the code sees for a person, straight from the
// sheet. Run it from the editor with nothing passed (the Run button cannot pass
// anything) and it lists everyone who has charge of more than one district.
// Called with part of a name or an email, e.g. EMP_show('atul pandey'), it
// shows just that person.
// Shows role, zone and every district the person has charge of, and warns
// about any district written in a spelling nobody else's main district uses.
// That check exists because the District Meetings list matches the name
// exactly: "MAHARAJGANJ" in column H finds nothing, because everyone in that
// district, and every meeting there, is recorded as "MAHRAJGANJ".
function EMP_show(query) {
  var q = (query || '').toString().trim().toLowerCase();
  var map = empReadFromSheet_();
  if (!map) { Logger.log('Could not read the employee sheet right now. Run this again in a minute.'); return 0; }

  var known = {};   // every main-district spelling in use, upper case
  for (var k in map) { var d0 = (map[k].district || '').toString().trim().toUpperCase(); if (d0) known[d0] = 1; }
  STATE_EXTRA_DISTRICTS.forEach(function(d){ known[d.toUpperCase()] = 1; });

  var found = 0, NLc = String.fromCharCode(10), out = [];
  for (var em in map) {
    var e = map[em];
    if (q ? ((e.name || '').toLowerCase().indexOf(q) < 0 && em.indexOf(q) < 0)
          : (e.districts || []).length < 2) continue;
    found++;
    out.push('');
    out.push(e.name + '  <' + em + '>');
    out.push('   Role: ' + (e.role || '-') + '   Designation: ' + (e.designation || '-') + (e.zone ? '   Zone column: ' + e.zone : ''));
    out.push('   Districts (' + (e.districts || []).length + '): ' + (e.districts || []).join(' | '));
    (e.districts || []).forEach(function(d) {
      if (!known[(d || '').toString().trim().toUpperCase()]) {
        out.push('   WARNING "' + d + '": no one has this as their main district, so District Meetings will show 0 for it. Check the spelling.');
      }
    });
    if ((e.districts || []).length > 1) {
      out.push('   ' + (e.role === 'District' ? 'Gets one monthly report for all of these, and the district switcher after logging in again.'
                                               : 'Gets the district switcher after logging in again. Only the District role gets the monthly report.'));
    }
  }
  if (!found) out.push(q ? 'No one found for "' + query + '".' : 'No one has charge of more than one district.');
  else if (!q) out.unshift(found + ' person(s) with charge of more than one district:');
  Logger.log(out.join(NLc));
  return found;
}

// Editor helper: write one person into the sign-in copy WITHOUT opening the
// Sheet. For the case this was written in: the Sheets service is refusing the
// document, so EMP_refreshMirror() cannot run, and nobody can sign in because
// sign-in has to look the person up. This puts one known person in by hand so
// they are not locked out. It adds to the copy, it does not replace it, and the
// hourly refresh overwrites the lot with the real sheet as soon as Sheets is
// answering again. Nothing here grants anything the sheet does not already say.
function EMP_seedOne(email, name, role, district, designation, zone) {
  email = (email || '').toString().trim().toLowerCase();
  if (!email) { Logger.log('Pass an email.'); return 0; }
  var map = empMirrorRead_() || {};
  map[email] = {
    district:    (district || '').toString().trim(),
    districts:   (district || '').toString().trim() ? [(district || '').toString().trim()] : [],
    block:       '',
    name:        (name || email.split('@')[0]).toString().trim(),
    designation: (designation || role || '').toString().trim(),
    email:       email,
    role:        normalizeRole_(role || 'State'),
    zone:        (zone || '').toString().trim()
  };
  var chunks = empMirrorWrite_(map);
  var n = 0; for (var k in map) n++;
  Logger.log('Seeded ' + email + String.fromCharCode(10) +
             JSON.stringify(map[email]) + String.fromCharCode(10) +
             'Copy now holds ' + n + ' person(s) in ' + chunks + ' chunk(s). Sign-in will use this.');
  return n;
}

// The one this was needed for. Run EMP_seedMe() and sign in.
function EMP_seedMe() {
  return EMP_seedOne('alok.mohan@educategirls.ngo', 'Alok Mohan', 'State', '', 'State Lead', '');
}

