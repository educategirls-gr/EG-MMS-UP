function tagOneMeeting_(d) {
  var note = (d.keyPoints||'').toString().trim();
  var out = { priority:'', flag:'', nextAction:'', escalate:false, category:'None', momSummary:'' };
  if (note) {
    var prompt = 'You are tagging a government-relations field meeting note (may be Hindi, English or mixed). Return STRICT JSON only, no markdown: '+
      '{"priority":"High|Medium|Low","flag":"Follow-up needed|Resolved|Blocked","nextAction":"one short action line in English","escalate":true|false,"category":"Document/Data request|Quality issue|Blocker|Resource needed|Commitment|None"}. '+
      'METHOD (read this first): read every sentence of the note to the end and decide from the FULL meaning of the sentence. Never react to a single keyword. Words like "block", "report", "issue", "problem", "pending" carry no meaning on their own. What matters is what the sentence says actually happened to that thing: was it done, asked for, refused, or is it just naming a place. Judge the sentence, not the word.\n'+
      'GLOSSARY (India, important): "block" (also "khand", "vikas khand") is an administrative unit BELOW a district, and BEO, BDO, BRC, CRC, BSA are block level officers or offices. A note saying the meeting was held in a block, at block level, in a named block, or with a block officer is an ordinary LOCATION detail. It NEVER means the work is blocked. '+
      'Use flag "Blocked" or category "Blocker" ONLY when the note actually describes work being stuck, refused, delayed, denied or obstructed. If in doubt, prefer "Follow-up needed".\n'+
      'COMPLETED vs PENDING (important): these notes are usually past tense Hinglish. "report submit ki", "jama kar di", "de di", "kar diya", "ho gaya", "bhej diya", "share kar diya" all mean the work is ALREADY DONE. Report that as a completed update: escalate false, flag "Resolved", category "None" unless something else is open. '+
      'Use escalate true, or a request category, ONLY when something is still OUTSTANDING right now: the officer is still asking for it, it was refused, or it is pending. Never turn a finished action into a fresh request.\n'+
      "Escalate true only for a real ask, request, quality issue, complaint, blocker or problem needing a senior's attention; a positive or normal update is false. Do not use em dashes.\n"+
      'NOTE: '+note+'\n(Purpose: '+(d.purpose||'')+'; Stakeholder: '+(d.stakeholder||'')+'; Type: '+(d.type||'')+')';
    var o = _parseJson_(callLLM(prompt));
    if (o) {
      out.priority=(o.priority||''); out.flag=(o.flag||''); out.nextAction=(o.nextAction||'');
      out.escalate=(o.escalate===true||o.escalate==='true'); out.category=(o.category||'None');
    }
  }
  if (d.govtMom && d.govtMom.toString().trim()) {
    out.momSummary = readGovtMomPdf_(d.govtMom.toString().split(/\s*,\s*/)[0]);
  }
  return out;
}

// Batch: tag conducted meetings that have no tag yet (limit per run to fit the 6-min cap).
function tagUntaggedMeetings(limit) {
  limit = limit || 15;
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID), sh = ss.getSheetByName(CONDUCTED_SHEET);
  if (!sh) return { success:false, message:'No conducted sheet' };
  var data = sh.getDataRange().getValues();
  var done = 0, results = [];
  for (var i = 1; i < data.length && done < limit; i++) {
    if (!data[i][0]) continue;                                  // no meeting id
    if ((data[i][COL_TAG_AT-1]||'').toString().trim()) continue; // already tagged
    var keyPoints = (data[i][15]||'').toString().trim();
    var govtMom   = (data[i][21]||'').toString().trim();
    if (!keyPoints && !govtMom) continue;                       // nothing to read
    if (done) Utilities.sleep(1500);   // stay under the free-tier rate limit
    var t = tagOneMeeting_({ keyPoints:keyPoints, purpose:data[i][11], stakeholder:data[i][10], type:data[i][8], govtMom:govtMom });
    var r = i + 1;
    sh.getRange(r, COL_TAG_PRIORITY).setValue(t.priority);
    sh.getRange(r, COL_TAG_FLAG).setValue(t.flag);
    sh.getRange(r, COL_TAG_NEXT).setValue(t.nextAction);
    sh.getRange(r, COL_TAG_ESC).setValue(t.escalate ? 'Yes' : 'No');
    sh.getRange(r, COL_TAG_CAT).setValue(t.category);
    sh.getRange(r, COL_TAG_MOMSUM).setValue(t.momSummary);
    sh.getRange(r, COL_TAG_AT).setValue(new Date());
    done++;
    results.push(data[i][0] + ': ' + t.priority + '/' + t.flag + (t.escalate ? ' [ESCALATE: ' + t.category + ']' : '') + (t.momSummary ? ' +MoM' : ''));
  }
  try { cDel('reportData'); } catch(e){}
  Logger.log('Tagged ' + done + ' meeting(s).');
  Logger.log(results.join('\n'));
  return { success:true, tagged:done, details:results };
}

