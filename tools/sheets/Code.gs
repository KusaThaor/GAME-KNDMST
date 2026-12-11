/**
 * Vùng Ký Ức — kéo số liệu từ /api/stats vào Google Sheet.
 * Dán nguyên file này vào Apps Script của Sheet (xem README.md cùng thư mục).
 *
 * Script CHỈ ghi vào đúng các vùng này, không đụng ô nào khác (công thức của bạn nằm ở đó):
 *   "Dữ liệu tự động" : B..X của dòng có ngày khớp (cột A, dòng 2–11); B..Q như cũ, R..X là cột nối thêm
 *   "Dữ liệu gói giá" : D..J của dòng có mã gói P1..P5 (dòng 2–6); D..H như cũ, I..J (checkouts, checkout_share) nối thêm
 *   "Dữ liệu khu vực" : A..F từ dòng 2 tới tối đa dòng 200 (cột G trở đi là công thức của bạn)
 *   "Khảo sát" : TÙY CHỌN (không có tab thì bỏ qua). A1:AG2001: dòng 1 là tiêu đề, mỗi phiếu khảo sát một dòng; có mã giả danh để đối soát người đã đồng ý nghiên cứu.
 *   "Số liệu bổ sung" : TÙY CHỌN (caiDat tự tạo). A1:W12: theo ngày + cả kỳ: Có/Có thể/Không, Email/Zalo, NPS, Landing_u theo nguồn.
 *   "Giữ chân" : TÙY CHỌN (không có tab thì bỏ qua). A1:H21: giữ chân D1/D7 của người có mã, chỉ số gộp theo ngày vào đầu.
 *   "Danh sách người chơi" : TÙY CHỌN (không có tab thì bỏ qua). A1:AD1001: dòng 1 là tiêu đề, mỗi tài khoản một dòng. Có tên đăng nhập → chỉ chia sẻ Sheet cho người được phân công.
 *
 * Cài đặt (Project Settings → Script Properties): STATS_URL, STATS_KEY. Chỉ trên bản sao để thử: ALLOW_TEST = 1.
 */

var TAB_AUTO = 'Dữ liệu tự động';
var TAB_PACK = 'Dữ liệu gói giá';
var TAB_AREA = 'Dữ liệu khu vực';
var TAB_PLAYERS = 'Danh sách người chơi';   // TÙY CHỌN: không có tab này thì bỏ qua
var TAB_SURVEY = 'Khảo sát';              // TÙY CHỌN: không có tab này thì bỏ qua
var TAB_RETENTION = 'Giữ chân';          // TÙY CHỌN: không có tab này thì bỏ qua
var TAB_EXTRA = 'Số liệu bổ sung';       // TÙY CHỌN: lấy từ data.extra của phản hồi chính (không gọi thêm máy chủ)
var EXTRA_MAX = 20;                   // số dòng tối đa (10 ngày + dòng Cả kỳ)
var RETENTION_MAX = 20;               // số dòng tối đa (10 ngày + dòng Cả kỳ)
var SURVEY_MAX = 2000;                // số phiếu tối đa ghi được (dòng 2..2001)
var SURVEY_COLS_MAX = 40;             // dành riêng cho tab Khảo sát (các cột nối thêm sau AC)
var PLAYERS_MAX = 1000;               // số tài khoản tối đa ghi được (dòng 2..1001)
var PLAYERS_COLS_MAX = 30;
var TZ_DEFAULT = 'Asia/Ho_Chi_Minh';
var MEASURE_YEAR = 2026;
var DAY_COUNT = 10;                   // 06/12 → 15/12
var DAY_VALUES = 23;                  // cột B..X (B..Q cũ + R..X: signup_n, cta_n, cta_u, consent_u, guest_start_u, landing_d, checkouts)
var PACK_COLS = 7;                    // cột D..J (D..H cũ + I checkouts, J checkout_share)
var AUTO_FIRST_ROW = 2;
var PACK_CODES = ['P1', 'P2', 'P3', 'P4', 'P5'];
var PACK_FIRST_ROW = 2;
var AREA_FIRST_ROW = 2;
var AREA_LAST_ROW = 200;
var AREA_MAX = AREA_LAST_ROW - AREA_FIRST_ROW + 1;   // 199
var AREA_COLS = 6;                    // A..F
var HANDLER_AUTO = 'capNhatTuDong';
var MENU_TITLE = 'Vùng Ký Ức';

