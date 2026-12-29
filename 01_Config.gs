// ============================================================
//  EG GR Reporting System - Main Backend
//  Google Apps Script | Bound to Employee_DB Spreadsheet
// ============================================================

// Switched on the night of 17 Sep 2026. The original document
// (1a7068K07gE40PLkxIs39A6OJvalCK7IgDJTZB5NQH40) stopped opening from Apps Script
// with 'Service Spreadsheets timed out' while a brand new sheet opened in a
// second, so a copy was made from the browser and the script pointed at it.
// The original is untouched and kept as an archive; nothing writes to it now.
var SPREADSHEET_ID   = '1a7068K07gE40PLkxIs39A6OJvalCK7IgDJTZB5NQH40';
var EMPLOYEE_SHEET   = 'Employee_DB';
var MEETINGS_SHEET   = 'Plan Meetings';
var CONDUCTED_SHEET  = 'Conducted Meetings';
var POSTPONED_SHEET  = 'Postponed Meetings';
var CANCELLED_SHEET  = 'Cancelled Meetings';
var DRIVE_ROOT_ID    = '1S_Y79rGOxkaRq5bD_ZEk5nWL1AcajMcd'; // EG-GR-Meetings Drive folder (gr@educategirls.ngo)
var OTP_EXPIRY_SEC   = 600;
var ALLOWED_DOMAIN   = 'educategirls.ngo';

// The state this copy of EG-MMS serves, and where its website lives. Every
// email, the monthly report and the AI prompts take the name from here. There
// is a copy per state now (Rajasthan since 1 Oct 2026), and someone with access
// to two of them gets codes and reports from both, so each says which it is.
// A new state's copy changes these two lines, docs/state.js and docs/CNAME, nothing else.
var STATE_NAME = 'Uttar Pradesh';
var SITE_HOST  = 'up.dataimpact.in';