// Which meetings are currently marked Blocked/Blocker, and does the note even
// mention a block? The old prompt had no glossary, so an ordinary
// "meeting in X block" note could be read as work being obstructed.
// ------------------------------------------------------------
//  COMMITMENT EXTRACTION (dry run only, nothing is written yet)
//  Pulls out what a government official said they would do. Every
//  commitment must carry the exact sentence it came from, which makes an
//  invented one easy to catch: the quote simply will not be in the note.
// ------------------------------------------------------------
function extractCommitments_(d) {
  var note = (d.keyPoints || '').toString().trim();
  if (note.length < 25) return [];                 // nothing meaningful to read
  var prompt =
    'You are reading a note from a government relations field meeting in India. The note may be Hindi, English or mixed. '+
    'Find every COMMITMENT the government official made, meaning something they said they would do.\n'+
    'METHOD: read each sentence to the end and judge from its full meaning, never from a single keyword.\n'+
    'GLOSSARY: "block" (khand) is an administrative area in India, and BEO, BDO, BRC, CRC, BSA are block level offices or officers. A block is a place. It never means something is obstructed.\n'+
    'ALREADY DONE vs STILL PROMISED: past tense such as "de di", "kar diya", "jaari kar diya", "submit ki", "bhej diya", "ho gaya" means the thing is ALREADY DONE, so it is NOT an open commitment. Only record what the official still has to do.\n'+
    'RULES:\n'+
    '1. Record a commitment ONLY when the note clearly says the official agreed, promised, assured, sanctioned or directed that something will be done. Never infer one from a general discussion or from a request our own team made.\n'+
    '2. Record it whenever the official names a SPECIFIC thing they will provide or do: a document, letter, permission, order, list, data, quantity, visit, instruction to a junior officer, or any named action. Record these readily.\n'+
    '   Leave out only a bare expression of goodwill with no specific thing attached, such as "assured full cooperation" or "call me if there is any problem", because nobody can ever tick those off.\n'+
    '3. For each commitment you MUST copy, word for word, the sentence from the note that shows it, into "evidence". If you cannot copy such a sentence, do not record that commitment.\n'+
    '4. Never invent a deadline. Leave "due" empty unless the note states one.\n'+
    '5. If the note truly contains no such promise, return an empty list.\n'+
    'Return STRICT JSON only, no markdown: {"commitments":[{"what":"one short line in English","by":"who promised, as written in the note","due":"as written, or empty","evidence":"exact sentence copied from the note"}]}\n'+
    'Do not use em dashes.\n'+
    'OFFICIAL: ' + (d.stakeholderName||'') + ' (' + (d.stakeholderPost||'') + '), ' + (d.district||'') + '\n'+
    'PURPOSE: ' + (d.purpose||'') + '\n'+
    'NOTE: ' + note;
  var o = _parseJson_(callLLM(prompt));
  var list = (o && Array.isArray(o.commitments)) ? o.commitments : [];
  var flat = note.toLowerCase().replace(/\s+/g, ' ');
  var res = list.map(function(c){
    var ev = (c.evidence || '').toString().trim();
    // Does the quote actually exist in the note? A hallucination fails this.
    var probe = ev.toLowerCase().replace(/\s+/g, ' ').substring(0, 45);
    return { what:(c.what||'').toString().trim(), by:(c.by||'').toString().trim(),
             due:(c.due||'').toString().trim(), evidence:ev,
             evidenceFound: (probe.length >= 12 && flat.indexOf(probe) >= 0) };
  }).filter(function(c){ return c.what; });
  // "No commitment" and "the AI did not answer" both come back empty; the dry
  // run must not count the second as the first.
  res.aiFailed = !o;
  return res;
}

// Try the extractor on real meetings and PRINT the result. Writes nothing,
// changes nothing, so it is always safe to run.
function COMMIT_dryRun(limit) {
  // Since 22 Oct 2026 this tests on notes from the three-question form, where
  // the officer also chose the outcome. That is a check the extractor cannot
  // see: where the officer chose "Commitment" it should find one, and where
  // they chose Courtesy or Nothing concrete it should find none. Both rates
  // are printed. About a dozen AI calls, a minute or two. Writes nothing.
  limit = limit || 8;   // meetings marked Commitment; half as many others alongside
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID), sh = ss.getSheetByName(CONDUCTED_SHEET);
  if (!sh) return { success:false, message:'no conducted sheet' };
  var data = sh.getDataRange().getValues();

  var marked = [], control = [];
  for (var i = 1; i < data.length; i++) {
    if (!data[i][0]) continue;
    var note = (data[i][15] || '').toString().trim();
    if (!/\bofficial said\s*:/i.test(note)) continue;            // three-question form only
    var oc = (data[i][COL_CON_OUTCOME - 1] || '').toString().trim();
    var m = { row:i+1, id:data[i][0], district:data[i][1], officer:data[i][2],
              stakeholderName:data[i][9], stakeholderPost:data[i][10],
              purpose:data[i][11], date:fmtDateVal(data[i][13]), keyPoints:note, outcome:oc };
    if (oc === 'Commitment') marked.push(m);
    else if (oc === 'Courtesy' || oc === 'Nothing') control.push(m);
  }
  // Newest first: those are the notes written under the form as it is now.
  var pick = marked.slice(-limit).reverse().concat(control.slice(-Math.ceil(limit / 2)).reverse());

  function said(note) {
    var part = note.split(/official said\s*:/i)[1] || '';
    return part.split(/next step\s*:/i)[0].replace(/\s+/g, ' ').trim();
  }
  var t = { marked:0, markedFound:0, control:0, controlFound:0, quotes:0, quotesOk:0, aiFailed:0 };
  var lines = [], results = [];
  pick.forEach(function(m, idx) {
    if (idx) Utilities.sleep(1500);                                // stay under the rate limit
    var cs = extractCommitments_(m);
    var isMarked = m.outcome === 'Commitment';
    if (cs.aiFailed) t.aiFailed++;
    else if (isMarked) { t.marked++; if (cs.length) t.markedFound++; }
    else { t.control++; if (cs.length) t.controlFound++; }
    cs.forEach(function(c) { t.quotes++; if (c.evidenceFound) t.quotesOk++; });

    lines.push('');
    lines.push((idx + 1) + '. ' + m.date + '  ' + m.district + '  ' + m.officer + '  with ' +
               m.stakeholderName + ' (' + m.stakeholderPost + ')   [officer chose: ' + m.outcome + ']');
    lines.push('   Official said: ' + said(m.keyPoints).substring(0, 220));
    if (cs.aiFailed) lines.push('   AI did not answer (not counted)');
    else if (!cs.length) lines.push('   AI found: no commitment');
    cs.forEach(function(c) {
      lines.push('   AI found: ' + c.what + (c.due ? '  | due: ' + c.due : '') +
                 (c.evidenceFound ? '  | quote checked' : '  | QUOTE NOT IN NOTE'));
    });
    results.push({ date:m.date, district:m.district, officer:m.officer,
                   official:m.stakeholderName + ' (' + m.stakeholderPost + ')', officerChose:m.outcome,
                   officialSaid:said(m.keyPoints), aiFailed:!!cs.aiFailed, commitments:cs });
  });

  var head = [
    'COMMITMENT DRY RUN (reads the sheet and asks the AI; writes nothing, sends nothing)',
    'Notes from the three-question form: ' + marked.length + ' marked Commitment, ' + control.length + ' marked Courtesy or Nothing. Tested the newest ' + pick.length + '.',
    'Officer chose Commitment: AI found one in ' + t.markedFound + ' of ' + t.marked + ' (higher is better).',
    'Officer chose Courtesy / Nothing: AI found one in ' + t.controlFound + ' of ' + t.control + ' (should be 0).',
    'AI quotes found word for word in the note: ' + t.quotesOk + ' of ' + t.quotes + '.'
  ];
  if (t.aiFailed) head.push('AI did not answer for ' + t.aiFailed + ' meeting(s); run LLM_probe() if this keeps happening.');
  Logger.log(head.concat(lines).join(String.fromCharCode(10)));
  return { summary:t, results:results };
}

