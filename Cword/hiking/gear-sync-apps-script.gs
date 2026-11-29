/*
 山孩子 · 裝備同步用 Google Apps Script

 設定方式：
 1. 打開那份 Google 試算表（爬山筆記）
 2. 選單「擴充功能」→「Apps Script」
 3. 把這個檔案的全部內容貼進去（蓋掉原本的範例程式碼），存檔
 4. 右上角「部署」→「新增部署作業」
    - 類型選「網頁應用程式」
    - 執行身分：我（你自己的帳號）
    - 具有存取權的使用者：任何人
    - 按「部署」，第一次會要求你授權（選你的帳號 → 進階 → 前往〈專案名稱〉(不安全) → 允許）
 5. 部署完成會給一個網址，格式像：
    https://script.google.com/macros/s/AKfycb.../exec
    把這個網址貼回來給我，我會填進 hiking/app.js 裡的 GEAR_API_URL

 注意：這個網址只要有人知道，就能新增/修改/刪除這份表格的「清單_裝備」分頁資料
（因為網站是公開的靜態網頁，沒有登入機制，所以沒辦法限制誰能呼叫）。
 風險不高（頂多是裝備清單被亂改），但如果在意，之後可以在 ACCESS_TOKEN 填一個只有
 你知道的亂碼字串，app.js 那邊也要填一樣的值，兩邊才能互相認得。
*/

const SHEET_NAME = '清單_裝備';
const COLUMNS = ['狀態', '日期', '裝備', '名字', '數量', '金額', '備註'];
const ACCESS_TOKEN = ''; // 留空＝不檢查；要加保護的話，這裡跟 app.js 填同一個字串

function doGet(e) {
  try {
    if (ACCESS_TOKEN && (e.parameter.token || '') !== ACCESS_TOKEN) return respond({ ok: false, error: 'unauthorized' });
    const sheet = getSheet();
    const rows = sheet.getDataRange().getValues();
    const items = [];
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (row.every(v => v === '' || v === null)) continue;
      const obj = { _row: i + 1 };
      COLUMNS.forEach((h, idx) => { obj[h] = fmtCell(row[idx]); });
      items.push(obj);
    }
    return respond({ ok: true, items });
  } catch (err) {
    return respond({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    if (ACCESS_TOKEN && (body.token || '') !== ACCESS_TOKEN) return respond({ ok: false, error: 'unauthorized' });
    const sheet = getSheet();
    const action = body.action;

    if (action === 'add') {
      sheet.appendRow(COLUMNS.map(c => body[c] || ''));
      return respond({ ok: true });
    }
    if (action === 'update') {
      const row = +body._row;
      if (!row || row < 2) return respond({ ok: false, error: 'missing _row' });
      sheet.getRange(row, 1, 1, COLUMNS.length).setValues([COLUMNS.map(c => body[c] || '')]);
      return respond({ ok: true });
    }
    if (action === 'delete') {
      const row = +body._row;
      if (!row || row < 2) return respond({ ok: false, error: 'missing _row' });
      sheet.deleteRow(row);
      return respond({ ok: true });
    }
    return respond({ ok: false, error: 'unknown action' });
  } catch (err) {
    return respond({ ok: false, error: String(err) });
  }
}

function getSheet() {
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('找不到分頁：' + SHEET_NAME);
  return sheet;
}

function fmtCell(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') {
    return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy/MM/dd');
  }
  return v;
}

function respond(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