// ---------------------------------------------------------------- logic thuần (không gọi Google) ----------

function loi_(msg) { return new Error(msg); }

function laSo_(v) { return typeof v === 'number' && isFinite(v); }
function laO_(v) { return v === null || laSo_(v); }

/** Chặn chữ từ server bị Sheet hiểu thành công thức. */
function vanBan_(v) {
  var s = String(v === null || v === undefined ? '' : v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

/** Kiểm tra toàn bộ phản hồi. Sai chỗ nào → ném lỗi tiếng Việt. Đúng → trả lại chính nó. */
function kiemTraPhanHoi_(data, choPhepTest) {
  if (!data || typeof data !== 'object') throw loi_('Máy chủ trả về dữ liệu lạ (không phải một bảng số liệu).');
  if (data.ok !== true) throw loi_('Máy chủ không báo "ok". Kiểm tra lại địa chỉ STATS_URL.');
  if (data.environment !== 'production' && data.environment !== 'test') throw loi_('Phản hồi không ghi rõ môi trường (production hay test).');
  if (data.environment !== 'production' && !choPhepTest) {
    throw loi_('Số liệu này là của môi trường "' + data.environment + '", không phải số thật. Script từ chối ghi. Nếu đây là bản sao để thử, đặt ALLOW_TEST = 1.');
  }
  if (!Array.isArray(data.days) || data.days.length !== DAY_COUNT) throw loi_('Số ngày trong phản hồi không phải ' + DAY_COUNT + '.');
  var seen = {};
  for (var i = 0; i < data.days.length; i++) {
    var d = data.days[i];
    if (!d || typeof d.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) throw loi_('Ngày thứ ' + (i + 1) + ' trong phản hồi sai dạng.');
    if (seen[d.date]) throw loi_('Ngày ' + d.date + ' bị lặp trong phản hồi.');
    seen[d.date] = true;
    if (!Array.isArray(d.values) || d.values.length !== DAY_VALUES) throw loi_('Ngày ' + d.date + ' không có đủ ' + DAY_VALUES + ' số.');
    for (var j = 0; j < d.values.length; j++) if (!laO_(d.values[j])) throw loi_('Ngày ' + d.date + ' có giá trị không phải số.');
  }
  if (!Array.isArray(data.packs) || data.packs.length !== PACK_CODES.length) throw loi_('Số gói giá trong phản hồi không phải ' + PACK_CODES.length + '.');
  var ids = {};
  for (var k = 0; k < data.packs.length; k++) {
    var p = data.packs[k];
    if (!p || PACK_CODES.indexOf(p.id) < 0 || ids[p.id]) throw loi_('Mã gói giá thứ ' + (k + 1) + ' trong phản hồi lạ hoặc bị lặp.');
    ids[p.id] = true;
    if (!laO_(p.views) || !laO_(p.seconds) || !laO_(p.payers) || !laO_(p.payers_contact) || !laO_(p.clicks) || !laO_(p.checkouts) || !laO_(p.checkout_share)) throw loi_('Gói ' + p.id + ' có giá trị không phải số.');
  }
  if (!Array.isArray(data.areas)) throw loi_('Phản hồi thiếu danh sách khu vực.');
  if (data.areas.length > AREA_MAX) throw loi_('Có ' + data.areas.length + ' khu vực, nhiều hơn chỗ trong Sheet (' + AREA_MAX + ' dòng, từ dòng 2 tới dòng 200). Chưa ghi gì.');
  for (var a = 0; a < data.areas.length; a++) {
    var r = data.areas[a];
    if (!r || typeof r.area !== 'string' || typeof r.code !== 'string' || typeof r.label !== 'string' || !laSo_(r.clicks) || !laSo_(r.people) || !laSo_(r.seconds)) {
      throw loi_('Khu vực thứ ' + (a + 1) + ' trong phản hồi sai dạng.');
    }
  }
  return data;
}

function haiSo_(n) { return (n < 10 ? '0' : '') + n; }

/** Ô ngày (Date hoặc chữ) → 'YYYY-MM-DD', hoặc null nếu không đọc được. formatDate(date, tz, mẫu) là Utilities.formatDate. */
function chuanHoaNgay_(v, tz, formatDate) {
  if (Object.prototype.toString.call(v) === '[object Date]') return isNaN(v.getTime()) ? null : formatDate(v, tz, 'yyyy-MM-dd');
  if (typeof v !== 'string') return null;
  var s = v.trim(), d, m, y, x;
  if ((x = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) { y = +x[1]; m = +x[2]; d = +x[3]; }
  else if ((x = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/.exec(s))) { d = +x[1]; m = +x[2]; y = +x[3]; }
  else if ((x = /^(\d{1,2})[\/\-.](\d{1,2})$/.exec(s))) { d = +x[1]; m = +x[2]; y = MEASURE_YEAR; }
  else return null;
  var t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  return y + '-' + haiSo_(m) + '-' + haiSo_(d);
}

/** colA = giá trị cột A của dòng 2–11. Trả {ngày: số dòng thật}. Ngày bị lặp → lỗi. */
function mapNgay_(colA, tz, formatDate) {
  var map = {};
  for (var i = 0; i < colA.length; i++) {
    var key = chuanHoaNgay_(colA[i][0], tz, formatDate);
    if (!key) continue;
    if (map[key]) throw loi_('Ngày ' + key + ' xuất hiện hai lần ở cột A của tab "' + TAB_AUTO + '". Chưa ghi gì.');
    map[key] = AUTO_FIRST_ROW + i;
  }
  return map;
}

function dongTheoNgay_(map, days) {
  var out = [];
  for (var i = 0; i < days.length; i++) {
    var row = map[days[i].date];
    if (!row) throw loi_('Không thấy ngày ' + days[i].date + ' ở cột A (dòng 2–11) của tab "' + TAB_AUTO + '". Chưa ghi gì.');
    out.push(row);
  }
  return out;
}

function coTu_(text, code) { return new RegExp('(^|[^A-Za-z0-9_])' + code + '([^A-Za-z0-9_]|$)', 'i').test(text); }

/** rows = A2:C6 của tab gói giá. Trả {P1: số dòng thật, ...}. Mỗi gói phải ra đúng một dòng. */
function mapGoi_(rows) {
  var map = {};
  PACK_CODES.forEach(function (code) {
    var dau = [], bat = [];
    for (var i = 0; i < rows.length; i++) {
      var a = String(rows[i][0] === null || rows[i][0] === undefined ? '' : rows[i][0]);
      var all = rows[i].join(' ');
      if (coTu_(a, code) && new RegExp('^\\s*' + code + '(?![A-Za-z0-9_])', 'i').test(a)) dau.push(PACK_FIRST_ROW + i);
      if (coTu_(all, code)) bat.push(PACK_FIRST_ROW + i);
    }
    var found = dau.length ? dau : bat;               // ưu tiên dòng mà ô A bắt đầu bằng mã gói
    if (found.length === 0) throw loi_('Không thấy gói ' + code + ' ở cột A–C (dòng 2–6) của tab "' + TAB_PACK + '". Chưa ghi gì.');
    if (found.length > 1) throw loi_('Gói ' + code + ' xuất hiện ở nhiều dòng của tab "' + TAB_PACK + '". Chưa ghi gì.');
    map[code] = found[0];
  });
  var used = {};
  for (var c in map) { if (used[map[c]]) throw loi_('Hai gói cùng nằm trên một dòng của tab "' + TAB_PACK + '". Chưa ghi gì.'); used[map[c]] = true; }
  return map;
}

function oSo_(v) { return v === null || v === undefined ? '' : v; }

/** Kế hoạch ghi: danh sách {tab, row, col, rows, cols, values}; thêm {clear:true} cho vùng cần xóa. */
function lapKeHoach_(data, dongNgay, dongGoi) {
  var plan = [], i;
  for (i = 0; i < data.days.length; i++) {
    plan.push({ tab: TAB_AUTO, row: dongNgay[i], col: 2, rows: 1, cols: DAY_VALUES, values: [data.days[i].values.map(oSo_)] });
  }
  data.packs.forEach(function (p) {
    plan.push({ tab: TAB_PACK, row: dongGoi[p.id], col: 4, rows: 1, cols: PACK_COLS, values: [[oSo_(p.views), oSo_(p.seconds), oSo_(p.payers), oSo_(p.payers_contact), oSo_(p.clicks), oSo_(p.checkouts), oSo_(p.checkout_share)]] });
  });
  var n = data.areas.length;
  if (n > 0) {
    plan.push({ tab: TAB_AREA, row: AREA_FIRST_ROW, col: 1, rows: n, cols: AREA_COLS, values: data.areas.map(function (r) {
      return [vanBan_(r.area), vanBan_(r.code), vanBan_(r.label), r.clicks, r.people, r.seconds];
    }) });
  }
  var conLai = AREA_MAX - n;
  if (conLai > 0) plan.push({ tab: TAB_AREA, row: AREA_FIRST_ROW + n, col: 1, rows: conLai, cols: AREA_COLS, clear: true });
  return plan;
}

/** Kiểm tra phản hồi ?view=players. Sai chỗ nào → ném lỗi tiếng Việt. */
function kiemTraNguoiChoi_(data, choPhepTest) {
  if (!data || typeof data !== 'object' || data.ok !== true) throw loi_('Máy chủ không trả danh sách người chơi (không "ok").');
  if (data.environment !== 'production' && data.environment !== 'test') throw loi_('Danh sách người chơi không ghi rõ môi trường.');
  if (data.environment !== 'production' && !choPhepTest) throw loi_('Danh sách người chơi là của môi trường "' + data.environment + '", không phải số thật. Chưa ghi gì.');
  if (!Array.isArray(data.columns) || data.columns.length < 1 || data.columns.length > PLAYERS_COLS_MAX) throw loi_('Danh sách người chơi: số cột không hợp lệ.');
  if (!Array.isArray(data.rows)) throw loi_('Danh sách người chơi: thiếu các dòng.');
  if (data.rows.length > PLAYERS_MAX) throw loi_('Có ' + data.rows.length + ' tài khoản, nhiều hơn chỗ trong tab "' + TAB_PLAYERS + '" (' + PLAYERS_MAX + ' dòng). Chưa ghi gì.');
  for (var i = 0; i < data.rows.length; i++) {
    var r = data.rows[i];
    if (!Array.isArray(r) || r.length !== data.columns.length) throw loi_('Danh sách người chơi: dòng ' + (i + 1) + ' sai số cột.');
    for (var j = 0; j < r.length; j++) if (typeof r[j] !== 'string' && !laSo_(r[j])) throw loi_('Danh sách người chơi: dòng ' + (i + 1) + ' có ô sai dạng.');
  }
  return data;
}

/** Kiểm tra phản hồi ?view=survey. Sai chỗ nào → ném lỗi tiếng Việt. */
function kiemTraKhaoSat_(data, choPhepTest) {
  if (!data || typeof data !== 'object' || data.ok !== true) throw loi_('Máy chủ không trả bảng khảo sát (không "ok").');
  if (data.environment !== 'production' && data.environment !== 'test') throw loi_('Bảng khảo sát không ghi rõ môi trường.');
  if (data.environment !== 'production' && !choPhepTest) throw loi_('Bảng khảo sát là của môi trường "' + data.environment + '", không phải số thật. Chưa ghi gì.');
  if (!Array.isArray(data.columns) || data.columns.length < 1 || data.columns.length > SURVEY_COLS_MAX) throw loi_('Bảng khảo sát: số cột không hợp lệ.');
  if (!Array.isArray(data.rows)) throw loi_('Bảng khảo sát: thiếu các dòng.');
  if (data.rows.length > SURVEY_MAX) throw loi_('Có ' + data.rows.length + ' phiếu khảo sát, nhiều hơn chỗ trong tab "' + TAB_SURVEY + '" (' + SURVEY_MAX + ' dòng). Chưa ghi gì.');
  for (var i = 0; i < data.rows.length; i++) {
    var r = data.rows[i];
    if (!Array.isArray(r) || r.length !== data.columns.length) throw loi_('Bảng khảo sát: dòng ' + (i + 1) + ' sai số cột.');
    for (var j = 0; j < r.length; j++) if (typeof r[j] !== 'string' && !laSo_(r[j])) throw loi_('Bảng khảo sát: dòng ' + (i + 1) + ' có ô sai dạng.');
  }
  return data;
}

/** Kiểm tra phản hồi ?view=retention. */
function kiemTraGiuChan_(data, choPhepTest) {
  if (!data || typeof data !== 'object' || data.ok !== true) throw loi_('Máy chủ không trả bảng giữ chân (không "ok").');
  if (data.environment !== 'production' && data.environment !== 'test') throw loi_('Bảng giữ chân không ghi rõ môi trường.');
  if (data.environment !== 'production' && !choPhepTest) throw loi_('Bảng giữ chân là của môi trường "' + data.environment + '", không phải số thật. Chưa ghi gì.');
  if (!Array.isArray(data.columns) || data.columns.length < 1 || data.columns.length > PLAYERS_COLS_MAX) throw loi_('Bảng giữ chân: số cột không hợp lệ.');
  if (!Array.isArray(data.rows) || data.rows.length > RETENTION_MAX) throw loi_('Bảng giữ chân: số dòng không hợp lệ.');
  for (var i = 0; i < data.rows.length; i++) {
    var r = data.rows[i];
    if (!Array.isArray(r) || r.length !== data.columns.length) throw loi_('Bảng giữ chân: dòng ' + (i + 1) + ' sai số cột.');
    for (var j = 0; j < r.length; j++) if (typeof r[j] !== 'string' && !laSo_(r[j])) throw loi_('Bảng giữ chân: dòng ' + (i + 1) + ' có ô sai dạng.');
  }
  return data;
}

/** data.extra = {columns, rows:[{cells}]} → kế hoạch ghi tab bổ sung. */
function lapKeHoachBoSung_(extra) {
  if (!extra || !Array.isArray(extra.columns) || extra.columns.length < 1 || extra.columns.length > PLAYERS_COLS_MAX
    || !Array.isArray(extra.rows) || extra.rows.length > EXTRA_MAX) throw loi_('Bảng bổ sung: số cột hoặc số dòng không hợp lệ.');
  var cols = extra.columns.length;
  var cell = function (v) {
    if (typeof v === 'string') return vanBan_(v);
    if (!laSo_(v)) throw loi_('Bảng bổ sung: có ô sai dạng.');
    return v;
  };
  var values = [extra.columns.map(cell)].concat(extra.rows.map(function (r) {
    if (!r || !Array.isArray(r.cells) || r.cells.length !== cols) throw loi_('Bảng bổ sung: có dòng sai số cột.');
    return r.cells.map(cell);
  }));
  return [{ tab: TAB_EXTRA, row: 1, col: 1, rows: values.length, cols: cols, values: values }];
}

/** Kế hoạch ghi tab giữ chân: tiêu đề + các dòng, rồi xóa phần dư tới dòng RETENTION_MAX + 1. */
function lapKeHoachGiuChan_(data) {
  var cols = data.columns.length, n = data.rows.length;
  var cell = function (v) { return typeof v === 'string' ? vanBan_(v) : v; };
  var values = [data.columns.map(cell)].concat(data.rows.map(function (r) { return r.map(cell); }));
  var plan = [{ tab: TAB_RETENTION, row: 1, col: 1, rows: n + 1, cols: cols, values: values }];
  if (RETENTION_MAX - n > 0) plan.push({ tab: TAB_RETENTION, row: n + 2, col: 1, rows: RETENTION_MAX - n, cols: PLAYERS_COLS_MAX, clear: true });
  return plan;
}

/** Kế hoạch ghi tab khảo sát: tiêu đề + các phiếu, rồi xóa phần còn dư tới dòng SURVEY_MAX + 1. */
function lapKeHoachKhaoSat_(data) {
  var cols = data.columns.length, n = data.rows.length;
  var cell = function (v) { return typeof v === 'string' ? vanBan_(v) : v; };
  var values = [data.columns.map(cell)].concat(data.rows.map(function (r) { return r.map(cell); }));
  var plan = [{ tab: TAB_SURVEY, row: 1, col: 1, rows: n + 1, cols: cols, values: values }];
  if (SURVEY_MAX - n > 0) plan.push({ tab: TAB_SURVEY, row: n + 2, col: 1, rows: SURVEY_MAX - n, cols: Math.max(cols, PLAYERS_COLS_MAX), clear: true });
  return plan;
}

/** Kế hoạch ghi tab người chơi: tiêu đề + các dòng, rồi xóa phần còn dư tới dòng PLAYERS_MAX + 1. */
function lapKeHoachNguoiChoi_(data) {
  var cols = data.columns.length, n = data.rows.length;
  var cell = function (v) { return typeof v === 'string' ? vanBan_(v) : v; };
  var values = [data.columns.map(cell)].concat(data.rows.map(function (r) { return r.map(cell); }));
  var plan = [{ tab: TAB_PLAYERS, row: 1, col: 1, rows: n + 1, cols: cols, values: values }];
  if (PLAYERS_MAX - n > 0) plan.push({ tab: TAB_PLAYERS, row: n + 2, col: 1, rows: PLAYERS_MAX - n, cols: PLAYERS_COLS_MAX, clear: true });
  return plan;
}

// ---------------------------------------------------------------- nói chuyện với Google ----------

function thongSo_() {
  var p = PropertiesService.getScriptProperties();
  var url = (p.getProperty('STATS_URL') || '').trim();
  var key = (p.getProperty('STATS_KEY') || '').trim();
  if (!url) throw loi_('Chưa có STATS_URL. Vào Project Settings → Script Properties, thêm STATS_URL (địa chỉ …/api/stats).');
  if (!key) throw loi_('Chưa có STATS_KEY. Vào Project Settings → Script Properties, thêm STATS_KEY.');
  if (!/^https:\/\//i.test(url)) throw loi_('STATS_URL phải bắt đầu bằng https://');
  if (url.indexOf(key) >= 0) throw loi_('STATS_URL đang chứa khóa. Chỉ để địa chỉ, khóa để ở STATS_KEY.');
  return { url: url, key: key, choPhepTest: p.getProperty('ALLOW_TEST') === '1' };
}

/** Gọi máy chủ. Khóa chỉ đi trong header. Thử lại 2 lần khi lỗi mạng hoặc 5xx. */
function layDuLieu_(url, key) {
  var res = null, lastErr = null;
  for (var lan = 0; lan < 3; lan++) {
    if (lan > 0) Utilities.sleep(1500 * lan);
    try {
      res = UrlFetchApp.fetch(url, { method: 'get', headers: { 'x-stats-key': key }, muteHttpExceptions: true, followRedirects: false });
      lastErr = null;
      if (res.getResponseCode() < 500) break;
    } catch (e) { lastErr = e; res = null; }
  }
  if (!res) throw loi_('Không kết nối được tới máy chủ số liệu. Thử lại sau ít phút.');
  var code = res.getResponseCode();
  if (code === 404) throw loi_('Máy chủ trả 404: khóa STATS_KEY sai, hoặc địa chỉ STATS_URL sai.');
  if (code >= 300 && code < 400) throw loi_('Máy chủ chuyển hướng (mã ' + code + '). Kiểm tra lại STATS_URL (đúng tên miền, có https).');
  if (code >= 500) throw loi_('Máy chủ đang lỗi (mã ' + code + '). Thử lại sau ít phút.');
  if (code !== 200) throw loi_('Máy chủ trả mã ' + code + ', không phải 200.');
  try { return JSON.parse(res.getContentText()); }
  catch (e2) { throw loi_('Máy chủ trả về dữ liệu không phải JSON. Kiểm tra STATS_URL.'); }
}

function layTab_(ss, name) {
  var sh = ss.getSheetByName(name);
  if (!sh) throw loi_('Không thấy tab "' + name + '" trong file này. Tên tab phải đúng từng chữ.');
  return sh;
}

function formatNgay_(d, tz, mau) { return Utilities.formatDate(d, tz, mau); }

function gio_() { return Utilities.formatDate(new Date(), TZ_DEFAULT, 'HH:mm dd/MM/yyyy'); }

/** Một lần cập nhật đầy đủ: kiểm tra hết → rồi mới ghi. Trả chuỗi giờ, hoặc null nếu lần khác đang chạy (khi boQuaNeuBan). */
function thucHien_(boQuaNeuBan) {
  var ts = thongSo_();
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(boQuaNeuBan ? 1000 : 30000)) {
    if (boQuaNeuBan) return null;
    throw loi_('Đang có một lần cập nhật khác chạy. Đợi một lúc rồi thử lại.');
  }
  try {
    var data = kiemTraPhanHoi_(layDuLieu_(ts.url, ts.key), ts.choPhepTest);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var tz = ss.getSpreadsheetTimeZone() || TZ_DEFAULT;
    var shAuto = layTab_(ss, TAB_AUTO), shPack = layTab_(ss, TAB_PACK), shArea = layTab_(ss, TAB_AREA);
    var dongNgay = dongTheoNgay_(mapNgay_(shAuto.getRange(AUTO_FIRST_ROW, 1, DAY_COUNT, 1).getValues(), tz, formatNgay_), data.days);
    var dongGoi = mapGoi_(shPack.getRange(PACK_FIRST_ROW, 1, PACK_CODES.length, 3).getValues());
    var plan = lapKeHoach_(data, dongNgay, dongGoi);      // tới đây mà chưa lỗi thì mới được ghi
    var tabs = {}; tabs[TAB_AUTO] = shAuto; tabs[TAB_PACK] = shPack; tabs[TAB_AREA] = shArea;
    plan.forEach(function (w) {
      var range = tabs[w.tab].getRange(w.row, w.col, w.rows, w.cols);
      if (w.clear) range.clearContent(); else range.setValues(w.values);
    });
    var shEx = ss.getSheetByName(TAB_EXTRA), loiEx = null;
    if (shEx && data.extra) {
      try {
        lapKeHoachBoSung_(data.extra).forEach(function (w) { shEx.getRange(w.row, w.col, w.rows, w.cols).setValues(w.values); });
      } catch (eEx) { loiEx = eEx; }
    }
    var shPl = ss.getSheetByName(TAB_PLAYERS), loiPl = null;      // tab tùy chọn; lỗi ở đây KHÔNG làm mất phần số liệu chính ở trên
    if (shPl) {
      try {
        var dataPl = kiemTraNguoiChoi_(layDuLieu_(ts.url + (ts.url.indexOf('?') < 0 ? '?' : '&') + 'view=players', ts.key), ts.choPhepTest);
        lapKeHoachNguoiChoi_(dataPl).forEach(function (w) {
          var rg = shPl.getRange(w.row, w.col, w.rows, w.cols);
          if (w.clear) rg.clearContent(); else rg.setValues(w.values);
        });
      } catch (ePl) { loiPl = ePl; }
    }
    var shSv = ss.getSheetByName(TAB_SURVEY), loiSv = null;      // tab tùy chọn, như tab người chơi
    if (shSv) {
      try {
        var dataSv = kiemTraKhaoSat_(layDuLieu_(ts.url + (ts.url.indexOf('?') < 0 ? '?' : '&') + 'view=survey', ts.key), ts.choPhepTest);
        lapKeHoachKhaoSat_(dataSv).forEach(function (w) {
          var rg = shSv.getRange(w.row, w.col, w.rows, w.cols);
          if (w.clear) rg.clearContent(); else rg.setValues(w.values);
        });
      } catch (eSv) { loiSv = eSv; }
    }
    var shRt = ss.getSheetByName(TAB_RETENTION), loiRt = null;      // tab tùy chọn, như tab khảo sát
    if (shRt) {
      try {
        var dataRt = kiemTraGiuChan_(layDuLieu_(ts.url + (ts.url.indexOf('?') < 0 ? '?' : '&') + 'view=retention', ts.key), ts.choPhepTest);
        lapKeHoachGiuChan_(dataRt).forEach(function (w) {
          var rg = shRt.getRange(w.row, w.col, w.rows, w.cols);
          if (w.clear) rg.clearContent(); else rg.setValues(w.values);
        });
      } catch (eRt) { loiRt = eRt; }
    }
    SpreadsheetApp.flush();
    var t = gio_();
    PropertiesService.getScriptProperties().setProperty('LAST_OK', t);
    if (loiEx) throw loi_('Số liệu chính đã cập nhật lúc ' + t + ', nhưng tab "' + TAB_EXTRA + '" chưa cập nhật được: ' + loiEx.message);
    if (loiPl) throw loi_('Số liệu chính đã cập nhật lúc ' + t + ', nhưng tab "' + TAB_PLAYERS + '" chưa cập nhật được: ' + loiPl.message);
    if (loiSv) throw loi_('Số liệu chính đã cập nhật lúc ' + t + ', nhưng tab "' + TAB_SURVEY + '" chưa cập nhật được: ' + loiSv.message);
    if (loiRt) throw loi_('Số liệu chính đã cập nhật lúc ' + t + ', nhưng tab "' + TAB_RETENTION + '" chưa cập nhật được: ' + loiRt.message);
    return t;
  } finally {
    lock.releaseLock();
  }
}

function hienLoi_(e) {
  var ui = SpreadsheetApp.getUi();
  ui.alert('Không cập nhật được', e && e.message ? e.message : String(e), ui.ButtonSet.OK);
}

// ---------------------------------------------------------------- hàm bạn bấm / Google gọi ----------

function onOpen() {
  SpreadsheetApp.getUi().createMenu(MENU_TITLE).addItem('Cập nhật số liệu', 'capNhatSoLieu').addToUi();
}

/** Bấm tay từ menu. */
function capNhatSoLieu() {
  try {
    var t = thucHien_(false);
    SpreadsheetApp.getActiveSpreadsheet().toast('Đã cập nhật lúc ' + t, MENU_TITLE, 8);
  } catch (e) { hienLoi_(e); }
}

/** Chạy mỗi giờ. Không hiện hộp thoại; lỗi thì ném ra để Google gửi email báo cho bạn. */
function capNhatTuDong() {
  thucHien_(true);
}

/** Chạy MỘT lần sau khi dán script: kiểm tra, xin quyền, đặt lịch mỗi giờ. */
function caiDat() {
  var ts = thongSo_();                                  // kiểm STATS_URL / STATS_KEY
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  layTab_(ss, TAB_AUTO); layTab_(ss, TAB_PACK); layTab_(ss, TAB_AREA);
  [TAB_EXTRA, TAB_SURVEY].forEach(function (n) { if (!ss.getSheetByName(n)) ss.insertSheet(n); });   // chỉ tạo tab còn thiếu, không đụng tab đã có
  var t = thucHien_(false);                             // lần cập nhật đầu tiên làm Google hỏi quyền
  ScriptApp.getProjectTriggers().forEach(function (tr) {
    if (tr.getHandlerFunction() === HANDLER_AUTO) ScriptApp.deleteTrigger(tr);   // chỉ xóa lịch của chính script này
  });
  ScriptApp.newTrigger(HANDLER_AUTO).timeBased().everyHours(1).create();
  var msg = 'Cài đặt xong. Đã cập nhật lúc ' + t + ' và đặt lịch tự cập nhật mỗi giờ.' + (ts.choPhepTest ? ' (Chế độ thử: ALLOW_TEST = 1)' : '');
  // Chạy từ trình soạn thảo: KHÔNG mở hộp thoại, vì hộp hiện ở tab Sheet và script đứng chờ bấm OK. Lỗi thì ném ra, hiện ở "Nhật ký thực thi".
  ss.toast(msg, MENU_TITLE, 10);
  console.log(msg);
  return msg;
}
