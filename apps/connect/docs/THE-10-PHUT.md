# Thẻ 10 phút cho chủ dự án

Dành cho máy Windows 10 hoặc 11 x64 của bạn, tài khoản thường, đã đăng nhập ứng dụng ChatGPT (có Codex) và Claude Desktop. Bạn dùng hạn mức AI của chính mình: mỗi ứng dụng hai câu ngắn. Không cần dòng lệnh.

**Không dùng máy đang giữ bản Personal quan trọng.** Bộ cài giữ bản vẽ và phải hỏi trước khi đổi bản, nhưng đây là gói nội bộ chưa ký.

**Cần có:** ZIP gói cài, `Hardware-AI-Studio.mcpb`, và mã SHA-256 của ZIP nhận qua kênh khác. Gói Windows hiện mới được dựng trên máy CI và không được đưa ra ngoài; dựng trên máy bạn bằng lệnh trong `README-FIRST.md`.

| Phút | Làm | Đúng thì thấy |
|---|---|---|
| 0–2 | Giải nén vào thư mục mới, mở `Cai-dat.cmd`, gõ 1, Enter | Studio tự mở trong trình duyệt |
| 2–5 | Màn Kết nối, bấm **Nối Codex**, đọc hai mục, đồng ý. Thoát hẳn ứng dụng ChatGPT, mở lại. Trong Studio bấm **Bắt đầu thử**, chép câu, dán vào cuộc trò chuyện Codex mới, tự bấm gửi | Dòng “Đã chạy thử”, hai ảnh LightDock cùng số 51: một tắt, một sáng |
| 5–8 | Lặp lại với **Nối Claude Desktop**, tab **Code**, phiên **Local** | Như trên |
| 8–9 | Đóng Studio, mở lại từ menu Start | Bản nháp thử còn nguyên |
| 9–10 | Bấm **Ngắt** ở cả hai ứng dụng | Hai mục biến mất, bản vẽ và kết nối khác còn nguyên |

Tab **Chat** của Claude Desktop là đường riêng: ngắt Claude Desktop trước, rồi Settings, Extensions, Advanced settings, Install Extension, chọn tệp `.mcpb`. Làm vào lúc khác, không tính trong 10 phút.

**Dừng ngay và chụp lại** khi Windows, trình duyệt hay ứng dụng chặn. Đừng tắt bảo vệ, đừng chọn “vẫn chạy” chỉ để qua bài.

Ghi lại, mỗi ứng dụng một dòng:

| Windows (winver) | Ứng dụng, phiên bản | Từ lúc bấm Nối tới “Đã chạy thử” | Số lần bấm | Số lần phải đồng ý | Câu lỗi nguyên văn | Có phải mở dòng lệnh không |
|---|---|---|---|---|---|---|
| | | | | | | |

Một lượt đạt cho ta CLIENT_VERIFIED của đúng ứng dụng, phiên bản và gói đó. Để thành PILOT_CANDIDATE cần ba lượt sạch liền nhau trên mỗi đường, cùng chữ ký số và kiểm chéo với CAD.
