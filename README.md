# Đăng ký phép năm 2027 — Khoa U Gan

Website đăng ký phép cho nhân viên và trưởng khoa. **Vẫn dùng repository và đường link GitHub Pages cũ**: https://lamminhquang.github.io/dang-ky-phep-nam-2027/

> **Backend Google Apps Script đã được triển khai.** Website đã cấu hình API_URL và API GET đã trả dữ liệu cấu hình thành công. Tuy nhiên, tab NhanSu vẫn chưa có nhân sự và PIN; chưa mở cho đăng ký thật cho đến khi nhập nhân sự, phân quyền và cấp PIN.

## Phân quyền

| Quyền | Nhân viên | Trưởng khoa |
|---|:---:|:---:|
| Xem lịch, danh sách đăng ký | ✓ | ✓ |
| Đăng ký phép cho bản thân | ✓ | ✓ |
| Sửa/hủy phép của bản thân | ✓ | ✓ |
| Đăng ký/sửa/hủy hộ người khác | ✗ | ✗ |
| Đồng ý/từ chối và ghi nhận xét cho đơn của nhân viên | ✗ | ✓ |
| Phép bản thân tự xác nhận, không cần duyệt | ✗ | ✓ |

Mỗi lần đăng ký/sửa/hủy/duyệt đều phải nhập **PIN cá nhân**; mã không lưu trên trình duyệt. Chọn tên trên website **không phải** là xác thực — backend luôn kiểm tra PIN, danh tính và quyền sở hữu. Nhân viên được đổi ngày hoặc ghi chú trong đơn của mình; đơn đã duyệt sau khi nhân viên sửa sẽ trở lại **Chờ duyệt**. Trưởng khoa sửa phép của bản thân thì vẫn **Đã đồng ý**.

Trạng thái: PENDING (chờ duyệt), APPROVED (đã đồng ý), REJECTED (từ chối), CANCELLED (đã hủy). Đơn chờ duyệt và đã đồng ý đều **giữ chỗ** trong hạn mức 18 ngày/người/năm, tối đa 2 người/ngày (mặc định, sửa được ở CaiDat). Đơn từ chối/hủy **không** chiếm chỗ. File Excel chỉ xuất các đơn **đã đồng ý**.

## Google Sheet và Apps Script đã thiết lập

- Google Sheet thuộc tài khoản chủ sở hữu lmquang3004@gmail.com: https://docs.google.com/spreadsheets/d/1kMZrEsg3TFWEfzb200JzPjVga8G6NmLYlg-UYhTcRjs/edit
- Apps Script project gắn với Sheet: https://script.google.com/home/projects/1pZIijX5yagjAIySQnpgXfyYCukBC8aEsx1vM4prxrshJxvPNzq9Gtct_/edit
- Web App API (Execute as owner, access Anyone): https://script.google.com/macros/s/AKfycbzmmRA_oXYFJgg1hGoZdtDIAsxQgZbrIEJiAuWxi5ThYus8gWtk3JbLNR_jcWHLZ685uw/exec
- Đã tạo 5 tab: CaiDat, NhanSu, NgayLe, DangKy, LichSu; cấu hình năm 2027, quota 18 ngày/năm, tối đa 2 người/ngày.
- Đã chạy setup() thành công; dữ liệu nhân sự hiện vẫn trống. Chưa cấp PIN.
- Sheet đã được bảo vệ khỏi truy cập công khai: quyền owner thuộc lmquang3004@gmail.com, quyền Editor riêng cho trananhkhoa147258369@gmail.com; không còn quyền Anyone with link.
- Nhân viên chỉ cần website; không cần quyền truy cập trực tiếp Google Sheet.

**Cần làm trước khi phát hành:** nhập tên nhân viên vào NhanSu cột A; đặt MANAGER ở cột C cho trưởng khoa (các dòng còn lại EMPLOYEE); sau đó chạy provisionMissingPins() trong Apps Script và gửi từng PIN riêng cho đúng người.

**Lưu ý riêng tư:** Web App để Anyone nhằm cho website tĩnh gọi API không cần đăng nhập Google. Vì vậy người có API URL có thể xem danh sách nhân viên, ngày nghỉ và ghi chú. Không nhập lý do y tế hoặc thông tin nhạy cảm vào ghi chú. Bản thân Google Sheet vẫn để riêng tư.

## Cấu trúc

- index.html: giao diện, lịch, danh sách, hộp nhập PIN và xuất Excel.
- Code.gs: API Google Apps Script; mọi kiểm tra quyền được thực hiện tại đây.
- appsscript.json: múi giờ Việt Nam.
- tests/backend.test.js: kiểm thử logic bằng Google Sheets mô phỏng.

## Triển khai an toàn với dữ liệu thật

**1. Sao lưu trước.** Nếu đã có Google Sheet cũ, tạo bản sao dự phòng. Không xóa các tab hay hàng hiện có. Nếu chưa có Google Sheet, tạo mới và mở **Extensions → Apps Script** từ chính Sheet đó.

**2. Cập nhật Apps Script.** Thay nội dung Code.gs trong Apps Script bằng file của repository này, đồng thời kiểm tra file manifest appsscript.json. Chạy hàm setup() bằng tài khoản sở hữu Sheet và cấp quyền cần thiết.

