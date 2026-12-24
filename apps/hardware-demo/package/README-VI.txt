HARDWARE STUDIO AI, BẢN XEM THỬ CHO WINDOWS

Gõ một dãy số, firmware ATmega328P chạy trong mô phỏng, và mô hình CAD lật bảy
thanh theo đúng mức của bảy chân. Có thêm bài đèn tự bật khi trời tối.


CÁCH MỞ

1. Bấm chuột phải vào tệp ZIP, chọn Extract All (Giải nén tất cả).
   Đừng mở thẳng từ trong ZIP.
2. Mở thư mục Hardware-Studio-AI, bấm đúp Start-Hardware-Studio.cmd.
3. Trình duyệt mở trang của ứng dụng. Chờ "Mạch Lab: sẵn sàng" và
   "CAD3D: sẵn sàng".

Cần Windows 10 hoặc 11, 64 bit, và một trình duyệt. Không cần mạng, tài khoản,
khóa API hay cài thêm gì.

Gói này chưa ký số. Windows có thể hiện "Windows protected your PC". Chỉ chọn
More info rồi Run anyway nếu mã SHA-256 của tệp ZIP đúng với tệp SHA256SUMS mà
bạn nhận kèm. Xem mã bằng PowerShell:

   Get-FileHash .\Hardware-Studio-AI-win-x64.zip


TRÌNH DIỄN MỘT PHÚT

 0:00  Mở ứng dụng. Mời người xem đọc một dãy số bất kỳ, ví dụ 8 0 8 6 1 9.
 0:10  Gõ dãy đó, bấm Chạy firmware. Ảnh hiện dần theo từng mẫu.
 0:25  Bấm từng số để xem thanh nào sáng, thanh nào vừa lật.
 0:35  Bấm "Mở mẫu này trong CAD3D" để xoay mô hình và xem lật từng góc.
 0:45  Quay lại, bấm Tải tín hiệu. Mở tệp bằng Notepad, đổi một số trong "masks",
       lưu lại.
 0:52  Mở "Kiểm lại một tệp tín hiệu chữ số", chọn tệp vừa sửa, bấm Kiểm tệp này.
       Firmware chạy lại và chỉ ra mẫu bị sửa.


TẮT ỨNG DỤNG

Bấm "Tắt ứng dụng" trên trang. Nếu chỉ đóng trang, ứng dụng tự tắt sau 5 phút.
Trang CAD3D mở từ ứng dụng cũng ngừng khi ứng dụng tắt.


DỮ LIỆU

Mọi thứ ghi ở %LOCALAPPDATA%\HardwareStudioAI, mỗi lần mở một thư mục: báo cáo,
tín hiệu, ảnh và nhật ký. Ứng dụng không ghi vào thư mục đã giải nén và không gửi
gì ra ngoài. Muốn xóa hết dữ liệu: tắt ứng dụng rồi xóa thư mục đó.


KHI CÓ LỖI

"Gói không còn nguyên"   Có tệp thiếu hoặc bị đổi. Giải nén lại từ ZIP gốc.
"Mất tiến trình"         Bấm Mở lại cạnh phần bị mất, rồi chạy lại.
Trang không mở ra        Bấm đúp Start-Hardware-Studio.cmd lần nữa.


GIỚI HẠN

- Đây là mô phỏng firmware và hình CAD danh nghĩa. Chưa đối chiếu với bo Arduino
  thật.
- Mô hình chữ số không có động cơ, trục, ổ đỡ, dây hay lực; không chứng minh cơ
  cấu chế tạo được. Nhịp phát chỉ để nhìn, không phải thời gian lật.
- Mức sáng là thang quy ước 0 đến 100, không phải lux.
- Mỗi lần chạy tối đa 24 mẫu. Mới có một chữ số.
- Bản nội bộ để xem thử, chưa phát hành.

Phiên bản, commit và mã SHA-256 của từng thành phần: release-manifest.json.
Giấy phép: thư mục LICENSES.
