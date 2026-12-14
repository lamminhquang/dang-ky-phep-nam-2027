/**
 * Backend Google Apps Script cho website đăng ký phép 2027.
 * Tạo Google Sheet riêng, mở Extensions > Apps Script, dán file này vào Code.gs.
 * Chạy setup() một lần trước khi triển khai Web App.
 */

const SHEETS = Object.freeze({
  settings: "CaiDat",
  staff: "NhanSu",
  holidays: "NgayLe",
  leaves: "DangKy"
});

const DEFAULTS = Object.freeze({
  year: 2027,
  quota: 18,
  maxPerDay: 2,
  title: "ĐĂNG KÝ PHÉP 2027",
  adminPin: "CHANGE_ME"
});

const DEFAULT_HOLIDAYS = [
  ["2027-01-01", "Tết Dương lịch", false],
  ["2027-04-30", "Giải phóng miền Nam", false],
  ["2027-05-01", "Quốc tế Lao động", false],
  ["2027-09-02", "Quốc khánh", false]
];

/**
 * Khởi tạo các sheet và tiêu đề nếu chưa có.
 * Không xóa hoặc ghi đè dữ liệu đã tồn tại.
 */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error("Hãy mở Apps Script từ một Google Sheet (Extensions > Apps Script).");
  }

  ensureSheet_(ss, SHEETS.settings, ["key", "value"], [
    ["year", String(DEFAULTS.year)],
    ["quota", String(DEFAULTS.quota)],
    ["maxPerDay", String(DEFAULTS.maxPerDay)],
    ["title", DEFAULTS.title],
    ["adminPin", DEFAULTS.adminPin]
  ]);
  ensureSheet_(ss, SHEETS.staff, ["name"], []);
  ensureSheet_(ss, SHEETS.holidays, ["date", "label", "locked"], DEFAULT_HOLIDAYS);
  ensureSheet_(ss, SHEETS.leaves, ["id", "date", "name", "note", "createdAt", "token"], []);

  return "Đã khởi tạo. Hãy đổi adminPin trong sheet CaiDat và điền danh sách nhân viên.";
}

function ensureSheet_(ss, name, headers, defaults) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);

  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    if (defaults.length) {
      sheet.getRange(2, 1, defaults.length, headers.length).setValues(defaults);
    }
    sheet.setFrozenRows(1);
    return;
  }

  const actual = sheet.getRange(1, 1, 1, headers.length).getDisplayValues()[0];
  if (headers.some((header, index) => actual[index] !== header)) {
    throw new Error('Sheet "' + name + '" có tiêu đề không đúng. Cần: ' + headers.join(", "));
  }

  if (sheet.getLastRow() === 1 && defaults.length) {
    sheet.getRange(2, 1, defaults.length, headers.length).setValues(defaults);
  }
}

function doGet(e) {
  try {
    const token = String((e && e.parameter && e.parameter.token) || "");
    return json_({ ok: true, data: getData_(token) });
  } catch (error) {
    return json_({ ok: false, error: error.message || String(error) });
  }
}

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents;
    const body = raw ? JSON.parse(raw) : {};
    const action = String(body.action || "");
    const token = String(body.token || "");

    if (action === "add") {
      return json_(withScriptLock_(() => addLeaves_(body, token)));
    }
    if (action === "remove") {
      return json_(withScriptLock_(() => removeLeave_(body, token)));
    }
    if (action === "checkPin") {
      const configuredPin = String(getConfig_().adminPin || "");
      const valid = configuredPin !== "" &&
        configuredPin !== DEFAULTS.adminPin &&
        String(body.pin || "") === configuredPin;
      return json_({ ok: valid, data: getData_(token) });
    }

    return json_({ ok: false, error: "Thao tác không được hỗ trợ." });
  } catch (error) {
    return json_({ ok: false, error: error.message || String(error) });
  }
}

function withScriptLock_(callback) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    return callback();
  } finally {
    lock.releaseLock();
  }
}

function addLeaves_(body, token) {
  const nameInput = String(body.name || "").trim();
  const dates = Array.isArray(body.dates)
    ? Array.from(new Set(body.dates.map(value => String(value).trim()))).sort()
    : [];

  if (!nameInput) {
    return { ok: false, error: "Vui lòng nhập họ tên.", results: [], data: getData_(token) };
  }
  if (!dates.length) {
    return { ok: false, error: "Chưa chọn ngày nghỉ.", results: [], data: getData_(token) };
  }

  const settings = getSettings_();
  const staff = getStaff_();
  let name = nameInput;

  if (staff.length) {
    const match = staff.find(person => normalize_(person) === normalize_(nameInput));
    if (!match) {
      return { ok: false, error: "Tên không có trong danh sách nhân viên.", results: [], data: getData_(token) };
    }
    name = match;
  }

  const holidays = getHolidays_();
  const leaves = getLeaves_();
  const results = [];
  const rowsToAppend = [];
  const createdAt = Utilities.formatDate(
    new Date(),
    Session.getScriptTimeZone() || "Asia/Ho_Chi_Minh",
    "yyyy-MM-dd HH:mm"
  );

  for (const date of dates) {
    let reason = "";
    if (!isValidDateKey_(date) || Number(date.slice(0, 4)) !== settings.year) {
      reason = "Ngày không hợp lệ hoặc không thuộc năm " + settings.year;
    } else if (holidays[date] && holidays[date].locked) {
      reason = "Ngày này không nhận đăng ký phép.";
    } else if (leaves.some(item => item.date === date && normalize_(item.name) === normalize_(name))) {
      reason = "Bạn đã đăng ký ngày này";
    } else if (leaves.filter(item => item.date === date).length >= settings.maxPerDay) {
      reason = "Đã đủ " + settings.maxPerDay + " người";
    } else if (leaves.filter(item => normalize_(item.name) === normalize_(name)).length >= settings.quota) {
      reason = "Đã hết " + settings.quota + " ngày phép";
    }

    if (reason) {
      results.push({ date: date, ok: false, reason: reason });
      continue;
    }

    const id = Utilities.getUuid();
    const note = String(body.note || "").trim().slice(0, 200);
    const record = { id: id, date: date, name: name, note: note, createdAt: createdAt, token: token };
    leaves.push(record);
    rowsToAppend.push([id, date, name, note, createdAt, token]);
    results.push({ date: date, ok: true });
  }

  if (rowsToAppend.length) {
    const sheet = getSheet_(SHEETS.leaves);
    sheet.getRange(sheet.getLastRow() + 1, 1, rowsToAppend.length, 6).setValues(rowsToAppend);
  }

  const anySuccess = results.some(item => item.ok);
  return {
    ok: anySuccess,
    error: anySuccess ? "" : ((results[0] && results[0].reason) || "Không đăng ký được."),
    results: results,
    data: getData_(token)
  };
}

