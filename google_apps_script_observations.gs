/**
 * ============================================================================
 * 探探里山｜里山生態島「我的觀測」Google 雲端硬碟資料夾 & 試算表自動歸檔後端 (Code.gs)
 * ============================================================================
 * 功能說明：
 * 1. 自動在您的 Google 雲端硬碟建立主資料夾「探探里山_我的生態觀測紀錄」（亦可指定既有 Folder ID）。
 * 2. 依「活動名稱_探索場域」自動建立子資料夾，將學習者拍攝並經 iNaturalist 比對確認的照片存入資料夾。
 * 3. 自動將照片設為「知道連結的任何人皆可檢視」，產出可供 Canva 批量建立（Bulk Create）直接匯入的公開圖片直連網址。
 * 4. 自動在同一主資料夾內建立「探探里山_生態觀測紀錄總表 (Canva連動)」Google 試算表，寫入完整結構化欄位：
 *    時間、地點、GPS 座標、紀錄者、活動名稱、物種中文名、學名、保育等級、辨識來源與信心度、觀察筆記、照片直連網址等。
 * 5. 提供 doGet() 介面，供獨立紀錄網頁 (my_observations.html) 即時讀取雲端資料夾內的所有觀測紀錄。
 *
 * 部署步驟（僅需 1 分鐘）：
 * 1. 使用 farmcmd@gmail.com 登入 https://script.google.com/ ，點選「新專案」。
 * 2. 將本檔案全部程式碼貼上取代原本內容，按 Ctrl+S 儲存。
 * 3. 點選右上角「部署」➜「新增部署作業」：
 *    - 選取類型：「網頁應用程式 (Web App)」
 *    - 執行身分：「我 (farmcmd@gmail.com)」
 *    - 誰可以存取：「所有人 (Anyone)」
 * 4. 點選「部署」並完成授權後，複製產生的「網頁應用程式網址 (https://script.google.com/macros/s/.../exec)」，
 *    貼入「里山生態島 (eco_landscape.html)」或「我的觀測紀錄庫 (my_observations.html)」的雲端設定即可！
 */

const CONFIG = {
  // 若留空，系統會自動在雲端硬碟根目錄建立（或尋找）名為 ROOT_FOLDER_NAME 的主資料夾；
  // 若您已有指定資料夾，可填入該 Google Drive 資料夾網址最後一段的 ID。
  ROOT_FOLDER_ID: '',
  ROOT_FOLDER_NAME: '探探里山_我的生態觀測紀錄',
  SPREADSHEET_NAME: '探探里山_生態觀測紀錄總表 (Canva連動)',
  SHEET_NAME: '觀測紀錄明細'
};

const SHEET_HEADERS = [
  '紀錄編號',
  '觀測日期',
  '觀測時間',
  '紀錄者姓名',
  '活動名稱',
  '探索場域',
  '地點與GPS座標',
  '緯度_lat',
  '經度_lng',
  '物種中文名',
  '物種學名',
  '台灣保育等級',
  '里山微棲地對應',
  'iNat物種編號',
  'iNat物種專頁網址',
  '比對方式與信心度',
  '學習者觀察筆記',
  '雲端資料夾名稱',
  '雲端照片直連網址_image_url',
  '雲端照片檢視頁網址',
  'iNat標準對照圖網址',
  '雲端寫入時間戳記'
];

/**
 * 接收前端確認無誤後上傳的單筆或多筆觀測紀錄 (POST)
 */
