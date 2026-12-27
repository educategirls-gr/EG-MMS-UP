  // ── Conduct ──────────────────────────────────────────────────
  // ── My Month ─────────────────────────────────────────────────
  // Leadership can see all of this in the reports and the portal. The officer
  // doing the work could see none of it. No comparison with anyone else, on
  // purpose: this is their own mirror, not a league table.
  var _OUTCOME_DONE = { Commitment:1, Information:1, Permission:1 };
  function renderMyMonth(all) {
    var card = document.getElementById('my-month-card');
    var box  = document.getElementById('my-month');
    if (!card || !box) return;
    var now = new Date();
    var mk = _MON_NAMES[now.getMonth()] + ' ' + now.getFullYear();
    function inThisMonth(d) {
      var p = String(d || '').trim().split(' ');
      return p.length === 3 && (p[1] + ' ' + p[2]) === mk;
    }
    var conducted = (all || []).filter(function(m){
      return m.status === 'Conducted' && inThisMonth(m.conductDate || m.date);
    });
    var answered = conducted.filter(function(m){ return String(m.outcome || '').trim(); });
    var produced = answered.filter(function(m){ return _OUTCOME_DONE[String(m.outcome).trim()]; });
    var overdue  = _manageMeetings.filter(function(m){
      var ts = toTs(m.date); var t0 = new Date(); t0.setHours(0,0,0,0);
      return ts && ts < t0.getTime();
    }).length;

    if (!conducted.length && !overdue) { card.style.display = 'none'; return; }

    function tile(n, l, c) {
      return '<div style="flex:1;min-width:120px;border-left:4px solid ' + c + ';background:#F9FAFB;border-radius:8px;padding:10px 14px;">' +
             '<div style="font-size:22px;font-weight:800;color:' + c + ';">' + n + '</div>' +
             '<div style="font-size:11.5px;color:#6B7280;">' + l + '</div></div>';
    }
    var html = '<div style="display:flex;flex-wrap:wrap;gap:10px;">' +
      tile(conducted.length, 'Meetings this month', '#1F4E79') +
      tile(produced.length,  'Produced something',  '#166534') +
      (overdue ? tile(overdue, 'Past their date', '#991B1B') : '') +
      '</div>';
    if (answered.length && produced.length < answered.length) {
      html += '<div style="font-size:12px;color:#6B7280;margin-top:10px;">' +
        produced.length + ' of ' + answered.length + ' meetings you recorded an outcome for produced something concrete. A courtesy visit is a normal part of the work.</div>';
    }
    if (overdue) {
      html += '<div style="font-size:12px;color:#991B1B;margin-top:8px;font-weight:600;">' +
        (overdue > 1 ? overdue + ' meetings are past their date' : 'One meeting is past its date') + ' below. Marking what happened keeps your record straight.</div>';
    }
    box.innerHTML = html;
    card.style.display = '';
  }
  var _MON_NAMES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  function ensureMyMonth() {
    if (_mymCache.data) { renderMyMonth(_mymCache.data); return; }
    gasFetch('getAllMyMeetings', { email: SESSION.email }, function(list) {
      _mymCache = { data: list, ts: Date.now() };
      renderMyMonth(list);
    }, function(){ /* the card simply stays hidden */ });
  }

  // ── Conduct draft ────────────────────────────────────────────
  // An officer fills this in standing outside an office on a phone, and the
  // Apps Script front door drops roughly a third of requests. Losing what they
  // typed means they write less the second time, or nothing at all, and we
  // never find out. So keep it as they type and put it back if the save fails.
  // Photos are deliberately not kept: five files at 3MB each would not fit in
  // browser storage, so the message says to pick them again.
  var _DRAFT_FIELDS = ['ct-h','ct-m','ct-ap','c-kp-what','c-kp-said','c-kp-next','c-outcome','c-outcome-other','c-commit-what','c-commit-due','c-fu-date','cft-h','cft-m','cft-ap'];
  function draftKey(meetingId) {
    return 'eg_draft_' + ((SESSION && SESSION.email) || '') + '_' + (meetingId || '');
  }
  function saveConductDraft() {
    var m = _manageMeetings[MODAL_IDX];
    if (!m) return;
    var d = {};
    _DRAFT_FIELDS.forEach(function(id){ var el = document.getElementById(id); if (el) d[id] = el.value; });
    var fu = document.getElementById('c-fu-toggle');
    d._fu = !!(fu && fu.checked);
    var any = _DRAFT_FIELDS.some(function(id){ return (d[id] || '').toString().trim(); });
    try {
      if (any) localStorage.setItem(draftKey(m.meetingId), JSON.stringify(d));
      else localStorage.removeItem(draftKey(m.meetingId));
    } catch (e) {}
  }
  function restoreConductDraft(meetingId) {
    var d = null;
    try { d = JSON.parse(localStorage.getItem(draftKey(meetingId)) || 'null'); } catch (e) { d = null; }
    if (!d) return;
    _DRAFT_FIELDS.forEach(function(id){
      var el = document.getElementById(id);
      if (el && d[id]) el.value = d[id];
    });
    var fu = document.getElementById('c-fu-toggle');
    if (fu && d._fu) { fu.checked = true; document.getElementById('c-fu-section').style.display = ''; }
    var hint = document.getElementById('c-kp-hint');
    if (hint) {
      hint.textContent = 'Restored what you had typed earlier for this meeting. Photos need to be picked again.';
      hint.style.display = 'block';
      hint.dataset.warned = '';      // the short-note nudge can still fire later
    }
  }
  function clearConductDraft(meetingId) {
    try { localStorage.removeItem(draftKey(meetingId)); } catch (e) {}
  }
  // Bound once; the fields themselves are reused by every meeting. Bound now if
  // the document is already parsed, since this script may run after that point
  // and a listener attached too late would never save anything.
  function bindDraftFields() {
    _DRAFT_FIELDS.concat(['c-fu-toggle']).forEach(function(id) {
      var el = document.getElementById(id);
      if (!el || el.dataset.draftBound) return;
      el.dataset.draftBound = '1';
      el.addEventListener('input', saveConductDraft);
      el.addEventListener('change', saveConductDraft);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindDraftFields);
  else bindDraftFields();

  // Three small boxes instead of one blank one. They are joined into the same
  // single field the sheet already stores, with the labels kept, which also
  // gives the tagging and prep features something structured to read.
  function buildKeyPoints() {
    var what = document.getElementById('c-kp-what').value.trim();
    var said = document.getElementById('c-kp-said').value.trim();
    var next = document.getElementById('c-kp-next').value.trim();
    var parts = [];
    if (what) parts.push('Discussed: ' + what);
    if (said) parts.push('Official said: ' + said);
    if (next) parts.push('Next step: ' + next);
    return { text: parts.join('\n'), what: what, said: said, next: next };
  }

  // What the outcome asks for next: the task and date for a Commitment, and for
  // "Other" what it was, in the officer's words.
  function onOutcomeChange(keep) {
    syncCommitBox();
    var other = document.getElementById('c-outcome').value === 'Other';
    var box = document.getElementById('c-outcome-other');
    if (!box) return;
    box.style.display = other ? '' : 'none';
    if (!other && !keep) box.value = '';
  }
  // The two commitment boxes show only for the outcome Commitment. What is
  // typed stays in them if the officer switches away and back.
  function syncCommitBox() {
    var box = document.getElementById('c-commit-box');
    if (!box) return;
    var on = (document.getElementById('c-outcome') || {}).value === 'Commitment';
    box.style.display = on ? '' : 'none';
    var due = document.getElementById('c-commit-due'), cd = document.getElementById('c-date');
    if (due && cd && cd.value) due.min = cd.value;
  }
  // Goodwill with nothing to check later. Exact phrases only, so a real task
  // that happens to mention support ("support the enrolment drive on 5th") passes.
  var _VAGUE_COMMIT = /^((he|she|they|the official|official|bsa|beo|bdo|absa|arp|dc|dm|cdo|srg|warden|principal|head teacher|teacher|sir|madam)( sir| ji| madam)? )?(has |have )?(agreed to |agree to |will |would )?(give |provide |extend )?(full |all |every |complete |all possible )?(support|cooperation|cooperate|help|sahyog|sahayog|madad)( us| our team| the team| in all activities| with all activities| in all work)?$/i;
  function readCommitment(outcome, date) {
    if (outcome !== 'Commitment') return { ok: true, what: '', due: '' };
    var what = (document.getElementById('c-commit-what').value || '').replace(/\s+/g, ' ').trim();
    var due  = document.getElementById('c-commit-due').value || '';
    if (what.length < 8) return { ok: false, msg: 'Please write what exactly the official will do.' };
    if (_VAGUE_COMMIT.test(what.replace(/[.!,]+$/, '').trim())) {
      return { ok: false, msg: '"Support" on its own is not a task anyone can check. Please write the specific thing the official will do, or choose another outcome.' };
    }
    if (!due) return { ok: false, msg: 'Please choose by when the official will do it.' };
    if (date && due < date) return { ok: false, msg: 'The date for the commitment cannot be before the meeting.' };
    return { ok: true, what: what, due: due };
  }

  function submitConduct() {
    var date = document.getElementById('c-date').value;
    var kpo  = buildKeyPoints();
    var kp   = kpo.text;
    if (!date) { showModalAlert('conduct', 'Please select a conduct date.'); return; }
    if (date > dayStr()) { showModalAlert('conduct', 'A meeting cannot be conducted on a future date. Please pick the day it actually happened.'); return; }
    if (kpo.what.length < 20) { showModalAlert('conduct', 'Please write a little more in question 1, at least a full sentence.'); return; }
    if (kpo.said.length < 20) { showModalAlert('conduct', 'Please write a little more in question 2. What the official said is the part that matters most.'); return; }
    var outcome = document.getElementById('c-outcome').value;
    if (!outcome) { showModalAlert('conduct', 'Please choose what came out of this meeting.'); return; }
    if (outcome === 'Other' && !v('c-outcome-other')) {
      showModalAlert('conduct', 'Please write what the outcome was.'); markFields(['c-outcome-other']); return;
    }
    var commit = readCommitment(outcome, date);
    if (!commit.ok) { showModalAlert('conduct', commit.msg); return; }

    var followUp = null;
    if (document.getElementById('c-fu-toggle').checked) {
      var fuDate = document.getElementById('c-fu-date').value;
      if (!fuDate) { showModalAlert('conduct', 'Please select a follow-up date.'); return; }
      followUp = { date: fuDate, time: getPickerTime('cft-h', 'cft-m', 'cft-ap') };
    }
    var allFiles = [];
    for (var n = 1; n <= 5; n++) {
      var inp = document.getElementById('ph-inp-' + n);
      if (inp && inp.files && inp.files[0]) {
        if (inp.files[0].size > 15 * 1024 * 1024) {
          showModalAlert('conduct', 'Photo ' + n + ' is unusually large. Please take it again at a normal setting.'); return;
        }
        allFiles.push(inp.files[0]);
      }
    }
    // Photos are optional now - proceed even with 0 photos
    var m   = _manageMeetings[MODAL_IDX];
    var btn = document.getElementById('conduct-submit-btn');
    clearModalAlert('conduct');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span>' + (allFiles.length ? 'Preparing photos...' : 'Generating MoM...');
    var momWin = openMomWindow();
    if (allFiles.length === 0) { doSendConduct(m, date, btn, kp, [], followUp, outcome, momWin); return; }
    var photos = [], shrunk = 0;
    allFiles.forEach(function(f) {
      compressPhoto(f, function(p) {
        if (p && p.data) photos.push(p);
        if (++shrunk < allFiles.length) return;
        // Nothing usable came back from any of them: say so rather than filing
        // the meeting silently without its photos.
        if (!photos.length) {
          closeMomWindow(momWin);
          btn.disabled = false; btn.innerHTML = momBtnLabel();
          showModalAlert('conduct', 'The photos could not be read. Please pick them again.');
          return;
        }
        doSendConduct(m, date, btn, kp, photos, followUp, outcome, momWin);
      });
    });
  }
  // ── Photos ───────────────────────────────────────────────────
  // A phone camera photo is three or four megabytes, and base64 adds a third
  // again on the wire, so five of them was twenty megabytes going up a mobile
  // connection while the officer stood outside an office watching a spinner.
  // Resized to 1600px and saved as JPEG they come to roughly a tenth of that,
  // and nothing in a meeting photo needs more than that. If anything at all
  // goes wrong the original is sent untouched, because losing the photo would
  // be far worse than sending a large one.
  var PHOTO_MAX_PX = 1600, PHOTO_QUALITY = 0.75;
  function readPhotoRaw(file, done) {
    var r = new FileReader();
    r.onload  = function(e) { done({ name: file.name, type: file.type, data: (e.target.result || '').split(',')[1] }); };
    r.onerror = function() { done(null); };
    r.readAsDataURL(file);
  }
  function compressPhoto(file, done) {
    if (!file.type || file.type.indexOf('image/') !== 0) { readPhotoRaw(file, done); return; }
    var url, img = new Image();
    try { url = URL.createObjectURL(file); } catch (e) { readPhotoRaw(file, done); return; }
    img.onload = function() {
      try {
        var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
        if (!w || !h) { URL.revokeObjectURL(url); readPhotoRaw(file, done); return; }
        var scale = Math.min(1, PHOTO_MAX_PX / Math.max(w, h));
        var cv = document.createElement('canvas');
        cv.width  = Math.max(1, Math.round(w * scale));
        cv.height = Math.max(1, Math.round(h * scale));
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        var b64 = (cv.toDataURL('image/jpeg', PHOTO_QUALITY) || '').split(',')[1];
        URL.revokeObjectURL(url);
        // Already small, or the canvas gave us something bigger: keep the original.
        if (!b64 || b64.length >= file.size) { readPhotoRaw(file, done); return; }
        done({ name: (file.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg', type: 'image/jpeg', data: b64 });
      } catch (e) { try { URL.revokeObjectURL(url); } catch (e2) {} readPhotoRaw(file, done); }
    };
    img.onerror = function() { try { URL.revokeObjectURL(url); } catch (e2) {} readPhotoRaw(file, done); };
    img.src = url;
  }

  // One place decides what the button says, so it can never promise a document
  // that was switched off.
  function momBtnLabel() {
    return ((document.getElementById('c-make-mom') || {}).checked)
      ? '💾 Save &amp; Generate MoM' : '💾 Save Meeting';
  }
  function onMomToggle() {
    var b = document.getElementById('conduct-submit-btn');
    if (b && !b.disabled) b.innerHTML = momBtnLabel();
  }
  // The MoM opens in a tab of its own (27 Dec 2026, from Rajasthan). The tab is
  // opened on the tap itself, while it still counts as the officer's own action,
  // or the browser blocks it as a pop-up; the document is loaded into it once
  // the server has written it. Anything but a saved meeting with a MoM closes it.
  function openMomWindow() {
    if (!(document.getElementById('c-make-mom') || {}).checked) return null;
    try {
      var w = window.open('', '_blank');
      if (!w) return null;
      w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MoM</title></head>' +
        '<body style="margin:0;font-family:Arial,sans-serif;color:#374151;"><div style="max-width:460px;margin:0 auto;padding:40px 24px;line-height:1.6;">' +
        '<p style="font-size:18px;font-weight:700;color:#7B1010;margin:0 0 10px;">' + esc(hiT('Generating the MoM document...')) + '</p>' +
        '<p style="font-size:14px;margin:0;">' + esc(hiT('It opens here by itself when it is ready. If it does not, go back to the app: the MoM is also in My Meetings.')) + '</p>' +
        '</div></body></html>');
      w.document.close();
      try { w.opener = null; } catch (e2) {}   // the document cannot reach back into the app
      return w;
    } catch (e) { return null; }
  }
  function closeMomWindow(w) { try { if (w && !w.closed) w.close(); } catch (e) {} }
  // Loads the finished MoM into that tab. False when there is no tab to load it
  // into (blocked, or closed meanwhile): the success box then offers a button.
  function showMomIn(w, url) {
    if (!/^https:\/\//.test(url || '')) { closeMomWindow(w); return false; }
    try { if (w && !w.closed) { w.location.replace(url); return true; } } catch (e) {}
    return false;
  }

  function doSendConduct(m, date, btn, kp, photos, followUp, outcome, momWin) {
    var wantMom = (document.getElementById('c-make-mom') || {}).checked;
    btn.innerHTML = '<span class="spinner"></span>' + (wantMom ? 'Generating MoM...' : 'Saving...');
    var time = getPickerTime('ct-h', 'ct-m', 'ct-ap');
    gasPost('conductMeeting', {
      meetingId: m.meetingId, district: m.district || ACTIVE_DISTRICT,
      employeeName: SESSION.name, designation: SESSION.designation || SESSION.role, email: SESSION.email,
      originalDate: m.date, originalTime: m.meetingTime, duration: m.duration, meetingType: m.type,
      adhikariName: m.adhikariName, adhikariPost: m.adhikariPost,
      purpose: m.purpose, agenda: m.agenda,
      colleagueName: m.colleagueName || '', colleaguePost: m.colleaguePost || '',
      conductDate: date, conductTime: time, keyPoints: kp, photos: photos,
      outcome: outcome || '',
      // read again here rather than passed along: empty unless the outcome is Commitment
      commitWhat: outcome === 'Commitment' ? readCommitment(outcome, date).what : '',
      commitDue:  outcome === 'Commitment' ? readCommitment(outcome, date).due  : '',
      outcomeOther: outcome === 'Other' ? v('c-outcome-other') : '',
      skipMom: !(document.getElementById('c-make-mom') || {}).checked,
      followUp: followUp || null
    }, function(res) {
      btn.disabled = false; btn.innerHTML = momBtnLabel();
      var momShown = false;
      if (res.success) momShown = showMomIn(momWin, res.momUrl); else closeMomWindow(momWin);
      if (res.success) {
        clearConductDraft(m.meetingId);
        invalidateFrontCache();
        closeActionModal();
        if (res.photoError) showToast('⚠️ Photo upload failed: ' + res.photoError, 6000);
        else if (wantMom && !res.momUrl) showToast('The meeting is saved, but its MoM document could not be made.', 8000);
        showConductSuccess(momShown ? '' : res.momUrl, res.photoFolderUrl, res.followUpId, followUp);
        loadManageMeetings(true);
      } else if (res.message === 'POOR_NOTE') {
        showModalAlert('conduct', 'This does not read like a record of a real meeting, ' + (res.reason || 'it says very little') + '. Nothing has been saved, so please write what actually happened and save again.');
      } else if (res.message === 'IN_PROGRESS') {
        // An earlier tap is still being saved on the server: wait for that one.
        btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>Checking...';
        showModalAlert('conduct', 'This meeting is still being saved. Checking in a moment...');
        setTimeout(function() { checkConductLanded(m, btn, 2); }, 8000);
      } else if (res.message === 'ALREADY_CONDUCTED') {
        // The earlier save did land, the browser just never heard back. Finish
        // the way a success finishes, so nobody is left staring at an error
        // over work that is already in the sheet.
        clearConductDraft(m.meetingId);
        invalidateFrontCache();
        closeActionModal();
        showToast('This meeting was already recorded, so it was not saved a second time.', 6000);
        loadManageMeetings(true);
      } else if (res.message === 'DUPLICATE_NOTE') {
        showModalAlert('conduct', 'This note is word for word the same as one of your earlier meetings. Please write what actually happened in this one.');
      } else { showModalAlert('conduct', res.message || 'An error occurred.'); }
    }, function(e) {
      // No reply is not the same as "not saved": the server often finishes after
      // the connection has given up. So drop the kept lists and look first.
      closeMomWindow(momWin);
      invalidateFrontCache();
      saveConductDraft();
      btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>Checking...';
      showModalAlert('conduct', 'No reply from the server yet. Checking whether the meeting was saved...');
      setTimeout(function() { checkConductLanded(m, btn, 2); }, 8000);
    });
  }

  // After a lost reply: is this meeting conducted now? Then finish as a save
  // finishes. Not yet: look again, then say it did not save, with what was
  // typed kept. Pressing Save again cannot file it twice (ALREADY_CONDUCTED,
  // and IN_PROGRESS while the first save is still running).
  function checkConductLanded(m, btn, triesLeft) {
    function notYet() {
      if (triesLeft > 0) { setTimeout(function() { checkConductLanded(m, btn, triesLeft - 1); }, 10000); return; }
      btn.disabled = false; btn.innerHTML = momBtnLabel();
      showModalAlert('conduct', 'Could not save. What you typed is safe, so try again when you have signal. If you close the app it will still be here.');
    }
    gasFetch('getMyMeetings', { email: SESSION.email }, function(list) {
      var row = (list || []).filter(function(x) { return x.meetingId === m.meetingId; })[0];
      if (!row || row.status !== 'Conducted') { notYet(); return; }
      btn.disabled = false; btn.innerHTML = momBtnLabel();
      clearConductDraft(m.meetingId);
      if (MODAL_IDX >= 0 && _manageMeetings[MODAL_IDX] === m) closeActionModal();
      _manageCache = { data: list, ts: Date.now() };
      writeStoredManage(list);
      renderManageMeetings(list);
      showToast('The meeting was saved; the reply was only slow. Its MoM is in My Meetings.', 8000);
    }, notYet);
  }
  // momUrl: only when the MoM could not be opened in its own tab.
  function showConductSuccess(momUrl, photoUrl, followUpId, followUp) {
    var body = document.getElementById('success-conduct');
    var fuHtml = '', momHtml = /^https:\/\//.test(momUrl || '')
      ? '<div style="margin-top:14px;"><a href="' + esc(momUrl).replace(/"/g, '&quot;') + '" target="_blank" rel="noopener" class="rep-link rep-link-mom" style="font-size:13px;padding:8px 18px;">📄 Open the MoM</a></div>'
      : '';
    if (followUpId && followUp) {
      fuHtml = '<div style="background:#EFF6FF;border:1px solid #BFDBFE;border-radius:8px;padding:10px 14px;margin:14px 0;text-align:left;">' +
        '<div style="font-size:12px;font-weight:700;color:#1D4ED8;margin-bottom:4px;">📅 Follow-up Meeting Scheduled</div>' +
        '<div style="font-size:12px;color:#374151;">ID: <strong>' + esc(followUpId) + '</strong></div>' +
        '<div style="font-size:12px;color:#374151;">Date: <strong>' + esc(followUp.date) + (followUp.time ? '&nbsp;&nbsp;' + esc(followUp.time) : '') + '</strong></div>' +
        '</div>';
    }
    body.innerHTML =
      '<div style="font-size:44px;margin-bottom:10px;">✅</div>' +
      '<p style="font-size:15px;font-weight:700;color:#166534;margin-bottom:4px;">Meeting Conducted Successfully!</p>' +
      '<p style="font-size:12px;color:#6B7280;margin-bottom:4px;">MoM and photos are available in My Meetings.</p>' +
      fuHtml + momHtml +
      '<div style="margin-top:18px;"><button class="btn-submit" onclick="closeSuccessModal()" style="padding:10px 32px;background:#166534;font-size:13px;">✕ &nbsp;Close</button></div>';
    showSuccessPart('conduct', 'Meeting Saved!');
    document.getElementById('success-mtg-id').textContent = '';
    document.getElementById('success-overlay').style.display = '';
    document.getElementById('success-modal').style.display   = '';
  }

  // ── Postpone ─────────────────────────────────────────────────
  function submitPostpone() {
    var newDate = document.getElementById('p-newdate').value;
    if (!newDate) { showModalAlert('postpone', 'Please select a new date.'); return; }
    var m = _manageMeetings[MODAL_IDX];
    var origTs = toTs(m.date);
    if (origTs && new Date(newDate).getTime() <= origTs) {
      showModalAlert('postpone', 'New date must be after the original meeting date (' + m.date + ').'); return;
    }
    clearModalAlert('postpone');
    saveInBackground('postponeMeeting', {
      meetingId: m.meetingId, district: m.district || ACTIVE_DISTRICT,
      employeeName: SESSION.name, email: SESSION.email,
      adhikariName: m.adhikariName, adhikariPost: m.adhikariPost, purpose: m.purpose,
      originalDate: m.date, newDate: newDate, reason: document.getElementById('p-reason').value.trim()
    }, m, 'Meeting postponed. New date: ' + newDate);
  }

  // ── Cancel / No Conduct ──────────────────────────────────────
  function submitCancel() {
    var reason = document.getElementById('x-reason').value.trim();
    if (!reason) { showModalAlert('cancel', 'Please enter a reason.'); return; }
    var m = _manageMeetings[MODAL_IDX];
    clearModalAlert('cancel');
    saveInBackground('cancelMeeting', { meetingId: m.meetingId, reason: reason }, m, 'Meeting marked as no-conduct.');
  }

  // ── Saving in the background ─────────────────────────────────
  // Postpone and No Conduct are one line each for the script, but Google's
  // front door holds the request anywhere from a few seconds to a minute
  // (measured 27 Sep 2026: 7, 12, 14, 27 and 63 s for the same request). The
  // form used to sit open with a spinner all that while, its Back button still
  // live, and closing it and sending again recorded the same meeting as not
  // held twice (MTG-20260927-142753). So the form closes at once, the meeting
  // leaves the list while it saves, and a message says when it is done. If
  // the server says no, the meeting comes back to the list. The server also
  // writes each of these once now, so a second copy that does get through
  // changes nothing.
  var _savingMids = {};
  function saveInBackground(action, data, m, doneMsg) {
    var mid = m.meetingId, who = m.adhikariName || mid;
    _savingMids[mid] = 1;
    closeActionModal();
    if (_manageCache.data) renderManageMeetings(_manageCache.data);
    showToast('Saving in the background. You can carry on.');
    gasPost(action, data, function(res) {
      delete _savingMids[mid];
      if (res && res.success) {
        invalidateFrontCache();
        showToast(doneMsg, 6000);
        loadManageMeetings(true);
      } else if (res && res.message === 'ACCESS_REVOKED') {
        forceLogout('Your access has been revoked. Please contact Admin.');
      } else {
        if (_manageCache.data) renderManageMeetings(_manageCache.data);
        showToast('Not saved for ' + who + ': ' + ((res && res.message) || 'An error occurred.'), 9000);
      }
    }, function() {
      // The network gave out, so it may or may not have landed. Show what the
      // sheet says; doing it again is safe either way.
      delete _savingMids[mid];
      invalidateFrontCache();
      loadManageMeetings(true);
      showToast('Could not confirm the save for ' + who + '. If it is still in the list, please do it again.', 9000);
    });
  }
  // Leaving the page could cut a save off halfway, so the browser asks first.
  window.addEventListener('beforeunload', function(e) {
    for (var k in _savingMids) { e.preventDefault(); e.returnValue = ''; return ''; }
  });

  // ── Delete ───────────────────────────────────────────────────
  function deleteMeetingRow() {
    var m = _manageMeetings[MODAL_IDX];
    if (!confirm(hiT('Permanently delete meeting "' + m.meetingId + '"?'))) return;
    gasFetch('deleteMeeting', { meetingId: m.meetingId, email: SESSION.email }, function(res) {
      if (res.success) { invalidateFrontCache(); closeActionModal(); showToast('Meeting deleted successfully.'); loadManageMeetings(true); }
      else alert(hiT('Delete failed: ' + res.message));
    }, function(e) { alert(hiT('Error: ' + e.message)); });
  }

