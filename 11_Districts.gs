// ------------------------------------------------------------
//  ZONE ALL MEETINGS - for Zone Meetings view (Zone role)
//  A zone spans multiple districts; show every meeting whose
//  district belongs to this zone (mapping comes from Employee_DB).
// ------------------------------------------------------------
// ------------------------------------------------------------
//  ZONE STRUCTURE - fixed org mapping: Zone → Admin Districts.
//  A meeting/employee's zone is derived from its (admin) district;
//  space/case differences are normalised (e.g. "BARA BANKI" == "BARABANKI").
// ------------------------------------------------------------
var ZONE_DISTRICTS = {
  'UP ZONE-1': ['BANDA','CHITRAKOOT','FATEHPUR','RAE BARELI','UNNAO','BHADOHI','KAUSHAMBI','MIRZAPUR','PRAYAGRAJ','SONBHADRA'],
  'UP ZONE-2': ['BAHRAICH','SHRAVASTI','BALRAMPUR','GONDA','KUSHINAGAR','MAHARAJGANJ'],
  'UP ZONE-3': ['BUDAUN','FARRUKHABAD','HARDOI','LAKHIMPUR KHERI','SHAHJAHANPUR','BARA BANKI','SITAPUR']
};
// State-level-only districts - selectable by State users when planning a meeting,
// but not part of any zone (zone leads don't see them; not zone-grouped in analytics).
var STATE_EXTRA_DISTRICTS = ['LUCKNOW'];
// The same district written two ways in different sheets. The employee
// master has MAHRAJGANJ and SANT RAVIDAS NAGAR (BHADOHI) where the zone list
// has MAHARAJGANJ and BHADOHI, so meetings filed there belonged to no zone at
// all: missing from Zone Meetings, from the zone report, and counted as zero
// by the chatbot. Found by checking every district in the employee list and
// the meetings against the zone list on 27 Sep 2026; these were the only two.
// normDist_ is only ever a comparison and cache key, never shown or written,
// so mapping an alias here changes which names match and nothing else.
var DISTRICT_ALIASES = {
  'MAHRAJGANJ': 'MAHARAJGANJ',
  'SANTRAVIDASNAGAR(BHADOHI)': 'BHADOHI',
  'SANTRAVIDASNAGAR': 'BHADOHI',
  'BHADOHI(SANTRAVIDASNAGAR)': 'BHADOHI'
};
// Every district the app knows: the three zones, and the State-only ones.
function allDistrictNames_() {
  var out = STATE_EXTRA_DISTRICTS.slice();
  for (var z in ZONE_DISTRICTS) out = out.concat(ZONE_DISTRICTS[z]);
  return out;
}
function normDist_(d) {
  var k = (d || '').toString().trim().toUpperCase().replace(/\s+/g, '');
  return DISTRICT_ALIASES[k] || k;
}
// The Zone column is typed by hand, as "UP ZONE-1", "UP Zone 1" or
// "upzone1". normDist_ only drops spaces and case, so the dash still had to
// match exactly, and a lead whose column had no dash got no zone at all:
// an empty Zone Meetings, no feedback button, no zone in their report.
// Letters and digits only here. normDist_ itself is left alone because every
// district comparison in the file goes through it.
function zoneNorm_(z) { return (z || '').toString().toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function findZoneKey_(zone) {
  var zn = zoneNorm_(zone);
  if (!zn) return '';
  for (var z in ZONE_DISTRICTS) { if (zoneNorm_(z) === zn) return z; }
  return '';
}
function districtToZone_(district) {
  var nd = normDist_(district);
  if (!nd) return '';
  for (var z in ZONE_DISTRICTS) {
    for (var i = 0; i < ZONE_DISTRICTS[z].length; i++) {
      if (normDist_(ZONE_DISTRICTS[z][i]) === nd) return z;
    }
  }
  return '';
}

// districts of a zone as { NORMDIST: true } - for membership checks
function getDistrictsInZone_(zone) {
  var zkey = findZoneKey_(zone);
  var set  = {};
  if (zkey) ZONE_DISTRICTS[zkey].forEach(function(d){ set[normDist_(d)] = true; });
  return set;
}

// meetingId → ZONE, from the meeting's (admin) district. Falls back to
// the creator's district/zone for legacy blank-district meetings.
function getMeetingZoneMap_() {
  var cacheKey = 'meetingZoneMap';
  var hit = cGet(cacheKey);
  if (hit) return hit;
  var ss   = SpreadsheetApp.openById(SPREADSHEET_ID);
  var emp  = ss.getSheetByName(EMPLOYEE_SHEET);
  var plan = ss.getSheetByName(MEETINGS_SHEET);
  var emailDist = {}, emailZone = {};
  if (emp) {
    var ed = emp.getDataRange().getValues();
    // Employee_DB: District(0) Block(1) Name(2) Desig(3) Email(4) Role(5) Zone(6)
    for (var i = 1; i < ed.length; i++) {
      var em = (ed[i][4] || '').toString().trim().toLowerCase();
      if (!em) continue;
      emailDist[em] = (ed[i][0] || '').toString();
      emailZone[em] = findZoneKey_(ed[i][6]);   // lead's Zone column (UP ZONE-X)
    }
  }
  var map = {};
  if (plan) {
    var pd = plan.getDataRange().getValues();
    // Plan Meetings: MeetingID(0) District(1) ... Email(4)
    for (var j = 1; j < pd.length; j++) {
      var id = (pd[j][0] || '').toString();
      if (!id) continue;
      var z = districtToZone_(pd[j][1]);
      if (!z) {
        var em2 = (pd[j][4] || '').toString().trim().toLowerCase();
        z = districtToZone_(emailDist[em2]) || emailZone[em2] || '';
      }
      map[id] = z;
    }
  }
  cPut(cacheKey, map, C_TTL_LIVE);
  return map;
}

function getZoneAllMeetings(zone) {
  try {
    var zkey = findZoneKey_(zone);
    if (!zkey) return [];
    var cacheKey = 'zoneMtg_' + zkey;
    var hit = cGet(cacheKey);
    if (hit) return hit;

    var zmap = getMeetingZoneMap_();          // meetingId → ZONE
    var all  = getStateAllMeetings();         // reuse (cached, all meetings)
    var filtered = all.filter(function(m) {
      return (zmap[m.meetingId] || '') === zkey;
    });
    cPut(cacheKey, filtered, C_TTL_LIVE);
    return filtered;
  } catch(err) { return []; }
}

