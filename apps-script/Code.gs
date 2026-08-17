
/* ============================================================================
   GOOGLE APPS SCRIPT  -  soil monitoring node backend
   ----------------------------------------------------------------------------
   Two jobs:
     1. Receive readings from the ESP8266 and append them to the sheet.
     2. Serve those readings back as JSON so the web app and phone app can
        read them through the Vercel API.

   SETUP
     1. Open your spreadsheet, Extensions -> Apps Script, paste this file.
     2. Project Settings -> Script Properties -> add SHEET_ID and API_TOKEN.
        Do NOT put either value in this file; it is committed to a public repo.
     3. Run  setupSheets  once and approve the permissions.
     4. Deploy -> New deployment -> Web app
          Execute as     : Me
          Who has access : Anyone
        Copy the /exec URL.
     5. Test the write path in a browser:
        <exec-url>?loc=TEST&moistraw=500&moist=25.5&soilT=29.1&airT=33&rh=70&lux=4200
        Expect OK and a new row.
     6. Test the read path:
        <exec-url>?action=list&tab=esp&limit=5&token=YOUR_TOKEN
        Expect JSON.

   AFTER ANY EDIT you must deploy again:
     Deploy -> Manage deployments -> pencil -> Version: New version -> Deploy.
     Saving alone does nothing; the old code keeps serving.

   ABOUT THE TOKEN
     An Apps Script web app set to "Anyone" is genuinely public. The token is
     not real security - it only stops casual scraping and accidental hits.
     Keep it out of the client bundle: it lives in a Vercel environment
     variable and is only used server-side. The write path deliberately does
     NOT require the token, because the firmware is already deployed and
     changing it would mean reflashing the node in the field.
   ========================================================================== */

/* ---------------------------------------------------------------------------
   CONFIGURATION - held in Script Properties, never in this file.

   This file lives in a public git repository. Anything written here is
   published, so the sheet id and the token are read at runtime instead:

     Apps Script editor -> Project Settings -> Script Properties -> Add
       SHEET_ID   = the spreadsheet id from its URL
       API_TOKEN  = a long random string

   Generate a token with:  openssl rand -base64 32
   Set the same value in Vercel as APPS_SCRIPT_TOKEN and in .env.local.

   Nothing here is a substitute for the sheet's own sharing settings. A web app
   published to "Anyone" is genuinely public; the token only stops casual
   scraping. The write path deliberately takes no token, because the firmware is
   already deployed and changing it would mean reflashing the node in the field.
   --------------------------------------------------------------------------- */
function config_() {
  var props = PropertiesService.getScriptProperties();
  var sheetId = props.getProperty('SHEET_ID');
  var apiToken = props.getProperty('API_TOKEN');

  if (!sheetId || !apiToken) {
    throw new Error(
      'SHEET_ID and API_TOKEN are not set. Add them under ' +
      'Project Settings -> Script Properties, then deploy a new version.'
    );
  }

  return { sheetId: sheetId, apiToken: apiToken };
}

var TAB_ESP = 'ESP_Data';
var TAB_REF = 'Reference_Readings';
var TAB_CAL = 'Calibration_Runs';

var HEADERS_ESP = [
  'Timestamp',
  'Location',
  'Moisture raw ADC',
  'Moisture (%)',
  'TDS raw ADC',
  'TDS (ppm)',
  'Rain raw ADC',
  'Rain wetness (%)',
  'Rain state',
  'Soil temp (C)',
  'Air temp (C)',
  'RH (%)',
  'Light (lux)'
];

/* Manual readings from the three handheld reference meters. */
var HEADERS_REF = [
  'Timestamp',
  'Location',
  'Sample type',
  'Depth (cm)',
  'PMS-714 moisture (%)',
  'PCD-431 EC (uS/cm)',
  'PCD-431 TDS (ppm)',
  'PCD-431 temp (C)',
  'Salinity meter (ppt)',
  'Salinity meter temp (C)',
  'Observer',
  'Notes'
];

/* Saved calibration fits. History matters: the student has to be able to say
   which fit produced which dataset when the examiner asks. */
var HEADERS_CAL = [
  'Created',
  'Name',
  'Metric',
  'Model',
  'Coefficients',
  'n',
  'R2',
  'RMSE',
  'Range covered',
  'Point ids',
  'Notes'
];

/* ===========================================================================
   ENTRY POINTS
   =========================================================================*/
function doGet(e)  { return route(e); }
function doPost(e) { return route(e); }

function route(e) {
  var p = (e && e.parameter) ? e.parameter : {};
  var action = p.action || 'write';

  try {
    switch (action) {
      case 'write':     return writeReading(p);      // from the ESP8266
      case 'list':      return listRows(p);
      case 'locations': return listLocations(p);
      case 'appendref': return appendReference(p);
      case 'calibration': return calibration(p);
      case 'health':    return health(p);
      default:          return textOut('ERROR: unknown action ' + action);
    }
  } catch (err) {
    return textOut('ERROR: ' + err.message);
  }
}

