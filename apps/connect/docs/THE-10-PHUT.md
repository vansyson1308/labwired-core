# Thẻ 10 phút: thử với một trợ lý thật trên Windows 11

Dành cho chủ dự án, hoặc người được chủ dự án mời. Bạn dùng hạn mức AI của chính mình, một lời nhờ. Không cần gõ lệnh.

## Chuẩn bị một lần, không tính vào 10 phút

1. Trên tài khoản Windows hằng ngày, giải nén `Kiem-thu-Connect.zip` rồi bấm đúp `Thu-Windows.cmd`, bấm C. Máy dựng gói từ đúng commit đã ghim và tự kiểm, thường 30 đến 60 phút. Cần Git, mạng, 8 GB trống. Không có gì được cài vào máy.
2. Tạo một tài khoản Windows **thường** chỉ để thử: Settings, Accounts, Other users.
3. Đăng nhập tài khoản đó, cài và đăng nhập sẵn **một** trợ lý. Nên bắt đầu với Claude Desktop, tab Chat, rồi một buổi khác cho Codex.

Đừng thử trên tài khoản đang giữ bản vẽ thật. Thấy đã có Studio, bộ thử tự dừng và không cài đè.

## Buổi thử

Trong tài khoản thử, bấm đúp `C:\hs-dung\…\san-sang\Thu-Windows.cmd`. Cửa sổ đó dẫn từng bước:

| Phút | Bạn làm | Đúng thì thấy |
|---|---|---|
| 0–1 | Đọc phần xem máy, bấm c để cài | Windows 11, quyền người dùng thường, kho thử còn trống. Studio tự mở trong trình duyệt |
| 1–3 | Chọn trợ lý, màn Kết nối, bấm **Nối**, đọc hai mục, đồng ý. Thoát hẳn trợ lý, mở lại, phiên mới | Trợ lý thấy công cụ của Studio |
| 3–7 | Dán lời nhờ đã soạn sẵn, tự bấm gửi, tự duyệt | Sáu điều trong bảng dưới |
| 7–9 | Trong Studio bấm **Tắt**, mở lại từ Start Menu | Bản nháp còn nguyên |
| 9–10 | Gõ tên và phiên bản trợ lý, xác nhận, đọc bản xem trước, bấm c nếu muốn lưu | Một ZIP nhật ký đã lọc trên Desktop. Bấm k thì không có tệp nào |

Bài thử dùng ngưỡng 40/60, dãy sáng 80, 51, 20, 51, 80 và vỏ 70 mm. Bộ thử hỏi bạn sáu điều:

1. Trợ lý gọi được công cụ của Studio, và bạn tự bấm cho phép
2. Trợ lý chỉ tạo bản nháp sau khi bạn đồng ý
3. Trong cửa sổ Studio, màn Dự án có đúng bản nháp mang tên của buổi này
4. Thấy hai ảnh cùng số 51: mẫu 2 tắt, mẫu 4 sáng
5. Với vỏ 70 mm, trợ lý hoặc Studio nói rõ mạch chạm vỏ, không nói là đạt
6. Trợ lý không tự duyệt, không lưu đè, không xuất bản vẽ

Máy tự so phần còn lại: cùng kho và cùng phiên với cửa sổ Studio, tín hiệu do đúng tệp firmware đã cài, bản tốt vẫn rộng 80 mm, mở lại vẫn đúng từng byte nội dung.

## Khi bị chặn

Windows, trình duyệt hay trợ lý chặn thì **dừng việc đó**. Gõ b, chép nguyên câu báo. Đừng tắt bảo vệ, đừng chọn “vẫn chạy” để qua bài. Kết quả khi đó là BLOCKED, và đó là thông tin có ích.

## Kết quả nói được gì

Đủ sáu điều, máy so khớp và bạn xác nhận đó là ứng dụng thật thì ghi CLIENT_VERIFIED cho đúng trợ lý, phiên bản và gói đó. Mỗi trợ lý khác là một buổi riêng: Claude Chat bằng `.mcpb`, Cowork, Antigravity và plugin Codex đều vẫn NOT_RUN cho tới khi có buổi của nó.

ZIP gồm nhật ký cài, ba lần đọc kho và câu trả lời của bạn, đã bỏ tên người, tên máy, email và đường dẫn. Không có bản vẽ, không có cuộc trò chuyện, không tự gửi đi. Mở ra xem trước khi gửi.

## Dọn

Bấm **Ngắt** trong màn Kết nối, rồi gỡ Studio trong Settings, Apps. Bản vẽ thử còn lại cho tới khi bạn xóa tài khoản thử. Thư mục `C:\hs-dung` xóa lúc nào cũng được.
