# Đăng ký phép năm 2027 — Khoa U Gan

Website: https://lamminhquang.github.io/dang-ky-phep-nam-2027/

Website dùng GitHub Pages làm giao diện và Google Apps Script + Google Sheets làm backend. Nhân viên không cần tài khoản Google hoặc quyền truy cập Sheet.

## Cách sử dụng

### Nhân viên
1. Mở website, chọn **Tạo tài khoản**.
2. Nhập họ tên và tự đặt PIN gồm đúng 10 chữ số.
3. Hệ thống tự sinh mã tài khoản và lưu PIN dưới dạng hash có salt trong Google Sheet.
4. Đăng ký ngày nghỉ. Đơn đầu tiên có trạng thái **Chờ xác minh**, chưa giữ chỗ trong hạn mức; tài khoản và ngày xin nghỉ hiện trong danh sách chờ trưởng khoa xác minh.
5. Sau khi trưởng khoa xác nhận đúng danh tính, hệ thống kiểm tra lại quota và số người/ngày: đơn hợp lệ chuyển sang **Chờ duyệt**, đơn vượt hạn mức bị từ chối giữ chỗ.
6. Những lần sau đăng nhập bằng họ tên + PIN. Mỗi lần sửa, hủy hoặc đăng ký vẫn cần nhập PIN để xác nhận.

Không cần chuẩn bị danh sách nhân sự, không cần người quản trị nhập PIN hoặc cấp mã nhân viên trước.

### Trưởng khoa
1. Chủ hệ thống tạo mã kích hoạt bằng cách chạy createManagerActivationCode() trong Apps Script editor.
2. Gửi mã đó riêng cho trưởng khoa; không đưa vào Google Sheet, GitHub hoặc nhóm chat chung.
3. Trưởng khoa mở website, chọn **Kích hoạt trưởng khoa**, nhập họ tên, tự đặt PIN 10 chữ số và mã kích hoạt.
4. Mã kích hoạt chỉ dùng được một lần. Tài khoản trưởng khoa được xác minh ngay khi tạo.
5. Trong tab **Danh sách**, trưởng khoa xác nhận từng tài khoản nhân viên sau khi đối chiếu đúng người. Sau đó mới có thể đồng ý/từ chối đơn của người đó.
6. Trưởng khoa có đầy đủ quyền nhân viên: tự đăng ký, sửa và hủy phép của bản thân; phép của trưởng khoa tự xác nhận, không cần duyệt.

## Quy tắc và bảo vệ tài khoản

| Quyền | Nhân viên | Trưởng khoa |
|---|:---:|:---:|
| Tự tạo tài khoản, tự đặt PIN | ✓ | ✓ |
| Xem lịch và danh sách đăng ký | ✓ | ✓ |
| Đăng ký phép cho bản thân | ✓ | ✓ |
| Sửa/hủy phép của bản thân | ✓ | ✓ |
| Sửa/hủy phép người khác | ✗ | ✗ |
| Xác minh nhân viên lần đầu | ✗ | ✓ |
| Đồng ý/từ chối đơn nhân viên đã xác minh | ✗ | ✓ |
| Phép bản thân tự xác nhận | ✗ | ✓ |

- Mỗi tài khoản có staffId riêng do server tạo. Quyền sửa/hủy dựa trên staffId đã xác thực, không dựa vào tên hiển thị hoặc máy tính đang dùng.
- Tên đã có tài khoản xác minh không thể đăng ký thêm tài khoản khác. Nếu quên PIN, liên hệ người quản trị/trưởng khoa để được cấp lại. Tối đa 3 tài khoản chưa xác minh cho cùng họ tên trong một giờ; trưởng khoa chỉ được xác minh một tài khoản cho mỗi họ tên.
- Tài khoản nhân viên mới chưa xác minh vẫn có thể gửi đơn chờ duyệt, nhưng trưởng khoa không thể duyệt cho đến khi xác minh.
- PIN gồm 10 chữ số, được băm SHA-256 lặp với salt riêng; không lưu PIN gốc, không trả PIN trong API. Đăng nhập bị giới hạn sau 5 lần sai trong 15 phút.
- Mã kích hoạt trưởng khoa được lưu dưới dạng hash trong Script Properties, không nằm trong mã nguồn hay Sheet; sau khi dùng, hash và salt bị xóa.
- Mỗi thao tác thay đổi đều được ghi vào LichSu.

