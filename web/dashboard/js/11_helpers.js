  // ── Helpers ──────────────────────────────────────────────────
  // Today as YYYY-MM-DD in the phone's own calendar. toISOString() works in UTC,
  // which between midnight and 5.30am IST still reads as yesterday, and would
  // date a meeting a day early for anyone filing late at night.
  function dayStr(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function v(id)  { var el = document.getElementById(id); return el ? el.value.trim() : ''; }
  function esc(s) { return s ? String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;') : ''; }

  // Parse "15 Apr 2026" → timestamp  (also handles legacy DD-MM-YYYY)
  var _MON = {Jan:0,Feb:1,Mar:2,Apr:3,May:4,Jun:5,Jul:6,Aug:7,Sep:8,Oct:9,Nov:10,Dec:11};
  function toTs(d) {
    if (!d) return 0;
    var p = d.trim().split(' ');
    if (p.length === 3 && _MON[p[1]] !== undefined) {
      return new Date(parseInt(p[2]), _MON[p[1]], parseInt(p[0])).getTime();
    }
    var parts = d.split('-');
    if (parts.length === 3) return new Date(parseInt(parts[2]), parseInt(parts[1])-1, parseInt(parts[0])).getTime();
    return 0;
  }
  function relDate(d) {
    var ts = toTs(d);
    if (!ts) return d || '';
    var today = new Date(); today.setHours(0,0,0,0);
    var diff = Math.round((ts - today.getTime()) / 86400000);
    if (diff === 0)  return 'Today';
    if (diff === 1)  return 'Tomorrow';
    if (diff === -1) return 'Yesterday';
    if (diff > 1  && diff <= 7)   return diff + ' days ahead';
    if (diff < -1 && diff >= -7)  return Math.abs(diff) + ' days ago';
    return d;
  }
  function err(msg) {
    var el = document.getElementById('alert-err');
    el.textContent = msg; el.className = 'alert alert-error show';
    el.scrollIntoView({ behavior:'smooth', block:'center' });
  }
  function clearAlerts() {
    document.getElementById('alert-err').className = 'alert alert-error';
    document.getElementById('alert-ok').className  = 'alert alert-success';
  }
  var _savingTimers = [];
  function loading(on) {
    var b = document.getElementById('btn-submit');
    b.disabled = on;
    b.textContent = on ? 'Saving...' : (EDIT_MID ? 'Save Changes' : 'Save Meeting Plan');
    _savingTimers.forEach(clearTimeout);
    _savingTimers = [];
    var note = document.getElementById('save-slow-note');
    if (!on) { if (note) note.style.display = 'none'; return; }
    // Google's front door can take half a minute on a weak connection. Without a
    // word on screen people assume it failed and save again, and the same
    // meeting lands in the sheet twice.
    function say(ms, text) {
      _savingTimers.push(setTimeout(function() {
        if (!note) return;
        note.textContent = text;
        note.style.display = 'block';
      }, ms));
    }
    say(8000,  'Still saving. The server is slow right now, please do not press Save again.');
    say(25000, 'Still saving. Nothing is lost, and pressing Save again would only file the meeting twice.');
  }
  function resetForm(keepDraft) {
    // Covers Reset and a successful save, which both land here. Leaving an
    // edit passes keepDraft, so a plan being typed before it is not lost.
    if (keepDraft !== true && !EDIT_MID) clearPlanDraft();
    ['mt-h','mt-m','mt-ap','adhikariName','adhikariPost','otherPost',
     'stakeholderType','meetingPurpose','otherPurpose','meetingAgenda','colleagueName','colleaguePost'].forEach(function(id) {
      var el = document.getElementById(id); if (el) el.value = '';
    });
    selectedMeetingType = '';
    selectedDuration    = '';
    document.querySelectorAll('.mtg-type-card').forEach(function(c) { c.classList.remove('selected'); });
    document.querySelectorAll('.dur-btn').forEach(function(b) { b.classList.remove('selected'); });
    var today = dayStr();
    document.getElementById('meetingDate').value = today;
    document.getElementById('meetingDate').min   = dayStr(new Date(Date.now() - 864e5));   // a day back is allowed
    document.getElementById('row-other-post').style.display    = 'none';
    document.getElementById('row-other-purpose').style.display = 'none';
    document.getElementById('colleague-picker').style.display  = 'none';
    colleaguesLoaded = false;
    var di = document.getElementById('meetingDocs'); if (di) di.value = '';
    var dl = document.getElementById('docs-list');   if (dl) dl.innerHTML = '';
    var pd = document.getElementById('plan-district'); if (pd) pd.value = '';
    var ab = document.getElementById('adhikariBlock'); if (ab) ab.value = '';
    _pendingBlock = '';
    markFields([]);
    paintAllCharNotes();
    paintPlanCopy();
  }