/* ===========================================================================
   WRITE  -  called by the firmware, no token required
   =========================================================================*/
function writeReading(p) {
  var sheet = getSheet(TAB_ESP, HEADERS_ESP);

  sheet.appendRow([
    new Date(),
    p.loc || '',
    numOrBlank(p.moistraw),
    numOrBlank(p.moist),
    numOrBlank(p.tdsraw),
    numOrBlank(p.tds),
    numOrBlank(p.rainraw),
    numOrBlank(p.rain),
    p.rainstate || '',
    numOrBlank(p.soilT),
    numOrBlank(p.airT),
    numOrBlank(p.rh),
    numOrBlank(p.lux)
  ]);

  return textOut('OK');
}

/* ===========================================================================
   READ  -  called by the Vercel API, token required
   =========================================================================*/
function listRows(p) {
  if (!checkToken(p)) return jsonOut({ error: 'unauthorised' });

  var tab     = (p.tab === 'reference') ? TAB_REF : TAB_ESP;
  var headers = (tab === TAB_REF) ? HEADERS_REF : HEADERS_ESP;
  var sheet   = getSheet(tab, headers);

  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return jsonOut({ tab: tab, count: 0, rows: [] });

  var limit = Math.min(parseInt(p.limit || '5000', 10) || 5000, 20000);

  /* Read the newest rows first by starting near the bottom. */
  var startRow = Math.max(2, lastRow - limit + 1);
  var numRows  = lastRow - startRow + 1;
  var values   = sheet.getRange(startRow, 1, numRows, headers.length).getValues();

  var from = p.from ? new Date(p.from) : null;
  var to   = p.to   ? new Date(p.to)   : null;
  var loc  = p.location || null;

  var rows = [];
  for (var i = 0; i < values.length; i++) {
    var v  = values[i];
    var ts = v[0];
    if (!(ts instanceof Date)) continue;
    if (from && ts < from) continue;
    if (to   && ts > to)   continue;
    if (loc  && String(v[1]) !== loc) continue;

    var obj = { id: String(startRow + i) };
    for (var c = 0; c < headers.length; c++) {
      obj[keyFor(headers[c])] = (c === 0) ? ts.toISOString() : cellOrNull(v[c]);
    }
    rows.push(obj);
  }

  return jsonOut({ tab: tab, count: rows.length, rows: rows });
}

function listLocations(p) {
  if (!checkToken(p)) return jsonOut({ error: 'unauthorised' });

  var sheet = getSheet(TAB_ESP, HEADERS_ESP);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return jsonOut({ locations: [] });

  var values = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
  var map = {};

  for (var i = 0; i < values.length; i++) {
    var ts  = values[i][0];
    var loc = String(values[i][1] || '').trim();
    if (!loc || !(ts instanceof Date)) continue;

    if (!map[loc]) {
      map[loc] = { location: loc, count: 0, firstSeen: ts, lastSeen: ts };
    }
    map[loc].count++;
    if (ts < map[loc].firstSeen) map[loc].firstSeen = ts;
    if (ts > map[loc].lastSeen)  map[loc].lastSeen  = ts;
  }

  var out = [];
  for (var k in map) {
    out.push({
      location:  map[k].location,
      count:     map[k].count,
      firstSeen: map[k].firstSeen.toISOString(),
      lastSeen:  map[k].lastSeen.toISOString()
    });
  }
  out.sort(function (a, b) { return a.location < b.location ? -1 : 1; });

  return jsonOut({ locations: out });
}

/* One manual reference-meter reading, entered from the app. */
function appendReference(p) {
  if (!checkToken(p)) return jsonOut({ error: 'unauthorised' });

  var sheet = getSheet(TAB_REF, HEADERS_REF);
  sheet.appendRow([
    p.timestamp ? new Date(p.timestamp) : new Date(),
    p.loc        || '',
    p.sampletype || '',
    numOrBlank(p.depth),
    numOrBlank(p.pms714),
    numOrBlank(p.ec),
    numOrBlank(p.tds),
    numOrBlank(p.ectemp),
    numOrBlank(p.salinity),
    numOrBlank(p.saltemp),
    p.observer || '',
    p.notes    || ''
  ]);

  return jsonOut({ ok: true });
}

/* ===========================================================================
   CALIBRATION RUNS  -  saved fits, token required
   ---------------------------------------------------------------------------
   Two sub-actions, matching the style of the read handlers above:
     ?action=calibration&sub=list&token=...
     ?action=calibration&sub=append&name=...&metric=...&model=...&token=...

   Rows are append-only. A fit is a record of what was believed at a point in
   time, so editing one in place would destroy the history the student needs in
   order to say which constants produced which dataset.
   =========================================================================*/
