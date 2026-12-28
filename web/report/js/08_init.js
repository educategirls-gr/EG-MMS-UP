  // ── Init ──────────────────────────────────────────────────────
  // The dashboard opens one page for all four sections: report.html?embed=1&view=reports
  var _askedView = (/[?&]view=(\w+)/.exec(location.search) || [])[1];
  if (_askedView && TOPBAR.hasOwnProperty(_askedView)) PORTAL_VIEW = _askedView;
  paintScope();   // inside the app: say whose districts these are

  // Home goes to the app (27 Dec 2026, from Rajasthan). dashboard.html sends
  // anyone not signed in to the sign-in page, so one link serves both; only the
  // words differ. The bottom bar is further down the page, so this waits for the
  // page to be read.
  function paintHomeLinks() {
    var signedIn = false;
    try { signedIn = !!(localStorage.getItem('eg_grm_session') || sessionStorage.getItem('eg_grm_session')); } catch (e) {}
    var a = document.getElementById('nav-home-txt'), b = document.getElementById('mob-nav-home-txt');
    if (a) a.textContent = signedIn ? 'Back to Dashboard' : 'Sign in';
    if (b) b.textContent = signedIn ? 'Home' : 'Sign in';
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paintHomeLinks); else paintHomeLinks();

  showView(PORTAL_VIEW);
