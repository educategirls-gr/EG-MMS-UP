// ------------------------------------------------------------
//  EMPLOYEE MASTER (public) - name/designation/district/block only
//  (no email/role). Powers the coverage & active/inactive reports.
// ------------------------------------------------------------
function getEmployeeMaster() {
  try {
    var cacheKey = 'empMaster';
    var hit = cGet(cacheKey);
    if (hit) return hit;
    var ss    = SpreadsheetApp.openById(SPREADSHEET_ID);
    var sheet = ss.getSheetByName(EMPLOYEE_SHEET);
    var out   = { success: true, employees: [] };
    if (sheet) {
      var data = sheet.getDataRange().getValues();
      // Cols: District(0) Block(1) Name(2) Designation(3) Email(4) Role(5) Zone(6)
      for (var i = 1; i < data.length; i++) {
        var name = (data[i][2] || '').toString().trim();
        if (!name) continue;
        out.employees.push({
          name:        name,
          designation: (data[i][3] || '').toString().trim(),
          district:    (data[i][0] || '').toString().trim(),
          block:       (data[i][1] || '').toString().trim()
        });
      }
    }
    cPut(cacheKey, out, C_TTL_DROP);
    return out;
  } catch(err) { return { success: false, message: err.message }; }
}

function getReportData() {
  try {
    var cacheKey = 'reportData';
    var hit = cGet(cacheKey);
    if (hit) return hit;

    var ss  = SpreadsheetApp.openById(SPREADSHEET_ID);

    // email → block map
    var emp = ss.getSheetByName(EMPLOYEE_SHEET);
    var blockMap = {};
    if (emp) {
      var ed = (sheetRows_(EMPLOYEE_SHEET) || []);
      for (var i = 1; i < ed.length; i++) {
        var em = (ed[i][4] || '').toString().trim().toLowerCase();
        if (em) blockMap[em] = (ed[i][1] || '').toString().trim(); // B = Block
      }
    }
    var left = leftBlocks_();   // people who have left: their meetings keep their block
    function blk(email) {
      var k = (email || '').toString().trim().toLowerCase();
      return k in blockMap ? blockMap[k] : (left[k] ? left[k].last : '');
    }

    var meetings = [];

    // 1. Plan Meetings - Planned / Follow-up only
    var plan = ss.getSheetByName(MEETINGS_SHEET);
    if (plan) {
      var pd = (sheetRows_(MEETINGS_SHEET) || []);
      for (var a = 1; a < pd.length; a++) {
        if (!pd[a][0]) continue;
        var st = (pd[a][13] || 'Planned').toString();
        if (st !== 'Planned' && st !== 'Follow-up') continue;
        meetings.push({
          meetingId:(pd[a][0]||'').toString(), district:(pd[a][1]||'').toString(),
          block: blk(pd[a][4]), employeeName:(pd[a][2]||'').toString(), post:(pd[a][3]||'').toString(),
          status: st, date: fmtDateVal(pd[a][5]), conductDate:'',
          meetingType:(pd[a][8]||'').toString(), stakeholderName:(pd[a][9]||'').toString(),
          stakeholderPost:(pd[a][10]||'').toString(), stakeholderBlock:(pd[a][COL_PLAN_SKBLOCK-1]||'').toString(), purpose:(pd[a][11]||'').toString(),
          momUrl:'', photoUrl:'', colleagueName:(pd[a][17]||'').toString()
        });
      }
    }

    // 2. Conducted
    var cS = ss.getSheetByName(CONDUCTED_SHEET);
    if (cS) {
      var cd = (sheetRows_(CONDUCTED_SHEET) || []);
      for (var b = 1; b < cd.length; b++) {
        if (!cd[b][0]) continue;
        meetings.push({
          meetingId:(cd[b][0]||'').toString(), district:(cd[b][1]||'').toString(),
          block: blk(cd[b][4]), employeeName:(cd[b][2]||'').toString(), post:(cd[b][3]||'').toString(),
          status:'Conducted', date: fmtDateVal(cd[b][13]), conductDate: fmtDateVal(cd[b][13]),
          meetingType:(cd[b][8]||'').toString(), stakeholderName:(cd[b][9]||'').toString(),
          stakeholderPost:(cd[b][10]||'').toString(), stakeholderBlock:(cd[b][COL_CON_SKBLOCK-1]||'').toString(), outcome:(cd[b][COL_CON_OUTCOME-1]||'').toString(), purpose:(cd[b][11]||'').toString(),
          momUrl:(cd[b][17]||'').toString(), photoUrl:(cd[b][16]||'').toString(),
          govtMom:(cd[b][21]||'').toString(),
          priority:(cd[b][22]||'').toString(), flag:(cd[b][23]||'').toString(), nextAction:(cd[b][24]||'').toString(),
          escalate:(cd[b][25]||'').toString(), category:(cd[b][26]||'').toString(),
          colleagueName:(cd[b][18]||'').toString()
        });
      }
    }

    // 3. Postponed. The tab is a history that nothing is ever removed from, so a
    //    postponed plan that was later deleted is left out: District Reports
    //    went on showing 13 pending after the cleanup of 24 Nov 2026.
    var stillThere = {}, planRows = sheetRows_(MEETINGS_SHEET) || [];
    for (var pI = 1; pI < planRows.length; pI++) stillThere[(planRows[pI][0] || '').toString().trim()] = 1;
    var xS = ss.getSheetByName(POSTPONED_SHEET);
    if (xS) {
      var xd = (sheetRows_(POSTPONED_SHEET) || []);
      for (var c = 1; c < xd.length; c++) {
        if (!xd[c][0]) continue;
        if (planRows.length > 1 && !stillThere[xd[c][0].toString().trim()]) continue;
        meetings.push({
          meetingId:(xd[c][0]||'').toString(), district:(xd[c][1]||'').toString(),
          block: blk(xd[c][3]), employeeName:(xd[c][2]||'').toString(), post:'',
          status:'Postponed', date: fmtDateVal(xd[c][8] || xd[c][7]), conductDate:'',
          meetingType:'', stakeholderName:(xd[c][4]||'').toString(),
          stakeholderPost:(xd[c][5]||'').toString(), purpose:(xd[c][6]||'').toString(),
          momUrl:'', photoUrl:'', colleagueName:''
        });
      }
    }

    // 4. Cancelled
    var zS = ss.getSheetByName(CANCELLED_SHEET);
    if (zS) {
      var zd = (sheetRows_(CANCELLED_SHEET) || []);
      for (var d = 1; d < zd.length; d++) {
        if (!zd[d][0]) continue;
        meetings.push({
          meetingId:(zd[d][0]||'').toString(), district:(zd[d][1]||'').toString(),
          block: blk(zd[d][4]), employeeName:(zd[d][2]||'').toString(), post:(zd[d][3]||'').toString(),
          status:'Cancelled', date: fmtDateVal(zd[d][5]), conductDate:'',
          meetingType:(zd[d][8]||'').toString(), stakeholderName:(zd[d][9]||'').toString(),
          stakeholderPost:(zd[d][10]||'').toString(), stakeholderBlock:(zd[d][COL_PLAN_SKBLOCK-1]||'').toString(), purpose:(zd[d][11]||'').toString(),
          momUrl:'', photoUrl:'', colleagueName:(zd[d][13]||'').toString()
        });
      }
    }

    // One meeting, one row. These four sheets are event logs, not one ledger:
    // a meeting postponed and then held is written in both, and until the
    // duplicate guards went in, a save that never reported back could leave two
    // conducted rows for the same meeting. Counting them flat made the portal's
    // district, team and stakeholder pages disagree with its own Overview,
    // which reads the current state of each meeting from the plan sheet.
    // Department from the plan row, or else the conducted row. The Postponed tab
    // has no meeting type and no official's block; the plan row has both.
    var deptOf = {}, planOf = {};
    [[MEETINGS_SHEET, COL_PLAN_DEPT], [CONDUCTED_SHEET, COL_CON_DEPT]].forEach(function(x) {
      var rows = sheetRows_(x[0]) || [];
      for (var r = 1; r < rows.length; r++) {
        var did = (rows[r][0] || '').toString().trim(), dv = (rows[r][x[1] - 1] || '').toString().trim();
        if (did && dv && !deptOf[did]) deptOf[did] = dv;
        if (did && x[0] === MEETINGS_SHEET && !planOf[did]) planOf[did] = rows[r];
      }
    });
    meetings.forEach(function(m) {
      var mid = (m.meetingId || '').toString().trim(), pRow = planOf[mid];
      m.department = deptOf[mid] || '';
      if (pRow && m.status === 'Postponed') {
        if (!m.meetingType)      m.meetingType      = (pRow[8] || '').toString();
        if (!m.stakeholderBlock) m.stakeholderBlock = (pRow[COL_PLAN_SKBLOCK - 1] || '').toString();
      }
      m.meetingType = meetingTypeOf_(m.meetingType);   // the old names under the new one
    });
    var STATUS_RANK = { 'Conducted':4, 'Cancelled':3, 'Postponed':2, 'Follow-up':1, 'Planned':1 };
    var byId = {}, idOrder = [];
    meetings.forEach(function(m) {
      var id = (m.meetingId || '').toString().trim();
      if (!id) return;
      if (!byId[id]) { byId[id] = m; idOrder.push(id); return; }
      // The furthest a meeting actually got wins. Between two rows at the same
      // stage the later one wins, which is the corrected note when an officer
      // wrote it twice.
      if ((STATUS_RANK[m.status] || 0) >= (STATUS_RANK[byId[id].status] || 0)) byId[id] = m;
    });
    meetings = idOrder.map(function(id) { return byId[id]; });

    var out = { success: true, meetings: meetings };
    cPut(cacheKey, out, C_TTL_LIVE);
    return out;
  } catch(err) { return { success:false, message: err.message }; }
}

