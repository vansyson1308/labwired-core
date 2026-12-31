# Plugin tìm Studio bằng cách nào: hai phương án đã thử

Đo bằng `test/e2e-launcher.mjs` và `test/e2e-to-hop.mjs` trên đúng một gói. Client là phép thử, nên đây là MCP_SMOKE. Từng dòng dưới đây cho cùng kết quả trên Linux và trên Windows CI (Windows Server 2025), trừ `plugin validate` chỉ chạy trên Linux. Máy Windows 11 thật chưa thử.

- **Lệnh đã cài**: plugin ghi `hardware-ai-studio-mcp --from claude`. Tệp này do bộ cài Studio đặt trong `<nhà>/bin`, có mã nguồn ở [`native/`](../native). Đây là bản giao.
- **Tệp trong plugin**: plugin ghi `node ${CLAUDE_PLUGIN_ROOT}/server/start.mjs`. Tệp đó ngắn, đọc được, và chỉ mở launcher ở chỗ cố định. Đây là bản thử, dựng bằng `trials()` trong `plugins/dung.mjs`, không nằm trong bản giao.

| Hoàn cảnh | Lệnh đã cài | Tệp trong plugin |
|---|---|---|
| Đã cài Studio, máy không có Node | 39 tool | Không mở (không có `node`) |
| Đã cài Studio, máy có Node | 39 tool | 39 tool |
| Chưa cài Studio | Không mở, trợ lý chỉ báo không thấy lệnh | Nói rõ chưa cài, nếu máy có Node |
| Trợ lý mở trước khi bật plugin, nên chưa thấy Path mới | Không mở. Phải mở lại trợ lý | 39 tool, nếu máy có Node |
| Chương trình khác trùng tên đứng trước trong Path | **Mở nhầm chương trình đó**. Bộ cài nhận ra khi bật plugin và nói tên tệp, không tự đụng tới | Không bị |
| Tệp của bộ nối bị đổi, thiếu, biên nhận sai | Dừng, mã 3, nói tệp nào | Như bên trái, vì cùng launcher |
| `claude plugin validate --profile directory --strict` | Đạt, không cảnh báo | Đạt, không cảnh báo |
| Trang chuẩn bị nộp của Anthropic | Khuyên chạy một tệp trong plugin. Lệnh ngoài plugin là thứ có thể được **giữ lại để người xét duyệt xem**; trang không nói tự động từ chối | Đúng dạng trang khuyên. Tệp này vẫn gọi tiếp một chương trình ngoài plugin, nên vẫn có thể bị giữ lại |
| Người xét duyệt đọc được gì | README của plugin nói lệnh làm gì và mã nguồn ở đâu | Đọc được tệp vào; launcher vẫn ở ngoài |
| Quyền truy cập | Quyền của tài khoản đang đăng nhập, không cần quản trị | Như bên trái |

## Chọn

Giữ **lệnh đã cài**. Lý do quyết định là người dùng phổ thông không có Node: phương án kia không chạy với họ, và không trang nào của Anthropic hứa rằng host sẽ cấp Node. Điểm yếu còn lại được nói ra, không che: có thể bị giữ lại chờ người xem, phải mở lại trợ lý sau khi bật, và phụ thuộc thứ tự trong Path. Đường nối thẳng do Studio ghi dùng đường dẫn đầy đủ nên không có hai điểm sau.

`plugin validate` là phép kiểm của lệnh `claude`. Nó không phải cổng nộp, và cổng nộp chưa được thử.

## Biên nhận kiểm được gì

Launcher tính lại SHA-256 của Node và mọi tệp mã của bộ nối, rồi mới chạy. Bộ nối lại so từng tệp của ứng dụng với biên nhận của bộ cài. Việc này bắt được cập nhật dở dang, ổ đĩa hỏng và tệp bị chương trình khác sửa. Người đã ghi được vào thư mục của tài khoản thì ghi được cả biên nhận, nên nó không thay cho chữ ký. Khi có chứng thư, nhà phát hành được kiểm ở lúc phát hành bằng `phat-hanh/`, trên từng tệp của dự án và trên bộ cài.
