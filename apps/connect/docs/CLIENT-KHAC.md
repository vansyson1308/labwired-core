# Client khác: thử nghiệm

Hai đường chính vẫn là Codex trong ứng dụng ChatGPT và Claude Desktop. Trang này dành cho người đã quen MCP. Studio **không** có nút nối cho các client dưới, và không client nào ở đây được ghi là đã xác minh.

Cần gì trước: Studio đã cài và đang mở. Vào màn Kết nối, phần thiết lập thủ công: ở đó có sẵn lệnh và tham số của đúng máy này cho hai máy chủ `hardware-studio-cad` và `hardware-studio-lab`. Đừng chép đường dẫn từ tài liệu hay từ máy khác.

| Client | Mức | Đã làm gì | Chưa có gì |
|---|---|---|---|
| Gemini CLI 0.74.1 | Thử nghiệm | Client thật, chưa đăng nhập, Linux: thêm, tự mở được cả hai máy chủ, gỡ, cấu hình khác còn nguyên. Phép thử: `test/e2e-gemini.mjs` | Windows; một phiên có mô hình gọi công cụ |
| VS Code với Copilot | Thử nghiệm, theo tài liệu | Đọc tài liệu ngày 2026-12-29 | Chưa chạy lần nào |
| Google Antigravity | Khảo sát | Đọc tài liệu ngày 2026-12-29 | Chưa chạy lần nào |
| Cursor | Khảo sát, chưa đọc được trang gốc | Trang tài liệu chuyển sang một địa chỉ mà môi trường này không mở được | Tất cả |

## Gemini CLI

Mặc định của `gemini mcp add` là phạm vi *project*, tức ghi vào thư mục đang đứng. Dùng `-s user` để chỉ ghi vào hồ sơ của bạn. Dấu `--` giữ cho `--data-dir` không bị Gemini hiểu là tham số của nó.

```powershell
gemini mcp add -s user hardware-studio-cad "LỆNH CAD Ở MÀN KẾT NỐI" -- --data-dir "THƯ MỤC KHO Ở MÀN KẾT NỐI"
```

```powershell
gemini mcp add -s user hardware-studio-lab "LỆNH LAB Ở MÀN KẾT NỐI" -- "THAM SỐ LAB Ở MÀN KẾT NỐI"
```

Kiểm bằng `gemini mcp list`, đứng trong thư mục sẽ làm việc. Thư mục chưa được tin thì Gemini tắt mọi máy chủ, kể cả máy chủ ở phạm vi user, và ghi “Disabled”. Đó là lớp bảo vệ của Gemini: chỉ tin thư mục khi bạn biết trong đó có gì. Đừng thêm `--trust`: cờ đó bỏ hết bước hỏi trước khi công cụ ghi vào kho.

Ngắt:

```powershell
gemini mcp remove -s user hardware-studio-cad
```

```powershell
gemini mcp remove -s user hardware-studio-lab
```

## VS Code

1. Mở bảng lệnh, chạy **MCP: Add Server**, chọn **Command (stdio)**.
2. Dán lệnh của một máy chủ, đặt đúng tên `hardware-studio-cad` hoặc `hardware-studio-lab`.
3. Chọn **Global**, rồi **Copilot Global**. Làm lại cho máy chủ thứ hai.
4. Đọc và trả lời hộp hỏi tin cậy của VS Code.

[Tài liệu của VS Code](https://code.visualstudio.com/docs/agents/reference/mcp-configuration) ghi rằng `code --add-mcp` và `.vscode/mcp.json` nay thuộc đường cũ. Đừng dùng chúng cho thiết lập mới, và đừng đưa cấu hình này vào repo chung: nó mang đường dẫn riêng của máy bạn.

## Antigravity và Cursor

[Antigravity](https://antigravity.google/docs/mcp) đọc `~/.gemini/config/mcp_config.json`, khối `mcpServers`, và có lệnh `agy mcp add TÊN -- LỆNH THAM_SỐ`; mặc định nó hỏi trước khi chạy công cụ lạ. Đây **không** phải tệp cấu hình của Gemini CLI. Chưa chạy thử nên chưa đưa thành hướng dẫn. Cursor chưa đủ nguồn để viết.

## Mức cần đạt để thành client chính thức

Một phiên thật, đã đăng nhập, trên Windows, tạo mới từ máy sạch, làm trọn bài “Bắt đầu thử” của Studio, ba lượt liền không lỗi, có phiên bản client và ảnh chụp. Đạt mới thêm nút nối.
