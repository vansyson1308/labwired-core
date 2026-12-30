# Tiến độ CONNECT-04

Tệp trạng thái để làm tiếp sau khi đổi phiên. Nhánh `feature/connect-04-directory-rc`, tách từ `29cc9ba70408c34067c1c6f1c98c45b575fa8622`. Đã push cùng nhánh 03 theo quyền của chủ dự án, **chỉ mã nguồn và phép thử**. Không mở PR, không merge.

## Đã xong

- Chốt 03: chạy v3 trên gói A, push, đọc CI Windows theo mã ca, gửi B cách mở từng đường nối và nơi đặt tiêu đề công cụ.
- `hsa.agent-view.v1` cho plugin, `.mcpb` và mục nối thẳng do bản 04 ghi; bảng quy tắc do agent CAD giữ.
- Lệnh cho plugin kiểm biên nhận trước khi mở; bộ cài báo chương trình trùng tên; gỡ trả Path đúng từng chữ.
- So hai cách plugin tìm Studio: [SO-SANH-PLUGIN](SO-SANH-PLUGIN.md).
- Bảng công cụ của từng đường nối trong từng tổ hợp.
- Hồ sơ ba kênh đã điền, giữ **ngoài git** vì có tên người.

Số đo, mã ca và lượt hỏng: [KET-QUA-04](KET-QUA-04.md).

## Làm tiếp, theo thứ tự

1. Chạy buổi thử trên Windows 11 thật: `Dung-tu-nguon.cmd`, `Bat-dau.cmd`, `The-thu-tay.md`.
2. Việc chỉ chủ dự án làm được: `OWNER-REVIEW.vi.md` trong gói hồ sơ.
3. Khi có chứng thư: ký theo [KY-SO](../phat-hanh/KY-SO.md), rồi đo lại mọi thứ trên tệp đã ký.

## Lưu ý cho người làm tiếp

- Hai phép thử mở `cad3d-mcp` không được chạy cùng lúc: bộ cài nhìn tiến trình của cả máy.
- Đổi mã chạy trong gói thì phải commit, ghim lại `release.json`, rồi dựng. Bộ cài, plugin và phép thử lấy từ HEAD, không cần ghim.
- ZIP bộ cài mang giờ dựng bên trong, nên mỗi lần dựng ra một mã khác. `.mcpb` và ba plugin thì dựng ở đâu cũng ra cùng mã, miễn là git không đổi xuống dòng.
- Chạy phép thử trong vùng cô lập tiến trình (`unshare -p`) thì tiến trình số 1 phải là `bash`, để có người dọn tiến trình đã thoát.
- Phép C21 và B04 của agent CAD cần bản cũ có `cad3d-mcp` **khác byte**. 03 và 04 dùng chung một `cad3d-mcp`, nên bản cũ cho tổng kiểm là R11; nâng cấp từ 03 có phép riêng, `e2e-launcher.mjs --cu`.
- Lượt push mới hủy lượt CI đang chạy của cùng nhánh. Đợi lượt đang chạy xong rồi mới push tài liệu.
- LightDock lưu mốc được mà không cần người duyệt; chỉ tấm khoan và thiết kế tham số mới đòi. Đừng viết ngược lại trong hồ sơ.
- Studio không có công cụ xóa dự án.
- Bảng `agent-view` là của agent CAD. Đổi quy tắc thì đổi ở cad3d trước, chép nguyên byte sang, sửa `NGUON.json`.
- Không dùng artifact `cach-ly-chua-duyet` của CI, và không lấy artifact CI làm đường dẫn tải.
- Đã rà lịch sử nhánh trước khi push. Còn một đường dẫn mẫu tự đặt trong phép thử Rust ở commit `2ffb818f` của 03 (`C:\Users\Sơn\…`): đó là chuỗi thử dấu tiếng Việt, không phải đường dẫn của máy nào. Giữ nguyên, vì không được viết lại lịch sử.