// ------------------------------------------------------------
//  NOTE QUALITY
//  Counts only, never the text itself, so this can be read and shared
//  without exposing what was written in any meeting.
// ------------------------------------------------------------
// Find rows in Plan Meetings that render as a blank line in Manage Meetings:
// no id, or an id with the core fields missing. Reads only, writes nothing.
// Editor helper: rows that look like one plan saved more than once (same officer,
// official, date and purpose). Reports only, it deletes nothing; remove the extras
// from Manage Meetings so the app keeps its own record straight.
// Editor helper: meeting ids written more than once into the Conducted sheet.
// These are the old duplicate-conduct rows, from before conductMeeting refused a
// second record. Reports only. Delete the row holding the weaker note and keep
// the real one.
// Editor helper: every row any sheet holds for one meeting, with its row number.
// Before deleting anything, this is how you confirm you are looking at the right
// sheet and the right row. Row numbers are per sheet: row 127 of Conducted
// Meetings is a different meeting from row 127 of Plan Meetings.
//   MTG_trace('MTG-20260807-195551')
function MTG_trace(meetingId) {
  var want = (meetingId || '').toString().trim().toUpperCase();
  if (!want) return 'Pass a meeting id, e.g. MTG_trace("MTG-20260807-195551")';
  var ss  = SpreadsheetApp.openById(SPREADSHEET_ID);
  var log = ['Tracing ' + want, ''];
  [MEETINGS_SHEET, CONDUCTED_SHEET, POSTPONED_SHEET, CANCELLED_SHEET].forEach(function(name) {
    var sh = ss.getSheetByName(name);
    if (!sh) { log.push(name + '  -  sheet not found'); log.push(''); return; }
    var d = sh.getDataRange().getValues(), hits = 0;
    for (var i = 1; i < d.length; i++) {
      if ((d[i][0] || '').toString().trim().toUpperCase() !== want) continue;
      hits++;
      log.push(name + '   ROW ' + (i + 1));
      log.push('     district: ' + (d[i][1] || '') + '    officer: ' + (d[i][2] || ''));
      log.push('     official: ' + (d[i][9] || '') + '    purpose: ' + (d[i][11] || ''));
      if (name === MEETINGS_SHEET) {
        log.push('     status:   ' + (d[i][13] || '(blank)') + '    planned for: ' + (d[i][5] || ''));
      }
      if (name === CONDUCTED_SHEET) {
        log.push('     conducted on: ' + (d[i][13] || '') + '    filed at: ' + (d[i][20] || ''));
        log.push('     note: ' + (d[i][15] || '').toString().replace(/\s+/g, ' ').slice(0, 120));
      }
      log.push('');
    }
    if (!hits) { log.push(name + '  -  not present'); log.push(''); }
  });
  Logger.log(log.join(String.fromCharCode(10)));
  return 'done';
}

// Editor helper: clears the exact copies out of the Conducted sheet.
//
// CONDUCT_cleanDupes()          shows what it would do, changes nothing
// CONDUCT_cleanDupes('DELETE')  actually deletes
//
// It only removes a row whose note is character for character the same as
// another row for the same meeting, so nothing anyone actually wrote is lost.
// Where two rows for one meeting hold genuinely different notes it deletes
// neither and says so: choosing which account of a meeting is the real one is
// not a decision code should make. Deletes from the bottom up, so the row
// numbers above each deletion stay valid while it works.
function CONDUCT_cleanDupes(confirm) {
  var sh = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(CONDUCTED_SHEET);
  if (!sh) return 'No conducted sheet';
  var rows = sh.getDataRange().getValues();
  var groups = {};
  for (var i = 1; i < rows.length; i++) {
    var id = (rows[i][0] || '').toString().trim();
    if (!id) continue;
    if (!groups[id]) groups[id] = [];
    groups[id].push({ row: i + 1, note: (rows[i][15] || '').toString().trim().replace(/\s+/g, ' ') });
  }

  var copies = [], log = [], yours = 0;
  for (var id2 in groups) {
    var g = groups[id2];
    if (g.length < 2) continue;
    var kept = {}, distinct = [];
    for (var j = 0; j < g.length; j++) {
      if (kept[g[j].note]) { copies.push(g[j]); continue; }
      kept[g[j].note] = 1;
      distinct.push(g[j]);
    }
    if (distinct.length > 1) {
      yours++;
      log.push(id2 + '  -  ' + distinct.length + ' different notes, this one is your call:');
      for (var k = 0; k < distinct.length; k++) {
        log.push('     row ' + distinct[k].row + '   ' + distinct[k].note.slice(0, 100));
      }
      log.push('');
    }
  }

  copies.sort(function(a, b) { return a.row - b.row; });
  log.push('Exact copies, safe to remove: ' + copies.length);
  for (var c = 0; c < copies.length; c++) {
    log.push('     row ' + copies[c].row + '   ' + copies[c].note.slice(0, 70));
  }
  log.push('');

  if (confirm === 'DELETE') {
    for (var dI = copies.length - 1; dI >= 0; dI--) sh.deleteRow(copies[dI].row);
    cDel('reportData', 'stateMtg_all');
    log.push('DELETED ' + copies.length + ' rows. Caches cleared.');
    log.push(yours + ' meeting(s) still need you to pick which note to keep.');
  } else {
    log.push('Preview only, nothing was deleted.');
    log.push('Run CONDUCT_cleanDupes("DELETE") to remove the ' + copies.length + ' exact copies.');
  }
  Logger.log(log.join(String.fromCharCode(10)));
  return copies.length;
}