function getDistrictReport(district) {
  try {
    if (!district) return { success: false, message: 'District required.' };
    var ss       = SpreadsheetApp.openById(SPREADSHEET_ID);
    var distLow  = district.trim().toLowerCase();

    // ── Totals from Plan Meetings ──────────────────────────────
    var planSheet = ss.getSheetByName(MEETINGS_SHEET);
    var totals    = { total:0, conducted:0, planned:0, cancelled:0, postponed:0 };
    if (planSheet && planSheet.getLastRow() > 1) {
      var pd = planSheet.getDataRange().getValues();
      for (var i = 1; i < pd.length; i++) {
        if ((pd[i][1]||'').toString().trim().toLowerCase() !== distLow) continue;
        totals.total++;
        var st = (pd[i][13]||'Planned').toString().trim().toLowerCase();
        if      (st === 'conducted') totals.conducted++;
        else if (st === 'planned')   totals.planned++;
        else if (st === 'cancelled') totals.cancelled++;
        else if (st === 'postponed') totals.postponed++;
      }
    }

    // ── Conducted Meetings (full detail) ──────────────────────
    var cSheet   = ss.getSheetByName(CONDUCTED_SHEET);
    var conducted = [];
    var postMap   = {}; // post → { count, empMap: { name→count } }

    if (cSheet && cSheet.getLastRow() > 1) {
      var cd = cSheet.getDataRange().getValues();
      for (var ci = 1; ci < cd.length; ci++) {
        if ((cd[ci][1]||'').toString().trim().toLowerCase() !== distLow) continue;

        var emp  = (cd[ci][2]  || '').toString().trim();
        var post = (cd[ci][3]  || '').toString().trim();

        // post-wise map
        if (!postMap[post]) postMap[post] = { count:0, empMap:{} };
        postMap[post].count++;
        postMap[post].empMap[emp] = (postMap[post].empMap[emp] || 0) + 1;

        conducted.push({
          meetingId:       (cd[ci][0]  || '').toString(),
          employeeName:    emp,
          post:            post,
          conductDate:     fmtDateVal(cd[ci][13]),
          stakeholderName: (cd[ci][9]  || '').toString(),
          stakeholderPost: (cd[ci][10] || '').toString(),
          purpose:         (cd[ci][11] || '').toString(),
          meetingType:     (cd[ci][8]  || '').toString(),
          momUrl:          (cd[ci][17] || '').toString(),
          photoUrl:        (cd[ci][16] || '').toString(),
          colleagueName:   (cd[ci][18] || '').toString()
        });
      }
    }

    // sort conducted: newest first
    conducted.sort(function(a,b){ return b.conductDate.localeCompare(a.conductDate); });

    // build byPost array
    var byPost = [];
    for (var p in postMap) {
      var emps = [];
      for (var en in postMap[p].empMap) emps.push({ name:en, count:postMap[p].empMap[en] });
      emps.sort(function(a,b){ return b.count - a.count; });
      byPost.push({ post:p, count:postMap[p].count, employees:emps });
    }
    byPost.sort(function(a,b){ return b.count - a.count; });

    return {
      success:   true,
      district:  district,
      totals:    totals,
      byPost:    byPost,
      conducted: conducted
    };
  } catch(err) {
    return { success: false, message: err.message };
  }
}

// ------------------------------------------------------------
//  ALL CONDUCTED REPORTS - paginated list for dashboard
//  State user sees all districts; others see own district only
// ------------------------------------------------------------
function getAllReports(email) {
  try {
    var repKey = 'rep_' + email.trim().toLowerCase();
    var repHit = cGet(repKey);
    if (repHit) return repHit;

    var ss        = SpreadsheetApp.openById(SPREADSHEET_ID);
    var userEmail = email.trim().toLowerCase();

    var cSheet = ss.getSheetByName(CONDUCTED_SHEET);
    if (!cSheet || cSheet.getLastRow() <= 1) return { success: true, reports: [] };

    var cd      = cSheet.getDataRange().getValues();
    var reports = [];
    for (var i = 1; i < cd.length; i++) {
      // Show only this user's own conducted meetings (col 4 = employee email)
      var rowEmail = (cd[i][4] || '').toString().trim().toLowerCase();
      if (rowEmail !== userEmail) continue;
      var dist = (cd[i][1] || '').toString().trim();
      reports.push({
        meetingId:       (cd[i][0]  || '').toString(),
        district:        dist,
        employeeName:    (cd[i][2]  || '').toString(),
        post:            (cd[i][3]  || '').toString(),
        originalDate:    fmtDateVal(cd[i][5]),
        meetingType:     (cd[i][8]  || '').toString(),
        stakeholderName: (cd[i][9]  || '').toString(),
        stakeholderPost: (cd[i][10] || '').toString(),
        purpose:         (cd[i][11] || '').toString(),
        conductDate:     fmtDateVal(cd[i][13]),
        keyPoints:       (cd[i][15] || '').toString(),
        momUrl:          (cd[i][17] || '').toString(),
        photoUrl:        (cd[i][16] || '').toString(),
        colleagueName:   (cd[i][18] || '').toString(),
        colleaguePost:   (cd[i][19] || '').toString()
      });
    }
    // Newest first
    reports.sort(function(a, b) { return b.conductDate.localeCompare(a.conductDate); });
    var repResult = { success: true, reports: reports };
    cPut(repKey, repResult, C_TTL_LIVE);
    return repResult;
  } catch(err) {
    return { success: false, message: err.message };
  }
}

