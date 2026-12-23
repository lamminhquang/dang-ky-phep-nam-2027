/** @OnlyCurrentDoc */
/**
 * Leave registration 2027 — Google Apps Script backend.
 * Bind this script to the department's Google Spreadsheet.
 * Never put staff PINs or Google Sheet IDs in the public repository.
 */
const SHEETS = Object.freeze({
  settings: "CaiDat", staff: "NhanSu", holidays: "NgayLe",
  leaves: "DangKy", audit: "LichSu"
});
const DEFAULTS = Object.freeze({
  year: 2027, quota: 18, maxPerDay: 2, title: "ĐĂNG KÝ PHÉP 2027"
});
const STAFF_COLUMNS = ["name", "staffId", "role", "pinSalt", "pinHash", "verified", "createdAt"];
const LEAVE_COLUMNS = [
  "id", "date", "name", "note", "createdAt", "token",
  "staffId", "status", "decisionNote", "decidedAt", "updatedAt"
];
const AUDIT_COLUMNS = ["at", "actorId", "action", "leaveId", "detail"];
const ACTIVE = ["PENDING", "APPROVED"];
const TZ = "Asia/Ho_Chi_Minh";

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error("Mở Apps Script từ Google Sheet của khoa.");
  ensureBaseSheet_(ss, SHEETS.settings, ["key", "value"], [
    ["year", String(DEFAULTS.year)], ["quota", String(DEFAULTS.quota)],
    ["maxPerDay", String(DEFAULTS.maxPerDay)], ["title", DEFAULTS.title]
  ]);
  ensureBaseSheet_(ss, SHEETS.staff, ["name"], []);
  ensureBaseSheet_(ss, SHEETS.holidays, ["date", "label", "locked"], [
    ["2027-01-01", "Tết Dương lịch", false],
    ["2027-04-30", "Giải phóng miền Nam", false],
    ["2027-05-01", "Quốc tế Lao động", false],
    ["2027-09-02", "Quốc khánh", false]
  ]);
  ensureBaseSheet_(ss, SHEETS.leaves,
    ["id", "date", "name", "note", "createdAt", "token"], []);
  ensureBaseSheet_(ss, SHEETS.audit, AUDIT_COLUMNS, []);
  extendColumns_(getSheet_(SHEETS.staff), STAFF_COLUMNS);
  extendColumns_(getSheet_(SHEETS.leaves), LEAVE_COLUMNS);
  migrateExisting_();
  return "Đã nâng cấp/kiểm tra cấu trúc Sheet và giữ nguyên đăng ký cũ. " +
    "Nhân viên có thể tự tạo tài khoản; chạy createManagerActivationCode() để tạo mã kích hoạt trưởng khoa.";
}

function ensureBaseSheet_(ss, name, headers, defaults) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (!sh.getLastRow()) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    if (defaults.length)
      sh.getRange(2, 1, defaults.length, headers.length).setValues(defaults);
    sh.setFrozenRows(1);
    return;
  }
  const actual = sh.getRange(1, 1, 1, headers.length).getDisplayValues()[0];
  if (headers.some((header, i) => actual[i] !== header))
    throw new Error('Sai tiêu đề sheet "' + name + '". Cần: ' + headers.join(", "));
}

function extendColumns_(sh, headers) {
  const existing = sh.getRange(1, 1, 1, headers.length).getDisplayValues()[0];
  for (let i = 0; i < headers.length; i++) {
    if (existing[i] && existing[i] !== headers[i])
      throw new Error("Sai cột " + (i + 1) + " trong " + sh.getName());
    if (!existing[i]) sh.getRange(1, i + 1).setValue(headers[i]);
  }
}

