# Nguồn tham khảo

Đọc ngày 2026-12-29. **Đã đọc** là mở được trang gốc từ môi trường này. Tài liệu có thể đổi: đọc lại trước khi công khai.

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
| Codex nằm trong ứng dụng ChatGPT cho máy tính; Windows chạy tác nhân gốc theo mặc định, WSL2 là tùy chọn | [Windows app](https://learn.chatgpt.com/docs/windows/windows-app) | Đã đọc |
| `codex://new?prompt=…`: mã hóa giá trị, điền vào ô soạn, không tự gửi. Không có liên kết nào tới màn MCP | [Commands](https://learn.chatgpt.com/docs/reference/commands) | Đã đọc; chưa thử trên Windows |
| Settings, MCP servers, Add server, STDIO, Save, Restart; `~/.codex/config.toml` dùng chung cho ứng dụng, CLI và IDE; `startup_timeout_sec` mặc định 10, chờ danh mục công cụ lần đầu 1000 ms | [MCP](https://learn.chatgpt.com/docs/extend/mcp) | Đã đọc |
| Danh mục ChatGPT chỉ nhận MCP cục bộ của đối tác được duyệt | [Desktop-only](https://developers.openai.com/plugins/deploy/desktop-only) | Đã đọc |
| Danh mục Claude ngừng nhận `.mcpb`, chuyển sang plugin | [MCPB](https://claude.com/docs/connectors/building/mcpb), [nộp plugin](https://claude.com/docs/plugins/submit) | Đã đọc |
| Yêu cầu về chú thích công cụ, ví dụ, riêng tư, hỗ trợ | [Software Directory Policy](https://support.claude.com/en/articles/13145358-anthropic-software-directory-policy) | Đã đọc |
| VS Code: `~/.copilot/mcp-config.json`, MCP: Add Server | [MCP configuration](https://code.visualstudio.com/docs/agents/reference/mcp-configuration) | Đã đọc |
| Gemini CLI: `gemini mcp add -s user`, thư mục chưa tin thì tắt máy chủ | `--help` của 0.74.1 | Thử trực tiếp trên Linux |
| Antigravity: `~/.gemini/config/mcp_config.json`, `agy mcp add` | [MCP](https://antigravity.google/docs/mcp) | Đã đọc |
| Cursor | cursor.com chuyển hướng sang một địa chỉ không mở được từ đây | Chưa đọc |
| Tệp ký mới vẫn có thể bị SmartScreen cảnh báo; EV không còn được bỏ qua | [SmartScreen reputation](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation) | Đã đọc |
| `/pa`, mã thoát 0, 1, 2 | [SignTool](https://learn.microsoft.com/en-us/windows/win32/seccrypto/signtool) | Đã đọc |

Lỗi đã được báo, là lý do nút sao chép luôn đứng cạnh nút mở:

- [openai/codex#30720](https://github.com/openai/codex/issues/30720): lời nhắc bị bỏ khi ứng dụng chưa chạy. Báo trên macOS, đã đóng.
- [openai/codex#14686](https://github.com/openai/codex/issues/14686): Windows không nhận liên kết `codex://`. Đã đóng, không thấy bản sửa nào được dẫn.
- [anthropics/claude-code#92260](https://github.com/anthropics/claude-code/issues/92260): trên Windows, liên kết thêm thư mục vào cửa sổ đang mở. Còn mở.

Không tìm thấy tài liệu nói rõ: liên kết `claude://code/new` luôn mở phiên Local hay không, phiên bản tối thiểu của nó, và tiện ích `.mcpb` có được nạp trong tab Code hay không. Trang không khẳng định những điều này; người dùng được nhắc tự chọn Local. Trang Undermind không mở được từ đây và không được sao chép gì.
