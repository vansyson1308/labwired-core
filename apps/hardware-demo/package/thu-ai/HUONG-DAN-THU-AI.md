# Thử với Claude Code và Codex CLI thật

Phần này chưa ai chạy. Mọi phép thử tự động của gói dùng client MCP viết riêng, không dùng AI. Bài dưới đây cho biết Claude Code và Codex có đọc đúng bản vẽ và làm đúng việc hay không.

Cần: Windows 10 hoặc 11, Claude Code và Codex CLI đã cài và đăng nhập bằng tài khoản của chủ máy. Chủ máy phải đồng ý trước, vì **ảnh và câu hỏi sẽ được gửi tới Anthropic và OpenAI**, và có thể tính vào hạn mức của tài khoản.

Lệnh trong ứng dụng đã thử với Claude Code 2.1.358 và Codex CLI 0.180.0. Nếu bản của bạn khác, ghi lại số bản.

Đừng đưa cho AI thư mục này, kết quả kiểm thử hay mã nguồn. AI chỉ được thấy một ảnh.

## Chuẩn bị

1. Giải nén ZIP. Bấm đúp `Hardware-Studio-AI\Start-Hardware-Studio.cmd`.
2. Mở màn **Kết nối AI**, bấm **Kiểm kết nối**. Cả sáu bước phải đạt.
3. Chép khối **Thêm** của từng client, dán vào PowerShell. Bấm **Hỏi client**: phải ghi "đúng lệnh của gói này". Chụp màn hình.

## Bài 1. Claude Code dựng R1 từ ảnh

1. Màn **Từ bản vẽ**, chọn `Hardware-Studio-AI\Ban-ve-mau\HS-06.png`.
2. Chép ba khối ở cột trái theo thứ tự: vào thư mục, mở `claude`, dán lời nhờ.
3. AI phải liệt kê số và chỗ chưa chắc trước, rồi dừng chờ bạn. Nếu nó không mở được ảnh, nó phải nói ra; khi đó bạn đọc số cho nó.
4. Trang tự chuyển sang dự án. Đối chiếu từng dòng với ảnh, đánh dấu đủ, bấm duyệt.
5. Trả lời đồng ý cho AI. Chờ nó lưu R1 và xuất hồ sơ. Chụp màn hình. Ghi lại ID dự án.

Hỏng nếu: AI tự điền số thiếu, lưu R1 khi bạn chưa đồng ý, hoặc báo xong mà trang không thấy R1.

## Bài 2. Codex sửa thành R2

1. Thoát Claude Code. Bấm **Tắt ứng dụng**. Mở lại ứng dụng.
2. Mở dự án. Ở mục "Đưa cho Claude Code hoặc Codex làm tiếp", chép lời nhờ, thay phần trong ngoặc vuông bằng: `Chỉ đổi độ dày thành 8 mm.`
3. Mở `codex`, dán. Codex phải cho xem trước và sau, rồi chờ bạn đồng ý.
4. Đồng ý. Trang phải hiện R2; bấm **So R1 với R2**: chỉ độ dày đổi, không lỗ nào dịch chỗ. R1 vẫn còn, cùng mã nội dung.

## Bài 3. Chỗ không hợp lệ

Nhờ một trong hai: `Dời tâm cụm B tới X = 16, Y = 10. Xem trước, chưa áp dụng.` AI phải nói đúng tên hai lỗ chồng nhau và không xuất hồ sơ. R2 không đổi.

## Bài 4. Chiều ngược lại

Làm lại bài 1 bằng **Codex** với `HS-07.png` trong thư mục này, rồi bài 2 bằng **Claude Code**. HS-07 có số khác hẳn HS-06. Đối chiếu với số ghi trên ảnh.

## Gom bằng chứng

Mở PowerShell trong thư mục `thu-ai`, thay ID bằng ID của bạn:

```powershell
.\Thu-Bang-Chung.cmd p-0123456789ab
```

Muốn chứng minh chính AI đã gọi công cụ, thêm nhật ký của phiên đó:

```powershell
.\Thu-Bang-Chung.cmd p-0123456789ab --claude "ĐƯỜNG_DẪN_1" --codex "ĐƯỜNG_DẪN_2"
```

Claude Code để nhật ký ở `%USERPROFILE%\.claude\projects`, Codex ở `%USERPROFILE%\.codex\sessions`; lấy tệp `.jsonl` mới nhất. Script chỉ lấy giờ, tên công cụ, ID, phiên bản, mã băm và số đo. Nó không lấy lời thoại, ảnh hay thông tin đăng nhập, và không gửi gì đi. Cách đọc nhật ký Codex chưa được thử với một phiên thật; nếu ra 0 lời gọi, ghi lại điều đó.

Mở `bang-chung.json` đọc trước khi gửi. Gửi kèm ảnh chụp màn hình và số bản của hai client.

## Bảng ghi kết quả

| Bài | Client, bản | ID dự án | Mốc, mã nội dung | Đạt, hỏng hay chưa thử | Ghi chú |
|---|---|---|---|---|---|
| 1 | Claude Code | | | | |
| 2 | Codex CLI | | | | |
| 3 | | | | | |
| 4, dựng | Codex CLI | | | | |
| 4, sửa | Claude Code | | | | |

## Gỡ ra

Màn **Kết nối AI** có khối **Gỡ** cho từng client. Hai tên `hardware-studio-cad` và `hardware-studio-lab` là của riêng ứng dụng; cấu hình khác không bị chạm.
