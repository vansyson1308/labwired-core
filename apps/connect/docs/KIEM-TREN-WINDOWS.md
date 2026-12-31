# Kiểm trên Windows thật

Có hai phần. Phần 1 máy tự làm, không đăng nhập, không gọi AI. Phần 2 cần một người ngồi trước ứng dụng thật; chỉ phần này cho ra CLIENT_VERIFIED.

## Phần 1. Bộ thử ngoại tuyến

Cần ZIP gói cài, tệp `.mcpb` và `Kiem-thu-Connect-02.zip` đã giải nén. Không cần Git, Node hay mạng. Nó dùng một hồ sơ tạm trong thư mục ra, nên không chạm tới cấu hình Codex và Claude của bạn. Đóng Hardware AI Studio trước khi chạy. Mở cửa sổ lệnh bình thường, **không** dùng Run as administrator: chạy bằng quyền quản trị thì báo cáo tự ghi rằng không kết luận được gì cho người dùng thường.

**Tổng kiểm bằng một lệnh.** Nó so mã SHA-256 của ZIP trước khi mở, kiểm gói, chữ ký, quyền phân phối, rồi chạy cả bộ phép thử của phía Lab.

```bat
Tong-kiem.cmd C:\goi\Hardware-AI-Studio-0.1.0-b303d156-de5f00f5-win32-x64.zip MÃ_SHA256_ĐỦ_64_KÝ_TỰ C:\goi\Hardware-AI-Studio.mcpb C:\goi\ket-qua
```

Có ZIP của agent CAD thì thêm ZIP đó và mã đủ 64 ký tự của nó ở cuối:

```bat
Tong-kiem.cmd C:\goi\Hardware-AI-Studio-0.1.0-b303d156-de5f00f5-win32-x64.zip MÃ_GÓI C:\goi\Hardware-AI-Studio.mcpb C:\goi\ket-qua-2 C:\goi\connect-handoff.zip MÃ_CỦA_CAD
```

Nhận cả hợp đồng v1 và v2. Với v2, bộ kiểm tự cài gói vào một hồ sơ riêng và cho phép kiểm của CAD đi qua đúng tệp `.mcpb` trên. Muốn thử cả cảnh nâng cấp thì thêm `--cu` và thư mục gói bản trước đã giải nén. Chưa có ZIP thì `--b-nguon` nhận thư mục `connect` lấy từ nguồn công khai của CAD; kết quả khi đó chỉ là SELF_TESTED.

| Mã thoát | Nghĩa |
|---|---|
| 0 | Mọi ca đạt và đã kiểm chéo |
| 1 | Có ca hỏng |
| 3 | Không ca nào hỏng nhưng còn thiếu: thường là chữ ký số hoặc ZIP của agent CAD |

Đọc `TONG-KIEM.md`; máy đọc `tong-kiem.json`. Thư mục ra có cả gói đã giải nén, xóa được sau khi lấy hai tệp đó.

Muốn chạy riêng bộ thử với gói đã giải nén:

```bat
Chay-thu.cmd C:\goi\Hardware-AI-Studio-0.1.0-b303d156-de5f00f5-win32-x64 C:\goi\mcpb C:\goi\ket-qua-3
```

Thêm tham số thứ tư là thư mục có lệnh `claude` để chạy cả phần nối Claude Code. Kết quả nằm ở `KET-QUA.md` và `ket-qua.json`; đường dẫn riêng đã được thay bằng nhãn. Xem lại trước khi gửi đi.

## Phần 2. Từng ứng dụng, làm bằng tay

Chỉ có mười phút thì dùng [thẻ 10 phút](THE-10-PHUT.md). Dưới đây là bản đầy đủ.

Trên một tài khoản Windows chưa từng cài Studio. Bấm giờ từ lúc chọn ứng dụng trên trang tới khi công cụ đầu tiên trả lời. Ghi một dòng cho mỗi ứng dụng; quay màn hình thì che tên tài khoản.

1. Mở trang bằng Edge, rồi lặp lại bằng Chrome. Chọn ứng dụng, đọc lời nhắc, bấm nút mở. Ghi: trình duyệt hỏi gì, ứng dụng có mở không, lời nhắc có đủ dấu và xuống dòng không, nó có **chờ bạn bấm Enter** không.
2. Lặp lại khi ứng dụng đang tắt hẳn, và khi bạn bấm từ chối ở hộp hỏi của trình duyệt. Trang phải còn dùng được bằng nút sao chép.
3. Bấm Enter, duyệt từng yêu cầu. Ghi số lần phải duyệt và mọi câu lỗi nguyên văn.
4. Thoát hẳn ứng dụng, mở lại, phiên mới. Dán câu “Kiểm tra”. Đạt khi trợ lý gọi thật cả `lab_capabilities` và `cad_capabilities`, và danh sách dự án không dài thêm. Cùng thư mục hay cùng `workspace.id` **không** chứng minh cùng kho: với bản `.msix`, hai kho khác nhau có thể mang cùng đường dẫn.
5. Trong Studio bấm “Bắt đầu thử”, dán câu nhờ, tự gửi. Đạt khi màn Kết nối tự chuyển sang “Đúng kho đã được xác minh” rồi “Đã chạy thử”, có đúng một bản nháp mới, và hai ảnh cùng số 51 cho một đèn tắt, một đèn sáng. Trợ lý nói xong mà Studio không đổi mức thì ghi FAIL.
6. Khởi động lại Windows, làm lại bước 4 và xem bản nháp thử còn không.
7. Dùng mục “Ngắt”. Bản vẽ, ứng dụng và các kết nối khác phải còn.

| Ngày | Windows | Trình duyệt | Ứng dụng, phiên bản | Tới công cụ đầu | Lần bấm | Lần duyệt | Lần dán | Kết quả từng bước 1 đến 7 |
|---|---|---|---|---|---|---|---|---|
| | | | | | | | | |

Riêng Claude Desktop, tab Chat: thử thêm cài, tắt, bật, cập nhật, gỡ tiện ích và khởi động lại; với bản `.msix` và bản `.exe`; và trên máy có chính sách chỉ cho tiện ích trong danh mục. Bị chính sách chặn thì ghi BLOCKED và dừng, không tìm cách khác.

Các ca cần người: Windows 10, tài khoản không được dùng công cụ cục bộ, quản trị viên cấm, SmartScreen hoặc App Control chặn gói chưa ký. Bị chặn thì chép nguyên văn và dừng.

## Phần 3. Tải thật, khi đã có nơi để gói

Chưa làm được: chưa có địa chỉ nào. Trang hiện chỉ là bản xem thử và nút tải bản chính thức từ chối giá trị tạm. Khi có địa chỉ, trên máy Windows 10 và 11 không đăng nhập GitHub, bằng Edge rồi Chrome: tải trọn; ngắt mạng giữa chừng rồi tải lại; sửa một byte rồi so mã; xóa một tệp sau khi giải nén rồi mở `Cai-dat.cmd`; chữ ký từ chứng thư không được tin; cài lại; quay lại bản trước. Giữ nguyên dấu “tải từ Internet” của tệp và chép nguyên văn mọi cảnh báo. Không dùng artifact CI làm đường dẫn tải.