// ------------------------------------------------------------
//  EMPLOYEE LOOKUP
// ------------------------------------------------------------
// ------------------------------------------------------------
//  DASHBOARD STATS - cards & reports data
// ------------------------------------------------------------
// ── Analytics inside the app, cut to the person's districts ─────────────
// As in Rajasthan (Alok, 27 Dec 2026). With scoped=1 and a token the three
// portal calls answer for the signed-in person only: their district plus any
// additional ones (column H) for District and Field, the zone for a Zone
// lead, everything for State. Their own meetings filed elsewhere (a State-
// level district such as LUCKNOW) count too. The open portal, report.html on
// its own, is unchanged and still shows everything.
// A block officer (Field) sees their own block(s) only, the
// same rule as Block Meetings: the official sits in one of their blocks
// (Stakeholder Block) or the officer who holds it works there, plus their own
// meetings wherever filed. A Field row with no block keeps the district view.
// District leads still see every block of their districts, State everything.
var VIEW_SCOPED_ACTIONS = { getDashboardStats: 1, getReportData: 1, getEmployeeMaster: 1 };
function viewScope_(session) {
  var role = (session && session.role || '').toString();
  if (role === 'State') return null;   // the whole state
  var ds = [];
  if (role === 'Zone') ds = (ZONE_DISTRICTS[findZoneKey_(session.zone || '')] || []).slice();
  else ds = (session.districts && session.districts.length) ? session.districts.slice() : [session.district];
  var set = {}, names = [];
  ds.forEach(function(d) {
    var k = normDist_(d);
    if (k && !set[k]) { set[k] = 1; names.push(d.toString().trim()); }
  });
  var email = (session.email || '').toString().trim().toLowerCase(), blocks = null, blockNames = [];
  if (role === 'Field') {
    // The sheet, not the sign-in: a block changed in Employee_DB counts at once.
    var me = getEmployeeByEmail(email) || session;
    var bs = blockSet_(empBlocks_(me) || session.block);
    if (Object.keys(bs).length) {
      blocks = bs; blockNames = Object.keys(bs);
      // Someone with blocks in two districts sees both.
      empDistricts_(me).forEach(function(d) {
        var dk = normDist_(d);
        if (dk && !set[dk]) { set[dk] = 1; names.push(d); }
      });
    }
  }
  return { districts: set, names: names, email: email, blocks: blocks, blockNames: blockNames };
}
// skBlock: the official's block. offBlock: the block(s) of the officer who
// holds the meeting, as Employee_DB has them (comma list).
function inBlockScope_(scope, skBlock, offBlock) {
  if (!scope || !scope.blocks) return true;
  if (scope.blocks[blockKey_(skBlock)]) return true;
  var ob = blockSet_(offBlock);
  for (var k in ob) if (scope.blocks[k]) return true;
  return false;
}
function inViewScope_(scope, district, email, skBlock, offBlock) {
  if (!scope) return true;
  if (email && email.toString().trim().toLowerCase() === scope.email) return true;   // their own, wherever filed
  if (!scope.districts[normDist_(district)]) return false;
  return inBlockScope_(scope, skBlock, offBlock);
}
// The portal's meeting list carries no email, so who holds a meeting is found
// by its id in the plan and conducted rows: the person's own ones, and for a
// block view all the blocks of the officer (the list itself names only one).
function meetingOfficers_() {
  var ids = {};
  [MEETINGS_SHEET, CONDUCTED_SHEET].forEach(function(name) {
    var rows = sheetRows_(name) || [];
    for (var i = 1; i < rows.length; i++) {
      var who = (rows[i][4] || '').toString().trim().toLowerCase();
      if (!who) continue;
      var id = (rows[i][0] || '').toString().trim(), had = ids[id] || (ids[id] = []);
      if (had.indexOf(who) < 0) had.push(who);
    }
  });
  return ids;
}
function scopeReportData_(full, scope) {
  if (!full || full.success === false || !scope) return full;
  var heldBy = meetingOfficers_(), offBlocks = scope.blocks ? officerBlockMap_() : {}, out = {};
  for (var k in full) out[k] = full[k];
  out.meetings = (full.meetings || []).filter(function(m) {
    var who = heldBy[(m.meetingId || '').toString().trim()] || [];
    if (who.indexOf(scope.email) >= 0) return true;
    var offB = who.map(function(w) { return offBlocks[w] || ''; }).filter(String).join(',');
    return !!scope.districts[normDist_(m.district)] && inBlockScope_(scope, m.stakeholderBlock, offB || m.block);
  });
  out.scope = scope.names;
  if (scope.blocks) out.scopeBlocks = scope.blockNames;
  return out;
}
function scopeEmployees_(full, scope) {
  if (!full || full.success === false || !scope) return full;
  var out = {};
  for (var k in full) out[k] = full[k];
  out.employees = (full.employees || []).filter(function(e) {
    return !!scope.districts[normDist_(e.district)] && inBlockScope_(scope, '', e.block);
  });
  out.scope = scope.names;
  if (scope.blocks) out.scopeBlocks = scope.blockNames;
  return out;
}