function migrateExisting_() {
  const staffSh = getSheet_(SHEETS.staff);
  const n = staffSh.getLastRow() - 1;
  if (n > 0) {
    const rows = staffSh.getRange(2, 1, n, STAFF_COLUMNS.length).getValues();
    const ids = new Set(rows.map(r => String(r[1] || "").trim()).filter(Boolean));
    let number = 1;
    rows.forEach(r => {
      if (!String(r[0] || "").trim()) return;
      if (!String(r[1] || "").trim()) {
        let next;
        do { next = "NV" + String(number++).padStart(3, "0"); } while (ids.has(next));
        r[1] = next; ids.add(next);
      }
      if (!String(r[2] || "").trim()) r[2] = "EMPLOYEE";
      // Rows predating self-registration were entered by the Sheet owner.
      if (!String(r[6] || "").trim()) {
        r[5] = true;
        r[6] = now_();
      }
    });
    staffSh.getRange(2, 1, n, STAFF_COLUMNS.length).setValues(rows);
  }
  // Existing records remain approved. Assign owner only for an unambiguous name.
  const staff = getStaff_(true);
  const leaveSh = getSheet_(SHEETS.leaves);
  const m = leaveSh.getLastRow() - 1;
  if (m > 0) {
    const rows = leaveSh.getRange(2, 1, m, LEAVE_COLUMNS.length).getValues();
    rows.forEach(row => {
      if (!row[0]) return;
      if (!String(row[6] || "").trim()) {
        const matches = staff.filter(p => normalize_(p.name) === normalize_(row[2]));
        if (matches.length === 1) row[6] = matches[0].id;
      }
      if (!String(row[7] || "").trim()) row[7] = "APPROVED";
    });
    leaveSh.getRange(2, 1, m, LEAVE_COLUMNS.length).setValues(rows);
  }
}

/**
 * Run from Apps Script editor only, after setup() and role assignment.
 * Returns new PINs ONCE; distribute privately, do not save them in source.
 * Minimum 10 numeric digits to discourage guessing.
 */
function provisionMissingPins() {
  const sh = getSheet_(SHEETS.staff);
  const count = sh.getLastRow() - 1;
  const issued = [];
  if (count < 1) return issued;
  const rows = sh.getRange(2, 1, count, STAFF_COLUMNS.length).getValues();
  rows.forEach(row => {
    if (!String(row[0] || "").trim() || String(row[4] || "").trim()) return;
    const pin = newPin_();
    const salt = Utilities.getUuid();
    row[3] = salt;
    row[4] = hashPin_(row[1], pin, salt);
    issued.push({ staffId: row[1], name: row[0], pin: pin });
  });
  sh.getRange(2, 1, count, STAFF_COLUMNS.length).setValues(rows);
  Logger.log(JSON.stringify(issued));
  return issued;
}

function resetStaffPin(staffId) {
  if (!staffId) throw new Error("Cần staffId để đặt lại PIN.");
  const sh = getSheet_(SHEETS.staff);
  const count = sh.getLastRow() - 1;
  if (count < 1) throw new Error("Chưa có nhân viên.");
  const rows = sh.getRange(2, 1, count, STAFF_COLUMNS.length).getValues();
  const i = rows.findIndex(r => String(r[1]) === String(staffId));
  if (i < 0) throw new Error("Không tìm thấy staffId.");
  const pin = newPin_(), salt = Utilities.getUuid();
  sh.getRange(i + 2, 4, 1, 2).setValues([[salt, hashPin_(staffId, pin, salt)]]);
  return { staffId: staffId, name: rows[i][0], pin: pin };
}

function newPin_() {
  let digits = "";
  while (digits.length < 10)
    digits += Utilities.getUuid().replace(/\D/g, "");
  return digits.slice(0, 10);
}

function hashPin_(id, pin, salt) {
  // Salted, iterated SHA-256. PINs are never stored or sent back to browsers.
  let value = String(salt) + ":" + String(id) + ":" + String(pin);
  for (let i = 0; i < 1200; i++) {
    const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
      value, Utilities.Charset.UTF_8);
    value = bytes.map(b => ("0" + (b & 255).toString(16)).slice(-2)).join("");
  }
  return value;
}

