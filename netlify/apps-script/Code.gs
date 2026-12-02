/**
 * Social post forms: saves each submission from usa-rem.com/share to Drive and logs it.
 *
 * This script is attached to the "Social Post Submissions" sheet (Extensions > Apps Script).
 *
 * Setup (once):
 * 1. Run setup() once. It creates the Clients and Log tabs.
 * 2. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 *    Put the /exec URL in Netlify as SOCIAL_SCRIPT_URL.
 * 3. Optional extra lock: add a script property KEY (a long random string) and the same
 *    value in Netlify as SOCIAL_SCRIPT_KEY. When KEY is set, only the website can call this script.
 *
 * Add a client: one row in the Clients tab.
 *   Slug (the ?c= part of their link), Client name, Drive folder ID, Active (TRUE).
 *   Leave Access code blank, then use the menu Social forms > Create missing access codes.
 */

var CLIENT_COLS = ['Slug', 'Client name', 'Access code', 'Drive folder ID', 'Active', 'Info on file'];
var LOG_COLS = ['Received', 'Client', 'Form', 'Button', 'Option', 'Title', 'Sent by', 'Files', 'Folder', 'Status', 'Submission ID', 'Used in post'];

function setup() {
  var ss = ss_();
  tab_(ss, 'Clients', CLIENT_COLS);
  tab_(ss, 'Log', LOG_COLS);
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Social forms')
    .addItem('Create missing access codes', 'makeCodes')
    .addToUi();
}

// Fills in an access code for every client row that has a slug and no code yet.
function makeCodes() {
  var sh = ss_().getSheetByName('Clients');
  var rows = sh.getDataRange().getValues();
  var abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I/L, easy to read aloud
  var made = 0;
  for (var i = 1; i < rows.length; i++) {
    if (!String(rows[i][0]).trim() || String(rows[i][2]).trim()) continue;
    var code = '';
    for (var j = 0; j < 6; j++) code += abc.charAt(Math.floor(Math.random() * abc.length));
    sh.getRange(i + 1, 3).setValue(code);
    made++;
  }
  return made;
}

// Saves one small test submission for the client with slug "test", straight to Drive and the Log.
function selfTest() {
  var sh = ss_().getSheetByName('Clients');
  var rows = sh.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).trim() !== 'test') continue;
    var client = { row: i + 1, slug: 'test', name: String(rows[i][1]), folderId: String(rows[i][3]).trim() };
    var s = start_(client, { form: 'post', meta: { button: 'Projects', option: 'Progress update', title: 'Script self test', by: 'Self test' }, answers: [['What happened', 'Self test from the script editor.']] });
    var png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    var f = file_(client, { sid: s.sid, index: 1, name: 'photo.png', type: 'image/png', data: png });
    var d = finish_(client, { sid: s.sid, files: 1 });
    console.log(JSON.stringify({ start: s.ok, file: f.ok, finish: d.ok, folder: DriveApp.getFolderById(s.sid).getUrl() }));
    return;
  }
  console.log('No client row with slug "test".');
}

function doPost(e) {
  try {
    var b = JSON.parse(e.postData.contents);
    var k = prop_('KEY');
    if (k && b.key !== k) return out_({ ok: false, error: 'code' });
    var client = findClient_(b.client, b.code);
    if (client.error) return out_({ ok: false, error: client.error });

    if (b.action === 'check') return out_({ ok: true, name: client.name, setup: client.setup });
    if (b.action === 'start') return out_(start_(client, b));
    if (b.action === 'file') return out_(file_(client, b));
    if (b.action === 'finish') return out_(finish_(client, b));
    return out_({ ok: false, error: 'bad_request' });
  } catch (err) {
    console.error(err);
    return out_({ ok: false, error: 'server' });
  }
}

