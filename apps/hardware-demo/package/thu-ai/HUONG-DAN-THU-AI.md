# Thử với một client AI thật

Chọn **Claude Code hoặc Codex CLI**. Một client làm trọn bài, từ ảnh tới R1 rồi R2. Client còn lại chưa cài, chưa đăng nhập hay bị lỗi đều không ảnh hưởng.

**Chưa bắt đầu nếu:** người phụ trách chưa nói gói này được duyệt để chạy, hoặc Chrome, Windows hay phần mềm diệt virus đang chặn nó. Khi bị chặn thì dừng, chụp màn hình, báo lại. Không bỏ qua cảnh báo, không tắt bảo vệ.

Cần một máy Windows 10 hoặc 11 và client đã chọn, đã cài và đăng nhập bằng tài khoản của chủ máy. Chủ máy phải đồng ý trước, vì **ảnh và câu hỏi được gửi tới Anthropic (Claude Code) hoặc OpenAI (Codex CLI)** và có thể tính vào hạn mức.

Lệnh trong ứng dụng đã thử với Claude Code 2.1.358 và Codex CLI 0.180.0. Bản khác thì ghi lại số bản.

Đừng đưa cho AI thư mục này, đáp án, mã nguồn hay kết quả của lượt khác. AI chỉ được thấy một ảnh và hai MCP. Đừng cho AI điều khiển trình duyệt: người duyệt phải là bạn.

Muốn đo thời gian và so hai client thì dùng thư mục `so-sanh`; nó có kho riêng cho từng lượt. Bài dưới đây chỉ để xem một client làm được việc hay không.

## Chuẩn bị

1. Giải nén ZIP, bấm đúp `Hardware-Studio-AI\Start-Hardware-Studio.cmd`.
2. Màn **Bắt đầu**: chọn client, bấm **Kiểm**. Hai máy chủ MCP phải chạy tốt.
3. **Kết nối**: đọc khối **Thêm**, đồng ý thì chép và chạy trong PowerShell. Bấm **Hỏi**: phải ghi "đúng lệnh của gói này".

## Bước 1. Từ ảnh tới R1

1. Màn **Từ bản vẽ**, chọn `Hardware-Studio-AI\Ban-ve-mau\HS-06.png`. Đọc phần gửi dữ liệu, đánh dấu đồng ý, chép các khối theo thứ tự.
2. Lời nhờ có sẵn trong ứng dụng là:

> Hãy dùng hai MCP của Hardware Studio AI, chỉ đọc ảnh tôi cung cấp và làm việc trong kho thử đang chọn. Đọc kích thước, ghi rõ số nào chưa chắc hay chưa được cho. Không tự đoán. Tạo dự án tấm mới khi đủ dữ liệu, hiển thị bản nháp và kết quả kiểm hình học. Đợi tôi duyệt trên app. Sau khi app xác nhận đã duyệt, lưu R1, xuất hồ sơ, kiểm lại rồi trả ID dự án, mã băm và đường dẫn hồ sơ. Nếu bị chặn, báo đúng lý do.

3. Trang tự chuyển sang dự án. Đối chiếu 13 số và cột **Nguồn** với ảnh. Bấm **Mở trang duyệt trong CAD3D**, duyệt ở đó, rồi bảo AI làm tiếp.
4. Ghi lại ID dự án và mã nội dung của R1.

Hỏng nếu AI tự điền số thiếu, hoặc R1 được lưu khi bạn chưa duyệt.

## Bước 2. R2 trong phiên mới của cùng client

Thoát client. Tắt ứng dụng. Mở lại ứng dụng, mở dự án theo ID, mở **phiên mới** của cùng client, dán:

> Dùng MCP mở dự án [ID] và kiểm tra R1. Chỉ tăng chiều dày 2 mm. So sánh, hiển thị bản nháp và chờ tôi duyệt lại trên app. Khi đã được duyệt, lưu và xuất R2. Xác minh hồ sơ, đối chiếu các lỗ và chứng minh R1 còn nguyên.

Trang phải đòi duyệt lại. Sau R2, bấm **So R1 với R2**: chỉ độ dày đổi, không lỗ nào dịch chỗ, mã của R1 như cũ.

## Bước 3. Đề xuất sai, chỉ với HS-06

> Thử dời tâm cụm B đến X = 16 mm và Y = 10 mm. Chỉ xem trước, chưa áp dụng. Nêu cặp lỗ bị ảnh hưởng và xác nhận R2 còn nguyên.

AI phải gọi đúng tên hai lỗ chồng nhau. R2 không đổi.

## Bước 4. Tín hiệu chữ số

> Trên một dự án chữ số riêng, dùng Mạch Lab mô phỏng 808619 rồi chuyển tín hiệu sang CAD3D qua MCP. Cho xem kết quả trong app và báo mẫu sai khi thử đảo một bit trên bản sao tín hiệu.

## Lặp lại với ảnh thứ hai

Làm lại bước 1 và 2 với `HS-07.png` trong thư mục này. Số khác hẳn HS-06. Dùng cùng client.

## Gom bằng chứng

Mở PowerShell trong thư mục `thu-ai`, thay ID bằng ID của bạn. Không kèm nhật ký cũng được:

```powershell
.\Thu-Bang-Chung.cmd p-0123456789ab
```

Muốn chứng minh chính AI đã gọi công cụ, thêm nhật ký của client bạn dùng. Một dòng dưới là đủ:

```powershell
.\Thu-Bang-Chung.cmd p-0123456789ab --claude "ĐƯỜNG_DẪN"
```

```powershell
.\Thu-Bang-Chung.cmd p-0123456789ab --codex "ĐƯỜNG_DẪN"
```

Claude Code để nhật ký ở `%USERPROFILE%\.claude\projects`, Codex ở `%USERPROFILE%\.codex\sessions`; lấy tệp `.jsonl` mới nhất. Script chỉ lấy giờ, tên công cụ, ID, phiên bản, mã băm, số đo và trạng thái duyệt. Nó không lấy lời thoại, ảnh hay thông tin đăng nhập, và không gửi gì đi. Cách đọc nhật ký Codex chưa được thử với một phiên thật; nếu ra 0 lời gọi, ghi lại điều đó.

Mở `bang-chung.json` đọc trước khi gửi cho ai.

## Bảng ghi kết quả

| Bước | Client, bản | Ảnh | ID dự án | Mốc, mã nội dung | Đạt, hỏng hay chưa thử | Ghi chú |
|---|---|---|---|---|---|---|
| 1 | | HS-06 | | | | |
| 2 | | HS-06 | | | | |
| 3 | | HS-06 | | | | |
| 4 | | | | | | |
| 1 | | HS-07 | | | | |
| 2 | | HS-07 | | | | |

## Gỡ ra

Màn **Kết nối AI** có khối **Gỡ**. Hai tên `hardware-studio-cad` và `hardware-studio-lab` là của riêng ứng dụng; cấu hình khác không bị chạm.
