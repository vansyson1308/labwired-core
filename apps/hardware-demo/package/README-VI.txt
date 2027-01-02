HARDWARE STUDIO AI CHO WINDOWS

Thiết kế tấm gá từ ảnh bản vẽ, tự nhập số hoặc nhờ Claude Desktop, Claude Code,
Codex CLI đọc. Mô hình, mốc và hồ sơ STEP nằm trong một kho trên máy bạn. Có thêm hai bài mẫu:
chữ số lật và đèn tự bật khi trời tối, chạy firmware ATmega328P trong mô phỏng.


TRƯỚC KHI MỞ

Ứng dụng này CHƯA KÝ SỐ. Dòng "kind" trong release-manifest.json nói đây là bản nào:

   PERSONAL_BUILD     dựng từ mã nguồn trên chính máy bạn, bằng bộ cài cá nhân.
                      Dùng cho riêng bạn, đừng gửi cho người khác. Cài, nối, cập nhật,
                      quay lại và gỡ: xem PERSONAL-SETUP.md trong repo labwired-core.
   INTERNAL_PREVIEW   gói để kiểm tra, chưa được duyệt để phát. Đừng dùng làm bản cài.

Nếu Chrome, Edge, Windows hay phần mềm diệt virus chặn hoặc cảnh báo: DỪNG LẠI,
đừng mở, đừng bỏ qua cảnh báo, đừng tắt bảo vệ. Chụp màn hình và báo cho người
phụ trách. Mã SHA-256 trùng chỉ cho biết tệp không bị đổi trên đường đi, không cho
biết tệp an toàn.


CÁCH MỞ

1. Bản cá nhân đã nằm sẵn trong %LOCALAPPDATA%\HardwareStudioAI\versions. Gói ZIP thì
   giải nén tất cả trước, đừng mở thẳng từ trong ZIP.
2. Bấm đúp Start-Hardware-Studio.cmd trong thư mục của ứng dụng.
3. Một cửa sổ dòng lệnh hiện ra và ở lại: đó là ứng dụng đang chạy. Trình duyệt mở
   trang của ứng dụng. Chờ bốn đèn trên cùng đều xanh.
4. Đóng cửa sổ đó, hoặc bấm "Tắt ứng dụng" trên trang, là tắt hẳn.

Cần Windows 10 hoặc 11, 64 bit, và một trình duyệt. Không cần quyền quản trị, mạng,
tài khoản, khóa API hay cài thêm gì. Ứng dụng không tự chạy cùng Windows.


THIẾT KẾ TỪ BẢN VẼ

1. Màn "Bắt đầu": chọn một cách, Claude Code, Claude Desktop, Codex CLI hoặc tự nhập số.
   Cách nào cũng làm trọn từ bản vẽ tới hồ sơ; chỉ cần một client.
   Các client đó là chương trình riêng, bạn tự cài và đăng nhập.
2. Chọn "Thiết kế từ bản vẽ", chọn ảnh PNG. Ảnh thử: Ban-ve-mau\HS-06.png.
3. Nhờ AI: đồng ý gửi ảnh, rồi chép các khối theo thứ tự. Lúc đó chính bạn gửi ảnh
   cho Anthropic hoặc OpenAI; ứng dụng không tự gửi gì.
   Tự nhập: gõ đủ 13 số, bấm Dựng thử mô hình.
4. Đối chiếu từng số với ảnh gốc. AI có thể đọc sai. Bấm "Mở trang duyệt trong
   CAD3D" và duyệt ở đó. Chưa duyệt thì không lưu mốc, xuất hay tải được.
5. Lưu mốc, xuất hồ sơ, tải ZIP. Gói được kiểm lại ngay bằng plate-studio verify.
6. Sửa số thì phải duyệt lại. Mốc cũ giữ nguyên.

Mở lại sau: "Dự án", chọn theo tên hoặc ID.


CƠ CẤU MỘT TRỤC VẼ THEO ĐƯỜNG

Cần một trong ba client AI để dựng. Bạn nói đường muốn vẽ, AI dựng cam và khai chỗ
nào bạn cho, chỗ nào nó tự chọn.

1. Trên trang của mô hình, đọc bảng "Đường mục tiêu và ai cho từng đoạn" rồi mới duyệt.
   "Người dùng" là lời AI khai, chưa ai xác minh.
   Đọc cả phần "Điều chưa ai chấm": lời đạt chỉ nói về một đầu công tác, không nói cả máy.
2. Lưu mốc, bấm "Chạy với trục và firmware mô phỏng".
   Trước mỗi lượt chạy trục đều về gốc, và kéo đầu công tác đi theo. Trên máy thật phải
   nhấc đầu công tác hoặc bỏ phôi ra trước.
3. Đọc bảng điều kiện. Chỉ đạt khi mọi mục đều đạt. "CHƯA KẾT LUẬN" và "BỊ CHẶN" không phải là đạt.

Duyệt bản vẽ, hình đúng, chạy đúng giờ và cảm biến là bốn chuyện khác nhau. Tất cả là
mô phỏng, chưa đo trên vật thật.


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
Còn Claude, Codex hoặc trang CAD3D đang dùng kho thì nó chờ. Tắt ứng dụng
không tắt Claude hay Codex.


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

"Gói không còn nguyên"   Có tệp thiếu hoặc bị đổi. Bản cá nhân: chạy lại Setup.
"Mất tiến trình"         Bấm Mở lại cạnh phần bị mất, rồi chạy lại.
Trang không mở ra        Đọc cửa sổ dòng lệnh: có địa chỉ trang hoặc câu lỗi ở đó.
"Cần cập nhật CAD3D"     Bản CAD3D đi kèm chưa có phần duyệt. Chỉ xem và đo được.


GIỚI HẠN

- Nút duyệt chặn AI đi qua MCP. Nó không chặn được một chương trình có quyền chạy
  lệnh hay điều khiển trình duyệt thay bạn. Đừng cho AI quyền đó khi cần duyệt thật.
- Máy dùng chung: chương trình của tài khoản khác đang chạy trên cùng máy cũng gửi
  được lời duyệt. Rời máy thì tắt cả ứng dụng và Claude hay Codex.
- "Đạt" nghĩa là hình học danh nghĩa đúng ngưỡng đã nhập. Đó không phải duyệt gia
  công. Vật liệu, dung sai, tải và cách làm phải chốt với xưởng.
- Từ bản vẽ mới dựng được một loại tấm: chữ nhật, hai cụm A và B, mỗi cụm bốn lỗ
  tròn xuyên.
- Chưa thử với Claude Desktop, Claude Code và Codex đã đăng nhập trên máy thật. Xem thư mục thu-ai
  cạnh thư mục này.
- Đây là mô phỏng firmware và hình CAD danh nghĩa. Chưa đối chiếu với bo Arduino
  thật.
- Mô hình chữ số không có động cơ, trục, ổ đỡ, dây hay lực; không chứng minh cơ
  cấu chế tạo được. Nhịp phát chỉ để nhìn, không phải thời gian lật.
- Mức sáng là thang quy ước 0 đến 100, không phải lux.
- Mỗi lần chạy tối đa 24 mẫu. Mới có một chữ số.
- Chưa phát hành cho ai ngoài chủ dự án.

Phiên bản, commit và mã SHA-256 của từng thành phần: release-manifest.json.
Giấy phép: thư mục LICENSES.
