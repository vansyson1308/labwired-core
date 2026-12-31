HARDWARE STUDIO AI, BẢN XEM THỬ CHO WINDOWS

Thiết kế tấm gá từ ảnh bản vẽ, tự nhập số hoặc nhờ Claude Code, Codex CLI đọc.
Mô hình, mốc và hồ sơ STEP nằm trong một kho trên máy bạn. Có thêm hai bài mẫu:
chữ số lật và đèn tự bật khi trời tối, chạy firmware ATmega328P trong mô phỏng.


CÁCH MỞ

1. Bấm chuột phải vào tệp ZIP, chọn Extract All (Giải nén tất cả).
   Đừng mở thẳng từ trong ZIP.
2. Mở thư mục Hardware-Studio-AI, bấm đúp Start-Hardware-Studio.cmd.
3. Trình duyệt mở trang của ứng dụng. Chờ bốn đèn trên cùng đều xanh.

Cần Windows 10 hoặc 11, 64 bit, và một trình duyệt. Không cần mạng, tài khoản,
khóa API hay cài thêm gì. Chỉ khi muốn nhờ AI mới cần Claude Code hoặc Codex CLI,
do bạn tự cài và đăng nhập.

Gói này chưa ký số. Windows có thể hiện "Windows protected your PC". Chỉ chọn
More info rồi Run anyway nếu mã SHA-256 của tệp ZIP đúng với tệp SHA256SUMS mà
bạn nhận kèm. Xem mã bằng PowerShell:

   Get-FileHash .\Hardware-Studio-AI-win-x64.zip


THIẾT KẾ TỪ BẢN VẼ

1. Chọn "Thiết kế từ bản vẽ", chọn ảnh PNG. Ảnh thử: Ban-ve-mau\HS-06.png.
2. Cách không cần AI: nhập đủ số ở cột "Tự nhập số", bấm Dựng thử mô hình.
   Cách nhờ AI: mở màn "Kết nối AI" một lần để thêm vào client, rồi chép ba khối
   ở cột "Nhờ AI đọc bản vẽ". Lúc đó chính bạn gửi ảnh cho Anthropic hoặc OpenAI;
   ứng dụng không tự gửi gì.
3. Đối chiếu từng số với ảnh gốc, đánh dấu, bấm duyệt. AI có thể đọc sai.
4. Lưu mốc, xuất hồ sơ, tải ZIP. Gói được kiểm lại ngay bằng plate-studio verify.

Mở lại sau: "Dự án", chọn theo tên hoặc ID. Claude Code và Codex mở cùng dự án đó
bằng ID.


TRÌNH DIỄN MỘT PHÚT, BÀI CHỮ SỐ LẬT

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
Còn Claude Code, Codex hoặc trang CAD3D đang dùng kho thì nó chờ. Tắt ứng dụng
không tắt Claude Code hay Codex.


DỮ LIỆU

Ở %LOCALAPPDATA%\HardwareStudioAI:

   workspaces\v1\cad       dự án, mốc và hồ sơ của bạn. Nên sao lưu.
   workspaces\v1\ban-ve    ảnh bản vẽ
   phien-...               nhật ký và bài mẫu của từng lần mở, xóa được

Ứng dụng không ghi vào thư mục đã giải nén. Giải nén bản mới hay chuyển thư mục
không làm mất dự án, nhưng phải gỡ và thêm lại cấu hình AI. Xóa thư mục workspaces
là mất dự án.

Dự án của Plate Studio cài riêng hoặc của bản trước: màn "Dự án", mục "Dữ liệu cũ".
Ứng dụng chép một bản sao, không sửa kho cũ.


KHI CÓ LỖI

"Gói không còn nguyên"   Có tệp thiếu hoặc bị đổi. Giải nén lại từ ZIP gốc.
"Mất tiến trình"         Bấm Mở lại cạnh phần bị mất, rồi chạy lại.
Trang không mở ra        Bấm đúp Start-Hardware-Studio.cmd lần nữa.


GIỚI HẠN

- "Đạt" nghĩa là hình học danh nghĩa đúng ngưỡng đã nhập. Đó không phải duyệt gia
  công. Vật liệu, dung sai, tải và cách làm phải chốt với xưởng.
- Từ bản vẽ mới dựng được một loại tấm: chữ nhật, hai cụm A và B, mỗi cụm bốn lỗ
  tròn xuyên.
- Chưa thử với Claude Code và Codex đã đăng nhập trên máy thật. Xem thư mục thu-ai
  cạnh thư mục này.
- Đây là mô phỏng firmware và hình CAD danh nghĩa. Chưa đối chiếu với bo Arduino
  thật.
- Mô hình chữ số không có động cơ, trục, ổ đỡ, dây hay lực; không chứng minh cơ
  cấu chế tạo được. Nhịp phát chỉ để nhìn, không phải thời gian lật.
- Mức sáng là thang quy ước 0 đến 100, không phải lux.
- Mỗi lần chạy tối đa 24 mẫu. Mới có một chữ số.
- Bản nội bộ để xem thử, chưa phát hành.

Phiên bản, commit và mã SHA-256 của từng thành phần: release-manifest.json.
Giấy phép: thư mục LICENSES.
