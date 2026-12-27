  // ── Init ──────────────────────────────────────────────────────
  // The dashboard opens one page for all four sections: report.html?embed=1&view=reports
  var _askedView = (/[?&]view=(\w+)/.exec(location.search) || [])[1];
  if (_askedView && TOPBAR.hasOwnProperty(_askedView)) PORTAL_VIEW = _askedView;
  paintScope();   // inside the app: say whose districts these are

  showView(PORTAL_VIEW);
