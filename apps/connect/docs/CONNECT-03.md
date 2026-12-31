# CONNECT-03: bản nháp chuẩn bị

Chưa nộp, chưa đăng ký và chưa đưa gì lên danh mục nào. Vòng này không dựng đường hầm, không dựng máy chủ MCP trên mạng. Đọc các trang gốc ngày 2026-12-29.

## Ba phát hiện đổi hướng

1. **Danh mục của Claude không còn nhận `.mcpb`.** [Trang của Anthropic](https://claude.com/docs/connectors/building/mcpb) ghi danh mục đã ngừng nhận MCPB; muốn phân phối máy chủ cục bộ qua danh mục thì đóng trong một *plugin*. Tệp `.mcpb` vẫn cài tay được, nên đường tab Chat của CONNECT-02 không mất.
2. **OpenAI chỉ nhận MCP cục bộ của đối tác được duyệt trước.** [Trang desktop-only](https://developers.openai.com/plugins/deploy/desktop-only): “Local MCP submissions are limited to approved partners”. Phải liên hệ OpenAI và được đưa mã tổ chức vào danh sách trước khi nộp.
3. Codex nay nằm trong ứng dụng ChatGPT cho máy tính. Địa chỉ `codex://` được giữ để tương thích, và liên kết chỉ điền sẵn câu nhắc, không tự gửi.

## Đường nào hợp với ứng dụng này

| Đường | Dùng được phần cục bộ | Điều kiện | Nhận định |
|---|---|---|---|
| Bộ cài đã kiểm, nối ngay trong Studio | Có | Chữ ký, nơi để gói | **Giữ làm đường chính** |
| `.mcpb` cài tay | Có, sau khi có Studio | Như trên | Giữ cho tab Chat |
| Plugin trong danh mục Claude | Có, nếu ứng dụng Claude chạy trên chính máy đó | Repo công khai, README, biểu tượng PNG, chính sách riêng tư, kiểm tự động, có thể có người xem | **Đề nghị làm trước** trong CONNECT-03 |
| Plugin trong danh mục ChatGPT/Codex | Có, nhãn “Desktop only” | Được OpenAI duyệt làm đối tác; xác minh danh tính; 5 ca dương, 3 ca âm; video | Hỏi trước, chưa đóng gói |
| Plugin Codex qua marketplace riêng hoặc không gian làm việc | Có | Người dùng tự thêm marketplace, hoặc quản trị viên đăng | Chỉ hợp cho nhóm thử nhỏ |
| Máy chủ MCP từ xa | **Không** | HTTPS, OAuth, máy chủ có người trực, kho nhiều người dùng | Là một sản phẩm khác. Không làm vì muốn có mặt trong danh mục |

Cần máy chủ từ xa khi muốn chạy trên web, điện thoại hoặc Codex Cloud. Khi đó bản vẽ phải rời máy người dùng, nên câu “CAD và mô phỏng chạy trên máy bạn” không còn đúng. Đổi điều này là quyết định của chủ dự án.

## Plugin Claude: khung đã thử

Khung gồm `.claude-plugin/plugin.json`, một `.mcp.json` gọi đúng adapter `apps/connect/mcpb/index.mjs` và mã của adapter. `claude plugin validate` của Claude Code 2.1.358 chấp nhận cú pháp; phần kiểm của danh mục còn đòi hai thứ: README ít nhất 40 từ, và nên có biểu tượng PNG vuông từ 512 px. Khung này **chưa cài vào ứng dụng Claude nào**.

Chưa trả lời được, phải thử trước khi viết tiếp:

- Lệnh `node` trong `.mcp.json` có chạy trên máy Windows không cài Node không? Tiện ích `.mcpb` dùng Node có sẵn của Claude Desktop; plugin thì chưa rõ. Nếu không, bộ cài phải ghi một tệp khởi chạy ở chỗ cố định và plugin gọi tệp đó.
- Cài cả plugin lẫn nối trong Studio thì có hai bộ công cụ trùng nhau không, và màn Kết nối có nhận ra không?

### Nội dung nháp cho trang danh mục

**Tên:** Hardware AI Studio

**Một dòng:** Thiết kế hộp điện tử bằng CAD và chạy firmware thật trong mô phỏng, ngay trên máy Windows của bạn.

**Mô tả:** Nối Claude với Hardware AI Studio đã cài trên máy. Claude đọc và đề nghị sửa bản vẽ tham số, chạy firmware ATmega328P trong engine mô phỏng rồi đưa kết quả lên mô hình 3D. CAD và mô phỏng chạy trên máy bạn. Câu bạn gõ và kết quả công cụ vẫn đi tới Claude theo điều khoản tài khoản của bạn. Kết quả là mô phỏng, chưa đối chiếu với bo thật. Cần Windows 10 hoặc 11 x64 và cần cài Studio trước.

**English:** Connects Claude to Hardware AI Studio on your Windows PC. Claude can read and propose changes to parametric drawings, run ATmega328P firmware in a simulator, and show the result on the 3D model. CAD and simulation run on your computer. Your messages and tool results still go to Claude under your account terms. Results are simulated and have not been compared with a physical board. Requires Windows 10 or 11 x64 and a separate Studio install.

**Ba ví dụ:**

1. “Mở bản nháp LightDock của tôi và cho biết bề rộng hộp.” Chỉ đọc.
2. “Chạy đèn với dãy 80, 51, 20, 51, 80, bật khi dưới 40, tắt từ 60, rồi giải thích vì sao hai lần 51 khác nhau.”
3. “Đề nghị tăng bề rộng hộp thêm 4 mm, cho tôi xem trước khi áp dụng.”

**Dữ liệu:** không thu dữ liệu, không đo từ xa, không cần khóa API. Phải trả lời câu “có dành cho người dưới 18 tuổi không”: bản Education là ứng dụng riêng, nên chủ dự án tự quyết câu này.

### Đối chiếu với chính sách danh mục

| Yêu cầu | Tình trạng |
|---|---|
| Mọi công cụ có `title` và `readOnlyHint` hoặc `destructiveHint` | Đạt: 25 công cụ CAD, 13 công cụ Lab (Lab được thêm `title` ở vòng này), 1 công cụ trạng thái |
| Tên công cụ không quá 64 ký tự | Đạt |
| Tài liệu cách dùng và cách gỡ lỗi | Có, `HUONG-DAN.vi.md`, `GUIDE.en.md` |
| Ba ví dụ chạy được | Nháp ở trên, chưa chạy với Claude thật |
| Địa chỉ chính sách riêng tư | **Thiếu** |
| Kênh hỗ trợ và thông tin liên hệ đã xác minh | **Thiếu** |
| Tài khoản thử | Không áp dụng: không có tài khoản. Người duyệt cần bộ cài tải được |
| Bộ cài công khai đã ký | **Thiếu**, xem `phat-hanh/KY-SO.md` |

## Việc của chủ dự án trước khi bắt đầu CONNECT-03

1. Danh tính phát hành và chứng thư, hoặc chọn Microsoft Store.
2. Tên miền, trang chính sách riêng tư, địa chỉ hỗ trợ.
3. Có liên hệ OpenAI xin làm đối tác MCP cục bộ không.
4. Kết quả của vòng thử kín. Chưa có người lạ nào cài được thì chưa nộp danh mục.
