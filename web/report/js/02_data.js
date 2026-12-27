  // ── Live first, the saved copy only as a fallback (3 Nov 2026) ────────
  // The portal used to open from docs/data/*.json, a copy a GitHub job was
  // meant to refresh every 30 minutes. GitHub runs that job only every three
  // to eight hours, so the portal often showed most of a day ago (at 2:30 pm
  // on 3 Nov it showed 8:46 am). Now every page asks the server first, which
  // measured 2 to 4 seconds, and opens the copy only when the server does not
  // answer after its retries, saying so on screen. The job still runs, so the
  // fallback is there.
  var _usingSnap = false, _snapAt = '';
  function snapFetch(snapFile, liveUrl, onOk, onErr) {
    fetchJSON(liveUrl, function(live) {
      // The copy is the whole state, so it is never shown in place of an answer
      // cut to one person's area: they get the reason instead.
      if (SCOPED && (!live || live.success === false)) {
        (onErr || function(){})(new Error(live && live.message === 'AUTH_REQUIRED'
          ? 'Your sign-in has run out. Please log out and sign in again.'
          : 'Server busy - please tap Refresh in a moment.'));
        return;
      }
      takeScope(live);
      onOk(live);
    }, function(liveErr) {
      if (SCOPED) { (onErr || function(){})(liveErr); return; }
      fetch(snapFile, { cache: 'no-store' })
        .then(function(r){ if (!r.ok) throw new Error('no copy'); return r.json(); })
        .then(function(j){
          if (!j || j.success === false || (!j.meetings && !j.employees && !j.totals)) throw new Error('bad copy');
          if (j._snapshotAt) _snapAt = j._snapshotAt;
          _usingSnap = true; updateSnapNote();
          onOk(j);
        })
        .catch(function(){ (onErr || function(){})(liveErr); });
    });
  }
  function updateSnapNote() {
    var el = document.getElementById('snap-note'); if (!el) return;
    if (!_usingSnap) { el.style.display = 'none'; return; }
    var t = '';
    if (_snapAt) { try { t = new Date(_snapAt).toLocaleString('en-IN', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' }); } catch(e) {} }
    el.innerHTML = '&#9888; Server busy, older copy' + (t ? (' &middot; ' + t) : '') +
      ' <a href="#" onclick="refreshLive();return false;" style="color:#fff;text-decoration:underline;">try again</a>';
    el.style.display = 'inline-flex';
  }
  function refreshLive() { refreshData(); }

  // Open analytics portal - no login required. Send the session token if
  // one happens to exist (harmless; these endpoints are public).
  var TOKEN = '';
  try { TOKEN = sessionStorage.getItem('eg_grm_token') || ''; } catch(e) {}

  // Inside the app (embed) the data is cut to the signed-in person's
  // districts: their own and any additional ones, a Zone lead's zone, or the
  // whole state for State. The server does the cutting from the token (viewScope_ in 19_Analytics.gs);
  // this page only asks. On its own the portal still shows everything.
  var VIEW_SESSION = null;
  if (document.documentElement.classList.contains('embed')) {
    try { VIEW_SESSION = JSON.parse(localStorage.getItem('eg_grm_session') || sessionStorage.getItem('eg_grm_session') || 'null'); } catch(e) {}
  }
  var SCOPED = !!(VIEW_SESSION && VIEW_SESSION.token && VIEW_SESSION.role !== 'State');
  // A block officer sees their own block(s) only, a District
  // lead every block of their districts.
  var SCOPE_BLOCKS = (SCOPED && VIEW_SESSION.role === 'Field')
    ? String(VIEW_SESSION.block || '').split(',').map(function(b) { return b.trim(); }).filter(Boolean) : [];
  var MY_SCOPE = SCOPE_BLOCKS.length ? (SCOPE_BLOCKS.length > 1 ? 'My Blocks' : 'My Block')
               : (SCOPED && VIEW_SESSION.role === 'Zone' ? 'My Zone' : 'My Districts');
  // Staff with several blocks: the sign-in names one, the server's answer names
  // all of them (and their districts), so the label follows the answer.
  function takeScope(res) {
    if (!SCOPED || !res || !res.scopeBlocks || !res.scopeBlocks.length) return;
    SCOPE_BLOCKS = res.scopeBlocks;
    MY_SCOPE = SCOPE_BLOCKS.length > 1 ? 'My Blocks' : 'My Block';
    paintScope(res.scope);
  }
  function paintScope(districts) {
    var el = document.getElementById('scope-note');
    if (!el || !SCOPED) return;
    var ds = districts || ((VIEW_SESSION.districts && VIEW_SESSION.districts.length) ? VIEW_SESSION.districts : [VIEW_SESSION.district]);
    if (VIEW_SESSION.role === 'Zone') ds = [VIEW_SESSION.zone];
    ds = ds.filter(Boolean).join(', ');
    el.textContent = '📍 ' + (SCOPE_BLOCKS.length ? SCOPE_BLOCKS.join(', ') + ' (' + ds + ')' : ds);
    el.title = SCOPE_BLOCKS.length ? 'Showing your own blocks only' : (VIEW_SESSION.role === 'Zone' ? 'Showing your zone only' : 'Showing your districts only');
    el.style.display = 'inline-block';
  }
  function withTok(url) {
    var t = SCOPED ? VIEW_SESSION.token : TOKEN;
    if (t) url += (url.indexOf('?') === -1 ? '?' : '&') + 'token=' + encodeURIComponent(t);
    return SCOPED ? url + '&scoped=1' : url;
  }
  function checkAuth(res) { return true; }

  document.getElementById('top-date').textContent =
    new Date().toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' });

  var _data = null;
  var _districtData = null;  // cached full district report

  // ── API ───────────────────────────────────────────────────────
  function loadData(onDone) {
    snapFetch('data/stats.json', withTok(GAS_URL + '?action=getDashboardStats&all=1'),
      function(res) { if (!checkAuth(res)) return; _data = res; onDone(res); },
      function(e) { onDone({ success: false, message: e.message }); });
  }

  function refreshData() {
    _data = null; _allMeetings = null; _allEmployees = null;
    _usingSnap = false; updateSnapNote();      // asked again, so the note comes back only if it falls back again
    if (PORTAL_VIEW === 'overview') {
      document.getElementById('ov-loading').style.display = 'block';
      document.getElementById('ov-content').style.display = 'none';
    }
    showView(PORTAL_VIEW);
  }

  // ── Full district list (all operating districts, incl. 0-meeting) ──
  // Union of the Employee master districts + any district seen in meetings.
  function allDistrictList() {
    var set = {};
    (_allEmployees || []).forEach(function(e){ if (e.district) set[String(e.district).trim()] = 1; });
    (_allMeetings  || []).forEach(function(m){ if (m.district) set[String(m.district).trim()] = 1; });
    return Object.keys(set).sort();
  }
  // Fetch the employee master once (cached backend); cb runs when ready.
  function ensureEmployees(cb) {
    if (_allEmployees) { if (cb) cb(); return; }
    snapFetch('data/employees.json', withTok(GAS_URL + '?action=getEmployeeMaster'),
      function(res){ _allEmployees = (res && res.employees) ? res.employees : []; if (cb) cb(); },
      function(){ if (!_allEmployees) _allEmployees = []; if (cb) cb(); });
  }
  function noMeetingMsg(month) {
    return '<div style="text-align:center;color:#9CA3AF;font-size:13px;padding:22px 0;">' +
           'No meeting was conducted ' + (month ? ('in ' + esc(month)) : 'in this period') + '.</div>';
  }

  // ── Navigation ────────────────────────────────────────────────
  var TOPBAR = {
    overview: { title: 'Overview',        sub: (window.STATE_NAME ? STATE_NAME + ': organisation-wide' : 'Organisation-wide') + ' meeting summary' },
    reports:  { title: 'District Reports',sub: 'District-wise analytics and meeting details' },
    perf:     { title: 'Team Performance',sub: '' },
    rel:      { title: 'Stakeholders',     sub: 'Relationships with government offices over time' }
  };
  function showView(v) {
    PORTAL_VIEW = v;   // Refresh reloads the section on screen
    ['overview','reports','perf','rel'].forEach(function(x) {
      document.getElementById('view-'+x).classList.remove('active');
      var n = document.getElementById('nav-'+x); if (n) n.classList.remove('active');
      var mn = document.getElementById('mob-nav-'+x); if (mn) mn.classList.remove('active');
    });
    document.getElementById('view-'+v).classList.add('active');
    var na = document.getElementById('nav-'+v);      if (na) na.classList.add('active');
    var mna = document.getElementById('mob-nav-'+v);  if (mna) mna.classList.add('active');
    document.getElementById('topbar-title').textContent = TOPBAR[v].title;
    document.getElementById('topbar-sub').textContent   = TOPBAR[v].sub;
    if (v === 'overview') loadOverview();
    if (v === 'reports')  loadReports();
    if (v === 'perf')     loadPerf();
    if (v === 'rel')      loadRelations();
  }