function CONDUCT_findDupes() {
  var sh = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(CONDUCTED_SHEET);
  if (!sh) return 0;
  var rows = sh.getDataRange().getValues();
  var seen = {}, out = [], extra = 0;
  for (var i = 1; i < rows.length; i++) {
    var id = (rows[i][0] || '').toString().trim();
    if (!id) continue;
    if (!seen[id]) { seen[id] = []; }
    seen[id].push({ row: i + 1, note: (rows[i][15] || '').toString().slice(0, 70) });
  }
  for (var k in seen) {
    if (seen[k].length < 2) continue;
    extra += seen[k].length - 1;
    out.push(k + '  (' + seen[k].length + ' rows)');
    seen[k].forEach(function(x) { out.push('     row ' + x.row + '   ' + x.note); });
  }
  Logger.log(out.length ? out.join('\n') : 'No duplicate conducted rows found.');
  Logger.log('Extra rows beyond one per meeting: ' + extra);
  return extra;
}

function PLAN_findDupes() {
  var sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(MEETINGS_SHEET);
  var rows  = sheet.getDataRange().getValues();
  var groups = {};
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    if (!(r[0] || '').toString().trim()) continue;
    var k = [(r[4] || '').toString().trim().toLowerCase(),
             fmtDateVal(r[5]),
             (r[9] || '').toString().trim().toLowerCase(),
             (r[11] || '').toString().trim().toLowerCase()].join('|');
    if (!groups[k]) groups[k] = [];
    groups[k].push({ row: i + 1, id: (r[0] || '').toString().trim(), status: (r[13] || '').toString().trim() });
  }
  var out = [], total = 0;
  for (var g in groups) {
    if (groups[g].length < 2) continue;
    total += groups[g].length - 1;
    var p = g.split('|');
    out.push(p[2] + '  |  ' + p[1] + '  |  ' + p[0] + '  |  ' + p[3]);
    groups[g].forEach(function(x) { out.push('     row ' + x.row + '   ' + x.id + '   ' + x.status); });
  }
  Logger.log(out.length ? out.join('\n') : 'No duplicate plans found.');
  Logger.log('Extra rows beyond one per meeting: ' + total);
  return total;
}

function PLAN_findBlank() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID), sh = ss.getSheetByName(MEETINGS_SHEET);
  if (!sh) return { success:false, message:'no plan sheet' };
  var data = sh.getDataRange().getValues();
  var bad = [];
  for (var i = 1; i < data.length; i++) {
    var id = (data[i][0] || '').toString().trim();
    var dist = (data[i][1] || '').toString().trim();
    var email = (data[i][4] || '').toString().trim();
    var date = (data[i][5] || '').toString().trim();
    var name = (data[i][9] || '').toString().trim();
    var status = (data[i][13] || '').toString().trim();
    var filled = data[i].filter(function(c){ return (c || '').toString().trim(); }).length;
    if (!id || !dist || !date || !name) {
      bad.push({ sheetRow:i + 1, id:id || '(none)', district:dist || '(none)',
                 email:email || '(none)', date:date || '(none)', stakeholder:name || '(none)',
                 status:status || '(none)', nonEmptyCells:filled });
    }
  }
  var res = { totalRows: data.length - 1, columnsInSheet: data[0].length, suspectRows: bad.length, rows: bad };
  Logger.log(JSON.stringify(res, null, 2));
  return res;
}

// Remove the half rows PLAN_findBlank lists: a meeting id and the session
// fields, but no date and no stakeholder, so nothing was ever really planned.
// Deletes bottom up so the row numbers stay valid while it works. Run
// PLAN_findBlank first and read what it found.
function PLAN_deleteBlank() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID), sh = ss.getSheetByName(MEETINGS_SHEET);
  if (!sh) return { success:false, message:'no plan sheet' };
  var data = sh.getDataRange().getValues();
  var kill = [];
  for (var i = 1; i < data.length; i++) {
    if (!(data[i][0] || '').toString().trim()) continue;              // keep truly empty lines alone
    var date = (data[i][5] || '').toString().trim();
    var name = (data[i][9] || '').toString().trim();
    var status = (data[i][13] || '').toString().trim();
    // Only ever the never-started ones: no date, no stakeholder, still Planned.
    if (!date && !name && status === 'Planned') kill.push({ row:i + 1, id:data[i][0] });
  }
  for (var k = kill.length - 1; k >= 0; k--) sh.deleteRow(kill[k].row);
  try { cDel('reportData'); } catch(e){}
  Logger.log('Deleted ' + kill.length + ' half rows: ' + kill.map(function(x){ return x.id; }).join(', '));
  return { deleted: kill.length, rows: kill };
}

