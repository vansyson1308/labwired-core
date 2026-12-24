# Kết quả vòng 7.1, bản cá nhân

Nhánh `claude/hardware-studio-demo`, không mở PR. Hướng dẫn cài: [PERSONAL-SETUP.md](../PERSONAL-SETUP.md).

**Chưa ai cài trên máy của chủ dự án.** Mọi kết quả Windows dưới đây là trên máy Windows Server 2025 của GitHub Actions, trong hồ sơ người dùng tạm, không đăng nhập client nào.

| Tầng | Trạng thái | Bằng chứng |
|---|---|---|
| Dựng từ mã nguồn, máy chỉ có Git và một client | @@BUILD@@ | [Lượt @@RUN@@](https://github.com/vansyson1308/labwired-core/actions/runs/@@RUN@@) |
| MCP: bốn công cụ chỉ đọc, cùng kho với giao diện | @@BUILD@@ | Cùng lượt, bước Setup và Verify |
| Bài thử trong kho tạm: 808619, nhập sang CAD3D, lỗi một bit, chặn mốc chưa duyệt, mở lại | @@BUILD@@ | Cùng lượt, "Thử trong kho tạm" |
| Client đọc đúng cấu hình | @@BUILD@@ | Cùng lượt, `claude mcp get` và `codex mcp get` |
| Đổi phiên bản, quay lại, sửa bản hỏng, ngắt, gỡ | @@BUILD@@ | Cùng lượt |
| Engine dựng sẵn khớp nguồn | @@ENGINE@@ | [Lượt @@DEMO@@](https://github.com/vansyson1308/labwired-core/actions/runs/@@DEMO@@), bước so từng byte |
| `OWNER_CONNECTED` | **Chưa thử** | Chỉ có khi phiên Claude Code hoặc Codex của chủ máy gọi được công cụ |
| Windows 10, 11 thật; Smart App Control bật | **Chưa thử** | Không có máy |
| Ký số | Bộ khung có, chưa ký lần nào | `package/sign.mjs`, `test/audit.test.mjs` |
| `TRIAL`, `PUBLIC` | **BLOCKED** | `node apps/hardware-demo/package/gate.mjs`. Không liên quan tới bản cá nhân |

## Thời gian đo được

Trên máy GitHub Actions @@CPU@@, mạng của trung tâm dữ liệu. Máy ở nhà sẽ khác.

| Việc | Chỉ có Codex | Chỉ có Claude Code |
|---|---|---|
@@TIMES@@

## Dựng Windows không cần Visual Studio

Rust host `x86_64-pc-windows-gnu` tự mang trình liên kết nhưng thiếu `dlltool` dùng được. Thử lần đầu lấy `llvm-ar` làm `dlltool` và liên kết bằng GNU ld: dịch xong, `plate-studio --help` chạy, nhưng [bộ test của cad3d sập](https://github.com/vansyson1308/labwired-core/actions/runs/51675133801) với `STATUS_ACCESS_VIOLATION`. Đổi sang `lld` có sẵn trong bộ Rust chính thức thì @@LLD@@. Vì vậy Setup không coi dịch xong là đạt: bản mới phải qua bài thử trong kho tạm rồi mới được dùng.

## Sửa cổng giao

`gate.mjs` trước đây có thể báo đủ khi không có báo cáo của lượt dựng, hoặc báo phát hành đủ trong khi bản dùng thử còn thiếu bằng chứng máy. Nay thiếu báo cáo thì cả hai mức đều BLOCKED, và phát hành thiếu ít nhất những gì bản dùng thử thiếu. Phép thử dùng dữ liệu tổng hợp; `phan-phoi.json` không đổi.

## Chạy lại từ thư mục mới

Trên Windows, theo [PERSONAL-SETUP.md](../PERSONAL-SETUP.md). Phép thử trọn đường, cần Node 22 để chạy chính nó:

```bash
node apps/hardware-demo/e2e/personal.mjs . /tmp/kiem-thu codex /thu/muc/co/lenh/codex
```

```bash
cd apps/hardware-demo && npm test
```

## Đưa vào main, khi chủ dự án duyệt

Nhánh này chứa toàn bộ PR 1 đến 4 và `main` hiện là tổ tiên của nó, nên gộp không xung đột.

1. Mở một PR từ `claude/hardware-studio-demo` vào `main`. Không mở chồng lên PR 4.
2. Gộp bằng **merge commit**, không squash, để commit đã thử vẫn nằm trong lịch sử của `main` và lệnh cài theo SHA còn dùng được. PR 1 đến 4 khi đó cũng đã nằm trong `main`.
3. Thêm `main` vào `on.push.branches` của `hardware-studio-demo.yml` và `hardware-studio-personal.yml`, rồi sửa dòng "Ở nhánh nào" trong README gốc.

Việc này không mở cổng `TRIAL` hay `PUBLIC`.

## Giới hạn

- Engine Mạch Lab và firmware không được dịch lại trên máy người dùng. Engine được CI dịch lại và so từng byte; firmware là bản đã có trong repo, khóa bằng SHA-256.
- Không có gói tải sẵn. Đường dựng Windows chạy được nên không cần gói từ CI.
- `cad3d-mcp.exe` và `plate-studio.exe` dựng trên hai máy khác nhau không trùng từng byte. Bộ cài nhận bản của mình bằng biên nhận ghi trên chính máy đó.
- Mục MCP được ghi ở phạm vi người dùng của client, nên có mặt trong mọi dự án của client đó.
