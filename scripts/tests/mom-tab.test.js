// The MoM opens in a tab of its own when a held meeting is saved (27 Dec 2026):
// the tab is opened on the tap itself and only when the MoM box is ticked, the
// finished document is loaded into it, and everything else (refused, no reply,
// no document) closes it. When the browser would not open the tab, or the
// officer closed it, the success box has a button instead. The REAL page
// functions out of docs/dashboard.html, the browser around them faked.
//   node scripts/tests/mom-tab.test.js
const fs = require('fs');
const page = fs.readFileSync('docs/dashboard.html', 'utf8').replace(/\r\n/g, '\n');
function fnSrc(name) {
  const a = page.indexOf('\n  function ' + name + '(');
  if (a < 0) throw new Error('missing ' + name);
  const one = page.slice(a, page.indexOf('\n', a + 1));
  return /\}\s*$/.test(one) && one.split('{').length === one.split('}').length ? one : page.slice(a, page.indexOf('\n  }', a) + 4);
}
const fails = [];
const ok = (label, cond, extra) => { console.log((cond ? 'ok   ' : 'FAIL ') + label + (cond ? '' : '   ' + (extra === undefined ? '' : JSON.stringify(extra)))); if (!cond) fails.push(label); };
const URL_OK = 'https://docs.google.com/document/d/abc/edit?a=1&b="x"';

// One press of Save. opt: tick, blocked, photos (what compressPhoto gives back)
function press(opt) {
  const S = { opened: [], toasts: [], alerts: [], box: '', posted: null, draftSaved: 0 };
  const win = { closed: false, html: '', went: '', closes: 0,
    document: { write: (h) => { win.html += h; }, close: () => {} },
    location: { replace: (u) => { win.went = u; } }, close: () => { win.closes++; win.closed = true; } };
  S.win = win;
  const els = { 'c-make-mom': { checked: !!opt.tick }, 'c-date': { value: '2026-12-26' }, 'c-outcome': { value: 'Courtesy' }, 'c-fu-toggle': { checked: false },
                'conduct-submit-btn': { disabled: false, innerHTML: '' }, 'success-overlay': { style: {} }, 'success-modal': { style: {} }, 'success-air': {},
                'success-copy': {}, 'success-lamp': {}, 'success-plan': { style: {} }, 'success-conduct': { style: {} }, 'success-conduct-btn': { style: {} } };
  if (opt.photos !== undefined) els['ph-inp-1'] = { files: [{ size: 1000 }] };
  Object.defineProperty(els['success-conduct'], 'innerHTML', { set: (h) => { S.box = h; } });
  Object.defineProperty(els['success-plan'], 'innerHTML', { set: () => { S.planOverwritten = true; } });
  const env = {
    document: { getElementById: (id) => els[id] || null }, _justSaved: null,
    window: { open: (u, t) => { S.opened.push([u, t]); return opt.blocked ? null : win; } },
    gasPost: (action, data, yes, no) => { S.posted = { action, data, yes, no }; },
    compressPhoto: (f, done) => done(opt.photos),
    buildKeyPoints: () => ({ text: 'k', what: 'a full sentence of what happened', said: 'a full sentence of what was said' }),
    dayStr: () => '2026-12-27', v: () => '', getPickerTime: () => '10:00 AM', readCommitment: () => ({ ok: true, what: '', due: '' }), markFields() {},
    showModalAlert: (w, m) => S.alerts.push(m), clearModalAlert() {}, showToast: (m) => S.toasts.push(m), hiT: (s) => s,
    clearConductDraft() {}, saveConductDraft: () => { S.draftSaved++; }, invalidateFrontCache() {}, closeActionModal() {}, loadManageMeetings() {}, checkConductLanded() {},
    // the page of the notebook and the lamps: success-box.test.js looks at those
    copyHtml: (m, title) => title + (m.id ? ' | ' + m.id : ''), heldCopy: (m) => ({ id: m.meetingId }), planCopy: () => ({}), lampLine: () => '', lampsUp() {}, shortDay: (d) => d, _heldNow: '',
    setTimeout() {}, SESSION: { name: 'n', email: 'e' }, ACTIVE_DISTRICT: 'UNNAO', MODAL_IDX: 0, _manageMeetings: [{ meetingId: 'MTG-1' }] };
  const src = ['esc', 'momBtnLabel', 'openMomWindow', 'closeMomWindow', 'showMomIn', 'doSendConduct', 'showConductSuccess', 'submitConduct', 'showSuccessPart', 'showSuccessModal'].map(fnSrc).join('\n');
  S.planSaved = new Function('E', 'with (E) {' + src + '\nsubmitConduct(); return showSuccessModal; }')(env);
  S.btn = els['conduct-submit-btn'];
  S.shows = () => [els['success-copy'].innerHTML, els['success-plan'].style.display === 'none' ? '' : 'plan', els['success-conduct'].style.display === 'none' ? '' : 'conduct'].filter(Boolean).join(' | ');
  return S;
}
const linkIn = (S) => /<a class="[^"]+" href="https:\/\/docs\.google\.com/.test(S.box);
const saidSaved = (S) => /^Meeting Saved! \| MTG-1 \| conduct$/.test(S.shows());

