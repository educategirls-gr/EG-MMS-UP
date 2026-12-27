  var GAS_URL = 'https://script.google.com/macros/s/AKfycbw2JJ5xmZ-zLUolbZJb7eApczsZjsXwzVY6uXpAYO-7h8j9CyNF9y5Upgxji8rD2oJb/exec';
  var _myDistricts = [];   // full district list for this role's scope (State→all, Zone→zone's)

  // ── District list ────────────────────────────────────────────
  // Same mapping as ZONE_DISTRICTS / STATE_EXTRA_DISTRICTS in 11_Districts.gs, kept here
  // so the Meeting District dropdown is ready the instant the page opens instead
  // of waiting for a round trip to Apps Script. WHEN A DISTRICT IS ADDED OR MOVED,
  // CHANGE IT IN BOTH PLACES: 11_Districts.gs (ZONE_DISTRICTS) and here. The server is still
  // asked in the background and its answer wins, so a forgotten edit here only means
  // the dropdown is briefly out of date, never wrong once the answer lands.
  var ZONE_DISTRICTS = {
    'UP ZONE-1': ['BANDA','CHITRAKOOT','FATEHPUR','RAE BARELI','UNNAO','BHADOHI','KAUSHAMBI','MIRZAPUR','PRAYAGRAJ','SONBHADRA'],
    'UP ZONE-2': ['BAHRAICH','SHRAVASTI','BALRAMPUR','GONDA','KUSHINAGAR','MAHARAJGANJ'],
    'UP ZONE-3': ['BUDAUN','FARRUKHABAD','HARDOI','LAKHIMPUR KHERI','SHAHJAHANPUR','BARA BANKI','SITAPUR']
  };
  // Selectable by everyone when planning, but not part of any zone
  var STATE_EXTRA_DISTRICTS = ['LUCKNOW'];

  // ── Post and purpose lists ─────────────────────────────────────
  // The same idea as the district list above. These two used to wait for
  // getDropdownData, a round trip through the Apps Script front door of 3 to
  // 17 seconds, so both dropdowns sat on "Loading..." while the officer waited
  // (reported 22 Oct 2026). Neither list changes from one week to the next, so
  // the page fills them at once and the server's answer, when it lands,
  // corrects them without touching what has been picked.
  //
  // Posts really live in the "Stakeholder Type " tab of the sheet and can be
  // changed on the Admin page. This copy (the same as POSTS_DEFAULT in
  // 07_Dropdowns.gs) is only for a phone's very first visit, like the two below.
  var POSTS = [
    'ACS', 'DGSE', 'UIC', 'SPD', 'ASPD', 'JD',
    'Development Partner Cell',
    'BSA', 'DC- Gender', 'DC-Training', 'DC- MIS',
    'DC- Community', 'DC-IED',
    'District Collector', 'CDO', 'DIET Principal',
    'ABSA', 'ARP', 'Head Teacher', 'Teacher', 'Other'
  ];
  // Purposes really live in the "Meeting Purpose" tab of the sheet. This copy
  // (taken 22 Oct 2026) is only for a phone's very first visit; after that the
  // last list the server sent is kept on the phone, so a purpose added to the
  // sheet shows from the visit after it was added.
  var PURPOSES_DEFAULT = [
    'Introductory Meeting', 'Enrollment', 'Retention', 'Learning', 'Invitation',
    'Review Meeting', 'MPR Submission', 'DTF', 'School Liasioning', 'Courtesy Meeting'
  ];
  // Departments live in the "Departments" tab of the sheet; kept the same way.
  var DEPARTMENTS_DEFAULT = [
    'Education Department', 'School', 'District Administration / Collectorate',
    'Vikas Bhawan (CDO Office)', 'Panchayati Raj Department', 'Gram Panchayat',
    'ICDS / Women and Child Development', 'Health Department', 'Development Partner', 'Other'
  ];
  var POSTS_KEY = 'eg_posts_v1', PURPOSES_KEY = 'eg_purposes_v1', DEPARTMENTS_KEY = 'eg_departments_v1';
  function listStored_(key) {
    try {
      var l = JSON.parse(localStorage.getItem(key) || 'null');
      return (l && l.length) ? l : null;
    } catch (e) { return null; }
  }
  function listStore_(key, list) {
    try { localStorage.setItem(key, JSON.stringify(list)); } catch (e) {}
  }
  // Fill one dropdown from a list, keeping whatever is picked. A choice the new
  // list no longer has stays in the box rather than vanishing under the officer.
  // otherLabel: the purpose list ends in one "Other (Specify)"; the sheet's own
  // "Other" row is skipped, which is why "Other" used to show twice.
  function fillSelect_(id, list, first, otherLabel) {
    var sel = document.getElementById(id);
    if (!sel || !list) return;
    var keep = sel.value, seen = {};
    sel.innerHTML = '';
    var head = document.createElement('option'); head.value = ''; head.textContent = first; sel.appendChild(head);
    list.forEach(function(v) {
      v = (v == null ? '' : v).toString().trim();
      var k = v.toLowerCase();
      if (!v || seen[k] || (otherLabel && k === 'other')) return;
      seen[k] = 1;
      var o = document.createElement('option'); o.value = v; o.textContent = v; sel.appendChild(o);
    });
    if (otherLabel) {
      var oo = document.createElement('option'); oo.value = 'Other'; oo.textContent = otherLabel; sel.appendChild(oo);
    }
    if (keep) {
      sel.value = keep;
      if (sel.value !== keep) {
        var ok = document.createElement('option'); ok.value = keep; ok.textContent = keep;
        sel.appendChild(ok); sel.value = keep;
      }
    }
  }
  // A null list leaves that dropdown as it is.
  function fillPlanLists(posts, purposes, depts) {
    fillSelect_('stakeholderType', depts, 'Select Type / Department', null);
    fillSelect_('adhikariPost', posts, 'Select Post', null);
    fillSelect_('meetingPurpose', purposes, 'Select Purpose', 'Other (Specify)');
  }

  // Mirrors getPlanDistricts() in 06_Login.gs: this role's scope plus the state-only extras.
  function planDistrictsLocal() {
    var role = (SESSION && SESSION.role || '').toString().trim(), base = [];
    if (role === 'Zone') {
      var zn = (SESSION.zone || '').toString().trim().toUpperCase().replace(/\s+/g, '');
      for (var z in ZONE_DISTRICTS) {
        if (z.toUpperCase().replace(/\s+/g, '') === zn) { base = ZONE_DISTRICTS[z].slice(); break; }
      }
    } else if (role === 'State') {
      for (var z2 in ZONE_DISTRICTS) base = base.concat(ZONE_DISTRICTS[z2]);
    } else {
      base = MY_DISTRICTS.slice();   // District / Field → their own district(s)
    }
    base = base.concat(STATE_EXTRA_DISTRICTS);
    var seen = {}, out = [];
    base.forEach(function(d) {
      var k = (d || '').toString().trim();
      if (k && !seen[k.toUpperCase()]) { seen[k.toUpperCase()] = 1; out.push(k); }
    });
    return out.sort();
  }

  var SESSION = (function() {
    // localStorage first, so reopening the app does not mean signing in again.
    // sessionStorage is still read for anyone who signed in before this change.
    try {
      var s = localStorage.getItem('eg_grm_session');
      if (s) return JSON.parse(s);
    } catch(e) {}
    try { return JSON.parse(sessionStorage.getItem('eg_grm_session') || 'null'); } catch(e) { return null; }
  })();
  if (!SESSION) { window.location.href = 'index.html'; }

  // Districts this user has charge of (primary + any additional charge). Falls back to
  // the single primary district for older sessions that predate the switcher.
  var MY_DISTRICTS = (SESSION && SESSION.districts && SESSION.districts.length)
                       ? SESSION.districts : (SESSION ? [SESSION.district] : []);

  // Active district context - which district all district-scoped views operate on.
  // Persisted in sessionStorage so report.html stays in sync with the switcher here.
  var ACTIVE_DISTRICT = (function() {
    var d = '';
    try { d = sessionStorage.getItem('eg_grm_active_district') || ''; } catch(e) {}
    if (d && MY_DISTRICTS.map(function(x){ return (x||'').toLowerCase(); }).indexOf(d.toLowerCase()) === -1) d = '';
    return d || (SESSION ? SESSION.district : '');
  })();
  function setActiveDistrict(d) {
    ACTIVE_DISTRICT = d;
    try { sessionStorage.setItem('eg_grm_active_district', d); } catch(e) {}
  }

