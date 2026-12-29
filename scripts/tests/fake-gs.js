// A pretend Apps Script around the server code, for the Staff Manage and Lists
// tests and for the browser test page: sheets are plain arrays that can be read
// and written, the cache and the script properties are plain objects. makeFake
// uses nothing from outside itself, because make-staff-harness.js also writes
// it into a page and runs it in the browser. A row array marked `merged = true`
// has columns A and B joined, as some district rows of the real staff list do:
// what is written to its column B is lost until breakApart().
//   const f = require('./fake-gs').makeFake(sheets, { now: '2026-12-27 15:00' });
//   vm.createContext(f.ctx); require('./gs-source').run(f.ctx);
//   f.call('POST', 'staffSave', token, body)
function makeFake(sheets, opt) {
  opt = opt || {};
  const noop = () => {}, props = {}, cache = {}, state = { formulaIn: '', beforeWrite: null, events: {}, onEvent: null };
  const sheet = (name) => {
    const rows = sheets[name];
    const cell = (r, c) => { const v = (rows[r - 1] || [])[c - 1]; return v == null ? '' : v; };
    return {
      getName: () => name,
      getLastRow: () => rows.length,
      getLastColumn: () => rows.reduce((m, r) => Math.max(m, r.length), 0),
      getMaxColumns: () => 99, insertColumnsAfter: noop,
      getDataRange: () => ({ getValues: () => rows.map(r => r.slice()) }),
      getRange: (r, c, nr, nc) => {
        nr = nr || 1; nc = nc || 1;
        const grid = (fn) => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => fn(r + i, c + j)));
        const range = {
          getValue: () => cell(r, c), getValues: () => grid(cell),
          getFormulas: () => grid((a, b) => (name === state.formulaIn && b === 1 ? '=SORT(X:X)' : '')),
          setValue: (v) => { while (rows.length < r) rows.push([]); rows[r - 1][c - 1] = v; },
          breakApart: () => { for (let i = 0; i < nr; i++) if (rows[r - 1 + i]) delete rows[r - 1 + i].merged; },
          setValues: (vals) => {
            if (vals.length !== nr || vals.some(x => x.length !== nc)) throw new Error('setValues: the data is not the size of the range');
            vals.forEach((vr, i) => { while (rows.length < r + i) rows.push([]); vr.forEach((v, j) => { const x = rows[r - 1 + i]; x[c - 1 + j] = x.merged && c + j === 2 ? '' : v; }); });
            return range;
          },
          setNumberFormat: noop, setFontWeight: () => range };
        return range;
      },
      setFrozenRows: noop,
      appendRow: (a) => rows.push(a.slice()),
      insertRowsAfter: (at, n) => { rows.splice.apply(rows, [at, 0].concat(Array.from({ length: n }, () => { const x = []; if ((rows[at - 1] || {}).merged) x.merged = true; return x; }))); },
      deleteRow: (n) => { if (n < 1 || n > rows.length) throw new Error('deleteRow: no such row'); rows.splice(n - 1, 1); },
      deleteRows: (n, many) => { if (n < 1 || many < 1 || n + many - 1 > rows.length) throw new Error('deleteRows: no such rows'); rows.splice(n - 1, many); }
    };
  };
  const ss = { getSheetByName: (n) => (sheets[n] ? sheet(n) : null), getSheets: () => Object.keys(sheets).map(sheet),
               insertSheet: (n) => { sheets[n] = []; return sheet(n); } };
  // state.events holds the calendar: id -> title. state.onEvent runs while one is being made.
  const event = (id) => ({ getId: () => id, deleteEvent: () => { delete state.events[id]; } });
  const newEvent = (title) => { const id = 'new-' + (Object.keys(state.events).length + 1); state.events[id] = title; if (state.onEvent) state.onEvent(title); return event(id); };
  const ctx = {
    console, Logger: { log: noop }, MailApp: { sendEmail: noop }, CalendarApp: { getDefaultCalendar: () => ({ getEventById: (id) => (id in state.events ? event(id) : null), createEvent: newEvent, createAllDayEvent: newEvent }) },
    SpreadsheetApp: { flush: noop, openById: () => ss },
    LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock: noop, releaseLock: noop }) },
    Session: { getScriptTimeZone: () => 'Asia/Kolkata' },
    Utilities: { formatDate: (d) => opt.now || String(d), sleep: noop, getUuid: () => 'u' },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ setMimeType() { return this; }, text: s }) },
    CacheService: { getScriptCache: () => ({
      get: (k) => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; }, remove: (k) => { delete cache[k]; },
      removeAll: (ks) => { ks.forEach(k => { delete cache[k]; }); }, putAll: (o) => { Object.assign(cache, o); },
      getAll: (ks) => { const o = {}; ks.forEach(k => { if (k in cache) o[k] = cache[k]; }); return o; } }) },
    PropertiesService: { getScriptProperties: () => ({
      getProperty: (k) => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); },
      setProperties: (o) => { Object.keys(o).forEach(k => { props[k] = String(o[k]); }); },
      getProperties: () => Object.assign({}, props), deleteProperty: (k) => { delete props[k]; } }) }
  };
  const login = (email, role, more) => {
    const t = 'tok-' + email;
    cache['SESSION_' + t] = JSON.stringify(Object.assign({ email, role, district: '', districts: [''] }, more || {}));
    return t;
  };
  // Through the real front door, as the page sends it.
  const call = (method, action, token, body) => JSON.parse(ctx.apiResponse({ parameter: { action, token },
    postData: body ? { contents: JSON.stringify(body) } : undefined }, method).text);
  return { ctx, sheets, props, cache, state, login, call };
}
module.exports = { makeFake };
