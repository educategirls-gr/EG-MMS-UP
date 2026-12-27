  // ── Success Modal ────────────────────────────────────────────
  function showSuccessModal(meetingId) {
    document.getElementById('success-mtg-id').textContent = 'Meeting ID: ' + meetingId;
    document.getElementById('success-overlay').style.display = '';
    document.getElementById('success-modal').style.display   = '';
  }
  function closeSuccessModal() {
    document.getElementById('success-overlay').style.display = 'none';
    document.getElementById('success-modal').style.display   = 'none';
  }
  function newMeetingFromSuccess()  { closeSuccessModal(); resetForm(); showView('create'); }
  function goToManageFromSuccess()  { closeSuccessModal(); showView('manage'); }

  // ── Toast ────────────────────────────────────────────────────
  // One timer at a time: the timer of an earlier message used to hide a newer
  // one early, and a save's result can arrive a second after "Saving...".
  var _toastTimer = null;
  function showToast(msg, duration) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.style.display = '';
    clearTimeout(_toastTimer);
    _toastTimer = setTimeout(function() { t.style.display = 'none'; }, duration || 3500);
  }

  // ── Sidebar toggle ───────────────────────────────────────────
  function toggleSidebar() {
    document.getElementById('sidebar').classList.toggle('mob-open');
    document.getElementById('mob-overlay').classList.toggle('mob-open');
  }

  // ── Logout ───────────────────────────────────────────────────
  function logout() {
    try { sessionStorage.clear(); } catch(e) {}
    // The remembered session has to go too, or logging out would not log out.
    try {
      localStorage.removeItem('eg_grm_token');
      localStorage.removeItem('eg_grm_session');
      localStorage.removeItem('eg_grm_saved_at');
    } catch(e) {}
    window.location.href = 'index.html';
  }
  function forceLogout(msg) { alert(hiT(msg)); logout(); }