function getDashboardStats(email, allDistricts, activeDistrict, scope) {
  try {
    var statKey = 'stats_' + email.trim().toLowerCase() + '_' + (allDistricts ? '1' : '0') + '_' + (activeDistrict || '').toString().trim().toLowerCase();
    // A scoped answer is not kept: a save in the district clears only the
    // saver's keys, and the lead must see it at once. The rows themselves come
    // from the shared sheet copies, so working it out again is quick.
    var statHit = scope ? null : cGet(statKey);
    if (statHit) return statHit;

    var ss  = SpreadsheetApp.openById(SPREADSHEET_ID);
    var emp = getEmployeeByEmail(email);
    var userRole     = emp ? (emp.role     || 'Field') : 'Field';
    // activeDistrict (from the switcher) overrides the user's primary when filtering
    var userDistrict = (activeDistrict || (emp ? emp.district : '') || '').toString();
    var isState      = !scope && (allDistricts || (userRole === 'State'));
    var offBlocks = (scope && scope.blocks) ? officerBlockMap_() : null;   // email -> officer's block(s)
    function keepRow(dist, rowEmail, skBlock) {
      if (scope) return inViewScope_(scope, dist, rowEmail, skBlock,
                                     offBlocks ? offBlocks[(rowEmail || '').toString().trim().toLowerCase()] : '');
      return isState || normDist_(dist) === normDist_(userDistrict);
    }

    // ── Plan Meetings ──────────────────────────────────────────
    var planSheet = ss.getSheetByName(MEETINGS_SHEET);
    var planData  = (planSheet && planSheet.getLastRow() > 1) ? (sheetRows_(MEETINGS_SHEET) || []) : [];

    var distMap = {};   // district → {total,conducted,planned,cancelled,postponed}
    var typeMap = {};
    var purpMap = {};
    var deptMap = {}, deptNone = 0;   // department → {total,conducted}; meetings without one
    var monthMap= {};   // "MMM YYYY" → conducted count
    // A meeting is counted in the month it was held. The plan row
    // keeps the date it was planned for, so one planned for 30 Nov and held on
    // 2 Dec was shown under November, and the Overview's month bar did not
    // match the meetings listed when it is opened. The conducted row's date is
    // used when there is one (the later row when there are two, as in
    // getReportData); a plan row without one keeps its own date.
    var lastRow = {};      // meeting → its last conducted row; a second row is not a second meeting
    var heldMonth = {}, heldRows = sheetRows_(CONDUCTED_SHEET) || [];
    for (var hm = 1; hm < heldRows.length; hm++) {
      var hId = (heldRows[hm][0] || '').toString().trim(), hDate = fmtDateVal(heldRows[hm][13]).split(' ');
      if (hId && hDate.length === 3) heldMonth[hId] = hDate[1] + ' ' + hDate[2];
      if (hId) lastRow[hId] = hm;
    }

    for (var i = 1; i < planData.length; i++) {
      var row    = planData[i];
      var dist   = (row[1]  || '').toString().trim();
      var status = (row[13] || 'Planned').toString().trim().toLowerCase();
      var type   = meetingTypeOf_(row[8]);
      var purp   = (row[11] || '').toString().trim();
      var dateV  = row[5];

      if (!keepRow(dist, row[4], row[COL_PLAN_SKBLOCK - 1])) continue;

      var dKey = dist.charAt(0).toUpperCase() + dist.slice(1).toLowerCase();
      if (!distMap[dKey]) distMap[dKey] = {total:0,conducted:0,planned:0,cancelled:0,postponed:0};
      distMap[dKey].total++;
      if      (status === 'conducted') distMap[dKey].conducted++;
      // A follow-up is a planned meeting that came out of an earlier one. It was
      // counted in the total but in none of the four buckets, so the cards on
      // the portal added up to eleven less than the total they sat under.
      else if (status === 'planned' || status === 'follow-up') distMap[dKey].planned++;
      else if (status === 'cancelled') distMap[dKey].cancelled++;
      else if (status === 'postponed') distMap[dKey].postponed++;

      if (type) typeMap[type] = (typeMap[type] || 0) + 1;
      if (purp) purpMap[purp] = (purpMap[purp] || 0) + 1;
      var dept = (row[COL_PLAN_DEPT - 1] || '').toString().trim();
      if (dept) {
        if (!deptMap[dept]) deptMap[dept] = { total:0, conducted:0 };
        deptMap[dept].total++;
        if (status === 'conducted') deptMap[dept].conducted++;
      } else deptNone++;

      var held = status === 'conducted' ? heldMonth[(row[0] || '').toString().trim()] : '';
      if (held) monthMap[held] = (monthMap[held] || 0) + 1;
      else if (status === 'conducted' && dateV) {
        var d = new Date(dateV);
        if (!isNaN(d)) {
          var mk = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()] + ' ' + d.getFullYear();
          monthMap[mk] = (monthMap[mk] || 0) + 1;
        }
      }
    }

    // totals
    var totals = {total:0, conducted:0, planned:0, cancelled:0, postponed:0};
    var distArr = [];
    for (var d2 in distMap) {
      var dm = distMap[d2];
      totals.total     += dm.total;
      totals.conducted += dm.conducted;
      totals.planned   += dm.planned;
      totals.cancelled += dm.cancelled;
      totals.postponed += dm.postponed;
      distArr.push({name:d2, total:dm.total, conducted:dm.conducted, planned:dm.planned, cancelled:dm.cancelled, postponed:dm.postponed});
    }
    distArr.sort(function(a,b){ return a.name.localeCompare(b.name); });

    // type array
    var typeArr = [];
    for (var t in typeMap) typeArr.push({name:t, count:typeMap[t]});
    typeArr.sort(function(a,b){ return b.count - a.count; });

    // purpose array
    var purpArr = [];
    for (var p in purpMap) purpArr.push({name:p, count:purpMap[p]});
    purpArr.sort(function(a,b){ return b.count - a.count; });

    // department array, most conducted first
    var deptArr = [];
    for (var dp in deptMap) deptArr.push({ name:dp, total:deptMap[dp].total, conducted:deptMap[dp].conducted });
    deptArr.sort(function(a,b){ return (b.conducted - a.conducted) || (b.total - a.total) || a.name.localeCompare(b.name); });

    // month trend (last 6)
    var monthArr = [];
    for (var m in monthMap) monthArr.push({month:m, count:monthMap[m]});

    // ── Conducted Meetings - enriched stats + recent ──────────────
    var cSheet      = ss.getSheetByName(CONDUCTED_SHEET);
    var recent      = [];
    var empSet      = {};     // unique employee names
    var stkPostMap  = {};     // stakeholder post → count
    var dtfCount    = 0;      // Group Meeting conducted
    var momReady    = 0;      // meetings with MoM doc link

    if (cSheet && cSheet.getLastRow() > 1) {
      var cd = (sheetRows_(CONDUCTED_SHEET) || []);
      // Forward pass - collect stats
      for (var ci = 1; ci < cd.length; ci++) {
        var cr      = cd[ci];
        var cdist   = (cr[1]||'').toString().trim();
        if (!keepRow(cdist, cr[4], cr[COL_CON_SKBLOCK - 1])) continue;
        if (lastRow[(cr[0] || '').toString().trim()] !== ci) continue;
        var cEmp    = (cr[2] ||'').toString().trim();
        var cType   = meetingTypeOf_(cr[8]);
        var cStkP   = (cr[10]||'').toString().trim();
        var cMom    = (cr[17]||'').toString().trim();
        if (cEmp)  empSet[cEmp] = true;
        if (cStkP) stkPostMap[cStkP] = (stkPostMap[cStkP] || 0) + 1;
        if (cType.toLowerCase().indexOf('group') !== -1) dtfCount++;
        if (cMom)  momReady++;
      }
      // Reverse pass - collect recent 8
      for (var ri = cd.length - 1; ri >= 1 && recent.length < 8; ri--) {
        var rr    = cd[ri];
        if (lastRow[(rr[0] || '').toString().trim()] !== ri) continue;   // blank rows and second rows are not meetings
        var rdist = (rr[1]||'').toString().trim();
        if (!keepRow(rdist, rr[4], rr[COL_CON_SKBLOCK - 1])) continue;
        recent.push({
          meetingId:       (rr[0] ||'').toString(),
          district:        (rr[1] ||'').toString(),
          employeeName:    (rr[2] ||'').toString(),
          post:            (rr[3] ||'').toString(),
          stakeholderName: (rr[9] ||'').toString(),
          stakeholderPost: (rr[10]||'').toString(),
          department:      (rr[COL_CON_DEPT-1]||'').toString(),
          purpose:         (rr[11]||'').toString(),
          meetingType:     meetingTypeOf_(rr[8]),
          conductDate:     fmtDateVal(rr[13])
        });
      }
    }

    // Top stakeholder post
    var topStkPost = '-'; var topStkCount = 0;
    for (var sp in stkPostMap) {
      if (stkPostMap[sp] > topStkCount) { topStkCount = stkPostMap[sp]; topStkPost = sp; }
    }

    var statsResult = {
      success:             true,
      role:                userRole,
      district:            userDistrict,
      totals:              totals,
      districts:           distArr,
      byType:              typeArr,
      byPurpose:           purpArr,
      byDepartment:        deptArr,
      deptNotRecorded:     deptNone,
      monthTrend:          monthArr,
      recentConducted:     recent,
      activeEmployees:     Object.keys(empSet).length,
      dtfSessions:         dtfCount,
      momReady:            momReady,
      topStakeholderPost:  topStkPost,
      topStakeholderCount: topStkCount
    };
    if (scope) { statsResult.scope = scope.names; if (scope.blocks) statsResult.scopeBlocks = scope.blockNames; return statsResult; }
    cPut(statKey, statsResult, C_TTL_LIVE);
    return statsResult;
  } catch(err) {
    return { success: false, message: err.message };
  }
}

