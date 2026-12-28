  // ── What the four pages draw the same way ─────────────────────
  // Colours, icons and keys are css: web/shared/look.css, then style.css. Tags
  // and the waiting box are in web/shared/look.js.

  // One number on enamel, its name and a line beside it. c: { n, l its name, note
  // the line, how its colour: held green, wait amber, off grey, hot red, else blue }.
  // at: what a tap opens (ddAttr or ddRef); a card without it is not a button.
  function numCard(c, at) {
    return '<div class="kpi-card' + (c.how ? ' ' + c.how : '') + '" ' + (at || '') + '><div class="kpi-num">' + c.n + '</div>' +
      '<div><div class="kpi-lbl">' + esc(c.l) + '</div>' + (c.note ? '<div class="kpi-note">' + esc(c.note) + '</div>' : '') + '</div></div>';
  }

  // A table (how: a class for it). A heading that starts with > stands over a column of numbers.
  // Cells take a class: c-i the row's number, c-n a number, c-b in bold, c-s small
  // print, c-day a date, c-id a meeting's id, c-bar a bar.
  // how 'fold': on a phone a row folds into a few lines instead of running off the
  // screen. f-name comes first, f-end stands at its right, f-line has a line of its
  // own; the headings are gone there, so a cell says its own word (label).
  function repTable(heads, rows, how) {
    return '<table class="rep-table' + (how ? ' ' + how : '') + '"><thead><tr>' + heads.map(function(h) {
      return h.charAt(0) === '>' ? '<th class="c-n">' + h.slice(1) + '</th>' : '<th>' + h + '</th>';
    }).join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table>';
  }
  function cell(text, how, label) { return '<td' + (how ? ' class="' + how + '"' : '') + (label ? ' data-l="' + label + '"' : '') + '>' + esc(text) + '</td>'; }
  function many(n, word) { return n === 1 ? word : word + 's'; }

  function noneMsg(text) { return '<p class="none">' + esc(text) + '</p>'; }
  function goodMsg(text) { return '<p class="good"><span class="ic i-ok"></span><span>' + esc(text) + '</span></p>'; }

  // A held meeting's papers, as small keys.
  function paperKey(url, icon, text) {
    return url ? '<a class="key sm i-' + icon + '" href="' + esc(url) + '" target="_blank" rel="noopener">' + text + '</a>' : '';
  }
  function govtMoms(m) { return String(m.govtMom || '').split(/\s*,\s*/).filter(function(u) { return u; }); }
  function meetingPapers(m) {
    var govt = govtMoms(m);
    return paperKey(m.momUrl, 'doc', 'MoM') + paperKey(m.photoUrl, 'cam', 'Photos') + paperKey(govt[0], 'doc', 'Govt MoM' + (govt.length > 1 ? ' (' + govt.length + ')' : ''));
  }

  // Held meetings as a table: a row each on a wide screen, a card each on a phone.
  // from: the number of the first one, where the list runs over several pages.
  function meetTable(list, from) {
    var papers = list.some(function(m) { return meetingPapers(m); });
    function told(how, name, more) {
      return '<td class="' + how + '"><strong>' + esc(name || '-') + '</strong>' + more.map(function(t) { return t ? '<div class="c-s">' + esc(t) + '</div>' : ''; }).join('') + '</td>';
    }
    return repTable((from ? ['#'] : []).concat(['Date', 'District', 'Met With', 'Employee', 'Purpose', 'Type'], papers ? ['Record'] : []), list.map(function(m, i) {
      return '<tr>' + (from ? cell(from + i, 'c-i') : '') +
        '<td class="c-day">' + esc(m.conductDate || m.date) + '<div class="c-id">' + esc(m.meetingId) + '</div></td>' +
        '<td class="c-dist">' + esc(distLabel(m.district)) + (m.stakeholderBlock ? '<div class="c-s">' + esc(m.stakeholderBlock) + ' block</div>' : '') + '</td>' +
        told('c-met', m.stakeholderName, [m.stakeholderPost, m.department]) + told('c-by', m.employeeName, [m.post]) +
        cell(m.purpose, 'c-why') + '<td class="c-type">' + tag(m.meetingType) + '</td>' +
        (papers ? '<td class="c-rec"><div class="keys">' + (meetingPapers(m) || '-') + '</div></td>' : '') + '</tr>';
    }), 'meets');
  }
  // How much of the whole, as a bar. part: 0 to 1.
  function progBar(part) { return '<div class="prog"><i style="width:' + Math.round((part || 0) * 100) + '%"></i></div>'; }
