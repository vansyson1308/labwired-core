# Kết quả vòng 7.1, bản cá nhân

Nhánh `claude/hardware-studio-demo`, không mở PR. Cặp đã thử: labwired-core `2d51c4c2f21708ffeae76be0484551d4006eed92` và cad3d `722e364c94152e11e545f2a4bf0257655f45578c`; commit sau đó chỉ đổi tài liệu. Hướng dẫn cài: [PERSONAL-SETUP.md](../PERSONAL-SETUP.md).

**Chưa ai cài trên máy của chủ dự án.** Mọi kết quả Windows dưới đây là trên máy Windows Server 2025 của GitHub Actions, trong hồ sơ người dùng tạm, không đăng nhập client nào.

| Tầng | Trạng thái | Bằng chứng |
|---|---|---|
| Dựng từ mã nguồn, máy chỉ có Git và một client | PASS | [Lượt 51692328061](https://github.com/vansyson1308/labwired-core/actions/runs/51692328061) |
| MCP: bốn công cụ chỉ đọc, cùng kho với giao diện | PASS | Cùng lượt, bước Setup và Verify |
| Bài thử trong kho tạm: 808619, nhập sang CAD3D, lỗi một bit, chặn mốc chưa duyệt, mở lại | PASS | Cùng lượt, "Thử trong kho tạm" |
| Client đọc đúng cấu hình | PASS | Cùng lượt, `claude mcp get` và `codex mcp get` |
| Đổi phiên bản, quay lại, sửa bản hỏng, ngắt, gỡ | PASS | Cùng lượt |
| Cả bộ test của cad3d trên Windows, bằng đúng bộ Rust và cờ của bộ cài | PASS, 285 đạt, 0 trượt | Cùng lượt, job Codex |
| PowerShell chặn script | PASS: dừng, không tải gì | Cùng lượt, chính sách `Restricted` chỉ cho tiến trình con |
| Các lệnh trong PERSONAL-SETUP.md tới Doctor, từ thư mục trống, PowerShell 5.1 | PASS | Cùng lượt |
| Máy có Defender nhưng dịch vụ không trả lời | Gặp thật ở [lượt 51689082453](https://github.com/vansyson1308/labwired-core/actions/runs/51689082453), khi đó bộ cài báo nhầm là có phát hiện. Đã sửa, có phép thử đơn vị; **chưa gặp lại trên Windows** | `personal/scan.mjs` |
| Engine dựng sẵn khớp nguồn | PASS | [Lượt 51692327913](https://github.com/vansyson1308/labwired-core/actions/runs/51692327913), bước so từng byte |
| `OWNER_CONNECTED` | **Chưa thử** | Chỉ có khi phiên Claude Code hoặc Codex của chủ máy gọi được công cụ |
| Windows 10, 11 thật; Smart App Control bật | **Chưa thử** | Không có máy |
| Ký số | Bộ khung có, chưa ký lần nào | `package/sign.mjs`, `test/audit.test.mjs` |
| `TRIAL`, `PUBLIC` | **BLOCKED** | `node apps/hardware-demo/package/gate.mjs`. Không liên quan tới bản cá nhân |

## Thời gian đo được

Lượt [51692328061](https://github.com/vansyson1308/labwired-core/actions/runs/51692328061), commit Lab `2d51c4c2`, cad3d `722e364c`. Máy GitHub Actions 4 luồng, Windows Server 2025, mạng của trung tâm dữ liệu. Máy ở nhà sẽ khác. Mỗi số là một lần đo.

| Việc | Chỉ có Codex (AMD EPYC 9V45) | Chỉ có Claude Code (Xeon 6973P-C) |
|---|---|---|
| Setup lần đầu, từ máy chưa có gì | 6 phút 10 giây | 5 phút 45 giây |
| Setup lần hai, không có gì phải làm | 3,1 giây | 3,1 giây |
| Verify | 2,5 giây | 2,8 giây |
| Mở lại sau khi ứng dụng bị tắt ngang | 3,8 giây | 3,8 giây |
| Đổi sang commit khác | 1 phút 47 giây | 1 phút 49 giây |
| Rollback | 9,6 giây | 10,4 giây |

Setup lần đầu ở các lượt trước, trên máy khác cùng loại, có lần mất 9 phút 6 giây.

Chỗ trên đĩa sau khi cài: mỗi phiên bản 178 MB, Node 129 MB, nơi dựng (Rust, mã nguồn, tệp dịch dở) 2,6 GB sau vài lần dựng.

## Dựng Windows không cần Visual Studio

Rust host `x86_64-pc-windows-gnu` tự mang trình liên kết nhưng thiếu `dlltool` dùng được, nên `llvm-ar` của thành phần `llvm-tools` làm việc đó. Ba lần thử, cùng mã nguồn cad3d `d00a74f0` (bản trước bản đang ghim):

| Trình liên kết | Dịch | `cad3d-mcp` chạy | Lượt |
|---|---|---|---|
| GNU `ld` | được | sập, `STATUS_ACCESS_VIOLATION` | [51675133801](https://github.com/vansyson1308/labwired-core/actions/runs/51675133801) |
| `-fuse-ld=lld` | được | vẫn sập: `gcc` kèm theo Rust bỏ qua cờ này | [51677293077](https://github.com/vansyson1308/labwired-core/actions/runs/51677293077) |
| `linker=rust-lld` | được | chạy | [51679398343](https://github.com/vansyson1308/labwired-core/actions/runs/51679398343) |

Dịch xong không có nghĩa là chạy được. Vì vậy Setup chỉ chuyển sang bản mới sau khi nó qua bài thử trong kho tạm, và CI chạy cả bộ test của cad3d bằng đúng bộ Rust và cờ của bộ cài: 285 đạt, 0 trượt.

Hai chỗ Windows không đọc được đường dẫn có dấu mà cũng khó thấy: `tar.exe` của hệ thống khi nhận đường dẫn tuyệt đối, và `fs.cpSync` của Node 22.24.0, chép thiếu mà không báo lỗi. Bộ cài tránh cả hai và soát lại số tệp, cỡ tệp sau khi chép.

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