// ── Deleted meetings ────────────────────────────────────────────────────
// A plan row is never simply thrown away: it is copied here first, with when,
// by whom and why, so anything removed by mistake can be put back by copying
// the row (from column D on) into Plan Meetings. `reason` is one text for all the
// rows, or a list with one for each.
var DELETED_SHEET = 'Deleted Meetings';
var PLAN_STILL_A_PLAN = { 'Planned':1, 'Follow-up':1, '':1 };
function archiveDeleted_(header, rows, by, reason) {
  if (!rows || !rows.length) return 0;
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID), sh = ss.getSheetByName(DELETED_SHEET);
  var width = 3 + header.length;
  if (!sh) sh = ss.insertSheet(DELETED_SHEET);
  if (sh.getMaxColumns() < width) sh.insertColumnsAfter(sh.getMaxColumns(), width - sh.getMaxColumns());
  if (!sh.getRange(1, 1).getValue()) {
    sh.getRange(1, 1, 1, width).setValues([['Deleted At', 'Deleted By', 'Reason'].concat(header)]).setFontWeight('bold');
    sh.setFrozenRows(1);
  } else if (!sh.getRange(1, width).getValue() && header[header.length - 1]) {
    sh.getRange(1, width).setValue(header[header.length - 1]);   // a column the plan sheet got later
  }
  var now = new Date().toLocaleString('en-IN');
  var out = rows.map(function(r, k) {
    var x = [now, by, Array.isArray(reason) ? reason[k] : reason].concat(r.map(function(v) {
      return (typeof v === 'string' && /^[=+\-@]/.test(v)) ? "'" + v : v;   // text stays text
    }));
    while (x.length < width) x.push('');
    return x.slice(0, width);
  });
  sh.getRange(sh.getLastRow() + 1, 1, out.length, width).setValues(out);
  return out.length;
}

// The plan date in a cell as YYYY-MM-DD, or '' when it cannot be read (such a
// row is never removed).
function planDay_(v, tz) {
  if (v instanceof Date && !isNaN(v)) return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  var s = (v == null ? '' : v).toString().trim(), m;
  if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s))) return s;
  if ((m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(s))) return m[3] + '-' + m[2] + '-' + m[1];
  var MN = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  if ((m = /^(\d{1,2}) ([A-Za-z]{3}) (\d{4})$/.exec(s))) {
    var mi = MN.indexOf(m[2].charAt(0).toUpperCase() + m[2].slice(1).toLowerCase());
    if (mi >= 0) return m[3] + '-' + ('0' + (mi + 1)).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  }
  return '';
}

// ── Old plans that will never happen ───────────────────────────────────
// Alok, 3 Nov 2026: plans more than 90 days past their date that were never
// conducted or marked not conducted are not going to happen, so take them out
// of Pending, knowing the success rate goes up. Only status Planned,
// Postponed or Follow-up; conducted and cancelled rows are never touched, nor
// is a row whose date cannot be read. Run PLAN_old_1_preview first and read
// the list; PLAN_old_2_DELETE then removes exactly those, after copying each
// row to "Deleted Meetings".
var PLAN_OLD_DAYS = 90;
var PLAN_OLD_STATUSES = { 'Planned':1, 'Postponed':1, 'Follow-up':1 };
function PLAN_old_1_preview() { return planOld_(false); }
function PLAN_old_2_DELETE()  { return planOld_(true); }

// Alok, 24 Nov 2026: clear Pending down to the plans dated today or at most two
// days back. Every open plan older than that goes, the same way as above and
// with the same copy kept in "Deleted Meetings". A plan made after the preview
// with a recent or future date is never touched. Preview first, then delete.
var PLAN_STALE_DAYS = 2;
function PLAN_stale_1_preview() { return planOld_(false, PLAN_STALE_DAYS, 'PLAN_stale_2_DELETE'); }
function PLAN_stale_2_DELETE()  { return planOld_(true, PLAN_STALE_DAYS, 'PLAN_stale_2_DELETE'); }

function planOld_(go, days, fn) {
  days = days || PLAN_OLD_DAYS;
  fn = fn || 'PLAN_old_2_DELETE';
  var tz = Session.getScriptTimeZone();
  var cutoff = Utilities.formatDate(new Date(Date.now() - days * 86400000), tz, 'yyyy-MM-dd');
  return withScriptLock_(function() {
    var sh = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(MEETINGS_SHEET);
    if (!sh) return { success:false, message:'no plan sheet' };
    var data = sh.getDataRange().getValues();
    var pick = [], unreadable = 0, byStatus = {}, byDistrict = {};
    for (var i = 1; i < data.length; i++) {
      var id = (data[i][0] || '').toString().trim(), status = (data[i][13] || '').toString().trim();
      if (!id || !PLAN_OLD_STATUSES[status]) continue;
      var day = planDay_(data[i][5], tz);
      if (!day) { unreadable++; continue; }
      if (day >= cutoff) continue;
      pick.push({ row:i + 1, id:id, day:day, status:status, district:(data[i][1] || '').toString().trim(),
                  officer:(data[i][2] || '').toString().trim(), email:(data[i][4] || '').toString().trim().toLowerCase(),
                  official:(data[i][9] || '').toString().trim() + ' (' + (data[i][10] || '').toString().trim() + ')' });
      byStatus[status] = (byStatus[status] || 0) + 1;
      var d = pick[pick.length - 1].district || 'State';
      byDistrict[d] = (byDistrict[d] || 0) + 1;
    }
    var L = [];
    L.push((go ? 'REMOVING' : 'PREVIEW (nothing is removed)') + ': plans dated before ' + fmtDateVal(cutoff) +
           ' (' + days + ' days) that are still Planned, Postponed or Follow-up.');
    L.push('Found ' + pick.length + '. By status: ' + JSON.stringify(byStatus) + '. Rows whose date could not be read, left alone: ' + unreadable + '.');
    L.push('By district: ' + Object.keys(byDistrict).sort().map(function(k) { return k + ' ' + byDistrict[k]; }).join(', '));
    L.push('');
    pick.forEach(function(p) { L.push(fmtDateVal(p.day) + '  ' + p.id + '  ' + p.status + '  ' + (p.district || 'State') + '  ' + p.officer + '  with ' + p.official); });
    if (!go) {
      L.push('');
      L.push('Nothing was removed. If this list is right, run ' + fn + '. Each row is copied to the "' + DELETED_SHEET + '" tab first.');
      Logger.log(L.join(String.fromCharCode(10)));
      return { success:true, preview:true, count:pick.length, rows:pick };
    }
    if (!pick.length) { Logger.log(L.join(String.fromCharCode(10))); return { success:true, removed:0 }; }
    archiveDeleted_(data[0], pick.map(function(p) { return data[p.row - 1]; }), fn,
                    'More than ' + days + ' days past its date, never conducted');
    // Bottom up, so the rows above keep their numbers. Each one is checked by
    // its meeting id first: if the sheet moved under us, it is found again.
    var removed = 0, missing = [], people = {};
    for (var k = pick.length - 1; k >= 0; k--) {
      var p = pick[k], row = p.row;
      if ((sh.getRange(row, 1).getValue() || '').toString().trim() !== p.id) {
        row = -1;
        var ids = sh.getRange(1, 1, sh.getLastRow(), 1).getValues();
        for (var r = ids.length - 1; r >= 1; r--) { if ((ids[r][0] || '').toString().trim() === p.id) { row = r + 1; break; } }
      }
      if (row < 2) { missing.push(p.id); continue; }
      sh.deleteRow(row);
      removed++;
      people[p.email + '|' + p.district] = 1;
    }
    Object.keys(people).forEach(function(k) { var x = k.split('|'); try { invalidateUser(x[0], x[1]); } catch (e) {} });
    try { cDel('reportData', 'stateMtg_all'); } catch (e) {}
    L.push('');
    L.push('Removed ' + removed + '. Copies are in the "' + DELETED_SHEET + '" tab.' + (missing.length ? ' Not found any more (left alone): ' + missing.join(', ') : ''));
    Logger.log(L.join(String.fromCharCode(10)));
    return { success:true, removed:removed, missing:missing };
  });
}

