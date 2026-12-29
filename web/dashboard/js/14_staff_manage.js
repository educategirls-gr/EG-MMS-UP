  // ── Staff Manage (27 Dec 2026, from Rajasthan) ────────────────
  // Only for the owner and the people in STAFF_ADMINS on the server: getDropdownData
  // says canManageStaff and the menu item appears; for everyone else nothing
  // here ever runs. The server checks every action again. Add, transfer or
  // change post/role, remove; nobody changes their own row. Each save carries
  // a reqId and a lost reply is asked again with the same one, so a repeat
  // never makes a second change.
  // One person can cover several blocks, also in two districts (UP keeps a row
  // for each): the form holds them in _st.places as {d: district, b: block}.
  var _st = { data: null, mode: 'add', cur: null, reqId: '', busy: false, lists: false, tab: 'staff', places: [], main: '' };
  var ST_ROLES = { State: 'ok', Zone: 'fu', District: 'pl', Field: 'po' };   // the roles there are, and the colour of each one's tag
  // lists: getDropdownData said canManageLists. The menu item is
  // then called Admin and the page gets a Lists tab; for everyone else it is
  // Staff Manage exactly as before.
  // The answer is also kept in this browser, for this person only. It can take
  // half a minute to come, and the item used to stay hidden all that time, or
  // for the whole visit when every try was refused. stNavAtStart shows it from
  // what was kept, and the answer then corrects it. That opens nothing: the
  // server checks every action again.
  function stNavKey() { return 'eg_staff_nav_' + String(SESSION.email || '').trim().toLowerCase(); }
  function stNavAtStart() {
    var was = '';
    try { was = localStorage.getItem(stNavKey()) || ''; } catch (e) {}
    if (was === 'admin' || was === 'staff') stShowNav(true, was === 'admin');
  }
  function stShowNav(on, lists) {
    _st.lists = !!lists;
    try {
      if (on || lists) localStorage.setItem(stNavKey(), lists ? 'admin' : 'staff');
      else localStorage.removeItem(stNavKey());
    } catch (e) {}
    var n = document.getElementById('nav-staff'); if (n) n.style.display = (on || lists) ? '' : 'none';
    var lab = document.getElementById('nav-staff-label'), ic = document.getElementById('nav-staff-icon');
    if (lab) lab.textContent = lists ? 'Admin' : 'Staff Manage';
    if (ic)  ic.className    = 'ic ' + (lists ? 'i-admin' : 'i-people');
    TOPBAR.staff = lists ? { title: 'Admin', sub: 'Staff, and the lists in the plan form' }
                         : { title: 'Staff Manage', sub: 'Add, transfer or remove staff' };
    var t = document.getElementById('adm-tabs'); if (t) t.style.display = lists ? '' : 'none';
    if (!lists) admTab('staff');
  }
  // ── Admin page tabs ───────────────────────────────────────────
  function admTab(t) {
    _st.tab = (t === 'lists' && _st.lists) ? 'lists' : 'staff';
    var s = document.getElementById('adm-staff'), l = document.getElementById('adm-lists');
    if (s) s.style.display = _st.tab === 'staff' ? '' : 'none';
    if (l) l.style.display = _st.tab === 'lists' ? '' : 'none';
    ['staff', 'lists'].forEach(function(x) { var b = document.getElementById('adm-tab-' + x); if (b) b.classList.toggle('on', x === _st.tab); });
  }
  function admOpen() { if (_st.tab === 'lists') lsLoad(); else loadStaff(); }
  function admSwitch(t) { admTab(t); admOpen(); }
  function stSplit(v) {
    var out = [];
    (Array.isArray(v) ? v : String(v || '').split(/[,;]/)).forEach(function(x) {
      var t = String(x || '').trim().toUpperCase().replace(/\s+/g, ' ');
      if (t && out.indexOf(t) === -1) out.push(t);
    });
    return out;
  }
  function stChecked(id) {
    return Array.prototype.map.call(document.querySelectorAll('#' + id + ' input:checked'), function(i) { return i.value; });
  }
  function loadStaff() {
    var box = document.getElementById('st-content');
    if (!_st.data) box.innerHTML = waitBox();
    gasFetch('staffList', {}, function(res) {
      if (!res || !res.success) {
        if (res && res.message === 'FORBIDDEN') { stShowNav(false); showView('create'); showToast('Staff Manage is not available for your login.', 6000); return; }
        box.innerHTML = failBox((res && res.message) || 'Could not load the staff list.');
        return;
      }
      _st.data = res;
      stFillFilters(); stRender(); stRenderLog();
    }, function(e) {
      box.innerHTML = failBox(gasErrText(e));
    });
  }
  // [{d, b}] as text: "KUSHINAGAR: KHADDA; MAHRAJGANJ: BRIDGEMANGANJ, MAHRAJGANJ"
  function stByDistrict(places) {
    var ds = [], by = {};
    (places || []).forEach(function(p) { if (!by[p.d]) { by[p.d] = []; ds.push(p.d); } by[p.d].push(p.b || '-'); });
    return ds.map(function(d) { return { d: d, blocks: by[d] }; });
  }
  function stDistsOf(s) {
    if (s.role === 'Field') return stByDistrict(s.places).map(function(x) { return x.d; });
    return stSplit(s.district).concat(stSplit(s.addl));
  }
  function stDistricts() { return Object.keys((_st.data && _st.data.districts) || {}).sort(); }
  function stFillFilters() {
    var sel = document.getElementById('st-district'), keep = sel.value;
    sel.innerHTML = '<option value="">All Districts</option><option value="-">State level</option>' +
      stDistricts().map(function(d) { return '<option value="' + esc(d) + '">' + esc(d) + '</option>'; }).join('');
    sel.value = keep;
  }
  function stRows() {
    var d = document.getElementById('st-district').value, r = document.getElementById('st-role').value;
    var q = (document.getElementById('st-search').value || '').trim().toLowerCase();
    return _st.data.staff.map(function(s, i) { s._i = i; return s; }).filter(function(s) {
      var ds = stDistsOf(s);
      if (d === '-' && ds.length) return false;
      if (d && d !== '-' && ds.indexOf(d) === -1) return false;
      if (r && s.role !== r) return false;
      if (q && [s.name, s.email, s.designation, s.zone, ds.join(' '), (s.places || []).map(function(p) { return p.b; }).join(' ')].join(' ').toLowerCase().indexOf(q) === -1) return false;
      return true;
    }).sort(function(a, b) { return (a.district || '').localeCompare(b.district || '') || (a.name || '').localeCompare(b.name || ''); });
  }
  function stRender() {
    if (!_st.data) return;
    var rows = stRows(), me = (_st.data.me || '').toLowerCase(), iAmOwner = !!_st.data.owner;
    var owners = (_st.data.owners || []).map(function(x) { return String(x).toLowerCase(); });
    var admins = (_st.data.admins || []).map(function(x) { return String(x).toLowerCase(); });
    var listAdmins = (_st.data.listAdmins || []).map(function(x) { return String(x).toLowerCase(); });
    document.getElementById('st-count').textContent = rows.length + ' of ' + _st.data.staff.length + ' people';
    if (!rows.length) {
      document.getElementById('st-content').innerHTML = emptyBox('search', 'No one matches.');
      return;
    }
    document.getElementById('st-content').innerHTML = rows.map(function(s) {
      var em = (s.email || '').toLowerCase(), mine = em === me;
      var isOwner = owners.indexOf(em) !== -1, hasKey = !isOwner && admins.indexOf(em) !== -1;
      var isAdm = hasKey && listAdmins.indexOf(em) !== -1, lvl = isAdm ? 'admin' : hasKey ? 'staff' : 'none';
      // Only the owner changes an owner's row or the row of someone else who manages staff.
      // The owner chooses each person's access here: none, Staff Manage, or Admin.
      var acts = mine ? ''
        : (!iAmOwner && (isOwner || hasKey)) ? '<span class="st-lock"><span class="ic i-lock"></span><span>Protected</span></span>'
        : '<button type="button" class="key sm i-edit" onclick="stOpen(\'edit\',' + s._i + ')">Edit</button>' +
          '<button type="button" class="key sm i-bin" onclick="stOpenRemove(' + s._i + ')">Remove</button>' +
          (iAmOwner && !isOwner ? '<select class="st-level" title="Access" onchange="stSetLevel(' + s._i + ', this)" data-was="' + lvl + '">' +
            '<option value="none"' + (lvl === 'none' ? ' selected' : '') + '>No access</option>' +
            '<option value="staff"' + (lvl === 'staff' ? ' selected' : '') + '>Staff Manage</option>' +
            '<option value="admin"' + (lvl === 'admin' ? ' selected' : '') + '>Admin (Staff + Lists)</option>' +
          '</select>' : '');
      return '<div class="st-row">' +
        '<div class="st-main"><div class="st-name">' + esc(s.name) + (mine ? ' <span class="st-you">You</span>' : '') +
          (isOwner ? ' <span class="st-you st-owner">Owner</span>' : '') +
          (isAdm ? ' <span class="st-you st-adm"><span class="ic i-admin"></span><span>Admin</span></span>'
            : hasKey ? ' <span class="st-you st-key"><span class="ic i-key"></span><span>Staff Manage</span></span>' : '') + '</div>' +
          '<div class="st-sub">' + esc(s.designation) + ' &middot; ' + esc(s.email) + '</div></div>' +
        '<div class="st-place">' + stPlaceHtml(s) + '</div>' +
        '<div class="st-role">' + tag(s.role, ST_ROLES[s.role]) + '</div>' +
        '<div class="st-acts">' + acts + '</div>' +
      '</div>';
    }).join('');
  }
  function stPlaceHtml(s) {
    if (s.role === 'Field') return stByDistrict(s.places).map(function(x, i, all) {
      return '<div>' + esc(x.d || '-') + (all.length > 1 && x.d === s.district ? ' <span class="st-addl">(main)</span>' : '') + '</div>' +
        '<div class="st-sub">' + esc(x.blocks.join(', ')) + '</div>';
    }).join('') || '-';
    if (s.role === 'Zone') return '<div>' + esc(s.zone || '-') + '</div>';
    return '<div>' + (s.district ? esc(s.district) : '<span>State level</span>') + (s.addl ? ' <span class="st-addl">+ ' + esc(s.addl) + '</span>' : '') + '</div>';
  }
  function stRenderLog() {
    var log = (_st.data && _st.data.log) || [], el = document.getElementById('st-log');
    var how = { Add: 'add', Edit: 'edit', Transfer: 'move', Remove: 'del', 'Access given': 'give' };
    if (!log.length) { el.innerHTML = '<p class="ls-note">No changes made here yet.</p>'; return; }
    // [When, By, Action, Email, Name, Before, After, Note]
    el.innerHTML = log.map(function(r) {
      var change = r[5] && r[6] ? esc(r[5]) + ' &rarr; ' + esc(r[6]) : esc(r[6] || r[5] || '');
      return '<div class="st-log-item"><span class="st-tag ' + (how[r[2]] || '') + '">' + esc(r[2]) + '</span>' +
        '<b>' + esc(r[4]) + '</b> &middot; ' + change + (r[7] ? ' &middot; ' + esc(r[7]) : '') +
        '<div class="st-sub">' + esc(r[0]) + ' &middot; ' + esc(r[1]) + '</div></div>';
    }).join('');
  }
  function stModal(show, part) {
    document.getElementById('staff-overlay').style.display = show ? 'block' : 'none';
    document.getElementById('staff-modal').style.display   = show ? 'flex'  : 'none';
    document.getElementById('st-form').style.display   = part === 'form'   ? '' : 'none';
    document.getElementById('st-remove').style.display = part === 'remove' ? '' : 'none';
    ['st-f-alert', 'st-r-alert'].forEach(function(id) { var a = document.getElementById(id); a.classList.remove('show'); a.textContent = ''; });
  }
  function stClose() { if (!_st.busy) stModal(false); }
  function stNewReq() { return 'st' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function stOpen(mode, i) {
    if (!_st.data) return;
    _st.mode = mode === 'edit' ? 'edit' : 'add';
    var s = _st.mode === 'edit' ? _st.data.staff[i] : { name: '', email: '', designation: '', role: 'Field', district: '', zone: '', addl: '', places: [] };
    if (!s) return;
    _st.cur = s; _st.reqId = stNewReq();
    document.getElementById('st-m-title').textContent = _st.mode === 'edit' ? 'Edit Staff' : 'Add Staff';
    document.getElementById('st-m-sub').textContent   = _st.mode === 'edit' ? s.name + ' · ' + s.email : 'They can sign in as soon as this is saved.';
    document.getElementById('st-f-name').value  = s.name || '';
    var em = document.getElementById('st-f-email');
    em.value = s.email || ''; em.readOnly = _st.mode === 'edit';
    document.getElementById('st-f-desig').value = s.designation || '';
    var seen = {};
    document.getElementById('st-desig-list').innerHTML = _st.data.staff.map(function(x) { return x.designation; })
      .filter(function(d) { if (!d || seen[d]) return false; seen[d] = 1; return true; }).sort()
      .map(function(d) { return '<option value="' + esc(d) + '">'; }).join('');
    document.getElementById('st-f-role').value = ST_ROLES[s.role] ? s.role : 'Field';
    var ds = document.getElementById('st-f-district'), cur = (s.district || '').toUpperCase();
    ds.innerHTML = '<option value="">- Select District -</option>' +
      stDistricts().map(function(d) { return '<option value="' + esc(d) + '">' + esc(d) + '</option>'; }).join('');
    ds.value = cur;
    _st.places = (s.places || []).map(function(p) { return { d: p.d, b: p.b }; });
    _st.main = cur;
    document.getElementById('st-f-zone').innerHTML = '<option value="">- Select Zone -</option>' +
      (_st.data.zones || []).map(function(z) { return '<option value="' + esc(z) + '">' + esc(z) + '</option>'; }).join('');
    document.getElementById('st-f-zone').value = s.zone || '';
    document.getElementById('st-f-newblock').value = '';
    stDistrictChanged();
    var have = stSplit(s.addl);
    var extra = have.filter(function(d) { return !_st.data.districts[d]; });   // an old spelling the person already has
    document.getElementById('st-f-addl').innerHTML = stDistricts().concat(extra).map(function(d) {
      return '<label><input type="checkbox" value="' + esc(d) + '"' + (have.indexOf(d) !== -1 ? ' checked' : '') + '> ' + esc(d) + '</label>';
    }).join('');
    stRoleChanged();
    stModal(true, 'form');
    if (_st.mode === 'add') document.getElementById('st-f-name').focus();
  }
  // The blocks of the district that is picked, ticked where the person has
  // them. Ticks in other districts stay in _st.places and show as chips.
  function stDistrictChanged() {
    var d = document.getElementById('st-f-district').value, box = document.getElementById('st-f-blocks');
    document.getElementById('st-newblock-row').style.display = d ? 'flex' : 'none';
    stChips();
    if (!d) { box.innerHTML = '<div class="st-sub">Pick a district first.</div>'; return; }
    var list = ((_st.data.districts || {})[d] || []).slice();
    _st.places.forEach(function(p) { if (p.d === d && p.b && list.indexOf(p.b) === -1) list.push(p.b); });
    box.innerHTML = list.map(function(b) {
      return '<label><input type="checkbox" value="' + esc(b) + '"' + (stHas(d, b) ? ' checked' : '') + ' onchange="stTick(this)"> ' + esc(b) + '</label>';
    }).join('') || '<div class="st-sub">No blocks in the list for this district yet. Type the block below.</div>';
  }
  function stHas(d, b) { return _st.places.some(function(p) { return p.d === d && p.b === b; }); }
  function stTick(box) {
    var d = document.getElementById('st-f-district').value, b = box.value;
    if (box.checked) { if (!stHas(d, b)) _st.places.push({ d: d, b: b }); }
    else _st.places = _st.places.filter(function(p) { return !(p.d === d && p.b === b); });
    stChips();
  }
  function stChips() {
    document.getElementById('st-f-chosen').innerHTML = _st.places.length
      ? _st.places.map(function(p, i) {
          return '<span class="st-chip">' + esc(p.b || '-') + ' <span class="st-chip-d">' + esc(p.d) + '</span>' +
            '<button type="button" title="Remove" onclick="stUnpick(' + i + ')"><span class="ic i-x"></span></button></span>';
        }).join('')
      : '<span class="st-sub">No block picked yet.</span>';
    stMain();
  }
  // Blocks in more than one district: one of them is the main district, the one
  // their meetings are saved under. It stays as it was until it is changed here
  // or its last block is taken away.
  function stMain() {
    var ds = stByDistrict(_st.places).map(function(x) { return x.d; }), sel = document.getElementById('st-f-main');
    if (ds.indexOf(_st.main) === -1) _st.main = ds[ds.length - 1] || '';
    sel.innerHTML = ds.map(function(d) { return '<option value="' + esc(d) + '">' + esc(d) + '</option>'; }).join('');
    sel.value = _st.main;
    document.getElementById('st-main-row').style.display = ds.length > 1 && document.getElementById('st-f-role').value === 'Field' ? '' : 'none';
  }
  function stUnpick(i) { _st.places.splice(i, 1); stDistrictChanged(); }
  // UP has no official block list, so a block nobody has yet is typed here. One
  // that only differs in spacing is the block already in the list.
  function stAddBlock() {
    var el = document.getElementById('st-f-newblock'), d = document.getElementById('st-f-district').value;
    var b = (stSplit(el.value)[0] || ''), tight = function(x) { return x.replace(/[^A-Z0-9]/g, ''); };
    if (!d || !b) { el.focus(); return; }
    var have = ((_st.data.districts || {})[d] || []).filter(function(x) { return tight(x) === tight(b); })[0];
    if (!have && !/^[A-Z][A-Z0-9 .()\-]{1,39}$/.test(b)) { stAlert('st-f-alert', 'Type the block name in English letters.'); return; }
    if (!have && !confirm('Add ' + b + ' as a new block of ' + d + '?\n\nNo one has this block right now. Please check the spelling.')) return;
    if (!stHas(d, have || b)) _st.places.push(have ? { d: d, b: have } : { d: d, b: b, isNew: true });
    el.value = '';
    stDistrictChanged();
  }
  function stRoleChanged() {
    var r = document.getElementById('st-f-role').value, show = function(id, on) { document.getElementById(id).style.display = on ? '' : 'none'; };
    // Field: blocks, in one district or more. District: a district, and any
    // additional ones. Zone: the zone. State staff cover everything.
    show('st-dist-row',   r === 'Field' || r === 'District');
    show('st-blocks-row', r === 'Field');
    show('st-addl-row',   r === 'District');
    show('st-zone-row',   r === 'Zone');
    show('st-dist-hint',  r === 'Field');
    stMain();
  }
  function stAlert(id, msg) { var a = document.getElementById(id); a.textContent = msg; a.classList.add('show'); }
  // A lost reply is asked again with the same reqId; the server answers a repeat with its first answer.
  function stPost(action, body, done) {
    var tries = 0;
    (function go() {
      gasPost(action, body, function(res) { done(res || { success: false, message: 'No answer from the server.' }); }, function() {
        if (++tries <= 2) { setTimeout(go, 1500); return; }
        done({ success: false, message: 'Could not confirm. Close this and refresh the list to see whether it went through.' });
      });
    })();
  }
  function stBusy(btnId, on, label) {
    _st.busy = on;
    var b = document.getElementById(btnId);
    if (on) { b.dataset.label = b.textContent; b.textContent = label; } else if (b.dataset.label) { b.textContent = b.dataset.label; }
    b.disabled = on;
  }
  function stSave() {
    if (_st.busy) return;
    var role = document.getElementById('st-f-role').value;
    var rec = {
      name:        document.getElementById('st-f-name').value.trim(),
      email:       document.getElementById('st-f-email').value.trim().toLowerCase(),
      designation: document.getElementById('st-f-desig').value.trim(),
      role:        role,
      district:    role === 'District' ? document.getElementById('st-f-district').value : '',
      zone:        role === 'Zone' ? document.getElementById('st-f-zone').value : '',
      places:      role === 'Field' ? _st.places : [],
      main:        role === 'Field' ? _st.main : '',
      addl:        role === 'District' ? stChecked('st-f-addl') : []
    };
    var bad = !rec.name ? 'Name is required.'
      : !/^[^@\s]+@educategirls\.ngo$/.test(rec.email) ? 'Email must be an @educategirls.ngo address.'
      : !rec.designation ? 'Designation is required.'
      : (role === 'District' && !rec.district) ? 'Pick a district.'
      : (role === 'Zone' && !rec.zone) ? 'Pick a zone.'
      : (role === 'Field' && !rec.places.length) ? 'Pick at least one block.' : '';
    if (!bad && role === 'Field' && document.getElementById('st-f-newblock').value.trim())
      bad = 'You typed a block but did not add it. Press Add, or clear the box.';
    if (bad) { stAlert('st-f-alert', bad); return; }
    stBusy('st-f-save', true, 'Saving...');
    stPost('staffSave', { mode: _st.mode, origEmail: _st.mode === 'edit' ? _st.cur.email : '', rec: rec, reqId: _st.reqId }, function(res) {
      stBusy('st-f-save', false);
      if (res.success) { stModal(false); showToast(res.message || 'Saved.', 7000); loadStaff(); return; }
      if (res.message === 'FORBIDDEN') { stModal(false); stShowNav(false); showView('create'); return; }
      _st.reqId = stNewReq();   // a refused save may be corrected and sent again as a new request
      stAlert('st-f-alert', res.message || 'Not saved.');
    });
  }
  // Owner only (the server checks again): choose a person's access.
  //   none   nothing;   staff  Staff Manage;   admin  the whole Admin page (Staff + Lists)
  function stSetLevel(i, sel) {
    var s = _st.data && _st.data.staff[i], level = sel.value, was = sel.getAttribute('data-was');
    if (!s || _st.busy || level === was) { sel.value = was; return; }
    var q = level === 'admin' ? 'Make ' + s.name + ' an Admin?\n\nThey will be able to add, transfer and remove staff, and change the Posts, Meeting Purpose and Department lists of the plan form. They cannot change you or anyone else who has access.'
          : level === 'staff' ? 'Give ' + s.name + ' the Staff Manage access only?\n\nThey will be able to add, transfer and remove staff' + (was === 'admin' ? ', but no longer change the lists.' : ', but not change you or anyone else who has access.')
          : 'Take all access away from ' + s.name + '?';
    if (!confirm(q)) { sel.value = was; return; }
    _st.busy = true;
    showToast(level === 'none' ? 'Taking access away...' : 'Giving access...', 3000);
    stPost('staffSetAccess', { email: s.email, level: level, reqId: stNewReq() }, function(res) {
      _st.busy = false;
      showToast(res.message === 'FORBIDDEN' ? 'Only the owner can do this.' : (res.message || (res.success ? 'Done.' : 'Not changed.')), 7000);
      loadStaff();
    });
  }
  function stOpenRemove(i) {
    var s = _st.data && _st.data.staff[i];
    if (!s) return;
    _st.cur = s; _st.reqId = stNewReq();
    document.getElementById('st-m-title').textContent = 'Remove Staff';
    document.getElementById('st-m-sub').textContent   = s.email;
    document.getElementById('st-r-who').innerHTML = 'Remove <b>' + esc(s.name) + '</b> (' + esc(s.designation) + ', ' + esc(stDistsOf(s).join(', ') || s.zone || 'State level') + ')?';
    document.getElementById('st-r-reason').value = '';
    stModal(true, 'remove');
  }
  function stRemove() {
    if (_st.busy || !_st.cur) return;
    stBusy('st-r-btn', true, 'Removing...');
    stPost('staffRemove', { email: _st.cur.email, reason: document.getElementById('st-r-reason').value.trim(), reqId: _st.reqId }, function(res) {
      stBusy('st-r-btn', false);
      if (res.success) { stModal(false); showToast(res.message || 'Removed.', 7000); loadStaff(); return; }
      if (res.message === 'FORBIDDEN') { stModal(false); stShowNav(false); showView('create'); return; }
      _st.reqId = stNewReq();
      stAlert('st-r-alert', res.message || 'Not removed.');
    });
  }

  // ── Admin page, Lists tab ─────────────────────────────────────
  // The dropdown lists of the plan form: Posts, Meeting Purpose, Department.
  // Add (at the end, at the top, or after an item), move up or down, remove.
  // Each change names the item's place and words as this page saw them, and
  // the server refuses it if the list has moved on since. No rename on purpose
  // (a renamed post splits into two in the reports). "Other" stays in Posts.
  var _ls = { data: null, key: 'posts', busy: false };
  function lsIsOther(x) { return /^other$/i.test(x || ''); }
  function lsLoad() {
    var box = document.getElementById('ls-content');
    if (!_ls.data) box.innerHTML = waitBox();
    gasFetch('adminLists', {}, function(res) {
      if (!res || !res.success) {
        if (res && res.message === 'FORBIDDEN') { stShowNav(true, false); loadStaff(); showToast('Lists are not available for your login.', 6000); return; }
        box.innerHTML = failBox((res && res.message) || 'Could not load the lists.');
        return;
      }
      _ls.data = res; lsRender(); lsRenderLog();
    }, function(e) {
      box.innerHTML = failBox(gasErrText(e));
    });
  }
  function lsPick(k) { _ls.key = k; document.getElementById('ls-new').value = ''; lsRender(); }
  function lsCur() { return (_ls.data && _ls.data.lists[_ls.key]) || { label: '', items: [] }; }
  function lsRender() {
    if (!_ls.data) return;
    var order = _ls.data.order || Object.keys(_ls.data.lists);
    if (order.indexOf(_ls.key) === -1) _ls.key = order[0];
    document.getElementById('ls-pick').innerHTML = order.map(function(k) {
      var L = _ls.data.lists[k];
      return '<button type="button" class="key adm-chip' + (k === _ls.key ? ' on' : '') + '" onclick="lsPick(\'' + k + '\')">' +
        esc(L.label) + ' <span class="adm-n">' + (L.items || []).length + '</span></button>';
    }).join('');
    var L = lsCur(), items = L.items || [];
    var endOther = items.length && lsIsOther(items[items.length - 1]);
    document.getElementById('ls-after').innerHTML =
      '<option value="">' + (endOther ? 'At the end (before Other)' : 'At the end') + '</option>' +
      '<option value="-1">At the top</option>' +
      items.map(function(x, i) { return '<option value="' + i + '">After ' + (i + 1) + '. ' + esc(x) + '</option>'; }).join('');
    document.getElementById('ls-count').textContent = items.length + ' items, from the ' + L.tab + ' tab of the sheet';
    var box = document.getElementById('ls-content');
    document.getElementById('ls-new').parentNode.style.display = L.error ? 'none' : '';   // nothing can be added to a list that did not come
    if (L.error) { box.innerHTML = failBox(L.error); return; }
    if (!items.length) { box.innerHTML = emptyBox('list', 'This list is empty.'); return; }
    box.innerHTML = items.map(function(x, i) {
      var keep = L.keepOther && lsIsOther(x);
      return '<div class="ls-row"><span class="ls-num">' + (i + 1) + '</span><span class="ls-text">' + esc(x) + '</span>' +
        '<div class="ls-acts">' +
          '<button type="button" class="key sm mv i-up" title="Move up" onclick="lsMove(' + i + ',\'up\')"' + (i === 0 ? ' disabled' : '') + '></button>' +
          '<button type="button" class="key sm mv i-down" title="Move down" onclick="lsMove(' + i + ',\'down\')"' + (i === items.length - 1 ? ' disabled' : '') + '></button>' +
          (keep ? '<span class="st-lock" title="It opens the box where people type a post that is not in the list"><span class="ic i-lock"></span><span>Stays</span></span>'
                : '<button type="button" class="key sm i-bin" onclick="lsRemove(' + i + ')">Remove</button>') +
        '</div></div>';
    }).join('');
  }
  function lsRenderLog() {
    var log = (_ls.data && _ls.data.log) || [], el = document.getElementById('ls-log');
    var how = { Add: 'add', Remove: 'del', Move: 'edit' };
    if (!log.length) { el.innerHTML = '<p class="ls-note">No changes made here yet.</p>'; return; }
    // [When, By, Action, Email, Name (the list), Before, After, Note]
    el.innerHTML = log.map(function(r) {
      var act = String(r[2] || '').replace(/^List:\s*/, ''); act = act.charAt(0).toUpperCase() + act.slice(1);
      var what = act === 'Add' ? esc(r[6]) : act === 'Remove' ? esc(r[5]) : esc(r[5]) + ' &rarr; ' + esc(r[6]);
      return '<div class="st-log-item"><span class="st-tag ' + (how[act] || '') + '">' + esc(act) + '</span>' +
        '<b>' + esc(r[4]) + '</b> &middot; ' + what + (r[7] ? ' &middot; ' + esc(r[7]) : '') +
        '<div class="st-sub">' + esc(r[0]) + ' &middot; ' + esc(r[1]) + '</div></div>';
    }).join('');
  }
  function lsLock(on) {
    Array.prototype.forEach.call(document.querySelectorAll('#adm-lists button, #ls-new, #ls-after'), function(b) { b.disabled = on; });
  }
  // One change; a lost reply is asked again with the same reqId (stPost), so it is never made twice.
  function lsSend(body) {
    if (_ls.busy) return;
    _ls.busy = true; lsLock(true);
    body.list = _ls.key;
    body.reqId = 'ls' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    stPost('adminListChange', body, function(res) {
      _ls.busy = false; lsLock(false);
      if (res.message === 'FORBIDDEN') { stShowNav(true, false); admOpen(); showToast('Lists are not available for your login.', 6000); return; }
      showToast(res.message || (res.success ? 'Done.' : 'Not changed.'), res.success ? 6000 : 9000);
      if (res.success && body.op === 'add') document.getElementById('ls-new').value = '';
      lsLoad();
    });
  }
  function lsAdd() {
    if (_ls.busy || !_ls.data) return;
    var t = (document.getElementById('ls-new').value || '').trim().replace(/\s+/g, ' ');
    var L = lsCur(), items = L.items || [];
    if (!t) { showToast('Type the new item first.', 4000); document.getElementById('ls-new').focus(); return; }
    if (/^[=+\-@]/.test(t)) { showToast('It cannot start with = + - or @.', 6000); return; }
    var dup = items.filter(function(x) { return x.toLowerCase() === t.toLowerCase(); })[0];
    if (dup) { showToast('"' + dup + '" is already in ' + L.label + '.', 6000); return; }
    var a = document.getElementById('ls-after').value, body = { op: 'add', text: t };
    if (a === '-1') body.after = -1;
    else if (a !== '') { body.after = parseInt(a, 10); body.expect = items[body.after]; }
    if (!confirm('Add "' + t + '" to ' + L.label + '?\n\nEveryone will see it in the plan form.')) return;
    lsSend(body);
  }
  function lsRemove(i) {
    var L = lsCur(), x = (L.items || [])[i];
    if (_ls.busy || x == null) return;
    if (!confirm('Remove "' + x + '" from ' + L.label + '?\n\nIt goes out of the plan form\'s dropdown. Meetings already saved keep it as they are.')) return;
    lsSend({ op: 'remove', at: i, expect: x });
  }
  function lsMove(i, dir) {
    var x = (lsCur().items || [])[i];
    if (_ls.busy || x == null) return;
    lsSend({ op: dir, at: i, expect: x });
  }
