// Builds docs/_test.html: the real dashboard with a stub in front that answers
// every server call with canned data, and a fake State session that is only
// ever read, never written. The real stored session on this origin is not
// read, replaced or removed. docs/_*.html is git-ignored; delete it after use.
//   node scripts/tests/make-harness.js     then open http://localhost:8765/_test.html
const fs = require('fs');
const src = fs.readFileSync('docs/dashboard.html', 'utf8');

const STUB = `<script>
(function(){
  // ?role=District or ?role=Field looks at the page as that role
  var ROLE = (/[?&]role=(\\w+)/.exec(location.search) || [])[1] || 'State';
  var FAKE = { name:'Test Lead', email:'test.lead@example.org', role:ROLE, designation:ROLE + ' Lead',
               district:'UNNAO', districts:['UNNAO'], block: ROLE === 'Field' ? 'HASANGANJ' : '', zone: ROLE === 'Zone' ? 'UP ZONE-1' : '', token:'fake' };
  window.__fakeSession = FAKE;
  var gi = Storage.prototype.getItem, ri = Storage.prototype.removeItem, cl = Storage.prototype.clear;
  Storage.prototype.getItem = function(k){ return k === 'eg_grm_session' ? JSON.stringify(FAKE) : gi.call(this, k); };
  Storage.prototype.removeItem = function(k){ if (/^eg_grm_/.test(k)) return; return ri.call(this, k); };
  Storage.prototype.clear = function(){ if (this === window.sessionStorage) return; return cl.call(this); };
  function d(offset) {
    var M = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    var x = new Date(); x.setDate(x.getDate() + offset);
    return x.getDate() + ' ' + M[x.getMonth()] + ' ' + x.getFullYear();
  }
  var PLANNED = [
    { meetingId:'MTG-001', date:d(-3), meetingTime:'11:00 AM', adhikariName:'Ramesh Kumar', adhikariPost:'BSA', district:'UNNAO', purpose:'Enrollment', status:'Planned',
      type:'Joint Visit', duration:'1 hr', agenda:'Ask for the block-wise enrolment data', adhikariBlock:'HASANGANJ', department:'Education Department', colleagueName:'Nigar Yasin', colleaguePost:'District Operational Lead' },
    { meetingId:'MTG-003', date:d(0),  meetingTime:'4:30 PM', adhikariName:'Pushpa Devi', adhikariPost:'Head Teacher', district:'UNNAO', purpose:'Learning', type:'Field Visit', status:'Planned' },
    { meetingId:'MTG-002', date:d(1),  meetingTime:'3:00 PM',  adhikariName:'K.K Singh',    adhikariPost:'BEO', district:'UNNAO', purpose:'Training',   status:'Postponed' }
  ];
  function L(id, off, status, post, block, officer, ob) {
    return { meetingId:id, district:'UNNAO', employeeName:officer, designation:'Block Program Officer', date:d(off), conductDate: status === 'Conducted' ? d(off) : '',
             meetingTime:'11:00 AM', type:'One-on-One', adhikariName:'Official ' + id, adhikariPost:post, purpose:'Enrollment', status:status, reason:'', block:block, officerBlock:ob,
             keyPoints: status === 'Conducted' ? 'Block-wise enrolment data was reviewed.' : '' };
  }
  var LIST = [ L('L-1', -2, 'Conducted', 'ABSA', 'HASANGANJ', 'Asha', 'HASANGANJ'), L('L-2', 3, 'Planned', 'BSA', '', 'Test Lead', ''),
               L('L-3', -1, 'Cancelled', 'ABSA', 'BAGARMAU', 'Ravi', 'BAGARMAU'), L('L-4', 40, 'Follow-up', 'ABSA', 'BAGARMAU', 'Ravi', 'BAGARMAU') ];
  // My Meetings: this month and the last, held, postponed and cancelled
  function M(id, off, status, name, post, more) {
    var m = { meetingId:id, status:status, date:d(off), conductDate: status === 'Conducted' ? d(off) : '', meetingTime:'11:30 AM', type:'One-on-One', adhikariName:name, adhikariPost:post, district:'UNNAO', purpose:'Enrollment' };
    for (var k in more) m[k] = more[k];
    return m;
  }
  var MINE = [
    M('MTG-101', 0, 'Conducted', 'Sunita Verma', 'BSA', { keyPoints:'Block-wise enrolment data reviewed. BSA agreed to issue a letter to all ABSAs by Friday.', momLink:'https://example.org/mom', photoLink:'https://example.org/photos', outcome:'Commitment', commitment:'Letter to all ABSAs', commitmentDue:d(4), colleagueName:'Nigar Yasin', colleaguePost:'District Operational Lead' }),
    M('MTG-102', -1, 'Conducted', 'Mahesh Chandra', 'Head Teacher', { type:'Field Visit', purpose:'Retention', keyPoints:'School visited, 42 of 60 girls present. Attendance register checked.', photoLink:'https://example.org/photos', outcome:'Information' }),
    M('MTG-103', -4, 'Cancelled', 'Dr. Anil Kumar Srivastava', 'DC- MIS', { reason:'Officer was on leave' }),
    M('MTG-104', -7, 'Conducted', 'Rekha Singh', 'ABSA', { type:'Group/Joint Meeting', purpose:'Training', keyPoints:'Training dates fixed for the block.', momLink:'https://example.org/mom', outcome:'Permission' }),
    M('MTG-105', -8, 'Postponed', 'K.K Singh', 'BEO', { reason:'Meeting shifted by the office' }),
    M('MTG-106', -15, 'Conducted', 'Ramesh Kumar', 'BSA', { keyPoints:'Introductory meeting.', momLink:'https://example.org/mom' }),
    M('MTG-107', -34, 'Conducted', 'Shalini Mishra', 'DC- Gender', { purpose:'Review Meeting', keyPoints:'Quarterly review.', momLink:'https://example.org/mom' }),
    M('MTG-108', -45, 'Conducted', 'Arvind Tiwari', 'DIET Principal', { purpose:'Learning', keyPoints:'Learning camps discussed.' })
  ];
  var R = {
    getDistrictAllMeetings: LIST, getBlockAllMeetings: { success:true, blocks:['HASANGANJ','BAGARMAU'], meetings:[LIST[0], LIST[2]] }, updateMeeting: { success:true, meetingId:'MTG-001' },
    saveMeeting: { success:true, meetingId:'MTG-NEW' },
    getPlanDistricts: ['UNNAO','SITAPUR','LUCKNOW'],
    // Like the real one: the full post list, purposes as the sheet has them
    // (with its own "Other") plus one new purpose, blocks, and a last-met row.
    getDropdownData: { stakeholders:['ACS','DGSE','UIC','SPD','ASPD','JD','Development Partner Cell','BSA','DC- Gender','DC-Training','DC- MIS','DC- Community','DC-IED','District Collector','CDO','DIET Principal','ABSA','ARP','Head Teacher','Teacher','Other'],
                       purposes:['Introductory Meeting','Enrollment','Retention','Learning','Invitation','Review Meeting','MPR Submission','Other','DTF','School Liasioning','Courtesy Meeting','New Purpose From Sheet'],
                       departments:['Education Department','School','Gram Panchayat','Health Department','Other','New Department From Sheet'],
                       blocksByDistrict:{ UNNAO:['BAGARMAU','HASANGANJ'] },
                       metBefore:[{ dist:'UNNAO', post:'BSA', name:'Ramesh Kumar', date:'12 Aug 2026', ts:Date.now() - 40*86400000, purpose:'Enrollment' }] },
    getMyMeetings: PLANNED, getAllMyMeetings: MINE, getStateAllMeetings: LIST,
    // the colleague picker (State role lists everyone)
    getAllEmployees: [{ name:'Nigar Yasin', designation:'District Operational Lead', district:'SITAPUR', block:'' },
                      { name:'Vikrant kumar', designation:'District Program Officer', district:'SITAPUR', block:'' },
                      { name:'Buddh Vilas', designation:'District Impact Specialist', district:'BAHRAICH', block:'' },
                      { name:'Sanjay Kumar', designation:'Block Program Officer', district:'SHRAVASTI', block:'HARIHARPUR RANI' }]
  };
  window.fetch = function(url, opts) {
    var a = (/[?&]action=([^&]+)/.exec(url) || [])[1] || '';
    var body = R.hasOwnProperty(a) ? R[a] : { success:true }, wait = 60;
    window.__calls = (window.__calls || []).concat([a]);
    // what a save would have sent, for checking (nothing goes anywhere)
    if (opts && opts.body) { try { window.__posts = (window.__posts || []).concat([{ action:a, body:JSON.parse(opts.body) }]); } catch (e) {} }
    if (a === 'getDropdownData') {
      wait = 3000;   // the front door is this slow, or slower
      // ?ddfail=1: the front door answers with its error page every time
      if (/[?&]ddfail=1/.test(location.search)) {
        return new Promise(function(res){ setTimeout(function(){ res(new Response('<html>busy</html>')); }, 300); });
      }
    }
    return new Promise(function(res){ setTimeout(function(){ res(new Response(JSON.stringify(body))); }, wait); });
  };
})();
</script>`;

// Analytics opens the portal's own test page (make-report-harness.js), never the live one.
const out = src.replace('<head>', '<head>\n' + STUB).split("'report.html?embed=1").join("'_report_test.html?embed=1");
if (out.indexOf(STUB) < 0) throw new Error('no <head> found');
fs.writeFileSync('docs/_test.html', out);
console.log('docs/_test.html written');
require('./make-report-harness.js');