function NOTE_quality() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID), sh = ss.getSheetByName(CONDUCTED_SHEET);
  if (!sh) return { success:false, message:'no conducted sheet' };
  var data = sh.getDataRange().getValues();

  function bucket(n) {
    return n === 0 ? '0 empty' : n < 30 ? '1 under 30' : n < 80 ? '2 30 to 79' :
           n < 200 ? '3 80 to 199' : n < 500 ? '4 200 to 499' : '5 500 plus';
  }
  // Notes from the three-question form (since 16 Sep 2026) carry the labels
  // "Discussed:", "Official said:" and "Next step:". The labels are taken out
  // before measuring, so both forms are compared on what the officer wrote.
  var LABELS = /\b(discussed|official said|next step)\s*:/gi;
  function isNewForm(note) { return /\bdiscussed\s*:/i.test(note) && /\bofficial said\s*:/i.test(note); }
  function ownWords(note) { return note.replace(LABELS, ' ').replace(/\s+/g, ' ').trim(); }
  function group() { return { n:0, sum:0, lens:[], under30:0, under80:0, dupes:0, outcome:0 }; }

  var kp = {}, ag = {}, byOfficer = {}, seen = {}, dupes = 0, dupOfficers = {};
  var total = 0, kpSum = 0;
  var forms = { old: group(), neu: group() }, perOfficer = {};
  // Counted per person by email, not by name: two different people are both
  // called OM PRAKASH, and by name their notes were added together. A name
  // that two people share is printed with the email beside it.
  var nameOf = {}, keysOfName = {};
  function who(key) {
    var nm = nameOf[key] || key;
    return (keysOfName[nm.toLowerCase()] || []).length > 1 ? nm + ' <' + key + '>' : nm;
  }

  for (var i = 1; i < data.length; i++) {
    if (!data[i][0]) continue;
    total++;
    var officerName = (data[i][2] || '?').toString().trim();
    var officer = (data[i][4] || '').toString().trim().toLowerCase() || officerName;   // the key: email
    if (!nameOf[officer]) {
      nameOf[officer] = officerName;
      var nk = officerName.toLowerCase();
      (keysOfName[nk] = keysOfName[nk] || []).push(officer);
    }
    var note = (data[i][15] || '').toString().trim();
    var agenda = (data[i][12] || '').toString().trim();
    kp[bucket(note.length)] = (kp[bucket(note.length)] || 0) + 1;
    ag[bucket(agenda.length)] = (ag[bucket(agenda.length)] || 0) + 1;
    kpSum += note.length;

    var o = byOfficer[officer] || (byOfficer[officer] = { meetings:0, totalChars:0, thin:0 });
    o.meetings++; o.totalChars += note.length;
    if (note.length < 80) o.thin++;

    // the same note text reused across meetings, which a length rule cannot catch
    var repeated = false;
    if (note.length >= 40) {
      var k = note.toLowerCase().replace(/\s+/g, ' ').substring(0, 160);
      if (seen[k]) { dupes++; repeated = true; dupOfficers[officer] = (dupOfficers[officer] || 0) + 1; }
      else seen[k] = 1;
    }

    var which = isNewForm(note) ? 'neu' : 'old', g = forms[which], len = ownWords(note).length;
    g.n++; g.sum += len; g.lens.push(len);
    if (len < 30) g.under30++;
    if (len < 80) g.under80++;
    if (repeated) g.dupes++;
    if ((data[i][COL_CON_OUTCOME - 1] || '').toString().trim()) g.outcome++;
    var po = perOfficer[officer] || (perOfficer[officer] = { old: [], neu: [] });
    po[which].push(len);
  }

  function median(a) {
    if (!a.length) return 0;
    var b = a.slice().sort(function(x, y) { return x - y; }), m = Math.floor(b.length / 2);
    return b.length % 2 ? b[m] : Math.round((b[m - 1] + b[m]) / 2);
  }
  function pct(x, n) { return n ? Math.round(x / n * 100) + '%' : '-'; }
  function avg(a) { var t = 0; a.forEach(function(x){ t += x; }); return a.length ? Math.round(t / a.length) : 0; }
  function summary(g) {
    return { meetings:g.n, avgChars:g.n ? Math.round(g.sum / g.n) : 0, medianChars:median(g.lens),
             under30:pct(g.under30, g.n), under80:pct(g.under80, g.n), repeated:g.dupes, outcomeRecorded:pct(g.outcome, g.n) };
  }
  var oldS = summary(forms.old), newS = summary(forms.neu);

  // The same people before and after, which is the fairest comparison: it is
  // not swayed by who happened to file more meetings in either period.
  var same = Object.keys(perOfficer).filter(function(n) {
    return perOfficer[n].old.length >= 3 && perOfficer[n].neu.length >= 3;
  }).map(function(n) {
    return { officer:who(n), before:avg(perOfficer[n].old), after:avg(perOfficer[n].neu),
             notesBefore:perOfficer[n].old.length, notesAfter:perOfficer[n].neu.length };
  }).sort(function(a, b) { return (b.after - b.before) - (a.after - a.before); });

  var officers = Object.keys(byOfficer).map(function(n){
    var o = byOfficer[n];
    return { officer:who(n), meetings:o.meetings, avgChars:Math.round(o.totalChars / o.meetings), thinNotes:o.thin };
  }).sort(function(a,b){ return a.avgChars - b.avgChars; });

  // Written to be read in the execution log.
  function row(label, a, b) { return (label + '                              ').slice(0, 30) + ('' + a + '           ').slice(0, 12) + b; }
  var L = [];
  L.push('NOTE QUALITY (reads the sheet, writes nothing)');
  L.push('All conducted meetings: ' + total + '. Lengths below are the officer\'s own words, form labels removed.');
  L.push('');
  L.push(row('', 'Old box', 'Three questions'));
  L.push(row('Meetings', oldS.meetings, newS.meetings));
  L.push(row('Average characters', oldS.avgChars, newS.avgChars));
  L.push(row('Median characters', oldS.medianChars, newS.medianChars));
  L.push(row('Under 30 characters', oldS.under30, newS.under30));
  L.push(row('Under 80 characters', oldS.under80, newS.under80));
  L.push(row('Copied word for word', oldS.repeated, newS.repeated));
  L.push(row('Outcome recorded', oldS.outcomeRecorded, newS.outcomeRecorded));
  L.push('');
  if (same.length) {
    L.push('Same officers, before -> after (average characters; 3+ notes each side):');
    same.forEach(function(x) {
      L.push('  ' + (x.officer + '                         ').slice(0, Math.max(26, x.officer.length + 2)) + x.before + ' -> ' + x.after +
             '   (' + x.notesBefore + ' and ' + x.notesAfter + ' notes)');
    });
  } else {
    L.push('No officer has 3+ notes in both forms yet.');
  }
  var shortNew = Object.keys(perOfficer).filter(function(n) { return perOfficer[n].neu.length >= 2; })
    .map(function(n) { return { officer:who(n), avg:avg(perOfficer[n].neu), notes:perOfficer[n].neu.length }; })
    .sort(function(a, b) { return a.avg - b.avg; }).slice(0, 5);
  if (shortNew.length) {
    L.push('');
    L.push('Shortest writers in the three-question form (2+ notes):');
    shortNew.forEach(function(x) { L.push('  ' + (x.officer + '                         ').slice(0, Math.max(26, x.officer.length + 2)) + x.avg + ' characters average, ' + x.notes + ' notes'); });
  }
  Logger.log(L.join(String.fromCharCode(10)));

  return {
    conductedMeetings: total,
    avgKeyPointsChars: total ? Math.round(kpSum / total) : 0,
    oldForm: oldS, threeQuestionForm: newS, sameOfficers: same,
    keyPointsLengths: kp,
    agendaLengths: ag,
    repeatedNotes: dupes,
    repeatedNotesByOfficer: (function() { var o = {}; for (var k in dupOfficers) o[who(k)] = dupOfficers[k]; return o; })(),
    shortestWriters: officers.slice(0, 10),
    longestWriters: officers.slice(-5).reverse()
  };
}