function authenticate_(body) {
  const id = String(body.staffId || "").trim();
  const pin = String(body.pin || "");
  if (!id || !pin) throw new Error("Vui lòng chọn nhân viên và nhập PIN.");
  const cache = CacheService.getScriptCache();
  const key = "pin_fail_" + id;
  const failures = Number(cache.get(key) || 0);
  if (failures >= 5)
    throw new Error("PIN sai quá nhiều lần. Hãy thử lại sau 15 phút.");
  const staff = getStaff_(true).find(p => p.id === id);
  if (!staff || !staff.pinHash || !staff.pinSalt ||
      pin.length < 8 || pin.length > 64 ||
      hashPin_(id, pin, staff.pinSalt) !== staff.pinHash) {
    cache.put(key, String(failures + 1), 900);
    throw new Error("Mã nhân viên hoặc PIN không đúng.");
  }
  cache.remove(key);
  return staff;
}


function createManagerActivationCode() {
  if (getStaff_(true).some(p => p.role === "MANAGER"))
    throw new Error("Đã có tài khoản trưởng khoa; không thể tạo mã mới.");
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty("manager_invite_hash"))
    throw new Error("Mã kích hoạt đã được tạo. Kiểm tra Execution log, không tạo mã thứ hai.");
  const code = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "").toUpperCase();
  const salt = Utilities.getUuid();
  props.setProperty("manager_invite_salt", salt);
  props.setProperty("manager_invite_hash", hashPin_("manager-invite", code, salt));
  props.setProperty("manager_invite_used", "false");
  Logger.log("MÃ KÍCH HOẠT TRƯỞNG KHOA (gửi riêng, chỉ dùng một lần): " + code);
  return code;
}

function registerAccount_(body, role) {
  const name = cleanName_(body.name);
  const pin = String(body.pin || "");
  if (name.length < 2 || name.length > 80)
    throw new Error("Họ tên phải có từ 2 đến 80 ký tự.");
  if (!/^\d{10}$/.test(pin))
    throw new Error("PIN phải gồm đúng 10 chữ số.");
  if (role === "EMPLOYEE" && getStaff_(true).some(p =>
      normalize_(p.name) === normalize_(name) && p.verified))
    throw new Error("Tên này đã có tài khoản được xác minh. Hãy đăng nhập hoặc liên hệ trưởng khoa nếu quên PIN.");
  const cache = CacheService.getScriptCache();
  const registrationKey = "register_" + hashPin_("register", normalize_(name), "registration-rate-limit").slice(0, 40);
  const registrations = Number(cache.get(registrationKey) || 0);
  if (role === "EMPLOYEE" && registrations >= 3)
    throw new Error("Tên này đã tạo quá nhiều tài khoản chưa xác minh. Liên hệ trưởng khoa để được hỗ trợ.");
  if (role === "MANAGER") {
    const props = PropertiesService.getScriptProperties();
    const salt = props.getProperty("manager_invite_salt");
    const expected = props.getProperty("manager_invite_hash");
    if (getStaff_(true).some(p => p.role === "MANAGER") ||
        props.getProperty("manager_invite_used") === "true" || !salt || !expected ||
        hashPin_("manager-invite", String(body.activationCode || "").trim().toUpperCase(), salt) !== expected)
      throw new Error("Mã kích hoạt trưởng khoa không đúng hoặc đã được sử dụng.");
  }
  const id = Utilities.getUuid(), salt = Utilities.getUuid();
  const verified = role === "MANAGER";
  getSheet_(SHEETS.staff).appendRow([
    name, id, role, salt, hashPin_(id, pin, salt), verified, now_()
  ]);
  if (role === "MANAGER") {
    const props = PropertiesService.getScriptProperties();
    props.setProperty("manager_invite_used", "true");
    props.deleteProperty("manager_invite_hash");
    props.deleteProperty("manager_invite_salt");
  } else {
    cache.put(registrationKey, String(registrations + 1), 3600);
  }
  appendAudit_(id, "ACCOUNT_REGISTER", "", role + ": " + name);
  return { ok: true, staffId: id, name: name, role: role, verified: verified };
}

