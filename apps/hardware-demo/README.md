# Hardware Studio AI, bản xem thử

Một ứng dụng trên máy của bạn: đưa ảnh bản vẽ vào, tự nhập số hoặc nhờ Claude Code, Codex CLI đọc, duyệt từng số, lưu mốc và xuất hồ sơ STEP. Kèm hai bài mẫu chạy firmware ATmega328P thật trong LabWired: chữ số lật và đèn tự bật.

Ứng dụng không gọi mạng ngoài, không có tài khoản, không gọi AI. Claude Code và Codex là hai client MCP riêng do người dùng cài; ứng dụng chỉ đưa ra lệnh để họ tự dán.

| Kho | Chỗ | Ai dùng |
|---|---|---|
| Thiết kế | `%LOCALAPPDATA%\HardwareStudioAI\workspaces\v1\cad` | Ứng dụng, trang CAD3D, Claude Code, Codex, qua cùng một `cad3d-mcp --data-dir` |
| Bài mẫu, nhật ký, tự kiểm | `…\phien-<giờ mở>` | Chỉ ứng dụng |

Đường dẫn và hai lệnh chỉ định nghĩa một lần, trong [`layout.mjs`](layout.mjs).

## Chạy từ mã nguồn

Cần `cad3d-mcp` đã dựng, và `plate-studio` nằm cạnh nó.

```bash
cd apps/machlab && npm ci && npm run engine && npm ci --prefix mcp
```

```bash
node apps/hardware-demo/start.mjs --cad /duong/dan/cad3d/apps/target/release/cad3d-mcp
```

## Kiểm thử

```bash
cd apps/hardware-demo && npm test
```

Gồm cả 100 cặp chữ số liền nhau bằng firmware thật. Khi một khung CAD có một phần thanh theo mẫu trước và một phần theo mẫu này, launcher báo xé mẫu và dừng.

## Gói Windows

Workflow [`hardware-studio-demo.yml`](../../.github/workflows/hardware-studio-demo.yml) dựng `cad3d` ở SHA cố định và repo này ở commit đang chạy, đóng ZIP, rồi mở ZIP đó trên một máy Windows khác. Bốn phép thử chạy trên bốn máy. Artifact `Hardware-Studio-AI-win-x64.zip` chỉ có khi cả bốn đạt, và là đúng tệp đã thử.

| Tệp | Việc |
|---|---|
| `package/build.mjs` | Đóng gói; tải Node chính thức và đối chiếu SHA-256; dừng nếu một `.exe` cần cài thêm DLL |
| `package/licenses.mjs` | Gom giấy phép của các crate Rust có trong tệp chạy |
| `package/CAN-XEM-LAI.txt` | Việc phải giải quyết trước khi phát hành công khai |
| `package/thu-ai/` | Hướng dẫn thử với AI thật và script gom bằng chứng đã lọc |
| `e2e/driver.mjs` | Hai bài mẫu: mở gói như người dùng, bấm, tắt ngang, phá tệp |
| `e2e/design.mjs` | Bài HS-06 và biến thể: trang cùng hai tiến trình MCP độc lập, tắt mở lại, xung đột, kho chỉ đọc |
| `e2e/cold.mjs` | 30 lần mở nguội |
| `e2e/clients.mjs` | Dán lệnh cấu hình vào `claude` và `codex` thật, nhà tạm, không đăng nhập |

Kịch bản trình diễn một phút nằm trong [`package/README-VI.txt`](package/README-VI.txt).

Ứng dụng tự tắt sau 5 phút không có trang nào mở, trừ khi còn client hay trang CAD3D đang dùng kho.
