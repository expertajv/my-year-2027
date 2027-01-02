/**
 * Keeps this Google Sheet filled in from your planner.
 * It can only open this one sheet, nothing else in your Google account.
 * @OnlyCurrentDoc
 */
var VERSION = 2;
var INBOX = ['Action', 'Task', 'Date', 'Priority', 'Status', 'ID'];
var FORMATS = {
  date: 'd mmm yyyy',
  month: 'mmm yyyy',
  percent: '0"%"',
  rupees: '[>=10000000]"₹"##\\,##\\,##\\,##0;[>=100000]"₹"##\\,##\\,##0;"₹"##,##0'
};
var WIDTHS = { text: 220, date: 110, month: 100, number: 90, percent: 90, rupees: 120, short: 110 };

function doGet() {
  return ContentService.createTextOutput('Your planner sheet is ready. Copy this page\'s address into the planner.');
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(25000);
    var sent = JSON.parse(e.postData.contents);
    var book = SpreadsheetApp.getActiveSpreadsheet();
    var done = [], problems = [];
    (sent.tabs || []).forEach(function (tab) {
      try { fill(book, tab); done.push(tab.name); } catch (err) { problems.push(tab.name + ': ' + err.message); }
    });
    var asks = [];
    if (sent.inbox) {
      try { asks = inbox(book, sent.results || []); } catch (err) { problems.push('Inbox: ' + err.message); }
    }
    return reply({ ok: true, v: VERSION, name: book.getName(), open: book.getUrl(), done: done, problems: problems, inbox: asks });
  } catch (err) {
    return reply({ ok: false, error: String(err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

/**
 * The one tab that goes the other way. Each row asks for one thing:
 * Add, Done, Not done or Move. The planner does it and fills in Status.
 */
function inbox(book, results) {
  var sheet = book.getSheetByName('Inbox');
  if (!sheet) {
    sheet = book.insertSheet('Inbox', 0);
    sheet.getRange(1, 1, 1, 6).setValues([INBOX]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    [110, 320, 120, 100, 260].forEach(function (w, i) { sheet.setColumnWidth(i + 1, w); });
    sheet.getRange(2, 3, sheet.getMaxRows() - 1, 1).setNumberFormat('yyyy-mm-dd');
    sheet.hideColumns(6);
  }
  if (sheet.getRange(1, 1, 1, 6).getValues()[0].join('|') !== INBOX.join('|')) {
    throw new Error('the headings were changed, so it was not read. They should be ' + INBOX.join(', ') + '.');
  }
  var last = sheet.getLastRow();
  if (last < 2) return [];
  var told = {}, seen = {}, asks = [];
  results.forEach(function (r) { told[r.id] = r.text; });
  sheet.getRange(2, 1, last - 1, 6).getValues().forEach(function (r, i) {
    var id = String(r[5]), words = function (v) { return String(v).slice(0, 500); };
    if (r[4] !== '' || (r[0] === '' && r[1] === '')) { if (id) seen[id] = true; return; }
    if (id && !seen[id] && told[id]) {
      sheet.getRange(i + 2, 5).setValue("'" + told[id]);
    } else if (asks.length < 50) {
      // A copied row carries the old ID along, so it gets a new one.
      if (!id || seen[id]) { id = Utilities.getUuid().replace(/-/g, ''); sheet.getRange(i + 2, 6).setValue("'" + id); }
      var date = Object.prototype.toString.call(r[2]) === '[object Date]' ? Utilities.formatDate(r[2], book.getSpreadsheetTimeZone(), 'yyyy-MM-dd') : words(r[2]);
      asks.push({ id: id, action: words(r[0]), task: words(r[1]), date: date, priority: words(r[3]) });
    }
    seen[id] = true;
  });
  return asks;
}

function reply(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function fill(book, tab) {
  var titles = ['ID'].concat(tab.columns.map(function (c) { return c.title; }), ['Deleted']);
  var width = titles.length;
  var sheet = book.getSheetByName(tab.name) || book.insertSheet(tab.name, book.getNumSheets());
  if (sheet.getLastRow() === 0) {
    if (sheet.getMaxColumns() < width) sheet.insertColumnsAfter(sheet.getMaxColumns(), width - sheet.getMaxColumns());
    sheet.getRange(1, 1, 1, width).setValues([titles]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    tab.columns.forEach(function (c, i) {
      sheet.setColumnWidth(i + 2, WIDTHS[c.type] || 120);
      if (FORMATS[c.type]) sheet.getRange(2, i + 2, sheet.getMaxRows() - 1, 1).setNumberFormat(FORMATS[c.type]);
    });
    sheet.hideColumns(1);
  }
  var head = sheet.getRange(1, 1, 1, Math.min(width, sheet.getMaxColumns())).getValues()[0];
  if (head.join('|') !== titles.join('|')) {
    throw new Error('the headings in this tab were changed, so nothing was written. Undo that, or rename the tab and a new one will be made. Put your own columns to the right.');
  }

  var last = sheet.getLastRow(), rows = {}, left = [];
  tab.rows.forEach(function (r) { rows[r[0]] = r; });
  var old = last > 1 ? sheet.getRange(2, 1, last - 1, width).getValues() : [];
  // Rows can be sorted by hand, so each is found by its ID. Only its own cells are written.
  var run = [], from = 0, seen = {};
  function write() {
    if (run.length) sheet.getRange(from, 1, run.length, width).setValues(run);
    run = [];
  }
  old.forEach(function (o, i) {
    var key = String(o[0]), r = Object.prototype.hasOwnProperty.call(rows, key) && !seen[key] ? rows[key] : null;
    if (r) {
      if (!run.length) from = i + 2;
      run.push(cells(r, tab.columns));
      seen[key] = true;
    } else {
      write();
      if (key && o[width - 1] !== 'Yes') sheet.getRange(i + 2, width).setValue('Yes');
    }
  });
  write();
  tab.rows.forEach(function (r) { if (!seen[r[0]]) { seen[r[0]] = true; left.push(cells(r, tab.columns)); } });
  if (left.length) {
    var need = last + left.length - sheet.getMaxRows();
    if (need > 0) sheet.insertRowsAfter(sheet.getMaxRows(), need);
    sheet.getRange(last + 1, 1, left.length, width).setValues(left);
    tab.columns.forEach(function (c, i) {
      if (FORMATS[c.type]) sheet.getRange(last + 1, i + 2, left.length, 1).setNumberFormat(FORMATS[c.type]);
    });
  }
}

/** The apostrophe makes Sheets keep words as words, so "10-12" is not a date and "=x" is not a formula. */
function cells(r, columns) {
  return ["'" + r[0]].concat(columns.map(function (c, i) {
    var v = r[i + 1];
    if (v === null || v === undefined || v === '') return '';
    if (typeof v === 'number') return v;
    if (c.type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
    if (c.type === 'month' && /^\d{4}-\d{2}$/.test(v)) return v + '-01';
    return "'" + v;
  }), ['']);
}