// Would a keyword rule ("urgent", "immediately", "denied" -> Priority High) do
// the job the model is doing? Read only, writes nothing. It scores the keyword
// rule against the tags already on the sheet and, more usefully, prints the
// notes where the keyword fires but the model disagreed, because a false
// positive is something you have to read to judge. Counts alone cannot settle
// it. See tagOneMeeting_, whose prompt says in as many words: never react to a
// single keyword.
function NOTE_keywordCheck() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID), sh = ss.getSheetByName(CONDUCTED_SHEET);
  if (!sh) return { success:false, message:'no conducted sheet' };
  var data = sh.getDataRange().getValues();

  // Latin terms are matched on word boundaries so "blocked" cannot be found
  // inside "block", which in these notes is a place, not a problem.
  var WORD = ['urgent','urgently','immediately','immediate','denied','deny',
              'refused','refuse','rejected','reject','delayed','pending',
              'blocked','objection','complaint','turant','jaldi','inkar',
              'mana','lambit','dikkat','samasya'];
  // Devanagari has no useful word boundary in this regex engine, so substring.
  var SUB  = ['तत्काल','शीघ्र','अविलम्ब','मना','इनकार','अस्वीकार',
              'लंबित','विलंब','समस्या','आपत्ति','शिकायत'];

  // Whole words only, by splitting on anything that is not a letter or a
  // digit: "blocked" must not be found inside "block", which in these notes
  // is a place and not a problem. Devanagari is matched as a substring
  // because it does not sit inside that Latin word split.
  function hits(note) {
    var low = ' ' + note.toLowerCase().replace(/[^a-z0-9]+/g, ' ') + ' ';
    var found = [];
    for (var w = 0; w < WORD.length; w++) {
      if (low.indexOf(' ' + WORD[w] + ' ') !== -1) found.push(WORD[w]);
    }
    for (var d = 0; d < SUB.length; d++) {
      if (note.indexOf(SUB[d]) !== -1) found.push(SUB[d]);
    }
    return found;
  }
  function around(note, term) {
    var i = note.toLowerCase().indexOf(term.toLowerCase());
    if (i < 0) i = note.indexOf(term);
    if (i < 0) return note.substring(0, 110);
    return (i > 40 ? '...' : '') + note.substring(Math.max(0, i - 40), i + 70) + '...';
  }

  var perWord = {}, tagged = 0, kwAny = 0, aiHigh = 0;
  var kwAndHigh = 0, kwNotHigh = 0, highNoKw = 0;
  var wouldPromote = [], wouldMiss = [];

  for (var i = 1; i < data.length; i++) {
    if (!data[i][0]) continue;
    var note = (data[i][15] || '').toString().trim();
    if (!note) continue;
    var prio = (data[i][COL_TAG_PRIORITY-1] || '').toString().trim();
    if (!prio) continue;                      // untagged, nothing to compare against
    tagged++;
    var found = hits(note), isHigh = (prio === 'High');
    if (isHigh) aiHigh++;

    for (var f = 0; f < found.length; f++) {
      var w = perWord[found[f]] || (perWord[found[f]] = { notes:0, High:0, Medium:0, Low:0 });
      w.notes++; w[prio] = (w[prio] || 0) + 1;
    }
    if (found.length) {
      kwAny++;
      if (isHigh) kwAndHigh++;
      else {
        kwNotHigh++;
        // The keyword rule would raise this to High. Read it and decide.
        if (wouldPromote.length < 25) {
          wouldPromote.push({ id:data[i][0], aiSaid:prio, word:found[0], text:around(note, found[0]) });
        }
      }
    } else if (isHigh) {
      highNoKw++;
      if (wouldMiss.length < 12) {
        wouldMiss.push({ id:data[i][0], text:note.substring(0, 110) + (note.length > 110 ? '...' : '') });
      }
    }
  }

  var res = {
    taggedNotes: tagged,
    aiSaysHigh: aiHigh,
    keywordWouldFire: kwAny,
    agreeBothHigh: kwAndHigh,
    keywordFiresButAiSaysMediumOrLow: kwNotHigh,
    aiSaysHighButNoKeyword: highNoKw,
    ofKeywordHitsPercentActuallyHigh: kwAny ? Math.round(100 * kwAndHigh / kwAny) : 0,
    ofHighPercentTheKeywordWouldCatch: aiHigh ? Math.round(100 * kwAndHigh / aiHigh) : 0,
    perWord: perWord,
    readThese_keywordFiredAnywayLowOrMedium: wouldPromote,
    readThese_highWithNoKeywordAtAll: wouldMiss
  };
  Logger.log(JSON.stringify(res, null, 2));
  return res;
}

