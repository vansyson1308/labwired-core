# Hardware Studio AI, bản xem thử

Một trang tiếng Việt trên máy của bạn. Người xem gõ một dãy số, firmware ATmega328P thật chạy trong LabWired, và CAD3D lật bảy thanh theo mức của bảy chân. Có thêm bài đèn tự bật khi trời tối.

Launcher nói chuyện với hai tiến trình MCP thật qua STDIO: `apps/machlab/mcp/server.mjs` và `cad3d-mcp`. Nó không gọi mạng ngoài, không có tài khoản, không gọi AI. Trang học sinh của Mạch Lab không đổi.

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

Workflow [`hardware-studio-demo.yml`](../../.github/workflows/hardware-studio-demo.yml) dựng `cad3d` ở SHA cố định và repo này ở commit đang chạy, đóng ZIP, rồi mở ZIP đó trên một máy Windows khác. Artifact `hardware-studio-win-x64` chỉ có khi mọi phép thử trên gói đã đạt.

| Tệp | Việc |
|---|---|
| `package/build.mjs` | Đóng gói; tải Node chính thức và đối chiếu SHA-256; dừng nếu một `.exe` cần cài thêm DLL |
| `package/licenses.mjs` | Gom giấy phép của các crate Rust có trong tệp chạy |
| `package/CAN-XEM-LAI.txt` | Việc phải giải quyết trước khi phát hành công khai |
| `e2e/driver.mjs` | Mở gói như người dùng, bấm, tắt ngang, phá tệp |

Kịch bản trình diễn một phút nằm trong [`package/README-VI.txt`](package/README-VI.txt).

Mỗi lần mở tạo một thư mục `phien-…` dưới `%LOCALAPPDATA%\HardwareStudioAI`. Ứng dụng tự tắt sau 5 phút không có trang nào mở.