function loginByName_(body) {
  const name = cleanName_(body.name), pin = String(body.pin || "");
  if (name.length < 2 || pin.length !== 10 || !/^\d{10}$/.test(pin))
    throw new Error("Tên hoặc PIN không đúng.");
  const cache = CacheService.getScriptCache();
  const key = "login_fail_" + hashPin_("login", normalize_(name), "login-rate-limit").slice(0, 40);
  const failures = Number(cache.get(key) || 0);
  if (failures >= 5) throw new Error("Bạn nhập sai quá nhiều lần. Thử lại sau 15 phút.");
  const matches = getStaff_(true).filter(p => normalize_(p.name) === normalize_(name) &&
    p.pinHash && p.pinSalt && hashPin_(p.id, pin, p.pinSalt) === p.pinHash);
  if (matches.length !== 1) {
    cache.put(key, String(failures + 1), 900);
    throw new Error("Tên hoặc PIN không đúng.");
  }
  cache.remove(key);
  const p = matches[0];
  return { ok: true, staffId: p.id, name: p.name, role: p.role, verified: p.verified };
}

function cleanName_(value) {
  return String(value || "").normalize("NFC").replace(/\s+/g, " ").trim();
}

function verifyStaff_(body, actor) {
  if (actor.role !== "MANAGER") throw new Error("Chỉ trưởng khoa được xác nhận nhân sự.");
  const id = String(body.targetStaffId || "").trim();
  const sh = getSheet_(SHEETS.staff), n = sh.getLastRow() - 1;
  if (!id || n < 1) throw new Error("Không tìm thấy tài khoản cần xác nhận.");
  const rows = sh.getRange(2, 1, n, STAFF_COLUMNS.length).getValues();
  const i = rows.findIndex(r => String(r[1]) === id);
  if (i < 0) throw new Error("Không tìm thấy tài khoản cần xác nhận.");
  if (String(rows[i][2]).toUpperCase() === "MANAGER")
    throw new Error("Tài khoản trưởng khoa đã được xác nhận khi kích hoạt.");
  if (boolean_(rows[i][5])) throw new Error("Tài khoản này đã được xác nhận.");
  if (getStaff_(true).some(p => p.id !== id && p.verified &&
      normalize_(p.name) === normalize_(rows[i][0])))
    throw new Error("Đã có tài khoản khác cùng họ tên được xác minh. Chỉ xác minh một tài khoản cho mỗi nhân viên.");
  sh.getRange(i + 2, 6).setValue(true);
  const leaveSh = getSheet_(SHEETS.leaves), leaveCount = leaveSh.getLastRow() - 1;
  let released = 0, rejected = 0;
  if (leaveCount > 0) {
    const leaveRows = leaveSh.getRange(2, 1, leaveCount, LEAVE_COLUMNS.length).getValues();
    const allLeaves = getLeaves_(), settings = getSettings_(), holidays = getHolidays_();
    leaveRows.forEach((r, index) => {
      if (String(r[6]) !== id || String(r[7]).toUpperCase() !== "UNVERIFIED") return;
      const date = dateKey_(r[1]), problem = validationProblem_(date, id, allLeaves,
        settings, holidays, String(r[0]));
      const stamp = now_();
      if (problem) {
        r[7] = "REJECTED";
        r[8] = "Không giữ chỗ sau xác minh: " + problem;
        r[9] = stamp;
        rejected++;
      } else {
        r[7] = "PENDING";
        r[8] = "";
        r[9] = "";
        allLeaves.push({ id: String(r[0]), date: date, staffId: id, status: "PENDING" });
        released++;
      }
      r[10] = stamp;
      leaveSh.getRange(index + 2, 8, 1, 4).setValues([[r[7], r[8], r[9], r[10]]]);
    });
  }
  appendAudit_(actor.id, "VERIFY_STAFF", id, String(rows[i][0]));
  return { ok: true, verifiedStaffId: id, releasedRequests: released, rejectedRequests: rejected };
}

