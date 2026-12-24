# Hardware Studio AI, bản xem thử

Một ứng dụng trên máy của bạn: đưa ảnh bản vẽ vào, tự nhập số hoặc nhờ Claude Code hay Codex CLI đọc, duyệt trên trang CAD3D, lưu mốc và xuất hồ sơ STEP. Chỉ cần một trong ba cách. Kèm hai bài mẫu chạy firmware ATmega328P thật trong LabWired: chữ số lật và đèn tự bật.

Ứng dụng không gọi mạng ngoài, không có tài khoản, không gọi AI. Claude Code và Codex là hai client MCP riêng do người dùng cài; ứng dụng chỉ đưa ra lệnh để họ tự dán.

| Kho | Chỗ | Ai dùng |
|---|---|---|
| Thiết kế | `%LOCALAPPDATA%\HardwareStudioAI\workspaces\v1\cad` | Ứng dụng, trang CAD3D, Claude Code, Codex, qua cùng một `cad3d-mcp --data-dir` |
| Bài mẫu, nhật ký, tự kiểm | `…\phien-<giờ mở>` | Chỉ ứng dụng |

Đường dẫn và hai lệnh chỉ định nghĩa một lần, trong [`layout.mjs`](layout.mjs).

## Duyệt nằm ở CAD3D

Ứng dụng không tự duyệt và không đoán số nào do máy tự điền. Nguồn của từng số và trạng thái duyệt đều đọc từ CAD3D, qua một chỗ duy nhất là [`contract.mjs`](contract.mjs). Bản CAD3D chưa khai đủ khả năng thì ứng dụng chỉ cho xem và đo, ghi "cần cập nhật", và khóa lưu mốc, xuất và tải.

Hợp đồng là `hsa.plate-approval/v1`, tệp `docs/round7-contract.json` trong repo `cad3d`. Ứng dụng đưa ảnh gốc cho CAD3D giữ cùng dự án; lời duyệt ở đó gắn với đúng ảnh và đúng số.

Giới hạn, theo hợp đồng của CAD3D: AI đi qua MCP không duyệt được, nhưng một chương trình có quyền chạy lệnh hoặc điều khiển trình duyệt thay người dùng thì bấm được nút đó. Trên máy dùng chung, chương trình của tài khoản hệ điều hành khác đang chạy cùng lúc cũng gửi được lời duyệt.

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

Workflow [`hardware-studio-demo.yml`](../../.github/workflows/hardware-studio-demo.yml) dựng `cad3d` ở SHA cố định và repo này ở commit đang chạy, đóng ZIP, đối chiếu nguồn từng tệp, xem chữ ký và quét bằng Microsoft Defender. Đạt hết mới mở ZIP trên bốn máy Windows khác. Artifact `cach-ly-chua-duyet` chỉ để kiểm tra, **không phải bản mời tải**. Việc giao do [`hardware-studio-giao.yml`](../../.github/workflows/hardware-studio-giao.yml) xét theo `package/phan-phoi.json`; hiện đang BLOCKED.

| Tệp | Việc |
|---|---|
| `package/build.mjs` | Đóng gói; tải Node chính thức và đối chiếu SHA-256; dừng nếu một `.exe` cần cài thêm DLL |
| `package/audit.mjs`, `audit-windows.ps1` | Đối chiếu tĩnh; chữ ký và Defender |
| `package/gate.mjs`, `phan-phoi.json` | Cổng giao: còn thiếu bằng chứng nào, ai duyệt đúng tệp nào |
| `package/sbom.mjs` | Bảng thành phần CycloneDX |
| `package/licenses.mjs` | Gom giấy phép của các crate Rust có trong tệp chạy |
| `package/CAN-XEM-LAI.txt` | Việc phải giải quyết trước khi phát hành công khai |
| `package/thu-ai/` | Hướng dẫn thử với một client AI thật, script gom bằng chứng đã lọc, và `so-sanh/` để đo hai client |
| `e2e/driver.mjs` | Hai bài mẫu: mở gói như người dùng, bấm, tắt ngang, phá tệp |
| `e2e/design.mjs` | Chọn một client, bài HS-06 và biến thể: trang cùng hai tiến trình MCP độc lập, tắt mở lại, xung đột, kho chỉ đọc |
| `e2e/cold.mjs` | 30 lần mở nguội |
| `e2e/clients.mjs` | Dán lệnh cấu hình vào `claude` và `codex` thật, nhà tạm, không đăng nhập |

Kịch bản trình diễn một phút nằm trong [`package/README-VI.txt`](package/README-VI.txt).

Ứng dụng tự tắt sau 5 phút không có trang nào mở, trừ khi còn client hay trang CAD3D đang dùng kho.