function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const payload = JSON.parse(raw);
    const action = payload.action || 'upload_observation';

    if (action === 'upload_observation') {
      const result = saveObservationRecord_(payload.record || payload);
      return jsonResponse_({ ok: true, message: '已成功寫入 Google 雲端硬碟資料夾與試算表', data: result });
    }

    if (action === 'batch_upload' && Array.isArray(payload.records)) {
      const results = payload.records.map(r => saveObservationRecord_(r));
      return jsonResponse_({ ok: true, count: results.length, data: results });
    }

    return jsonResponse_({ ok: false, error: '未知的 action: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

/**
 * 供獨立紀錄網頁 my_observations.html 讀取雲端試算表內的所有觀測紀錄 (GET)
 */
function doGet(e) {
  try {
    const params = (e && e.parameter) ? e.parameter : {};
    if (params.action === 'ping') {
      const root = getOrCreateRootFolder_();
      const ss = getOrCreateSpreadsheet_(root);
      return jsonResponse_({
        ok: true,
        rootFolderName: root.getName(),
        rootFolderUrl: root.getUrl(),
        spreadsheetUrl: ss.getUrl()
      });
    }

    const root = getOrCreateRootFolder_();
    const ss = getOrCreateSpreadsheet_(root);
    const sheet = getOrCreateSheet_(ss);
    const lastRow = sheet.getLastRow();

    if (lastRow <= 1) {
      return jsonResponse_({
        ok: true,
        rootFolderUrl: root.getUrl(),
        spreadsheetUrl: ss.getUrl(),
        records: []
      });
    }

    const values = sheet.getRange(2, 1, lastRow - 1, SHEET_HEADERS.length).getValues();
    const records = values.map(row => ({
      id: String(row[0] || ''),
      obsDate: String(row[1] || ''),
      obsTime: String(row[2] || ''),
      recorder: String(row[3] || ''),
      eventName: String(row[4] || ''),
      siteName: String(row[5] || ''),
      locationText: String(row[6] || ''),
      lat: row[7] !== '' ? Number(row[7]) : null,
      lng: row[8] !== '' ? Number(row[8]) : null,
      speciesName: String(row[9] || ''),
      scientificName: String(row[10] || ''),
      conservationLevel: String(row[11] || ''),
      validHabitatsText: String(row[12] || ''),
      inatTaxonId: String(row[13] || ''),
      inatTaxonUrl: String(row[14] || ''),
      matchMethod: String(row[15] || ''),
      notes: String(row[16] || ''),
      folderName: String(row[17] || ''),
      driveDirectImageUrl: String(row[18] || ''),
      driveViewUrl: String(row[19] || ''),
      inatRefPhotoUrl: String(row[20] || ''),
      uploadedAt: String(row[21] || ''),
      cloudSynced: true
    })).reverse();

    return jsonResponse_({
      ok: true,
      rootFolderUrl: root.getUrl(),
      spreadsheetUrl: ss.getUrl(),
      records: records
    });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function saveObservationRecord_(rec) {
  const rootFolder = getOrCreateRootFolder_();
  const ss = getOrCreateSpreadsheet_(rootFolder);
  const sheet = getOrCreateSheet_(ss);

  // 防止重複上傳同一筆紀錄編號
  const recordId = String(rec.id || ('OBS-' + new Date().getTime()));
  const existingRow = findRowByRecordId_(sheet, recordId);

  // 依「日期_活動或場域」建立子資料夾，方便未來在 Google Drive 與 Canva 依資料夾整理素材
  const safeFolderLabel = sanitizeFilename_(
    (rec.eventName ? rec.eventName + '_' : '') + (rec.siteName || '水里里山探索')
  ).slice(0, 60) || '水里里山探索';
  const subFolder = getOrCreateSubFolder_(rootFolder, safeFolderLabel);

  let driveDirectImageUrl = rec.driveDirectImageUrl || '';
  let driveViewUrl = rec.driveViewUrl || '';
  let fileId = '';

  // 解析前端傳來的 Base64 實拍照片並寫入子資料夾
  if (rec.photoDataUrl && rec.photoDataUrl.indexOf('base64,') !== -1) {
    const parts = rec.photoDataUrl.split('base64,');
    const mimeMatch = parts[0].match(/data:(image\/[a-zA-Z0-9.+-]+);/);
    const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const ext = mimeType.indexOf('png') !== -1 ? 'png' : 'jpg';
    const cleanDate = sanitizeFilename_(rec.obsDate || Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd'));
    const cleanUser = sanitizeFilename_(rec.recorder || '學習者');
    const cleanSp = sanitizeFilename_(rec.speciesName || '未知物種');
    const fileName = cleanDate + '_' + cleanUser + '_' + cleanSp + '_' + recordId.slice(-5) + '.' + ext;

    const bytes = Utilities.base64Decode(parts[1]);
    const blob = Utilities.newBlob(bytes, mimeType, fileName);
    const file = subFolder.createFile(blob);
    try {
      // 設定公開檢視權限，以便 Canva Bulk Create 透過圖片 URL 直接匯入設計模板
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (shareErr) {}

    fileId = file.getId();
    driveDirectImageUrl = 'https://lh3.googleusercontent.com/d/' + fileId;
    driveViewUrl = file.getUrl();
  }

  const nowStr = Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd HH:mm:ss');
  const rowData = [
    recordId,
    rec.obsDate || '',
    rec.obsTime || '',
    rec.recorder || '',
    rec.eventName || '山里共學',
    rec.siteName || '',
    rec.locationText || '',
    rec.lat !== null && rec.lat !== undefined ? rec.lat : '',
    rec.lng !== null && rec.lng !== undefined ? rec.lng : '',
    rec.speciesName || '',
    rec.scientificName || '',
    rec.conservationLevel || '一般類',
    rec.validHabitatsText || '',
    rec.inatTaxonId || '',
    rec.inatTaxonUrl || '',
    rec.matchMethod || '',
    rec.notes || '',
    safeFolderLabel,
    driveDirectImageUrl,
    driveViewUrl,
    rec.inatRefPhotoUrl || '',
    nowStr
  ];

  if (existingRow > 0) {
    sheet.getRange(existingRow, 1, 1, SHEET_HEADERS.length).setValues([rowData]);
  } else {
    sheet.appendRow(rowData);
  }

  return {
    id: recordId,
    fileId: fileId,
    folderName: safeFolderLabel,
    folderUrl: subFolder.getUrl(),
    rootFolderUrl: rootFolder.getUrl(),
    spreadsheetUrl: ss.getUrl(),
    driveDirectImageUrl: driveDirectImageUrl,
    driveViewUrl: driveViewUrl,
    uploadedAt: nowStr
  };
}

function getOrCreateRootFolder_() {
  if (CONFIG.ROOT_FOLDER_ID) {
    try {
      return DriveApp.getFolderById(CONFIG.ROOT_FOLDER_ID);
    } catch (e) {}
  }
  const iter = DriveApp.getFoldersByName(CONFIG.ROOT_FOLDER_NAME);
  if (iter.hasNext()) return iter.next();
  return DriveApp.createFolder(CONFIG.ROOT_FOLDER_NAME);
}

function getOrCreateSubFolder_(parentFolder, subName) {
  const iter = parentFolder.getFoldersByName(subName);
  if (iter.hasNext()) return iter.next();
  return parentFolder.createFolder(subName);
}

function getOrCreateSpreadsheet_(rootFolder) {
  const files = rootFolder.getFilesByName(CONFIG.SPREADSHEET_NAME);
  if (files.hasNext()) {
    return SpreadsheetApp.openById(files.next().getId());
  }
  const ss = SpreadsheetApp.create(CONFIG.SPREADSHEET_NAME);
  const ssFile = DriveApp.getFileById(ss.getId());
  rootFolder.addFile(ssFile);
  try {
    DriveApp.getRootFolder().removeFile(ssFile);
  } catch (e) {}
  getOrCreateSheet_(ss);
  return ss;
}

function getOrCreateSheet_(ss) {
  let sheet = ss.getSheetByName(CONFIG.SHEET_NAME);
  if (!sheet) {
    sheet = ss.getSheets()[0];
    sheet.setName(CONFIG.SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(SHEET_HEADERS);
    sheet.getRange(1, 1, 1, SHEET_HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#dcfce7')
      .setFontColor('#14532d');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function findRowByRecordId_(sheet, recordId) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return -1;
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === recordId) return i + 2;
  }
  return -1;
}

function sanitizeFilename_(str) {
  return String(str || '').replace(/[\\/:*?"<>|#%]+/g, '_').replace(/\s+/g, '_').trim();
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