function doGet() {
  try { return json_({ ok: true, data: getData_() }); }
  catch (e) { return json_({ ok: false, error: e.message || String(e) }); }
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    const action = String(body.action || "");
    if (action === "login") return json_(withLock_(() => {
      const result = loginByName_(body);
      result.data = getData_();
      return result;
    }));
    if (action === "register" || action === "activateManager") return json_(withLock_(() => {
      const result = registerAccount_(body, action === "register" ? "EMPLOYEE" : "MANAGER");
      result.data = getData_();
      return result;
    }));
    if (!["add", "edit", "remove", "decide", "verify"].includes(action))
      return json_({ ok: false, error: "Thao tác không hỗ trợ." });
    return json_(withLock_(() => {
      const actor = authenticate_(body);
      let response;
      if (action === "add") response = addLeaves_(body, actor);
      if (action === "edit") response = editLeave_(body, actor);
      if (action === "remove") response = cancelLeave_(body, actor);
      if (action === "decide") response = decideLeave_(body, actor);
      if (action === "verify") response = verifyStaff_(body, actor);
      response.data = getData_();
      return response;
    }));
  } catch (e) {
    return json_({ ok: false, error: e.message || String(e) });
  }
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try { return fn(); }
  finally { lock.releaseLock(); }
}

function addLeaves_(body, actor) {
  const dates = Array.isArray(body.dates)
    ? [...new Set(body.dates.map(String))].sort() : [];
  if (!dates.length) throw new Error("Chưa chọn ngày nghỉ.");
  if (dates.length > 366) throw new Error("Quá nhiều ngày trong một lần đăng ký.");
  const settings = getSettings_(), hol = getHolidays_();
  const leaves = getLeaves_();
  const rows = [], results = [], now = now_();
  const status = actor.role === "MANAGER" ? "APPROVED" :
    actor.verified ? "PENDING" : "UNVERIFIED";
  for (const date of dates) {
    const problem = validationProblem_(date, actor.id, leaves, settings, hol, "");
    if (problem) {
      results.push({ date: date, ok: false, reason: problem });
      continue;
    }
    const id = Utilities.getUuid();
    const rec = {
      id: id, date: date, name: actor.name, note: cleanNote_(body.note),
      createdAt: now, token: "", staffId: actor.id, status: status,
      decisionNote: "", decidedAt: "", updatedAt: now
    };
    leaves.push(rec);
    rows.push(leaveRow_(rec));
    results.push({ date: date, ok: true, status: status });
  }
  if (rows.length) {
    const sh = getSheet_(SHEETS.leaves);
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, LEAVE_COLUMNS.length)
      .setValues(rows);
    rows.forEach(row => appendAudit_(actor.id, "ADD", row[0], row[1] + " " + status));
  }
  return {
    ok: rows.length > 0, results: results,
    error: rows.length ? "" : (results[0] && results[0].reason) || "Không đăng ký được."
  };
}

function validationProblem_(date, staffId, leaves, settings, holidays, exceptId) {
  if (!isValidDate_(date) || Number(date.slice(0, 4)) !== settings.year)
    return "Ngày không hợp lệ hoặc không thuộc năm " + settings.year;
  if (holidays[date] && holidays[date].locked)
    return "Ngày này không nhận đăng ký phép.";
  const existing = leaves.filter(l => l.id !== exceptId && l.status !== "CANCELLED");
  if (existing.some(l => l.date === date && l.staffId === staffId))
    return "Bạn đã đăng ký ngày này.";
  const active = leaves.filter(l => ACTIVE.includes(l.status) && l.id !== exceptId);
  if (active.filter(l => l.date === date).length >= settings.maxPerDay)
    return "Đã đủ " + settings.maxPerDay + " người/ngày.";
  if (active.filter(l => l.staffId === staffId).length >= settings.quota)
    return "Đã hết " + settings.quota + " ngày phép.";
  return "";
}

