# Hardware AI Studio cho {{HOST}}

Thiết kế một thiết bị nhỏ, chạy firmware của nó trong mô phỏng và xem kết quả thay đổi thế nào trên mô hình 3D.

Plugin này nối {{HOST}} với Hardware AI Studio, ứng dụng đã cài trên chính máy Windows của bạn. Plugin không chứa chương trình nào: chỉ có tệp mô tả, một mục máy chủ, một phần hướng dẫn cho trợ lý, trang này, giấy phép và biểu tượng.

{{STATUS}}

## Cần có

- Windows 11, 64 bit, bộ xử lý x64. Windows 10 chưa thử.
- Hardware AI Studio {{APP}} đã cài cho tài khoản Windows của bạn. {{DOWNLOAD}}
- Đã chọn **Cho plugin của trợ lý** trong bộ cài. Lựa chọn này thêm một thư mục của Studio vào Path của tài khoản, nhờ đó plugin tìm thấy Studio.
- {{NEED}}

Không cần Node.js, Git, trình biên dịch, khóa API hay quyền quản trị.

## Cài

{{INSTALL}}

Đóng hẳn {{HOST}} rồi mở lại. Sau đó hỏi: *Hardware AI Studio đã nối chưa?*

## Thử

1. “Tạo bản nháp LightDock tên Đèn bàn. Chạy dãy sáng 80, 51, 20, 51, 80 với ngưỡng 40 và 60, rồi giải thích vì sao hai lần 51 khác nhau.”
2. “Trên bản nháp đó, nếu vỏ chỉ rộng 70 mm thì mạch còn vừa không? Chỉ đề xuất, đừng áp dụng.”
3. “So ngưỡng 40/60 với 45/55 trên cùng dãy sáng và chỉ ra mẫu nào đèn khác nhau.”

Trợ lý làm trên bản nháp. Phần hướng dẫn dặn nó không lưu hay xuất khi bạn chưa yêu cầu, và ứng dụng trợ lý có thể hỏi bạn trước mỗi lần gọi công cụ; hãy để nguyên cài đặt đó. Với tấm khoan và chi tiết tham số, chính Studio từ chối lưu cho tới khi bạn duyệt bản vẽ trong cửa sổ Studio. LightDock không có khóa đó, nên hãy đọc yêu cầu trước khi cho phép.

## Plugin mở Studio thế nào

Mục máy chủ chạy đúng một lệnh, `hardware-ai-studio-mcp --from {{ROUTE}}`. Đó là một chương trình nhỏ mà bộ cài Studio đặt trong thư mục `bin` của Studio. Nó mở bản Node.js đi kèm Studio với tệp kết nối của Studio, rồi chuyển tin qua đầu vào và đầu ra chuẩn. Nó không tải gì, không gọi shell, không mở cổng ra ngoài. Plugin dùng tên lệnh trần vì không thể biết trước thư mục tài khoản Windows của bạn.

Trước khi chạy, lệnh này so tệp của chính nó với biên nhận bộ cài đã ghi, rồi tệp kết nối so từng tệp của Studio với danh sách bộ cài đã ghi. Thiếu hoặc bị đổi tệp nào thì nó dừng.

## Dữ liệu nào rời máy

CAD, mô phỏng firmware và bản vẽ nằm trên máy bạn. Plugin và Studio không gửi số liệu sử dụng. Điều bạn gõ và kết quả công cụ mà {{HOST}} đọc, gồm tên dự án, kích thước và ảnh mô hình, được gửi tới {{SERVICE}} theo điều khoản tài khoản của chính bạn. Đường dẫn do Studio tự sinh ra được thay bằng nhãn như `<workspace>` trước khi gửi; chữ bạn gõ thì giữ nguyên.

## Giới hạn

- Chỉ là mô phỏng danh định. Chưa có gì được đo trên mạch thật, và mức sáng không phải lux.
- Chỉ những mạch, cấu hình firmware và linh kiện mà Studio liệt kê. Không làm điện lưới, không bảo đảm an toàn hay chế tạo được.
- Kiểm tra khe hở và chuyển động không tự chứng minh đủ liên kết truyền lực.
- Mỗi lúc dùng một đường nối. Nếu Studio đã nối với {{HOST}} từ màn Kết nối, plugin chỉ hiện `studio_connection_status` và nói rõ điều đó.

## Khi có lỗi

| Bạn thấy | Hãy làm |
|---|---|
| Máy chủ không mở, hoặc không tìm thấy lệnh | Cài Studio, hoặc chạy lại bộ cài và chọn **Cho plugin của trợ lý**. Đóng hẳn {{HOST}} rồi mở lại |
| `already-connected` | Studio đã nối thẳng. Giữ đường đó và tắt plugin, hoặc bấm Ngắt trong màn Kết nối |
| `other-route-open` | Một plugin hay tiện ích khác của Studio đang mở. Tắt bớt một cái |
| Tệp không khớp | Chạy lại bộ cài Studio. Bản vẽ được giữ |

## Gỡ

{{REMOVE}}

Studio và bản vẽ vẫn còn. Muốn gỡ Studio thì vào Settings, Apps của Windows.

## Giấy phép

MIT, xem `LICENSE`. Studio có các phần của bên thứ ba với giấy phép riêng, liệt kê trong thư mục cài.