setup() tạo/kiểm tra 5 tab:
- CaiDat: key, value; mặc định năm 2027, hạn mức 18, tối đa 2 người/ngày.
- NhanSu: name, staffId, role, pinSalt, pinHash.
- NgayLe: date, label, locked.
- DangKy: id, date, name, note, createdAt, token (cũ), staffId, status, decisionNote, decidedAt, updatedAt.
- LichSu: at, actorId, action, leaveId, detail.

Hàm nâng cấp **không xóa đăng ký cũ**. Đơn cũ mặc định APPROVED và được tự gắn staffId nếu họ tên khớp duy nhất trong NhanSu. **Kiểm tra cột staffId trong tab DangKy sau nâng cấp.** Các đơn chưa ghép được nhân viên cần người sở hữu Sheet đối chiếu rồi điền mã đúng, không tự suy đoán. Dữ liệu thử cũ trong localStorage của từng trình duyệt *không* tự trở thành dữ liệu chung.

**3. Nhập nhân sự và xác định trưởng khoa.** Điền tên thật vào cột name của NhanSu; nếu thêm người sau setup(), chạy setup() lại để cấp staffId mới. Ở cột role, đặt **MANAGER cho trưởng khoa** và EMPLOYEE cho người còn lại. Trưởng khoa **cũng là một dòng nhân viên**, không cần tạo hai tài khoản. Không nhập mã PIN dưới dạng văn bản vào Sheet.

**4. Cấp PIN riêng.** Sau khi đã có danh sách và phân vai, chạy provisionMissingPins() bằng Apps Script editor. Hàm tạo **PIN số 10 chữ số** cho nhân viên chưa có mã, lưu salt và hash vào Sheet, rồi trả ra danh sách mã mới **một lần** trong kết quả/Execution log. Gửi từng PIN **riêng cho đúng người**. Không chụp công khai danh sách, không đưa mã vào GitHub, file Excel chung hay nhóm chat khoa. Nếu làm mất PIN, người sở hữu Script chạy resetStaffPin(staffId) để cấp mã mới; có thể tạo hàm chạy tạm trong Apps Script editor:

~~~javascript
function runResetOnePin() {
  Logger.log(resetStaffPin("NV001")); // thay bằng staffId cần cấp lại
}
~~~

Chạy hàm tạm rồi xóa hàm đó. Không viết PIN thật vào source.

**5. Triển khai Apps Script Web App.** Mở **Deploy → Manage deployments → Edit → New version** nếu đã có deployment, hoặc **Deploy → New deployment → Web app** khi tạo lần đầu. Thiết lập Execute as: Me và quyền truy cập phù hợp cho website tĩnh (thường Anyone). Sao chép đường link kết thúc bằng /exec. Nếu là deployment cũ, cập nhật đúng deployment đó để không phải đổi URL backend. Mã adminPin và cơ chế xóa bằng token trình duyệt của phiên bản cũ **không còn được sử dụng**: phải triển khai backend mới, không để backend cũ vẫn mở.

**6. Kết nối website.** Trong index.html, tìm:

~~~javascript
const API_URL = "";
~~~

Thay bằng URL Web App vừa triển khai:

~~~javascript
const API_URL = "https://script.google.com/macros/s/ID_CUA_BAN/exec";
~~~

Lưu, commit và push lên **main của repository hiện tại**. GitHub Pages tiếp tục dùng đường link cũ.

**7. Kiểm tra trước khi gửi cho nhân viên.** Mở trên hai điện thoại/máy khác nhau: cùng thấy một lịch; nhân viên A không thể sửa/xóa đăng ký của B dù dùng chung máy; nhân viên không thể xét duyệt; trưởng khoa duyệt/từ chối được đơn nhân viên; phép trưởng khoa tự xác nhận; sửa đơn đã duyệt trở về chờ duyệt; PIN sai và quá số lượt bị từ chối; Excel chỉ chứa đơn đã duyệt. Đối chiếu vài dòng trong LichSu.

## Kiểm thử tại máy

Cần Node.js. Chạy từ thư mục repository:

~~~powershell
node tests/backend.test.js
~~~

Bộ test dùng Google Sheets giả lập, **không gửi hay sửa dữ liệu thật**. Kiểm thử bằng browser + deployment Apps Script thật vẫn cần thực hiện trước khi sử dụng chính thức.

## Quyền riêng tư và giới hạn

- GitHub Pages và API được cấu hình Anyone **không giới hạn người xem theo nhân viên**. Người có URL có thể xem họ tên, ngày nghỉ, loại phép và nhận xét trong dữ liệu API. **Không ghi thông tin sức khỏe, lý do nhạy cảm hoặc bí mật nội bộ vào ghi chú**; nếu khoa yêu cầu dữ liệu kín, cần triển khai thêm xác thực cả bước xem danh sách và hạn chế quyền truy cập API.
- Mã PIN được băm kèm salt, có chặn nhiều lần nhập sai; không gửi mã PIN trong URL, không giữ PIN sau thao tác. PIN riêng phải được phát ngoài website và bảo mật.
- staffId phải ổn định; khi đổi tên nhân viên không được thay đổi staffId của người đó.
- Phát sinh từ source giao diện tham khảo: https://github.com/phamtin96-ctrl/-ng-k-ph-p. Cần bảo đảm quyền sử dụng/phân phối lại source tham khảo khi công khai.
