  // ── Init ──────────────────────────────────────────────────────
  // The dashboard opens one page for all four sections: report.html?embed=1&view=reports
  var _askedView = (/[?&]view=(\w+)/.exec(location.search) || [])[1];
  if (_askedView && TOPBAR.hasOwnProperty(_askedView)) PORTAL_VIEW = _askedView;
  showView(PORTAL_VIEW);