function findEditable_(id, actor) {
  const sh = getSheet_(SHEETS.leaves);
  const n = sh.getLastRow() - 1;
  if (n < 1) throw new Error("Không tìm thấy đăng ký.");
  const rows = sh.getRange(2, 1, n, LEAVE_COLUMNS.length).getValues();
  const i = rows.findIndex(r => String(r[0]) === id);
  if (i < 0) throw new Error("Không tìm thấy đăng ký.");
  const record = parseLeave_(rows[i]);
  // Never let a manager edit another person's record.
  if (!record.staffId || record.staffId !== actor.id)
    throw new Error("Chỉ chủ đăng ký mới được sửa hoặc hủy phép của mình.");
  return { sheet: sh, row: i + 2, record: record };
}

function editLeave_(body, actor) {
  const target = findEditable_(String(body.id || ""), actor);
  const old = target.record;
  if (old.status === "CANCELLED")
    throw new Error("Đăng ký đã hủy, không thể sửa.");
  const date = String(body.date || "");
  const problem = validationProblem_(date, actor.id, getLeaves_(),
    getSettings_(), getHolidays_(), old.id);
  if (problem) throw new Error(problem);
  const status = actor.role === "MANAGER" ? "APPROVED" :
    actor.verified ? "PENDING" : "UNVERIFIED";
  target.sheet.getRange(target.row, 2).setValue(date);
  target.sheet.getRange(target.row, 4).setValue(cleanNote_(body.note));
  target.sheet.getRange(target.row, 8, 1, 4)
    .setValues([[status, "", "", now_()]]);
  appendAudit_(actor.id, "EDIT", old.id,
    old.date + " -> " + date + "; " + old.status + " -> " + status);
  return { ok: true, status: status };
}

function cancelLeave_(body, actor) {
  const target = findEditable_(String(body.id || ""), actor);
  if (target.record.status === "CANCELLED")
    throw new Error("Đăng ký đã hủy.");
  target.sheet.getRange(target.row, 8).setValue("CANCELLED");
  target.sheet.getRange(target.row, 11).setValue(now_());
  appendAudit_(actor.id, "CANCEL", target.record.id, target.record.date);
  return { ok: true };
}

function decideLeave_(body, actor) {
  if (actor.role !== "MANAGER") throw new Error("Chỉ trưởng khoa được xét duyệt.");
  const decision = String(body.decision || "").toUpperCase();
  if (!["APPROVED", "REJECTED"].includes(decision))
    throw new Error("Quyết định không hợp lệ.");
  const sh = getSheet_(SHEETS.leaves);
  const n = sh.getLastRow() - 1;
  if (n < 1) throw new Error("Không tìm thấy đăng ký.");
  const rows = sh.getRange(2, 1, n, LEAVE_COLUMNS.length).getValues();
  const i = rows.findIndex(r => String(r[0]) === String(body.id || ""));
  if (i < 0) throw new Error("Không tìm thấy đăng ký.");
  const target = parseLeave_(rows[i]);
  if (target.staffId === actor.id)
    throw new Error("Phép của trưởng khoa tự xác nhận, không cần xét duyệt.");
  const owner = getStaff_(true).find(p => p.id === target.staffId);
  if (!owner || owner.role === "MANAGER")
    throw new Error("Không xét duyệt phép của trưởng khoa hoặc tài khoản chưa xác định.");
  if (!owner.verified)
    throw new Error("Trưởng khoa cần xác nhận danh tính nhân viên trước khi duyệt đơn.");
  if (target.status !== "PENDING")
    throw new Error("Chỉ xét duyệt đăng ký đang chờ.");
  const stamp = now_();
  sh.getRange(i + 2, 8, 1, 4)
    .setValues([[decision, cleanNote_(body.decisionNote), stamp, stamp]]);
  appendAudit_(actor.id, "DECIDE", target.id,
    target.date + " " + decision);
  return { ok: true, status: decision };
}

function appendAudit_(actorId, action, leaveId, detail) {
  getSheet_(SHEETS.audit).appendRow([now_(), actorId, action, leaveId, detail]);
}