**Lưu ý xác minh:** Họ tên + PIN không tự chứng minh một người là nhân viên thật. Trưởng khoa phải đối chiếu danh tính ngoài hệ thống (ví dụ gặp trực tiếp hoặc qua kênh nội bộ đã biết) trước khi bấm **Xác nhận đúng nhân sự**. Không xác minh chỉ dựa vào tên người đăng ký.

## Trạng thái phép

- UNVERIFIED: Chờ xác minh; chưa giữ chỗ.
- PENDING: Chờ duyệt.
- APPROVED: Đã đồng ý.
- REJECTED: Từ chối.
- CANCELLED: Đã hủy.

Mặc định: 18 ngày phép/người/năm, tối đa 2 người/ngày. Đơn chờ duyệt và đã đồng ý đều giữ chỗ; đơn từ chối/hủy không giữ chỗ. File Excel chỉ xuất đơn đã đồng ý.

## Google Sheet và Apps Script

- Google Sheet (chủ sở hữu lmquang3004@gmail.com): https://docs.google.com/spreadsheets/d/1kMZrEsg3TFWEfzb200JzPjVga8G6NmLYlg-UYhTcRjs/edit
- Apps Script project gắn với Sheet: https://script.google.com/home/projects/1pZIijX5yagjAIySQnpgXfyYCukBC8aEsx1vM4prxrshJxvPNzq9Gtct_/edit
- Web App API: https://script.google.com/macros/s/AKfycbzmmRA_oXYFJgg1hGoZdtDIAsxQgZbrIEJiAuWxi5ThYus8gWtk3JbLNR_jcWHLZ685uw/exec
- NhanSu: name, staffId, role, pinSalt, pinHash, verified, createdAt.
- DangKy: id, date, name, note, createdAt, token (cột cũ), staffId, status, decisionNote, decidedAt, updatedAt.
- Các tab khác: CaiDat, NgayLe, LichSu.

## Triển khai phiên bản backend mới

1. Mở Apps Script project ở link trên bằng tài khoản sở hữu Sheet.
2. Thay nội dung Code.gs trong Apps Script bằng Code.gs trong repository; giữ appsscript.json đồng bộ.
3. Chạy setup() một lần và kiểm tra 5 tab. Hàm giữ nguyên đơn cũ; nhân sự đã tồn tại trước cơ chế tự đăng ký được coi là dữ liệu do chủ Sheet nhập và đánh dấu xác minh.
4. Chọn Deploy → Manage deployments → Edit trên deployment Web App hiện tại, chọn **New version**, rồi Deploy. Giữ nguyên deployment hiện có để không đổi URL /exec.
5. Chạy createManagerActivationCode() trong Apps Script editor. Sao chép mã trả về/Execution log và gửi riêng cho trưởng khoa. Chỉ tạo một mã; nếu đã tạo mà thất lạc, không chạy lại liên tục vì hệ thống sẽ báo mã đã tồn tại.
6. Push main lên GitHub để GitHub Pages cập nhật giao diện. URL website không đổi.

Không chạy provisionMissingPins() cho tài khoản tự đăng ký; nhân viên tự đặt PIN trên website.

## Kiểm thử tại máy

Cần Node.js. Chạy:

~~~powershell
node tests/backend.test.js
~~~

