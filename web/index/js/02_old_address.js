  // UP's address was dataimpact.in until 29 Dec 2026. What someone had typed there and not
  // yet sent is kept by the browser for that address alone, and would stay behind. So this
  // page asks drafts.html at the old address for it, unseen and once on each phone: the
  // drafts and the chosen language, nothing else. Each side checks who is speaking, and the
  // old copy goes only when the new one is safe. This file can go when dataimpact.in has
  // become the home page of all states.
  (function () {
    var OLD = 'https://dataimpact.in', KEPT = /^eg_(lang|draft_.+|plan_draft_.+)$/, frame;
    try { if (location.hostname !== 'up.dataimpact.in' || localStorage.getItem('eg_drafts_moved')) return; } catch (e) { return; }
    window.addEventListener('message', function (e) {
      if (e.origin !== OLD || e.source !== frame.contentWindow || !e.data || !e.data.kept) return;
      try {
        Object.keys(e.data.kept).forEach(function (k) {
          if (KEPT.test(k) && localStorage.getItem(k) === null) localStorage.setItem(k, String(e.data.kept[k]));
        });
        localStorage.setItem('eg_drafts_moved', '1');
      } catch (err) { return; }   // no room here: the old address still has them, so another time
      frame.contentWindow.postMessage('moved', OLD);
    });
    frame = document.createElement('iframe');
    frame.hidden = true;
    frame.src = OLD + '/drafts.html';
    document.body.appendChild(frame);
  })();