function getData_() {
  const leaves = getLeaves_().sort((a, b) =>
    a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  return {
    settings: getSettings_(),
    staff: getStaff_(true).map(p => ({
      id: p.id, name: p.name, role: p.role, ready: !!p.pinHash,
      verified: p.verified, createdAt: p.createdAt
    })),
    holidays: getHolidays_(),
    leaves: leaves.map(l => ({
      id: l.id, date: l.date, name: l.name, note: l.note,
      createdAt: l.createdAt, staffId: l.staffId, status: l.status,
      decisionNote: l.decisionNote, decidedAt: l.decidedAt, updatedAt: l.updatedAt
    }))
  };
}

function getSettings_() {
  const cfg = getConfig_();
  return {
    year: positive_(cfg.year, DEFAULTS.year),
    quota: positive_(cfg.quota, DEFAULTS.quota),
    maxPerDay: positive_(cfg.maxPerDay, DEFAULTS.maxPerDay),
    title: String(cfg.title || DEFAULTS.title)
  };
}
function getConfig_() {
  const values = getSheet_(SHEETS.settings).getDataRange().getValues(), result = {};
  values.slice(1).forEach(r => { if (r[0]) result[String(r[0]).trim()] = r[1]; });
  return result;
}
function getStaff_(includeSecrets) {
  const sh = getSheet_(SHEETS.staff), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, STAFF_COLUMNS.length).getValues()
    .filter(r => String(r[0] || "").trim())
    .map(r => {
      const person = {
        name: String(r[0]).trim(), id: String(r[1] || "").trim(),
        role: String(r[2] || "").trim().toUpperCase() === "MANAGER" ?
          "MANAGER" : "EMPLOYEE",
        verified: boolean_(r[5]), createdAt: dateTime_(r[6])
      };
      if (includeSecrets) {
        person.pinSalt = String(r[3] || "");
        person.pinHash = String(r[4] || "");
      }
      return person;
    });
}
function getHolidays_() {
  const sh = getSheet_(SHEETS.holidays), result = {};
  if (sh.getLastRow() < 2) return result;
  sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues().forEach(r => {
    const date = dateKey_(r[0]);
    if (date) result[date] = {
      label: String(r[1] || ""), locked: boolean_(r[2])
    };
  });
  return result;
}
function getLeaves_() {
  const sh = getSheet_(SHEETS.leaves), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, LEAVE_COLUMNS.length).getValues()
    .filter(r => r[0] && r[1] && r[2]).map(parseLeave_);
}
function parseLeave_(r) {
  return {
    id: String(r[0]), date: dateKey_(r[1]), name: String(r[2]),
    note: String(r[3] || ""),
    createdAt: dateTime_(r[4]), token: String(r[5] || ""),
    staffId: String(r[6] || "").trim(),
    status: String(r[7] || "APPROVED").toUpperCase(),
    decisionNote: String(r[8] || ""), decidedAt: dateTime_(r[9]),
    updatedAt: dateTime_(r[10])
  };
}
function leaveRow_(r) {
  return LEAVE_COLUMNS.map(k => r[k] || "");
}
function getSheet_(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error("Không có Google Sheet liên kết.");
  const sh = ss.getSheetByName(name);
  if (!sh) throw new Error('Thiếu sheet "' + name + '". Hãy chạy setup().');
  return sh;
}
function cleanNote_(value) {
  const str = String(value || "").trim().slice(0, 200);
  return /^[=+@-]/.test(str) ? "'" + str : str;
}
function now_() { return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd HH:mm:ss"); }
function dateTime_(v) {
  return v instanceof Date ? Utilities.formatDate(v, TZ, "yyyy-MM-dd HH:mm:ss") :
    String(v || "");
}
function dateKey_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, "yyyy-MM-dd");
  const s = String(v || "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "";
}
function isValidDate_(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const p = s.split("-").map(Number), d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  return d.getUTCFullYear() === p[0] && d.getUTCMonth() === p[1] - 1 &&
    d.getUTCDate() === p[2];
}
function normalize_(s) {
  return String(s || "").normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
}
function boolean_(v) {
  return v === true || ["true", "1", "yes", "co", "có", "khoa", "khóa"]
    .includes(normalize_(v));
}
function positive_(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}
function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
