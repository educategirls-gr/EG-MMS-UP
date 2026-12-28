// The way back from the Analytics pages to the app (27 Dec 2026): a link at the
// top of the side menu and one in the phone's bottom bar. Someone signed in
// reads "Back to Dashboard" / "Home", anyone else "Sign in". Inside the
// dashboard the portal has no menu of its own, so no link shows there. The REAL
// markup, styles and function out of docs/report.html and its three copies.
//   node scripts/tests/home-link.test.js
const fs = require('fs');
const fails = [];
const ok = (label, cond, extra) => { console.log((cond ? 'ok   ' : 'FAIL ') + label + (cond ? '' : '   ' + JSON.stringify(extra === undefined ? '' : extra))); if (!cond) fails.push(label); };

['report', 'districtreports', 'teamperformance', 'stakeholders'].forEach((name) => {
  const page = fs.readFileSync('docs/' + name + '.html', 'utf8').replace(/\r\n/g, '\n');
  const side = (page.match(/<div class="sidebar">[\s\S]*?<div class="sidebar-footer">/) || [''])[0];
  const bar  = (page.match(/<div class="mob-nav">[\s\S]*?<\/div>\s*<\/div>/) || [''])[0];
  ok(name + ': the side menu starts with the link, before Overview', /id="nav-home" href="dashboard\.html"/.test(side) && side.indexOf('nav-home') < side.indexOf('nav-overview'));
  ok(name + ': so does the phone\'s bottom bar', /id="mob-nav-home" href="dashboard\.html"/.test(bar) && bar.indexOf('mob-nav-home') < bar.indexOf('mob-nav-overview'));
  ok(name + ': both menus are hidden inside the dashboard', /html\.embed \.sidebar, html\.embed \.mob-nav[\s\S]{0,140}display: none !important/.test(page));

  const src = page.slice(page.indexOf('  function paintHomeLinks()'), page.indexOf('\n  }', page.indexOf('  function paintHomeLinks()')) + 4);
  const words = (local, session, broken) => {
    const els = { 'nav-home-txt': { textContent: 'Back to Dashboard' }, 'mob-nav-home-txt': { textContent: 'Home' } };
    const store = (v) => ({ getItem: (k) => { if (broken) throw new Error('blocked'); return k === 'eg_grm_session' ? v : null; } });
    new Function('document', 'localStorage', 'sessionStorage', src + '\npaintHomeLinks();')({ getElementById: (id) => els[id] || null }, store(local), store(session));
    return els['nav-home-txt'].textContent + ' / ' + els['mob-nav-home-txt'].textContent;
  };
  ok(name + ': signed in', words('{"email":"a"}', null) === 'Back to Dashboard / Home');
  ok(name + ': signed in on this tab only', words(null, '{"email":"a"}') === 'Back to Dashboard / Home');
  ok(name + ': not signed in', words(null, null) === 'Sign in / Sign in');
  ok(name + ': storage switched off in the browser: no crash', words(null, null, true) === 'Sign in / Sign in');
});

// The link serves both kinds of visitor only because the app sends strangers on.
const app = fs.readFileSync('docs/dashboard.html', 'utf8');
ok('the app sends anyone not signed in to the sign-in page', /location\.(href|replace)[^\n]*index\.html/.test(app));

console.log('\n' + (fails.length ? fails.length + ' FAILED' : 'all checks pass'));
process.exit(fails.length ? 1 : 0);