// ------------------------------------------------------------
//  INSERT SAMPLE DATA - run once from GAS editor
// ------------------------------------------------------------
function insertSampleData() {
  var ss        = SpreadsheetApp.openById(SPREADSHEET_ID);
  var planSheet = ss.getSheetByName(MEETINGS_SHEET);
  var condSheet = ss.getSheetByName(CONDUCTED_SHEET);
  var cancSheet = ss.getSheetByName('Cancelled Meetings');

  if (!planSheet || !condSheet) { Logger.log('Sheets not found'); return; }

  var now = new Date();
  function ts(d) { return d.toLocaleString('en-IN'); }

  // ─── SAMPLE PLAN MEETINGS ─────────────────────────────────────
  // Cols: MtgID, District, EmpName, Post, Email, Date, Time, Duration,
  //       Type, StkName, StkPost, Purpose, Agenda, Status, ...SubmittedAt
  var planRows = [
    // HARDOI
    ['MTG-S-H01','Hardoi','Uday Raj','District Impact Specialist','uday.raj@educategirls.ngo','2026-04-10','10:00 AM','1 hr','One-on-One','Rajesh Kumar Verma','BSA','Review Meeting','Quarterly review of enrollment and retention data','Conducted','','','','','','01/04/2026, 9:00:00 am'],
    ['MTG-S-H02','Hardoi','Rahul Kumar','District Program Officer','rahul.kumar3@educategirls.ngo','2026-04-15','11:00 AM','45 min','One-on-One','Dr. Sunita Pathak','DIET Principal','Enrollment','Discuss strategies for out-of-school girl enrollment','Conducted','','','','Manvendra Mishra','District Program Officer','02/04/2026, 10:00:00 am'],
    ['MTG-S-H03','Hardoi','Manvendra Mishra','District Program Officer','manvendra.mishra@educategirls.ngo','2026-05-05','3:00 PM','30 min','One-on-One','Anil Tiwari','District Collector','Introductory Meeting','Initial introduction and EG program briefing','Conducted','','','','','','20/04/2026, 2:00:00 pm'],
    ['MTG-S-H04','Hardoi','Shivangi Verma','District Program Training Officer','shivangi.verma1@educategirls.ngo','2026-05-28','10:00 AM','2 hr','Group Meeting','Smt. Priya Agarwal','ABSA','DTF','Block-level training facilitation with ABSAs','Planned','','','','Rahul Kumar','District Program Officer','22/04/2026, 9:00:00 am'],
    ['MTG-S-H05','Hardoi','Uday Raj','District Impact Specialist','uday.raj@educategirls.ngo','2026-04-20','2:00 PM','1 hr','One-on-One','Vinod Sharma','CDO','Retention','Retention strategies for upper primary girls - Cancelled due to officer unavailability','Cancelled','','','Officer on leave','','','10/04/2026, 3:00:00 pm'],
    ['MTG-S-H06','Hardoi','Manvendra Mishra','District Program Officer','manvendra.mishra@educategirls.ngo','2026-05-18','11:30 AM','1 hr','Dept. Review','Ram Kishore','JD','MPR Submission','Submit monthly progress report and discuss targets','Conducted','','','','Uday Raj','District Impact Specialist','15/05/2026, 10:00:00 am'],

    // FATEHPUR
    ['MTG-S-F01','Fatehpur','Shubham Yadav','District Impact Specialist','shubham.yadav@educategirls.ngo','2026-04-12','10:30 AM','1 hr','One-on-One','Pramod Srivastava','BSA','MPR Submission','Monthly progress report submission and follow-up','Conducted','','','','Deepak Dixit','District Program Officer','05/04/2026, 9:00:00 am'],
    ['MTG-S-F02','Fatehpur','Deepak Dixit','District Program Officer','deepak.dixit@educategirls.ngo','2026-04-18','11:00 AM','1 hr','One-on-One','Dr. Kavita Mishra','DIET Principal','Review Meeting','Mid-year review of learning outcomes and teacher training','Conducted','','','','','','08/04/2026, 10:00:00 am'],
    ['MTG-S-F03','Fatehpur','Pushpendra Singh','District Program Training Officer','pushpendra.singh@educategirls.ngo','2026-04-25','9:00 AM','3 hr','Group Meeting','Anil Jaiswal','ABSA','DTF','Cluster-level training on learning assessment tools','Conducted','','','','Shubham Yadav','District Impact Specialist','12/04/2026, 8:00:00 am'],
    ['MTG-S-F04','Fatehpur','Ashish Rai','District Operational Assistant Lead','ashish.rai@educategirls.ngo','2026-05-30','10:00 AM','45 min','One-on-One','Smt. Rekha Devi','District Collector','Enrollment','Enrollment drive planning for new academic year','Planned','','','','','','18/04/2026, 9:00:00 am'],
    ['MTG-S-F05','Fatehpur','Shubham Yadav','District Impact Specialist','shubham.yadav@educategirls.ngo','2026-05-02','4:00 PM','30 min','One-on-One','Ajay Tripathi','CDO','Invitation','Invite CDO for EG annual review event','Cancelled','','','Event postponed','','','25/04/2026, 3:00:00 pm'],
    ['MTG-S-F06','Fatehpur','Deepak Dixit','District Program Officer','deepak.dixit@educategirls.ngo','2026-05-15','11:00 AM','1 hr','One-on-One','Suresh Patel','DC-Training','Learning','Discussion on training calendar and capacity building','Conducted','','','','','','05/05/2026, 10:00:00 am'],

    // GONDA
    ['MTG-S-G01','Gonda','Atul Pandey','District Impact Specialist','atul.pandey@educategirls.ngo','2026-04-08','10:00 AM','1 hr','One-on-One','Krishna Nand Yadav','BSA','Review Meeting','Review of EG program KPIs and district targets','Conducted','','','','Ashish Kumar Singh','District Program Officer','01/04/2026, 9:00:00 am'],
    ['MTG-S-G02','Gonda','Ashish Kumar Singh','District Program Officer','ashishkumar.singh1@educategirls.ngo','2026-04-22','11:30 AM','45 min','One-on-One','Dr. Reena Verma','DIET Principal','Enrollment','DIET-EG collaboration for out-of-school girl data','Conducted','','','','','','10/04/2026, 10:00:00 am'],
    ['MTG-S-G03','Gonda','Vedprakash Yadav','District Program Officer','vedprakash.Yadav@educategirls.ngo','2026-05-27','3:00 PM','1 hr','One-on-One','Suresh Prasad','District Collector','Introductory Meeting','EG program introduction and support request','Planned','','','','','','20/04/2026, 2:00:00 pm'],
    ['MTG-S-G04','Gonda','Arvind Kumar Yadav','Training Senior Specialist','arvind.yadav@educategirls.ngo','2026-05-01','9:00 AM','4 hr','Group Meeting','Ramesh Misra','ABSA','DTF','Training on NIPUN assessment and learning level improvement','Conducted','','','','Vedprakash Yadav','District Program Officer','22/04/2026, 8:00:00 am'],
    ['MTG-S-G05','Gonda','Atul Pandey','District Impact Specialist','atul.pandey@educategirls.ngo','2026-05-08','2:00 PM','30 min','One-on-One','Hari Om Mishra','JD','Retention','Discuss retention challenges at upper primary level','Cancelled','','','Meeting cancelled by stakeholder','','','30/04/2026, 1:00:00 pm'],
    ['MTG-S-G06','Gonda','Ashish Kumar Singh','District Program Officer','ashishkumar.singh1@educategirls.ngo','2026-05-20','10:30 AM','1 hr','Dept. Review','Om Prakash Tiwari','DC- Gender','MPR Submission','Gender data review and MPR submission','Conducted','','','','','','12/05/2026, 9:00:00 am'],

    // SITAPUR
    ['MTG-S-S01','Sitapur','Sumit Kumar','District Impact Specialist','sumit.kumar3@educategirls.ngo','2026-04-14','11:00 AM','1 hr','One-on-One','Awadhesh Yadav','BSA','MPR Submission','Submit district MPR and review block-wise progress','Conducted','','','','Vikrant Kumar','District Program Officer','06/04/2026, 10:00:00 am'],
    ['MTG-S-S02','Sitapur','Vikrant Kumar','District Program Officer','vikrant.kumar@educategirls.ngo','2026-05-06','10:00 AM','1 hr','One-on-One','Dr. Shashi Bala','DIET Principal','Review Meeting','Review of DIET training effectiveness on EG teachers','Conducted','','','','','','28/04/2026, 9:00:00 am'],
    ['MTG-S-S03','Sitapur','Mohd Shadab Ansari','District Program Officer','shadab.ansari@educategirls.ngo','2026-05-12','3:30 PM','45 min','One-on-One','Vinay Kumar Gupta','District Collector','Enrollment','Enrollment campaign planning for 2026-27','Conducted','','','','','','05/05/2026, 3:00:00 pm'],
    ['MTG-S-S04','Sitapur','Sashi Prakash','District Program Training Officer','shashi.patel@educategirls.ngo','2026-05-29','9:00 AM','3 hr','Group Meeting','Geeta Devi','ABSA','DTF','Pre-session training for ABSAs on new learning tools','Planned','','','','Sumit Kumar','District Impact Specialist','15/05/2026, 8:00:00 am'],
    ['MTG-S-S05','Sitapur','Sumit Kumar','District Impact Specialist','sumit.kumar3@educategirls.ngo','2026-04-28','4:00 PM','30 min','One-on-One','Ajeet Singh','CDO','Courtesy Meeting','Courtesy visit and program update to CDO','Cancelled','','','CDO transferred to another district','','','20/04/2026, 3:00:00 pm'],

    // BAHRAICH
    ['MTG-S-B01','Bahraich','Buddh Vilas','District Impact Specialist','buddh.vilas@educategirls.ngo','2026-04-16','10:00 AM','1 hr','One-on-One','Shyam Lal Gupta','BSA','Review Meeting','Annual review meeting - enrollment, retention, learning','Conducted','','','','Balwant Singh','District Operational Lead','08/04/2026, 9:00:00 am'],
    ['MTG-S-B02','Bahraich','Shyam Narayan Nath','District Program Officer','shyamnarayan.nath@educategirls.ngo','2026-05-26','11:00 AM','1 hr','One-on-One','Dr. Alka Jain','DIET Principal','Enrollment','Out-of-school girls data sharing with DIET','Planned','','','','','','18/04/2026, 10:00:00 am'],
    ['MTG-S-B03','Bahraich','Sanwara Vaishnav','District Program Training Officer','sanwara.vaishnav@educategirls.ngo','2026-05-04','9:00 AM','3 hr','Group Meeting','Deepak Kumar','ABSA','DTF','Training session on EG methodology and community mobilization','Conducted','','','','','','25/04/2026, 8:00:00 am'],
    ['MTG-S-B04','Bahraich','Balwant Singh','District Operational Lead','balwant.singh@educategirls.ngo','2026-04-30','2:00 PM','1 hr','One-on-One','Mohd. Azam Khan','District Collector','Introductory Meeting','Introductory meeting with new District Collector','Cancelled','','','New DC not yet joined charge','','','22/04/2026, 1:00:00 pm'],

    // SHAHJAHANPUR
    ['MTG-S-SJ1','Shahjahanpur','Indra Dev Tiwari','District Program Officer','indradev.tiwari@educategirls.ngo','2026-04-10','11:00 AM','1 hr','One-on-One','Surendra Bahadur Singh','BSA','MPR Submission','Monthly progress report submission - April','Conducted','','','','Ankit Kumar Dixit','District Program Officer','03/04/2026, 10:00:00 am'],
    ['MTG-S-SJ2','Shahjahanpur','Ankit Kumar Dixit','District Program Officer','ankit.dixit@educategirls.ngo','2026-04-23','10:30 AM','1 hr','One-on-One','Dr. Rama Kant','DIET Principal','Enrollment','Discuss enrollment targets and DIET support for EG program','Conducted','','','','','','14/04/2026, 9:00:00 am'],
    ['MTG-S-SJ3','Shahjahanpur','Chandra Mohan Sharma','District Program Training Officer','chandramohan.sharma@educategirls.ngo','2026-05-28','9:00 AM','4 hr','Group Meeting','Smt. Pushpa Singh','ABSA','DTF','District Training Facilitation - refresher session','Planned','','','','Indra Dev Tiwari','District Program Officer','20/04/2026, 8:00:00 am'],
    ['MTG-S-SJ4','Shahjahanpur','Vikas Kumar Tiwari','District Operational Assistant Lead','vikash.tiwari@educategirls.ngo','2026-05-07','3:00 PM','45 min','One-on-One','Ashutosh Verma','District Collector','Retention','Retention drive support request from district administration','Cancelled','','','Meeting rescheduled to next month','','','30/04/2026, 2:00:00 pm']
  ];

  // ─── SAMPLE CONDUCTED MEETINGS ────────────────────────────────
  // Cols: MtgID, Dist, EmpName, Post, Email, OrigDate, OrigTime, Duration,
  //       Type, StkName, StkPost, Purpose, Agenda, ConductDate, ConductTime,
  //       KeyPoints, PhotosFolder, MoMDoc, ColleagueName, ColleaguePost, ConductedAt
  var condRows = [
    ['MTG-S-H01','Hardoi','Uday Raj','District Impact Specialist','uday.raj@educategirls.ngo','2026-04-10','10:00 AM','1 hr','One-on-One','Rajesh Kumar Verma','BSA','Review Meeting','Quarterly review of enrollment and retention data','2026-04-10','10:45 AM','• Reviewed Q4 enrollment data - 87% target achieved\n• Discussed block-wise retention gaps in KPTG and SANDI\n• BSA agreed to issue circular for ABSA attendance in DTF sessions\n• Follow-up scheduled for May 15','','','','','10/04/2026, 11:50:00 am'],
    ['MTG-S-H02','Hardoi','Rahul Kumar','District Program Officer','rahul.kumar3@educategirls.ngo','2026-04-15','11:00 AM','45 min','One-on-One','Dr. Sunita Pathak','DIET Principal','Enrollment','Discuss strategies for out-of-school girl enrollment','2026-04-15','11:30 AM','• DIET will share block-wise OOS data by April 20\n• Principal agreed to conduct school-wise sensitization\n• EG to provide resource materials for DIET faculty\n• Joint visit to 3 schools planned for May','','','Manvendra Mishra','District Program Officer','15/04/2026, 12:05:00 pm'],
    ['MTG-S-H03','Hardoi','Manvendra Mishra','District Program Officer','manvendra.mishra@educategirls.ngo','2026-05-05','3:00 PM','30 min','One-on-One','Anil Tiwari','District Collector','Introductory Meeting','Initial introduction and EG program briefing','2026-05-05','3:15 PM','• DC appreciated EG program outcomes in Hardoi\n• Requested monthly update sheet for DC office\n• Discussed upcoming enrollment campaign - DC agreed to flag-off\n• Next meeting scheduled post elections','','','','','05/05/2026, 4:00:00 pm'],
    ['MTG-S-H06','Hardoi','Manvendra Mishra','District Program Officer','manvendra.mishra@educategirls.ngo','2026-05-18','11:30 AM','1 hr','Dept. Review','Ram Kishore','JD','MPR Submission','Submit monthly progress report and discuss targets','2026-05-18','12:00 PM','• April MPR submitted - 92% targets achieved\n• JD directed to improve learning outcomes data quality\n• EG team to share school-wise learning data by May 25\n• Monthly review mechanism to be strengthened','','','Uday Raj','District Impact Specialist','18/05/2026, 1:15:00 pm'],

    ['MTG-S-F01','Fatehpur','Shubham Yadav','District Impact Specialist','shubham.yadav@educategirls.ngo','2026-04-12','10:30 AM','1 hr','One-on-One','Pramod Srivastava','BSA','MPR Submission','Monthly progress report submission and follow-up','2026-04-12','11:00 AM','• March MPR accepted - strong enrollment numbers\n• BSA highlighted teacher absenteeism as key challenge\n• EG team to document school-wise attendance data\n• Follow-up on ABSA deployment in 3 blocks','','','Deepak Dixit','District Program Officer','12/04/2026, 12:00:00 pm'],
    ['MTG-S-F02','Fatehpur','Deepak Dixit','District Program Officer','deepak.dixit@educategirls.ngo','2026-04-18','11:00 AM','1 hr','One-on-One','Dr. Kavita Mishra','DIET Principal','Review Meeting','Mid-year review of learning outcomes and teacher training','2026-04-18','11:45 AM','• Learning assessment data reviewed - improvement in Grade 3-5\n• DIET agreed to include EG module in next BTC training\n• Principal to depute 2 DIET faculty for EG school visits\n• Collaborative workshop planned for June','','','','','18/04/2026, 12:30:00 pm'],
    ['MTG-S-F03','Fatehpur','Pushpendra Singh','District Program Training Officer','pushpendra.singh@educategirls.ngo','2026-04-25','9:00 AM','3 hr','Group Meeting','Anil Jaiswal','ABSA','DTF','Cluster-level training on learning assessment tools','2026-04-25','12:00 PM','• 18 ABSAs trained on NIPUN learning tools\n• Hands-on practice on assessment rubrics completed\n• All participants committed to weekly school monitoring\n• Next DTF scheduled for June','','','Shubham Yadav','District Impact Specialist','25/04/2026, 12:30:00 pm'],
    ['MTG-S-F06','Fatehpur','Deepak Dixit','District Program Officer','deepak.dixit@educategirls.ngo','2026-05-15','11:00 AM','1 hr','One-on-One','Suresh Patel','DC-Training','Learning','Discussion on training calendar and capacity building','2026-05-15','11:50 AM','• Training calendar for 2026-27 shared with DC Training\n• Three EG-specific modules approved for inclusion\n• Resource persons list to be shared by May 20\n• Joint review after first training cycle','','','','','15/05/2026, 12:20:00 pm'],

    ['MTG-S-G01','Gonda','Atul Pandey','District Impact Specialist','atul.pandey@educategirls.ngo','2026-04-08','10:00 AM','1 hr','One-on-One','Krishna Nand Yadav','BSA','Review Meeting','Review of EG program KPIs and district targets','2026-04-08','10:50 AM','• KPI review: enrollment 91%, retention 84%, learning 78%\n• BSA committed to resolve ABSA vacancy in 2 blocks\n• EG team to provide block-wise dashboard monthly\n• Next review in May with data from all 12 blocks','','','Ashish Kumar Singh','District Program Officer','08/04/2026, 11:55:00 am'],
    ['MTG-S-G02','Gonda','Ashish Kumar Singh','District Program Officer','ashishkumar.singh1@educategirls.ngo','2026-04-22','11:30 AM','45 min','One-on-One','Dr. Reena Verma','DIET Principal','Enrollment','DIET-EG collaboration for out-of-school girl data','2026-04-22','12:00 PM','• DIET OOS data for 8 blocks shared\n• Joint verification exercise to be conducted in May\n• EG and DIET to co-develop household survey tool\n• DIET faculty to support community mobilization','','','','','22/04/2026, 12:30:00 pm'],
    ['MTG-S-G04','Gonda','Arvind Kumar Yadav','Training Senior Specialist','arvind.yadav@educategirls.ngo','2026-05-01','9:00 AM','4 hr','Group Meeting','Ramesh Misra','ABSA','DTF','Training on NIPUN assessment and learning level improvement','2026-05-01','1:00 PM','• 22 ABSAs trained across 4 blocks\n• Practical sessions on NIPUN tools completed\n• Block-wise action plans prepared by each ABSA\n• Follow-up classroom observation scheduled for June','','','Vedprakash Yadav','District Program Officer','01/05/2026, 1:30:00 pm'],
    ['MTG-S-G06','Gonda','Ashish Kumar Singh','District Program Officer','ashishkumar.singh1@educategirls.ngo','2026-05-20','10:30 AM','1 hr','Dept. Review','Om Prakash Tiwari','DC- Gender','MPR Submission','Gender data review and MPR submission','2026-05-20','11:20 AM','• Gender-disaggregated data reviewed for April\n• Drop-out rate among girls in Class 6-8 flagged as concern\n• DC Gender to raise in DISE data meeting\n• EG to provide school-wise risk analysis','','','','','20/05/2026, 11:45:00 am'],

    ['MTG-S-S01','Sitapur','Sumit Kumar','District Impact Specialist','sumit.kumar3@educategirls.ngo','2026-04-14','11:00 AM','1 hr','One-on-One','Awadhesh Yadav','BSA','MPR Submission','Submit district MPR and review block-wise progress','2026-04-14','11:45 AM','• March MPR submitted - 89% enrollment, 82% retention\n• BSA requested EG data in Excel format for compilation\n• Block-wise performance matrix to be shared weekly\n• ABSA meeting to be organized in May','','','Vikrant Kumar','District Program Officer','14/04/2026, 12:30:00 pm'],
    ['MTG-S-S02','Sitapur','Vikrant Kumar','District Program Officer','vikrant.kumar@educategirls.ngo','2026-05-06','10:00 AM','1 hr','One-on-One','Dr. Shashi Bala','DIET Principal','Review Meeting','Review of DIET training effectiveness on EG teachers','2026-05-06','10:55 AM','• DIET training impact study data shared\n• Significant improvement in teacher facilitation skills noted\n• 3 best-practice schools identified for documentation\n• Exposure visit for DIET faculty to EG schools planned','','','','','06/05/2026, 11:20:00 am'],
    ['MTG-S-S03','Sitapur','Mohd Shadab Ansari','District Program Officer','shadab.ansari@educategirls.ngo','2026-05-12','3:30 PM','45 min','One-on-One','Vinay Kumar Gupta','District Collector','Enrollment','Enrollment campaign planning for 2026-27','2026-05-12','4:05 PM','• DC approved EG-led enrollment campaign for June\n• Gram Pradhan mobilization to be done via BDO circulars\n• EG team to prepare campaign material by May 20\n• DC office to share support letter for schools','','','','','12/05/2026, 4:30:00 pm'],

    ['MTG-S-B01','Bahraich','Buddh Vilas','District Impact Specialist','buddh.vilas@educategirls.ngo','2026-04-16','10:00 AM','1 hr','One-on-One','Shyam Lal Gupta','BSA','Review Meeting','Annual review meeting - enrollment, retention, learning','2026-04-16','10:50 AM','• Annual data reviewed - targets met in 7 of 9 blocks\n• Learning outcomes below benchmark in 2 blocks - plan needed\n• BSA agreed to depute resource persons for those blocks\n• EG to submit action plan by April 25','','','Balwant Singh','District Operational Lead','16/04/2026, 11:50:00 am'],
    ['MTG-S-B03','Bahraich','Sanwara Vaishnav','District Program Training Officer','sanwara.vaishnav@educategirls.ngo','2026-05-04','9:00 AM','3 hr','Group Meeting','Deepak Kumar','ABSA','DTF','Training session on EG methodology and community mobilization','2026-05-04','12:00 PM','• 16 ABSAs trained on EG community mobilization approach\n• Role-play exercises on parent engagement conducted\n• Commitments taken for monthly school-community meets\n• Refresher session scheduled for July','','','','','04/05/2026, 12:30:00 pm'],

    ['MTG-S-SJ1','Shahjahanpur','Indra Dev Tiwari','District Program Officer','indradev.tiwari@educategirls.ngo','2026-04-10','11:00 AM','1 hr','One-on-One','Surendra Bahadur Singh','BSA','MPR Submission','Monthly progress report submission - April','2026-04-10','11:50 AM','• March MPR submitted - 85% overall target achievement\n• BSA appreciated improvement in retention data quality\n• New data collection format to be piloted in 2 blocks\n• Follow-up meeting for April data in first week of May','','','Ankit Kumar Dixit','District Program Officer','10/04/2026, 12:00:00 pm'],
    ['MTG-S-SJ2','Shahjahanpur','Ankit Kumar Dixit','District Program Officer','ankit.dixit@educategirls.ngo','2026-04-23','10:30 AM','1 hr','One-on-One','Dr. Rama Kant','DIET Principal','Enrollment','Discuss enrollment targets and DIET support for EG program','2026-04-23','11:20 AM','• Enrollment targets for 2026-27 discussed and agreed\n• DIET to provide training support for 45 EG schools\n• Resource material library to be set up at DIET\n• Joint visit to 5 EG schools planned for May','','','','','23/04/2026, 11:45:00 am']
  ];

  // ─── SAMPLE CANCELLED MEETINGS ────────────────────────────────
  // Cols: MtgID, Dist, EmpName, Post, Email, Date, Time, Duration,
  //       Type, StkName, StkPost, Purpose, Agenda, ColleagueName, ColleaguePost, Reason, CancelledAt
  var cancRows = [
    ['MTG-S-H05','Hardoi','Uday Raj','District Impact Specialist','uday.raj@educategirls.ngo','2026-04-20','2:00 PM','1 hr','One-on-One','Vinod Sharma','CDO','Retention','Retention strategies for upper primary girls','','','Officer on leave - rescheduled','20/04/2026, 2:30:00 pm'],
    ['MTG-S-F05','Fatehpur','Shubham Yadav','District Impact Specialist','shubham.yadav@educategirls.ngo','2026-05-02','4:00 PM','30 min','One-on-One','Ajay Tripathi','CDO','Invitation','Invite CDO for EG annual review event','','','Event postponed by organizers','02/05/2026, 4:15:00 pm'],
    ['MTG-S-G05','Gonda','Atul Pandey','District Impact Specialist','atul.pandey@educategirls.ngo','2026-05-08','2:00 PM','30 min','One-on-One','Hari Om Mishra','JD','Retention','Discuss retention challenges at upper primary level','','','Meeting cancelled by stakeholder - national duty','08/05/2026, 2:20:00 pm'],
    ['MTG-S-S05','Sitapur','Sumit Kumar','District Impact Specialist','sumit.kumar3@educategirls.ngo','2026-04-28','4:00 PM','30 min','One-on-One','Ajeet Singh','CDO','Courtesy Meeting','Courtesy visit and program update to CDO','','','CDO transferred to another district','28/04/2026, 4:10:00 pm'],
    ['MTG-S-B04','Bahraich','Balwant Singh','District Operational Lead','balwant.singh@educategirls.ngo','2026-04-30','2:00 PM','1 hr','One-on-One','Mohd. Azam Khan','District Collector','Introductory Meeting','Introductory meeting with new District Collector','','','New DC not yet joined charge','30/04/2026, 2:15:00 pm'],
    ['MTG-S-SJ4','Shahjahanpur','Vikas Kumar Tiwari','District Operational Assistant Lead','vikash.tiwari@educategirls.ngo','2026-05-07','3:00 PM','45 min','One-on-One','Ashutosh Verma','District Collector','Retention','Retention drive support request from district administration','','','Meeting rescheduled to next month - DC tour','07/05/2026, 3:20:00 pm']
  ];

  // ─── INSERT ROWS ──────────────────────────────────────────────
  planRows.forEach(function(r) { planSheet.appendRow(r); });
  condRows.forEach(function(r) { condSheet.appendRow(r); });

  if (cancSheet) {
    var cancHeader = cancSheet.getLastRow();
    if (cancHeader < 1) {
      cancSheet.appendRow(['Meeting ID','District','Employee Name','Post','Email','Meeting Date','Meeting Time','Duration','Meeting Type','Stakeholder Name','Stakeholder Post','Meeting Purpose','Meeting Agenda','Colleague Name','Colleague Post','Reason','Cancelled At']);
      cancSheet.getRange(1,1,1,17).setBackground('#7F1D1D').setFontColor('#fff').setFontWeight('bold');
      cancSheet.setFrozenRows(1);
    }
    cancRows.forEach(function(r) { cancSheet.appendRow(r); });
  }

  Logger.log('✅ Sample data inserted: ' + planRows.length + ' planned, ' + condRows.length + ' conducted, ' + cancRows.length + ' cancelled.');
}