Test dùng Google Sheets giả lập, không đọc/ghi Sheet thật. Các luồng được kiểm tra gồm migration, quyền sở hữu, đăng ký tài khoản, đăng nhập, mã trưởng khoa một lần, xác minh nhân sự, duyệt phép, quota và audit log. Sau deploy vẫn cần kiểm tra thủ công trên hai thiết bị.

## Quyền riêng tư và giới hạn

- GitHub Pages và API đang cho phép người có URL truy cập. API GET hiện trả lịch, họ tên, trạng thái xác minh và dữ liệu phép để website hiển thị. Không ghi thông tin sức khỏe, lý do nhạy cảm hoặc bí mật nội bộ vào ghi chú.
- Google Sheet vẫn để riêng tư; nhân viên chỉ dùng website, không cần quyền vào Sheet.
- Mã PIN không được lưu trong trình duyệt. Tuy nhiên người dùng phải nhập PIN lại cho từng thao tác thay đổi.
- Một người quên PIN cần nhờ chủ hệ thống cấp lại an toàn qua Apps Script; không gửi PIN qua nhóm chat chung.

## Trang quản lý tiếng Việt trong Google Sheet

Google Sheet có 5 trang quản lý **đều hiển thị tiếng Việt** và tự động cập nhật khi nhân viên thao tác trên website:

- **Cài đặt:** năm đăng ký, ngày phép tối đa, số người nghỉ/ngày, tiêu đề.
- **Nhân sự:** mã nhân viên, họ tên, vai trò (Trưởng khoa/Nhân viên), xác minh tài khoản, ngày tạo. Không hiển thị mã băm hay salt PIN.
- **Ngày lễ:** ngày tháng dd/MM/yyyy, tên ngày nghỉ, trạng thái có/không nhận đăng ký phép.
- **Đơn nghỉ phép:** mã đơn, ngày nghỉ, tên và mã nhân viên, lý do, trạng thái bằng tiếng Việt, ý kiến trưởng khoa và thời gian.
- **Lịch sử thay đổi:** thời gian, mã người thao tác, loại thao tác bằng tiếng Việt, mã đơn và nội dung thay đổi.

Các trang quản lý là **bảng theo dõi tự đồng bộ (chỉ xem)**, không phải nơi điền/sửa đơn nghỉ phép. Nhân viên và trưởng khoa thực hiện thao tác thông qua website. Một cảnh báo xuất hiện khi người dùng định chỉnh sửa bảng theo dõi để tránh làm hỏng công thức.

Năm trang kỹ thuật CaiDat, NhanSu, NgayLe, DangKy, LichSu vẫn tồn tại nhưng đã **ẩn khỏi giao diện Sheet**. Apps Script tiếp tục dùng nguyên các tên tab và khóa cột kỹ thuật để không ảnh hưởng API. Ẩn tab không phải biện pháp bảo mật: chỉ chủ sở hữu và người được cấp quyền vào Sheet mới được quản lý các tab này. Không đổi tên cột/tab nguồn, không xóa hoặc ghi đè các công thức của trang quản lý.

## File Excel xuất từ website

Nút **Xuất Excel (đã duyệt)** tải workbook 3 trang đều có tên tiếng Việt:

1. **Lịch phép đã duyệt 2027:** lịch dạng tuần, các ngày và tên người nghỉ đã được duyệt.
2. **Đơn phép đã duyệt:** cột tiếng Việt gồm ngày nghỉ, họ tên, lý do, trạng thái, ngày đăng ký, ngày xét duyệt và ý kiến trưởng khoa.
3. **Tổng hợp phép năm:** thống kê số ngày phép đã duyệt và các ngày nghỉ theo từng nhân viên.

Ngày tháng trong Excel hiển thị theo dd/MM/yyyy; thời gian có giờ theo dd/MM/yyyy HH:mm:ss. Số ngày còn lại trong Excel chỉ tính trên **các ngày đã duyệt**, không trừ đơn đang chờ duyệt; website vẫn kiểm tra hạn mức trên cả đơn chờ duyệt và đã duyệt.