let s = press({ tick: false });
ok('MoM not ticked: no tab', s.opened.length === 0 && s.posted.data.skipMom === true);
s.posted.yes({ success: true, momUrl: '' });
ok('...and nothing said about a MoM', s.toasts.length === 0 && !linkIn(s) && saidSaved(s), s.shows());

s = press({ tick: true });
ok('ticked: the tab is opened before anything is sent, with a line saying what is coming', s.opened.length === 1 && s.opened[0].join() === ',_blank' && /Generating the MoM/.test(s.win.html) && /My Meetings/.test(s.win.html) && s.win.closes === 0 && s.posted.data.skipMom === false);
s.posted.yes({ success: true, momUrl: URL_OK });
ok('saved: the document is loaded into that tab, which stays open', s.win.went === URL_OK && s.win.closes === 0);
ok('...and the success box is as it always was', !linkIn(s) && saidSaved(s) && s.toasts.length === 0, s.shows());

s = press({ tick: true, blocked: true });
s.posted.yes({ success: true, momUrl: URL_OK });
ok('the browser would not open a tab: the success box has the button', linkIn(s) && /target="_blank"/.test(s.box) && s.box.indexOf('b=&quot;x&quot;"') !== -1, s.box.slice(-420));

s = press({ tick: true });
s.win.closed = true;
s.posted.yes({ success: true, momUrl: URL_OK });
ok('the officer closed the tab meanwhile: the button too', s.win.went === '' && linkIn(s));

s = press({ tick: true });
s.posted.yes({ success: true, momUrl: '' });
ok('saved but no document came out: the tab closes and the officer is told why', s.win.closes === 1 && !linkIn(s) && /could not be made/.test(s.toasts[0]) && saidSaved(s), s.toasts);
s = press({ tick: true });
s.posted.yes({ success: true, momUrl: '', photoError: 'quota' });
ok('...unless there is a photo problem to tell, which comes first', s.toasts.length === 1 && /Photo upload failed/.test(s.toasts[0]));

s = press({ tick: true });
s.posted.yes({ success: true, momUrl: 'javascript:alert(1)' });
ok('an address that is not https is never opened', s.win.went === '' && s.win.closes === 1 && !/javascript:/.test(s.box));

['POOR_NOTE', 'DUPLICATE_NOTE', 'IN_PROGRESS', 'ALREADY_CONDUCTED', 'ACCESS_REVOKED'].forEach((msg) => {
  s = press({ tick: true });
  s.posted.yes({ success: false, message: msg });
  ok('not saved now (' + msg + '): the tab closes', s.win.closes === 1 && s.win.went === '' && s.box === '' && s.alerts.length + s.toasts.length === 1, [s.alerts, s.toasts]);
});

s = press({ tick: true });
s.posted.no(new Error('x'));
ok('no reply: the tab closes, what was typed is kept, and it checks', s.win.closes === 1 && s.draftSaved === 1 && /Checking whether/.test(s.alerts[0]));

s = press({ tick: true, photos: { name: 'p', type: 'image/jpeg', data: 'AAA' } });
ok('with a photo: the tab is opened on the tap and the photo is sent', s.opened.length === 1 && s.posted.data.photos.length === 1);
s.posted.yes({ success: true, momUrl: URL_OK });
ok('...and the document is loaded into it', s.win.went === URL_OK);
s = press({ tick: true, photos: null });
ok('photos that cannot be read: nothing sent, the tab closes, Save works again', s.posted === null && s.win.closes === 1 && s.btn.disabled === false && /could not be read/.test(s.alerts[0]));

// ── the box after saving: a plan and a held meeting each have their own part ──
s = press({ tick: true, blocked: true });
s.posted.yes({ success: true, momUrl: URL_OK });
ok('a held meeting: its own heading and part', saidSaved(s), s.shows());
s.planSaved('MTG-9');
ok('a plan saved after it: the plan\'s heading, number and part, nothing left of the held one', s.shows() === 'Meeting Plan Saved! | MTG-9 | plan' && !s.planOverwritten, s.shows());
const box = page.slice(page.indexOf('<div id="success-modal"'), page.indexOf('</div>\n    </div>\n', page.indexOf('<div id="success-modal"')));
ok('the plan\'s part still holds its buttons, "record it now" too', box.indexOf('id="success-plan"') < box.indexOf('id="success-conduct-btn"') && box.indexOf('id="success-conduct"') < box.indexOf('id="success-plan"') && /goToManageFromSuccess/.test(box));

console.log('\n' + (fails.length ? fails.length + ' FAILED' : 'all checks pass'));
process.exit(fails.length ? 1 : 0);
