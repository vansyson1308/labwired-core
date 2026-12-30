# Việc chỉ chủ dự án làm được

Không việc nào dưới đây đã được làm thay. Cột “Chặn” nói việc gì không đi tiếp được khi còn thiếu.

## Trước khi thử trên máy Windows

| # | Việc | Chặn |
|---|---|---|
| 1 | Chạy `Dung-tu-nguon.cmd` rồi `Bat-dau.cmd` trên một máy Windows 11 | Kết quả trên máy để bàn thật |
| 2 | Đăng nhập một trợ lý, làm bảy bước trong `The-thu-tay.md`, tự bấm gửi và cho phép | CLIENT_VERIFIED của đúng trợ lý đó |

## Trước khi cho thử kín

| # | Việc | Chặn |
|---|---|---|
| 3 | Chọn nơi đặt trang và tệp tải qua HTTPS, đưa địa chỉ gốc | Bản thử kín của trang tải |
| 4 | Quyết định đưa bản chưa ký cho người được mời, hay chờ chữ ký | Phát bộ cài |
| 5 | Người duyệt ghi tên vào `approval` cho đúng mã SHA-256 | Cổng TRIAL |
| 6 | Chọn người thử, tự mời | Thử kín |

## Trước khi nộp

| # | Việc | Kênh |
|---|---|---|
| 7 | Tên nhà phát hành, email liên hệ, kênh hỗ trợ có người đọc | Tất cả |
| 8 | Duyệt chính sách riêng tư và điều khoản, đăng ở địa chỉ HTTPS | Tất cả |
| 9 | Trả lời câu có dành cho người dưới 18 tuổi không, và các câu về xử lý dữ liệu | Claude |
| 10 | Danh tính pháp lý và chứng thư ký mã; tự mua, tự giữ khóa | Bộ cài công khai |
| 11 | Tạo kho công khai cho thư mục plugin, cài Claude GitHub App vào kho đó, dùng gói trả phí | Claude |
| 12 | Tự gửi đơn quan tâm cho Google bằng bản nháp trong `antigravity/` | Antigravity |
| 13 | Tự gửi trang đề nghị cho người phụ trách tại OpenAI; có tổ chức đã xác minh danh tính | OpenAI |
| 14 | Người có thẩm quyền xem danh sách giấy phép | Tất cả |
| 15 | Ảnh và clip: xem, đồng ý cho công khai; thay clip kỹ thuật bằng bản quay phiên thật | Tất cả |

## Trước khi công khai

| # | Việc |
|---|---|
| 16 | CLIENT_VERIFIED cho kênh định công khai. Một kênh đạt là đủ cho riêng kênh đó |
| 17 | Ký, đo lại toàn bộ trên tệp đã ký, `kiem-tai.mjs` đạt trên địa chỉ thật |
| 18 | Mở cổng PUBLIC, ghi tên người duyệt |
| 19 | Tự bấm nộp và tự bấm công khai |

## Điều đang chặn từng kênh

| Kênh | Trạng thái | Chặn đúng ở |
|---|---|---|
| Claude (Claude Code, Cowork) | DRAFT, PORTAL_VALIDATION_NOT_RUN | Chưa có phiên thật trên Windows; chưa có nơi tải bộ cài, chính sách riêng tư, email; chưa có kho công khai |
| Antigravity | DRAFT | Như trên; mục đối tác trên Marketplace đi qua đơn quan tâm, chưa rõ Google hỏi gì vì trang đơn không mở được từ đây |
| ChatGPT và Codex | ELIGIBILITY_BLOCKED | OpenAI chỉ nhận MCP cục bộ từ đối tác được duyệt |
| Trang tải và bộ cài | SIGNING_BLOCKED | Chưa có chứng thư ký mã, chưa có tên miền |