function removeLeave_(body, token) {
  const id = String(body.id || "");
  if (!id) return { ok: false, error: "Thiếu mã đăng ký.", data: getData_(token) };

  const sheet = getSheet_(SHEETS.leaves);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { ok: false, error: "Không tìm thấy đăng ký.", data: getData_(token) };

  const rows = sheet.getRange(2, 1, lastRow - 1, 6).getValues();
  const index = rows.findIndex(row => String(row[0]) === id);
  if (index < 0) return { ok: false, error: "Không tìm thấy đăng ký.", data: getData_(token) };

  const ownerToken = String(rows[index][5] || "");
  const suppliedPin = String(body.pin || "");
  const configuredPin = String(getConfig_().adminPin || "");
  const isAdmin = configuredPin !== "" &&
    configuredPin !== DEFAULTS.adminPin &&
    suppliedPin === configuredPin;

  if (ownerToken !== token && !isAdmin) {
    return {
      ok: false,
      error: "Chỉ hủy được trên máy đã đăng ký, hoặc nhờ người quản lý.",
      data: getData_(token)
    };
  }

  sheet.deleteRow(index + 2);
  return { ok: true, data: getData_(token) };
}

function getData_(token) {
  const settings = getSettings_();
  const leaves = getLeaves_()
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
    .map(item => ({
      id: item.id,
      date: item.date,
      name: item.name,
      note: item.note,
      createdAt: item.createdAt,
      mine: !!token && item.token === token
    }));

  return {
    settings: settings,
    staff: getStaff_(),
    holidays: getHolidays_(),
    leaves: leaves
  };
}

function getSettings_() {
  const config = getConfig_();
  return {
    year: numberOr_(config.year, DEFAULTS.year),
    quota: numberOr_(config.quota, DEFAULTS.quota),
    maxPerDay: numberOr_(config.maxPerDay, DEFAULTS.maxPerDay),
    title: String(config.title || DEFAULTS.title)
  };
}

function getConfig_() {
  const sheet = getSheet_(SHEETS.settings);
  const values = sheet.getDataRange().getValues();
  const config = {};
  values.slice(1).forEach(row => {
    const key = String(row[0] || "").trim();
    if (key) config[key] = row[1];
  });
  return config;
}

function getStaff_() {
  const sheet = getSheet_(SHEETS.staff);
  if (sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getDisplayValues()
    .map(row => String(row[0] || "").trim())
    .filter(Boolean);
}

function getHolidays_() {
  const sheet = getSheet_(SHEETS.holidays);
  const result = {};
  if (sheet.getLastRow() < 2) return result;

  sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues().forEach(row => {
    const date = dateKey_(row[0]);
    if (!date) return;
    result[date] = {
      label: String(row[1] || ""),
      locked: toBoolean_(row[2])
    };
  });
  return result;
}

function getLeaves_() {
  const sheet = getSheet_(SHEETS.leaves);
  if (sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, 6).getValues()
    .filter(row => row[0] && row[1] && row[2])
    .map(row => ({
      id: String(row[0]),
      date: dateKey_(row[1]),
      name: String(row[2]),
      note: String(row[3] || ""),
      createdAt: row[4] instanceof Date
        ? Utilities.formatDate(row[4], Session.getScriptTimeZone() || "Asia/Ho_Chi_Minh", "yyyy-MM-dd HH:mm")
        : String(row[4] || ""),
      token: String(row[5] || "")
    }));
}

function getSheet_(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error("Không tìm thấy Google Sheet đang liên kết.");
  const sheet = ss.getSheetByName(name);
  if (!sheet) throw new Error('Thiếu sheet "' + name + '". Hãy chạy setup() trong Apps Script.');
  return sheet;
}

function dateKey_(value) {
  if (value instanceof Date) {
    return Utilities.formatDate(value, Session.getScriptTimeZone() || "Asia/Ho_Chi_Minh", "yyyy-MM-dd");
  }
  const text = String(value || "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : "";
}

function isValidDateKey_(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parts = value.split("-").map(Number);
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return date.getUTCFullYear() === parts[0] &&
    date.getUTCMonth() === parts[1] - 1 &&
    date.getUTCDate() === parts[2];
}

function normalize_(value) {
  return String(value || "").normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
}

function toBoolean_(value) {
  if (value === true) return true;
  return ["true", "1", "yes", "co", "có", "khoa", "khóa"].includes(normalize_(value));
}

function numberOr_(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
