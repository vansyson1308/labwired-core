# Đọc trước: CONNECT-01

Trang kết nối, bộ cài người dùng và tiện ích Claude Desktop cho Hardware AI Studio.

**Tình trạng: bản nội bộ để kiểm.** Đã chạy trọn trên Linux. **Chưa chạy lần nào trên Windows**, và chưa ứng dụng Codex hay Claude thật nào được thử. Cổng TRIAL và PUBLIC vẫn đóng. Không có gói Windows dựng sẵn trong bộ này.

## Xem trang

Cần Node 22 trở lên. Trong bộ bàn giao:

```bash
node xem-thu.mjs trang-xem-thu
```

Từ mã nguồn:

```bash
node apps/connect/site/dung.mjs --out trang-moi && node apps/connect/site/xem-thu.mjs trang-moi
```

Mở địa chỉ lệnh in ra; nó chỉ nghe trên máy này. `trang-du-lieu-mau` là cùng trang với một gói bịa có nhãn, để xem màn cài từ gói. Thư mục `connect` bên trong là tệp tĩnh, đăng được lên bất kỳ nơi nào có HTTPS khi đủ điều kiện.

## Trạng thái từng đường

Mức cao nhất đã chứng minh. INSTALLED là gói đúng mã băm, CONFIGURED là client có cấu hình, MCP_SMOKE là một client thử gọi được hai máy chủ, CLIENT_VERIFIED là chính ứng dụng thật làm được. Trên Linux không có ứng dụng desktop nào được mở: chỉ có tệp cấu hình của chúng.

| Đường | Linux | Windows | CLIENT_VERIFIED |
|---|---|---|---|
| Codex, ứng dụng trên Windows, không có lệnh `codex` | MCP_SMOKE, ghi `config.toml` | NOT_RUN | NOT_RUN |
| Claude Desktop, tab Code | MCP_SMOKE, ghi `claude_desktop_config.json` | NOT_RUN | NOT_RUN |
| Claude Desktop, tab Chat với tiện ích | MCP_SMOKE | NOT_RUN | NOT_RUN |
| Codex CLI 0.180.0 | MCP_SMOKE, cùng `config.toml`; lệnh thật đọc lại đúng | NOT_RUN | NOT_RUN |
| Claude Code CLI 2.1.358 | MCP_SMOKE, lệnh thật ghi cấu hình | NOT_RUN | NOT_RUN |
| Dựng từ mã nguồn bằng `personal.ps1` của R11 | | PASS ở vòng 11, Windows Server 2025 | NOT_RUN |

Chi tiết và số đo: [docs/KET-QUA.md](docs/KET-QUA.md).

## Thử

Dựng gói trên máy của người phát hành, cần Git, mạng và Node 22.24.0. Trên Windows ra gói Windows:

```bash
node apps/connect/installer/dung.mjs --out goi-moi
```

Chạy cả bộ nghiệm thu với gói đã giải nén, không cần tài khoản nào: [docs/KIEM-TREN-WINDOWS.md](docs/KIEM-TREN-WINDOWS.md).

## Trong bộ này

| Chỗ | Là gì |
|---|---|
| `trang-xem-thu`, `trang-du-lieu-mau` | Trang đã dựng |
| `loi-nhac` | Lời nhắc đã sinh cho từng client, hai ngôn ngữ, và liên kết mở |
| `Hardware-AI-Studio.mcpb` | Tiện ích cho Claude Desktop, chưa ký |
| `Kiem-thu-Connect-01.zip` | Bộ thử ngoại tuyến cho Windows |
| `ket-qua`, `quay` | Kết quả trên Linux; video chỉ quay thao tác trên trang |
| `connect-01.bundle` | Mọi commit của nhánh, nhận bằng `git fetch connect-01.bundle feature/connect-01` trong một clone có `f8b01ab4` |
| `release.json`, `BAN-GIAO.json`, `SHA256SUMS` | Bản mô tả phát hành, SHA nguồn, mã băm |

## Tài liệu

[Hướng dẫn](docs/HUONG-DAN.vi.md) · [Guide](docs/GUIDE.en.md) · [Điều kiện và checklist đưa ra ngoài](docs/DIEU-KIEN.md) · [Nguồn tham khảo](docs/NGUON.md) · [Tiến độ](docs/PROGRESS.md)

## Còn thiếu để công khai

Cho phép push để chạy CI Windows; dựng và quét gói Windows; người thử với tài khoản thật; chứng thư ký; xem giấy phép; tên miền; xác nhận của agent CAD. Chủ dự án giữ mọi quyết định này.