function TAG_showBlocked() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID), sh = ss.getSheetByName(CONDUCTED_SHEET);
  if (!sh) return { success:false, message:'No conducted sheet' };
  var data = sh.getDataRange().getValues(), out = [];
  for (var i = 1; i < data.length; i++) {
    if (!data[i][0]) continue;
    var flag = (data[i][COL_TAG_FLAG-1]||'').toString();
    var cat  = (data[i][COL_TAG_CAT-1]||'').toString();
    if (flag !== 'Blocked' && cat !== 'Blocker') continue;
    var note = (data[i][15]||'').toString();
    out.push({ row:i+1, id:data[i][0], flag:flag, category:cat,
               escalate:(data[i][COL_TAG_ESC-1]||'').toString(),
               noteMentionsBlock:/block|khand/i.test(note) ? 'YES' : 'no',
               note:note.substring(0,120) });
  }
  Logger.log(JSON.stringify(out, null, 2));
  return { count:out.length, rows:out };
}

// Clear the tag columns on Blocked/Blocker rows so the hourly job re-tags them
// with the corrected prompt. Does NOT touch the escalation-sent flag, so this
// cannot trigger a fresh wave of escalation mails on its own.
function TAG_recheckBlocked() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID), sh = ss.getSheetByName(CONDUCTED_SHEET);
  if (!sh) return { success:false, message:'No conducted sheet' };
  var data = sh.getDataRange().getValues(), n = 0, ids = [];
  for (var i = 1; i < data.length; i++) {
    if (!data[i][0]) continue;
    var flag = (data[i][COL_TAG_FLAG-1]||'').toString();
    var cat  = (data[i][COL_TAG_CAT-1]||'').toString();
    if (flag !== 'Blocked' && cat !== 'Blocker') continue;
    sh.getRange(i+1, COL_TAG_AT).setValue('');                  // marks it untagged again
    n++; ids.push(data[i][0]);
  }
  try { cDel('reportData'); } catch(e){}
  Logger.log('Cleared ' + n + ' row(s) for re-tagging: ' + ids.join(', '));
  return { success:true, cleared:n, ids:ids,
           note:'Run TAG_run (or wait for the hourly job) to re-tag these with the corrected prompt.' };
}

// Ensure the Conducted sheet has the tag column headers (run once; also safe to re-run).
function ensureTagHeaders() {
  var sh = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(CONDUCTED_SHEET);
  if (!sh) return 'no sheet';
  var hdr = ['Priority','Flag','Next Action','Escalate','Category','Govt MoM Summary','Tagged At','Escalation Sent At'];
  sh.getRange(1, COL_TAG_PRIORITY, 1, hdr.length).setValues([hdr]);
  return 'headers set';
}

function taggingJob() { return tagUntaggedMeetings(12); }   // small batch: sleeps + retries must fit in 6 min
function installTaggingTrigger() {
  ScriptApp.getProjectTriggers().forEach(function(t){ if (t.getHandlerFunction()==='taggingJob') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('taggingJob').timeBased().everyHours(1).create();
  return 'Tagging trigger installed: taggingJob runs hourly and tags newly conducted meetings.';
}

// ---- Run from the editor ----
function TAG_run()         { ensureTagHeaders(); return tagUntaggedMeetings(10); }   // manual test (tags up to 10)
function TAG_installAuto() { ensureTagHeaders(); return installTaggingTrigger(); }   // hourly auto-tagging

