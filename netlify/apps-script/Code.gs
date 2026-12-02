/**
 * Social post forms: saves each submission from usa-rem.com/share to Drive and logs it.
 *
 * Setup (once):
 * 1. Script properties (Project Settings > Script Properties):
 *      KEY       a long random string. Use the same value for SOCIAL_SCRIPT_KEY in Netlify.
 *      SHEET_ID  the ID of the "Social Post Submissions" sheet.
 * 2. Run setup() once. It creates the Clients and Log tabs.
 * 3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 *    Put the /exec URL in Netlify as SOCIAL_SCRIPT_URL.
 *
 * Add a client: one row in the Clients tab.
 *   Slug (the ?c= part of their link), Client name, Access code, Drive folder ID, Active (TRUE).
 */

var CLIENT_COLS = ['Slug', 'Client name', 'Access code', 'Drive folder ID', 'Active', 'Info on file'];
var LOG_COLS = ['Received', 'Client', 'Form', 'Button', 'Option', 'Title', 'Sent by', 'Files', 'Folder', 'Status', 'Submission ID', 'Used in post'];

function setup() {
  var ss = SpreadsheetApp.openById(prop_('SHEET_ID'));
  tab_(ss, 'Clients', CLIENT_COLS);
  tab_(ss, 'Log', LOG_COLS);
}

function doPost(e) {
  try {
    var b = JSON.parse(e.postData.contents);
    if (b.key !== prop_('KEY')) return out_({ ok: false, error: 'code' });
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

  var sh = SpreadsheetApp.openById(prop_('SHEET_ID')).getSheetByName('Clients');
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
  SpreadsheetApp.openById(prop_('SHEET_ID')).getSheetByName('Log').appendRow([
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
  var ss = SpreadsheetApp.openById(prop_('SHEET_ID'));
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
function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k); }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function tab_(ss, name, cols) {
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sh.getLastRow() === 0) { sh.appendRow(cols); sh.setFrozenRows(1); sh.getRange(1, 1, 1, cols.length).setFontWeight('bold'); }
  return sh;
}