function calibration(p) {
  if (!checkToken(p)) return jsonOut({ error: 'unauthorised' });

  var sub = p.sub || 'list';
  if (sub === 'append') return appendCalibration(p);
  if (sub === 'list')   return listCalibration(p);

  return jsonOut({ error: 'unknown calibration sub-action: ' + sub });
}

function listCalibration(p) {
  var sheet = getSheet(TAB_CAL, HEADERS_CAL);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return jsonOut({ tab: TAB_CAL, count: 0, rows: [] });

  var limit = Math.min(parseInt(p.limit || '500', 10) || 500, 5000);
  var startRow = Math.max(2, lastRow - limit + 1);
  var numRows = lastRow - startRow + 1;
  var values = sheet.getRange(startRow, 1, numRows, HEADERS_CAL.length).getValues();

  var rows = [];
  for (var i = 0; i < values.length; i++) {
    var v = values[i];
    var obj = { id: String(startRow + i) };
    for (var c = 0; c < HEADERS_CAL.length; c++) {
      obj[keyFor(HEADERS_CAL[c])] = cellOrNull(v[c]);
    }
    rows.push(obj);
  }

  /* Newest first: the most recent fit is the one being used. */
  rows.reverse();

  return jsonOut({ tab: TAB_CAL, count: rows.length, rows: rows });
}

function appendCalibration(p) {
  var sheet = getSheet(TAB_CAL, HEADERS_CAL);

  /* Coefficients and point ids arrive as JSON arrays and are stored verbatim,
     so the exact numbers that were pasted into the firmware stay recoverable. */
  sheet.appendRow([
    new Date(),
    p.name         || '',
    p.metric       || '',
    p.model        || '',
    p.coefficients || '[]',
    numOrBlank(p.n),
    numOrBlank(p.r2),
    numOrBlank(p.rmse),
    numOrBlank(p.range),
    p.pointids     || '[]',
    p.notes        || ''
  ]);

  return jsonOut({ ok: true });
}

function health(p) {
  if (!checkToken(p)) return jsonOut({ error: 'unauthorised' });

  var esp = getSheet(TAB_ESP, HEADERS_ESP);
  var ref = getSheet(TAB_REF, HEADERS_REF);
  var lastRow = esp.getLastRow();
  var lastTs = null;

  if (lastRow >= 2) {
    var v = esp.getRange(lastRow, 1).getValue();
    if (v instanceof Date) lastTs = v.toISOString();
  }

  return jsonOut({
    ok: true,
    espRows: Math.max(0, esp.getLastRow() - 1),
    refRows: Math.max(0, ref.getLastRow() - 1),
    lastWrite: lastTs,
    serverTime: new Date().toISOString()
  });
}

/* ===========================================================================
   HELPERS
   =========================================================================*/

function checkToken(p) {
  return String(p.token || '') === config_().apiToken;
}

/* Blank stays blank. A zero would later be averaged as a real measurement. */
function numOrBlank(v) {
  if (v === undefined || v === null || v === '') return '';
  var n = Number(v);
  return isNaN(n) ? v : n;
}

function cellOrNull(v) {
  if (v === '' || v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString();
  return v;
}

/* 'Soil temp (C)' -> 'soil_temp_c' */
function keyFor(header) {
  return String(header)
    .toLowerCase()
    .replace(/[()%]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function getSheet(name, headers) {
  var ss = SpreadsheetApp.openById(config_().sheetId);
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    writeHeader(sheet, headers);
  }
  return sheet;
}

function writeHeader(sheet, headers) {
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(1, 1, 1, headers.length)
       .setFontWeight('bold')
       .setBackground('#1F4E79')
       .setFontColor('#FFFFFF');
  sheet.setFrozenRows(1);
  sheet.getRange('A:A').setNumberFormat('dd-mm-yyyy hh:mm:ss');
  sheet.autoResizeColumns(1, headers.length);
}

/* Run this once by hand after pasting the script. */
function setupSheets() {
  var ss = SpreadsheetApp.openById(config_().sheetId);

  var esp = ss.getSheetByName(TAB_ESP) || ss.insertSheet(TAB_ESP);
  writeHeader(esp, HEADERS_ESP);

  var ref = ss.getSheetByName(TAB_REF) || ss.insertSheet(TAB_REF);
  writeHeader(ref, HEADERS_REF);

  var cal = ss.getSheetByName(TAB_CAL) || ss.insertSheet(TAB_CAL);
  writeHeader(cal, HEADERS_CAL);
}

function textOut(s) {
  return ContentService.createTextOutput(s);
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
