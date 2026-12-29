# Kiểm trên Windows thật

Có hai phần. Phần 1 máy tự làm, không đăng nhập, không gọi AI. Phần 2 cần một người ngồi trước ứng dụng thật; chỉ phần này cho ra CLIENT_VERIFIED.

## Phần 1. Bộ thử ngoại tuyến

Cần gói cài đã giải nén, thư mục tiện ích `mcpb` và `Kiem-thu-Connect-02.zip` đã giải nén. Không cần Git, Node hay mạng. Nó dùng một hồ sơ tạm trong thư mục ra, nên không chạm tới cấu hình Codex và Claude của bạn. Đóng Hardware AI Studio trước khi chạy.

```bat
Chay-thu.cmd C:\goi\Hardware-AI-Studio-0.1.0-807715ee-80f0cbc4-win32-x64 C:\goi\mcpb C:\goi\ket-qua
```

Thêm tham số thứ tư là thư mục có lệnh `claude` để chạy cả phần nối Claude Code. Kết quả nằm ở `KET-QUA.md` và `ket-qua.json`; đường dẫn riêng đã được thay bằng nhãn. Xem lại trước khi gửi đi.

## Phần 2. Từng ứng dụng, làm bằng tay

Trên một tài khoản Windows chưa từng cài Studio. Bấm giờ từ lúc chọn ứng dụng trên trang tới khi công cụ đầu tiên trả lời. Ghi một dòng cho mỗi ứng dụng; quay màn hình thì che tên tài khoản.

1. Mở trang bằng Edge, rồi lặp lại bằng Chrome. Chọn ứng dụng, đọc lời nhắc, bấm nút mở. Ghi: trình duyệt hỏi gì, ứng dụng có mở không, lời nhắc có đủ dấu và xuống dòng không, nó có **chờ bạn bấm Enter** không.
2. Lặp lại khi ứng dụng đang tắt hẳn, và khi bạn bấm từ chối ở hộp hỏi của trình duyệt. Trang phải còn dùng được bằng nút sao chép.
3. Bấm Enter, duyệt từng yêu cầu. Ghi số lần phải duyệt và mọi câu lỗi nguyên văn.
4. Thoát hẳn ứng dụng, mở lại, phiên mới. Dán câu “Kiểm tra”. Đạt khi trợ lý gọi thật cả `lab_capabilities` và `cad_capabilities`, và khi Studio đang mở, `dataFolder` lẫn `workbench.url` trùng dòng “Kho thiết kế” và “Bàn làm việc CAD3D” ở màn Kết nối. Chỉ trùng thư mục hoặc `workspace.id` thì ghi FAIL: với bản `.msix`, hai kho khác nhau có thể mang cùng đường dẫn. Danh sách dự án không được dài thêm.
5. Dán câu “Chạy thử”. Đạt khi có đúng một bản nháp mới **hiện trong Studio**, năm trạng thái là tắt, tắt, sáng, sáng, tắt, và trợ lý mở được mô hình 3D.
6. Khởi động lại Windows, làm lại bước 4.
7. Dùng mục “Ngắt”. Bản vẽ, ứng dụng và các kết nối khác phải còn.

| Ngày | Windows | Trình duyệt | Ứng dụng, phiên bản | Tới công cụ đầu | Lần bấm | Lần duyệt | Lần dán | Kết quả từng bước 1 đến 7 |
|---|---|---|---|---|---|---|---|---|
| | | | | | | | | |

Riêng Claude Desktop, tab Chat: thử thêm cài, tắt, bật, cập nhật, gỡ tiện ích và khởi động lại; với bản `.msix` và bản `.exe`; và trên máy có chính sách chỉ cho tiện ích trong danh mục. Bị chính sách chặn thì ghi BLOCKED và dừng, không tìm cách khác.

Các ca cần người: Windows 10, tài khoản không được dùng công cụ cục bộ, quản trị viên cấm, SmartScreen hoặc App Control chặn gói chưa ký. Bị chặn thì chép nguyên văn và dừng.
