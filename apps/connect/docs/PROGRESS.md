# Tiến độ CONNECT-03

Tệp trạng thái để làm tiếp sau khi đổi phiên. Nhánh `feature/connect-03-directory`, tách từ `9cd777cf728e2f63e26b4f1800b09289ab349e66`. **Chưa push**: phép push của CONNECT-01 và 02 không áp dụng cho nhánh này.

## Đã xong

- Kiểm ZIP v2 của agent CAD và kiểm chéo trên đúng gói CONNECT-02 bản Linux.
- Tổng kiểm: tách chuẩn bị adapter khỏi A01–A10, không nhận kết quả rỗng, sai mã băm chỉ dừng phần phụ thuộc.
- Lệnh mở cửa nối không cần Node của máy; tệp cài `.exe` theo tài khoản; quy trình ký thử bằng chứng thư dùng một lần.
- Ba plugin từ một nguồn; phép thử qua lệnh `claude`, `codex` và `agy` thật, chưa đăng nhập.
- Gói cuối đo trên Linux ở [KET-QUA-03](KET-QUA-03.md): tổng kiểm, kiểm chéo với CAD, cài đè từ CONNECT-02, chạy khi cắt mạng.
- Hồ sơ nộp nháp cho ba kênh, năm ca nên chạy, ba ca phải từ chối, ba ảnh, clip 89 giây.
- Buổi kiểm một lần cho Windows, lệnh dựng từ nguồn.

## Làm tiếp, theo thứ tự

1. Xin phép push, chạy `.github/workflows/connect-03.yml`. Quy trình này **chưa chạy lần nào**.
2. `Dung-tu-nguon.cmd`, `Bat-dau.cmd` và thẻ thử tay trên Windows 11 và 10.
3. [Việc của chủ dự án](../submissions/shared/owner-actions.vi.md).
4. Khi có chứng thư: ký theo [KY-SO](../phat-hanh/KY-SO.md), rồi đo lại mọi thứ trên tệp đã ký.

## Lưu ý cho người làm tiếp

- Hai phép thử mở `cad3d-mcp` không được chạy cùng lúc: bộ cài nhìn tiến trình của cả máy.
- Đổi mã chạy trong gói thì phải commit, ghim lại `release.json`, rồi dựng. Bộ cài, plugin và phép thử lấy từ HEAD, không cần ghim. Cây `apps/` còn sửa dở thì gói tự ghi là bẩn và bị từ chối.
- LightDock lưu mốc được mà không cần người duyệt; chỉ tấm khoan và thiết kế tham số mới đòi. Đừng viết ngược lại trong hồ sơ.
- Studio không có công cụ xóa dự án.
- `cad_capabilities` trả đường dẫn kho, có tên tài khoản Windows, cho trợ lý. Đã ghi trong bảng dữ liệu; đổi hay không là việc của chủ dự án và agent CAD.
- Chỉ mã băm của đúng tệp phát đi mới mang được bằng chứng.
- Không dùng artifact `cach-ly-chua-duyet` của CI, và không lấy artifact CI làm đường dẫn tải.
