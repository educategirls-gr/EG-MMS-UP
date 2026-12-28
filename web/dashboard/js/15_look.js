  // ── What is drawn from the data ───────────────────────────────
  // Colours, icons and buttons are css (web/shared/look.css and style.css); tags,
  // lamps and waiting boxes are in web/shared/look.js, the ghat in scene.js. Here
  // are the pieces that need a meeting or a number: the date tile, the greeting and
  // the number buttons in the header, the page of the notebook, the lamp it lights.
  // Their words are written in English, and 13_hindi.js turns them into Hindi on
  // the screen like everywhere else, so nothing here asks the language.
  var _WEEKDAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  function todayTs() { var d = new Date(); d.setHours(0,0,0,0); return d.getTime(); }
  // '2026-12-27' from a date box, as '27 Dec 2026', which is how the server writes a day
  function shortDay(iso) {
    var p = (iso || '').split('-');
    return p.length === 3 ? parseInt(p[2], 10) + ' ' + _MON_NAMES[p[1] - 1] + ' ' + p[0] : '';
  }

  // The day of a meeting on a coloured tile. how: late, today, done, wait or off;
  // nothing for a day still to come.
  function dateTile(day, how) {
    var ts = toTs(day), d = new Date(ts);
    if (!ts) return '<div class="dtile off"><b>?</b></div>';
    return '<div class="dtile' + (how ? ' ' + how : '') + '"><b>' + d.getDate() + '</b><span>' + _MON_NAMES[d.getMonth()] +
           '</span><i>' + _WEEKDAYS[d.getDay()].slice(0, 3) + '</i></div>';
  }

  // ── Header: the greeting, and what is in hand ─────────────────
  // Counted from the lists Manage and My Meetings already have, so it costs no
  // call of its own; a number appears once its list has come. Painted again
  // whenever one of them changes.
  var _heldShown = null;
  function paintHello() {
    var now = new Date(), y = now.getFullYear(), t = todayTs(), facts = '';
    var newYear = now.getMonth() === 0 && now.getDate() <= 7;
    var left = Math.round((new Date(y + 1, 0, 1).getTime() - t) / 864e5);   // days to the new year
    var first = (SESSION.name || '').trim().replace(/^(dr|mr|mrs|ms|shri|smt)\b\.?\s*/i, '').split(/\s+/)[0];
    document.getElementById('hello').innerHTML = '<span>' + (newYear ? 'Happy New Year,' : 'Namaste,') + '</span> <b data-notr>' + esc(first) +
      '</b><span class="hello-day"> &middot; <span>' + _WEEKDAYS[now.getDay()] + ', ' + now.getDate() + ' ' + _MONTHS[now.getMonth()] + '</span></span>' +
      (left <= 7 ? '<span class="hello-year">' + (left === 1 ? (y + 1) + ' tomorrow' : left + ' days to ' + (y + 1)) + '</span>' : '');

    // text is the long one, small the one for a phone
    function fact(n, text, small, view, how) {
      return '<button type="button" class="fact' + (how ? ' ' + how : '') + '" onclick="showView(\'' + view + '\')"><i>' + n + '</i>' +
        '<span class="wide-only">' + text + '</span><span class="phone-only">' + small + '</span></button>';
    }
    var mine = _manageCache.data || readStoredManage(), done = _mymCache.data || storedList('mym'), late = 0;
    if (Array.isArray(mine)) {
      var open = openMeetings(mine);
      late = open.filter(function(m) { var ts = toTs(m.date); return ts && ts < t; }).length;
      facts += (late ? fact(late, 'Need action', 'Pending', 'manage', 'hot') : '') + fact(open.length - late, 'Coming up', 'Coming', 'manage');
    }
    if (Array.isArray(done)) {
      var held = heldThisMonth(done).length;
      facts += fact(held, 'Held this month', 'Held', 'list', 'held' + (_heldShown !== null && held > _heldShown ? ' more' : ''));
      _heldShown = held;
    }
    document.getElementById('facts').innerHTML = facts;

    var badge = document.getElementById('late-badge');   // the same number on the phone's bar
    badge.textContent = late || '';
    badge.style.display = late ? '' : 'none';
  }

  // ── The phone's bar ───────────────────────────────────────────
  // Also the low header Analytics has, and the title that stays on a phone's screen.
  function paintTabs(view) {
    var on = /^(manage|list|create|report)$/.test(view) ? view : 'more';
    Array.prototype.forEach.call(document.querySelectorAll('#tabs .tab'), function(b) {
      b.classList.toggle('on', b.getAttribute('data-v') === on);
    });
    document.getElementById('topbar').classList.toggle('slim', view === 'report');
    document.getElementById('slimbar').textContent = TOPBAR[view].title;
    toggleFan(false);
  }
  // Press +: the three kinds of meeting open like a fan above it.
  function toggleFan(open) {
    var b = document.body.classList;
    b.toggle('fanned', open === undefined ? !b.contains('fanned') : open);
  }
  // One of them picked: the plan form, with that kind already chosen. + means a new
  // meeting, so one that is open for editing is left as it was.
  function planOfKind(type) {
    toggleFan(false);
    if (EDIT_MID) exitEdit();
    showView('create');
    var card = document.querySelector('.mtg-type-card[data-val="' + type + '"]');
    if (card) setMeetingType(type, card);
  }
  document.addEventListener('keydown', function(e) { if (e.key === 'Escape') toggleFan(false); });
  (function() {
    var page = document.querySelector('.main-content'), bar = document.getElementById('slimbar');
    page.addEventListener('scroll', function() { bar.classList.toggle('on', page.scrollTop > 190); }, { passive: true });
  })();

  // ── The page of the notebook ──────────────────────────────────
  // One meeting written on a ruled page: beside the plan form, filling in as it is
  // written, and after saving, ticked in red.
  //   m      { id, type, date, time, name, post, district, purpose }
  //   title  the heading of a saved page; without it the page is still being written
  function copyHtml(m, title) {
    function line(label, text) { return '<p><b><span>' + label + '</span>:</b> ' + (text ? '<u>' + esc(text) + '</u>' : '<i>...</i>') + '</p>'; }
    return '<div class="copy' + (title ? ' in' : '') + '"><h3>' + (title || 'Your meeting') + '</h3>' +
      (m.id ? '<p><b>Meeting ID: ' + esc(m.id) + '</b></p>' : '') +
      line('Stakeholder', m.name) + line('Post', m.post ? [m.post, m.district].filter(Boolean).join(', ') : '') +
      line('Date', [m.date, m.time].filter(Boolean).join(', ')) + line('Type', m.type) + line('Purpose', m.purpose) +
      (title ? redTick() : '<div class="fills">Fills in as you write</div>') + '</div>';
  }
  // The teacher's tick and a word in red ink. The filter makes the ink uneven.
  function redTick() {
    return '<div class="mark" data-notr aria-hidden="true"><svg viewBox="0 0 320 100"><defs><filter id="redInk" x="-5%" y="-10%" width="110%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="2.2"/></filter></defs>' +
      '<g filter="url(#redInk)" stroke="#C4161F" fill="none" stroke-linecap="round" stroke-linejoin="round"><path class="tick" d="M6 54Q17 64 25 78Q46 36 82 16" stroke-width="6.5"/>' +
      '<g class="well"><text x="104" y="66" font-weight="700" font-size="46" fill="#C4161F" stroke="none" transform="rotate(-5 104 66)">शाबाश!</text></g><path class="line" d="M106 82Q172 68 240 71" stroke-width="3.4"/></g></svg></div>';
  }
  // Below it a lamp: lit for a meeting that was held, waiting for one that is planned.
  function lampLine(held, sub) {
    return diya(!held) + '<b data-notr>' + (held ? 'एक और दिया जला' : 'मीटिंग के दिन दिया जलेगा') + '</b><span>' + esc(sub) + '</span>';
  }
  // Lamps going up into the evening, behind the page of a meeting that was held.
  function lampsUp() {
    var html = '';
    for (var i = 0; i < 24; i++) {
      html += '<i style="left:' + (i * 4.2 + Math.random() * 3).toFixed(1) + '%;--x:' + Math.round(Math.random() * 160 - 80) + 'px;animation-duration:' + (7 + Math.random() * 7).toFixed(1) +
        's;animation-delay:' + (1.6 + Math.random() * 7).toFixed(1) + 's"></i>';
    }
    document.getElementById('success-air').innerHTML = html;
  }

  // The plan form as it stands now, for its page.
  function planCopy() {
    var post = v('adhikariPost'), purpose = v('meetingPurpose');
    return { type: selectedMeetingType, date: shortDay(v('meetingDate')), time: getPickerTime('mt-h', 'mt-m', 'mt-ap'),
             name: v('adhikariName'), post: post === 'Other' ? v('otherPost') : post,
             district: v('plan-district'), purpose: purpose === 'Other' ? v('otherPurpose') : purpose };
  }
  // A meeting just recorded as held, for its page after saving: the day it was held
  // (day is from the date box) and the time given for it. Without a time, the
  // planned one, but only if it was held on the planned day.
  function heldCopy(m, day, time) {
    var held = shortDay(day);
    return { id: m.meetingId, type: m.type, date: held, time: time || (toTs(m.date) === toTs(held) ? m.meetingTime : ''),
             name: m.adhikariName, post: m.adhikariPost, district: m.district || ACTIVE_DISTRICT, purpose: m.purpose };
  }
  // Called wherever the form is filled by code; typing and choosing reach it by
  // the two listeners below.
  var _copyNow = '';
  function paintPlanCopy() {
    var html = copyHtml(planCopy());
    if (html === _copyNow) return;
    _copyNow = html;
    document.getElementById('plan-side').innerHTML = html;
  }
  ['input', 'change'].forEach(function(ev) { document.getElementById('view-create').addEventListener(ev, paintPlanCopy); });
