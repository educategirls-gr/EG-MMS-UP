// Builds docs/_report_test.html: the real portal (report.html) with a stub in
// front that answers its three server calls with canned data, so the
// overview, district reports and stakeholders pages can be looked at without
// the web app. docs/_*.html is git-ignored; delete it after use.
//   node scripts/tests/make-report-harness.js   then open http://localhost:8765/_report_test.html
const fs = require('fs');
const src = fs.readFileSync('docs/report.html', 'utf8');

const STUB = `<script>
(function(){
  // Inside the test dashboard: its fake person, read only.
  var gi = Storage.prototype.getItem, me = null;
  try { me = window.parent !== window && window.parent.__fakeSession; } catch (e) {}
  if (me) Storage.prototype.getItem = function(k){ return k === 'eg_grm_session' ? JSON.stringify(me) : gi.call(this, k); };
  function d(offset) {
    var M = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    var x = new Date(); x.setDate(x.getDate() + offset);
    return x.getDate() + ' ' + M[x.getMonth()] + ' ' + x.getFullYear();
  }
  // One post (District Coordinator) in two departments in SITAPUR: two offices.
  function M(id, dist, block, status, post, name, dept, off) {
    return { meetingId:id, district:dist, block:block, stakeholderBlock:block, status:status, date:d(off),
             conductDate: status === 'Conducted' ? d(off) : '', employeeName:'Sita Field', post:'Program Coordinator',
             stakeholderName:name, stakeholderPost:post, department:dept, purpose:'Enrollment', meetingType:'One-on-One',
             momUrl:'', photoUrl:'', govtMom:'', outcome:'Commitment' };
  }
  var MEETINGS = [
    M('MTG-1','SITAPUR','MISRIKH','Conducted','District Coordinator','Ramesh Meena','Education Department',-20),
    M('MTG-2','SITAPUR','MISRIKH','Conducted','District Coordinator','Ramesh Meena','Education Department',-5),
    M('MTG-3','SITAPUR','MISRIKH','Conducted','District Coordinator','Sunita Jain',"CMO (Chief Minister's Office)",-3),
    M('MTG-4','SITAPUR','MISRIKH','Planned','ABSA','K.K Sharma','Education Department',2),
    M('MTG-5','HARDOI','SANDILA','Conducted','CDO','Asha Field','ICDS & Women',-2),
    M('MTG-6','HARDOI','SANDILA','Conducted','ABSA','Old Record','',-40)
  ];
  // Then four months of made-up ones, the same every time, so that the pages look
  // as they do in use. ?few leaves them out.
  var PEOPLE = [['Sita Field','SITAPUR'],['Summerveer Singh','HARDOI'],['Kavita Pal','BANDA'],['Imran Ali','GONDA'],['Pooja Rawat','UNNAO'],['Deepak Nishad','PRAYAGRAJ'],['Rekha Devi','BAHRAICH'],['Arun Yadav','LAKHIMPUR KHERI'],['Neha Gupta','SITAPUR'],['Farhan Khan','BUDAUN'],['Suman Lata','BALRAMPUR'],['Vikas Tiwari','MIRZAPUR']];
  var KINDS = ['One-on-One','One-on-One','One-on-One','Group/Joint Meeting','Field Visit'], ENDS = ['Commitment','Commitment','Information','Permission','Courtesy','Awaiting','Nothing',''];
  var WHYS = ['Enrollment','OOSG data sharing','School readiness','Retention and attendance','Program review','Introduction'], DEPTS = ['Education Department','Education Department','ICDS & Women','District Administration','Panchayati Raj'];
  var OFFICES = [['BSA','Hari Prakash'],['ABSA','Meena Kumari'],['DM','Office of the DM'],['CDO','Rajiv Ranjan'],['CDPO','Shalini Verma'],['BDO','Om Narayan']], seed = 7;
  function some(list) { seed = seed * 16807 % 2147483647; return list[seed % list.length]; }
  if (!/[?&]few/.test(location.search)) for (var i = 0; i < 190; i++) {
    var who = some(PEOPLE), at = some(OFFICES), off = 3 - Math.floor(i * 118 / 190), st = off > 0 ? 'Planned' : some(['Conducted','Conducted','Conducted','Conducted','Conducted','Conducted','Postponed','Cancelled','Planned']);
    var m = M('MTG-' + (100 + i), who[1], some(['SADAR','MISRIKH','SANDILA','KARVI']), st, at[0], at[1], some(DEPTS), off);
    m.employeeName = who[0]; m.meetingType = some(KINDS); m.purpose = some(WHYS); m.outcome = st === 'Conducted' ? some(ENDS) : '';
    if (st === 'Conducted') { m.momUrl = '#mom'; m.photoUrl = '#photos'; }
    MEETINGS.push(m);
  }
  // the counts the server would send with them (getDashboardStats)
  function many(status) { return MEETINGS.filter(function(m) { return !status || m.status === status; }).length; }
  function by(field, all) {
    var got = {}, list = [];
    MEETINGS.forEach(function(m) {
      var k = m[field]; if (!k || (!all && m.status !== 'Conducted')) return;
      if (!got[k]) list.push(got[k] = { name:k, count:0, total:0, conducted:0 });
      got[k].count++; got[k].total++; if (m.status === 'Conducted') got[k].conducted++;
    });
    return list.sort(function(a, b) { return b.count - a.count; });
  }
  var held = MEETINGS.filter(function(m) { return m.status === 'Conducted'; }).sort(function(a, b) { return new Date(b.conductDate) - new Date(a.conductDate); });
  var months = [];
  held.slice().reverse().forEach(function(m) {
    var k = m.conductDate.slice(m.conductDate.indexOf(' ') + 1), last = months[months.length - 1];
    if (last && last.month === k) last.count++; else months.push({ month:k, count:1 });
  });
  var STATS = { success:true, totals:{ total:many(), conducted:many('Conducted'), planned:many('Planned'), cancelled:many('Cancelled'), postponed:many('Postponed') },
    districts:by('district', true), byType:by('meetingType', true), byPurpose:by('purpose', true), monthTrend:months,
    byDepartment:by('department', true), deptNotRecorded:1, recentConducted:held.slice(0, 8),
    activeEmployees:by('employeeName').length, dtfSessions:14, momReady:held.filter(function(m) { return m.momUrl; }).length };
  var R = {
    getDashboardStats: STATS,
    getReportData: { success:true, meetings:MEETINGS },
    getEmployeeMaster: { success:true, employees:PEOPLE.map(function(p) { return { name:p[0], district:p[1], designation:'Program Coordinator' }; })
      .concat([{ name:'Geeta Sahu', district:'SITAPUR', designation:'Field Coordinator' }]) }
  };
  window.fetch = function(url) {
    var a = (/[?&]action=([^&]+)/.exec(url) || [])[1] || '';
    window.__urls = (window.__urls || []).concat([url]);
    var body = R.hasOwnProperty(a) ? R[a] : { success:false };
    return new Promise(function(res){ setTimeout(function(){ res(new Response(JSON.stringify(body))); }, 60); });
  };
})();
</script>`;

const out = src.replace('<head>', '<head>\n' + STUB);
if (out === src) throw new Error('no <head> found');
fs.writeFileSync('docs/_report_test.html', out);
console.log('docs/_report_test.html written');