// ---------- Access ----------
function findClient_(slug, code) {
  var cache = CacheService.getScriptCache();
  var lockKey = 'fail-' + slug;
  var fails = Number(cache.get(lockKey) || 0);
  if (fails >= 8) return { error: 'locked' };

  var sh = ss_().getSheetByName('Clients');
  var rows = sh.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    if (String(r[0]).trim().toLowerCase() !== slug) continue;
    var active = r[4] === true || String(r[4]).toUpperCase() === 'TRUE';
    if (active && String(r[2]).trim() && String(r[2]).trim().toUpperCase() === String(code).trim().toUpperCase()) {
      return { row: i + 1, slug: slug, name: String(r[1]), folderId: String(r[3]).trim(), setup: !!r[5] };
    }
  }
  cache.put(lockKey, String(fails + 1), 900);
  return { error: 'code' };
}

// ---------- Submission ----------
function start_(client, b) {
  var meta = b.meta || {};
  var now = new Date();
  var day = Utilities.formatDate(now, 'America/Chicago', 'yyyy-MM-dd');
  var root = DriveApp.getFolderById(client.folderId);
  var section = sub_(root, b.form === 'info' ? 'Info' : clean_(meta.button || 'Posts'));
  var label = [day, clean_(meta.option || ''), clean_(meta.title || '')].filter(String).join(' - ').slice(0, 120);
  var folder = section.createFolder(label);

  var lines = [client.name, (meta.button || '') + ' > ' + (meta.option || ''), 'Received ' + Utilities.formatDate(now, 'America/Chicago', 'EEE, MMM d, yyyy h:mm a') + ' Central', ''];
  (b.answers || []).forEach(function (a) { lines.push(String(a[0]) + ':', String(a[1]), ''); });
  folder.createFile('Details.txt', lines.join('\n'), MimeType.PLAIN_TEXT);

  var sid = folder.getId();
  ss_().getSheetByName('Log').appendRow([
    now, client.name, b.form === 'info' ? 'Update our info' : 'Share a post', meta.button || '', meta.option || '',
    meta.title || '', meta.by || '', 0, folder.getUrl(), 'Uploading', sid, ''
  ]);
  return { ok: true, sid: sid };
}

function file_(client, b) {
  var folder = owned_(client, b.sid);
  if (!folder) return { ok: false, error: 'bad_request' };
  var name = ('0' + Number(b.index || 0)).slice(-2) + ' ' + clean_(b.name || 'file');
  var blob = Utilities.newBlob(Utilities.base64Decode(b.data), b.type || 'application/octet-stream', name);
  folder.createFile(blob);
  return { ok: true };
}

function finish_(client, b) {
  var folder = owned_(client, b.sid);
  if (!folder) return { ok: false, error: 'bad_request' };
  var ss = ss_();
  var log = ss.getSheetByName('Log');
  var ids = log.getRange(1, 11, log.getLastRow(), 1).getValues();
  for (var i = ids.length - 1; i >= 1; i--) {
    if (ids[i][0] === b.sid) {
      var isInfo = log.getRange(i + 1, 3).getValue() === 'Update our info';
      log.getRange(i + 1, 8).setValue(Number(b.files || 0));
      log.getRange(i + 1, 10).setValue('New');
      if (isInfo) ss.getSheetByName('Clients').getRange(client.row, 6).setValue(new Date());
      break;
    }
  }
  return { ok: true };
}

// A submission folder only counts if it sits inside this client's own folder.
function owned_(client, sid) {
  try {
    var folder = DriveApp.getFolderById(String(sid));
    var p = folder.getParents();
    if (!p.hasNext()) return null;
    var gp = p.next().getParents();
    return gp.hasNext() && gp.next().getId() === client.folderId ? folder : null;
  } catch (e) { return null; }
}

// ---------- Small helpers ----------
function sub_(parent, name) {
  var it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}
function clean_(s) { return String(s).replace(/[\\/:*?"<>|#%\n\r\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80); }
function ss_() { var id = prop_('SHEET_ID'); return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet(); }
function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k); }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function tab_(ss, name, cols) {
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sh.getLastRow() === 0) { sh.appendRow(cols); sh.setFrozenRows(1); sh.getRange(1, 1, 1, cols.length).setFontWeight('bold'); }
  return sh;
}
