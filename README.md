# Đăng ký phép năm 2027

Bản triển khai độc lập cho website đăng ký phép năm 2027. Giao diện và luồng thao tác được giữ theo source giao diện công khai của website tham khảo; hạn mức được đổi từ **12** thành **18 ngày/người/năm**. Backend Google Apps Script và Google Sheet là bản riêng, không kết nối dữ liệu với website cũ.

## Cấu trúc

- `index.html`: website chạy trên GitHub Pages.
- `Code.gs`: backend Google Apps Script.
- `appsscript.json`: cấu hình Apps Script, múi giờ Việt Nam.
- `tests/smoke-test.js`: kiểm tra tĩnh các cấu hình quan trọng.

## 1. Đưa website lên GitHub

1. Tạo repository `dang-ky-phep-nam-2027`.
2. Upload các file và thư mục trong project này lên **thư mục gốc** của repository (không upload thư mục `.git`).
3. Vào **Settings → Pages**.
4. Trong **Build and deployment**, chọn **Deploy from a branch**.
5. Chọn branch `main`, folder `/ (root)`, rồi Save.

GitHub Pages sẽ cung cấp địa chỉ website sau khi hoàn tất triển khai.

## 2. Tạo Google Sheet riêng

Website cần Google Apps Script để mọi người cùng xem và cập nhật một dữ liệu chung. Nếu chưa cấu hình Apps Script, website vẫn mở ở chế độ thử; dữ liệu khi đó chỉ lưu trong trình duyệt/máy đang sử dụng.

1. Tạo một Google Sheet mới do chủ sở hữu tự quản lý.
2. Trong Google Sheet, chọn **Extensions → Apps Script**.
3. Thay nội dung file `Code.gs` bằng source trong project này.
4. Trong Apps Script, mở **Project Settings**, bật hiển thị file manifest `appsscript.json`; thay nội dung manifest bằng file cùng tên trong project.
5. Chọn hàm `setup` và bấm **Run** một lần; cấp quyền cho Apps Script truy cập Google Sheet.
6. Quay lại Google Sheet. Hàm `setup()` tạo bốn sheet:
   - `CaiDat`: cấu hình năm, hạn mức, số người tối đa/ngày, tiêu đề và mã quản lý.
   - `NhanSu`: danh sách nhân viên.
   - `NgayLe`: ngày lễ/ngày khóa đăng ký.
   - `DangKy`: dữ liệu đăng ký nghỉ.
7. Trong sheet `CaiDat`, đổi giá trị `CHANGE_ME` của `adminPin` thành mã quản lý riêng. Không để mã mặc định.
8. Trong sheet `NhanSu`, nhập mỗi nhân viên trên một dòng ở cột `name`. Nếu danh sách này để trống, giao diện cho phép nhập họ tên tự do.
9. Kiểm tra sheet `NgayLe`. Các ngày mẫu trong source giao diện được thêm sẵn; có thể thêm, sửa hoặc xóa theo lịch thực tế. Cột `locked` đặt `TRUE` nếu ngày đó không nhận đăng ký phép, `FALSE` nếu vẫn nhận.

### Cấu hình mặc định

| Thiết lập | Giá trị |
|---|---:|
| Năm | 2027 |
| Hạn mức mỗi nhân viên | **18 ngày** |
| Số người tối đa nghỉ cùng ngày | 2 |
| Múi giờ | Asia/Ho_Chi_Minh |

Có thể thay đổi `quota` hoặc `maxPerDay` trong sheet `CaiDat` khi cần; không phải sửa logic trong `Code.gs`.

## 3. Triển khai Apps Script Web App

1. Trong Apps Script, chọn **Deploy → New deployment**.
2. Chọn loại **Web app**.
3. **Execute as:** Me.
4. **Who has access:** Anyone (website không yêu cầu nhân viên đăng nhập).
5. Deploy và sao chép URL kết thúc bằng `/exec`.

Đây là backend riêng của chủ sở hữu Google Sheet. Không dùng URL Apps Script của website tham khảo.

## 4. Nối website với backend riêng

Mở `index.html`, tìm dòng:

```js
const API_URL = "";
```

Dán URL Web App vừa triển khai vào giữa hai dấu ngoặc kép:

```js
const API_URL = "https://script.google.com/macros/s/ID_CUA_BAN/exec";
```

Lưu và upload lại `index.html` lên repository. Nếu tạo phiên bản Apps Script mới, cập nhật deployment hiện có hoặc thay URL trong cấu hình tương ứng.

## 5. Kiểm tra

Chạy kiểm tra tĩnh bằng Node.js:

```powershell
node tests/smoke-test.js
```

Sau khi kết nối Apps Script, kiểm tra thực tế trên hai thiết bị:
- Cùng nhìn thấy danh sách nhân viên và đăng ký.
- Một nhân viên không thể đăng ký quá 18 ngày.
- Không vượt quá 2 người/ngày (có thể chỉnh trong `CaiDat`).
- Đăng ký trùng ngày bị từ chối.
- Người đăng ký hủy được đăng ký trên thiết bị của mình.
- Quản lý có thể vào chế độ quản lý bằng mã riêng và xóa đăng ký.

Smoke test chỉ kiểm tra source/configuration; không thay thế kiểm thử Web App đã deploy.

## Lưu ý dữ liệu và quyền truy cập

- Không có dữ liệu nhân viên hoặc đăng ký nào từ Google Sheet của website cũ được sao chép. Hãy nhập danh sách nhân viên và kiểm tra ngày lễ trong Google Sheet mới.
- Website không có màn hình đăng nhập; khi Apps Script được chia sẻ công khai để phục vụ đăng ký, tên nhân viên và ngày nghỉ trong danh sách có thể được người truy cập website xem. Chỉ đưa dữ liệu mà đơn vị đồng ý công khai.
- Không commit mã quản lý, thông tin đăng nhập hoặc dữ liệu nhạy cảm vào GitHub.
- Source giao diện tham khảo: https://github.com/phamtin96-ctrl/-ng-k-ph-p. Repository tham khảo không hiển thị file license trong danh sách source được kiểm tra; hãy bảo đảm có quyền sử dụng/phân phối lại source trước khi công khai repository phái sinh.

