# Nguồn tham khảo

Đọc ngày 2026-12-29. **Đã đọc** là mở được trang gốc từ môi trường này. **Gián tiếp** là mạng ở đây chặn trang gốc, chỉ thấy trích dẫn qua công cụ tìm kiếm; phải đọc lại trực tiếp trước khi công khai.

| Điều được dùng | Nguồn | Cách biết |
|---|---|---|
| `claude://code/new?q=…&folder=…` mở tab Code với nội dung điền sẵn, không tự gửi; `claude://claude.ai/new?q=…` cho Chat; `q` bị cắt ở khoảng 14.000 ký tự | [Open Claude Desktop with a link](https://support.claude.com/en/articles/14729294-open-claude-desktop-with-a-link) | Đã đọc |
| Tab Code, phiên local, nạp MCP từ `claude_desktop_config.json`, `~/.claude.json`, `.mcp.json`; CLI không đọc tệp đầu | [Claude Code desktop](https://code.claude.com/docs/en/desktop) | Đã đọc |
| `claude mcp add`, phạm vi local, project, user | [Claude Code MCP](https://code.claude.com/docs/en/mcp) | Đã đọc, và thử với 2.1.358 |
| Cài tiện ích từ tệp: Settings, Desktop app, Manage, Advanced settings, Install Extension | [Local MCP servers on Claude Desktop](https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop) | Đã đọc |
| Khóa chính sách tiện ích và MCP cục bộ | [Enterprise configuration](https://support.claude.com/en/articles/12622667) | Đã đọc |
| Định dạng `.mcpb`, `manifest_version` 0.3 | [MCPB MANIFEST.md](https://github.com/modelcontextprotocol/mcpb/blob/main/MANIFEST.md) | Đã đọc, kiểm bằng `mcpb` 2.1.2 |
| `codex mcp add`, `get`, `list`, `remove` | `--help` của codex-cli 0.180.0 | Thử trực tiếp |
| `%ProgramData%\OpenAI\Codex\requirements.toml` có thể giới hạn `mcp_servers` | [Mã nguồn Codex](https://github.com/openai/codex/blob/main/codex-rs/config/src/loader/mod.rs) | Đã đọc |
| `codex://new?prompt=…` | [Codex app commands](https://developers.openai.com/codex/app/commands) | Gián tiếp |
| Ứng dụng Codex, CLI và phần mở rộng IDE dùng chung `~/.codex/config.toml`; Settings, MCP servers, STDIO | [Codex MCP](https://developers.openai.com/codex/mcp) | Gián tiếp |

Lỗi đã được báo, là lý do nút sao chép luôn đứng cạnh nút mở:

- [openai/codex#30720](https://github.com/openai/codex/issues/30720): lời nhắc bị bỏ khi ứng dụng chưa chạy. Báo trên macOS, đã đóng.
- [openai/codex#14686](https://github.com/openai/codex/issues/14686): Windows không nhận liên kết `codex://`. Đã đóng, không thấy bản sửa nào được dẫn.
- [anthropics/claude-code#92260](https://github.com/anthropics/claude-code/issues/92260): trên Windows, liên kết thêm thư mục vào cửa sổ đang mở. Còn mở.

Không tìm thấy tài liệu nói rõ: liên kết `claude://code/new` luôn mở phiên Local hay không, phiên bản tối thiểu của nó, và tiện ích `.mcpb` có được nạp trong tab Code hay không. Trang không khẳng định những điều này; người dùng được nhắc tự chọn Local. Trang Undermind không mở được từ đây và không được sao chép gì.
