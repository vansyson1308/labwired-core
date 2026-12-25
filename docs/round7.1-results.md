# Kết quả vòng 7.1, bản cá nhân

Nhánh `claude/hardware-studio-demo`, không mở PR. Cặp đã thử: labwired-core `41f516f940a881a39a83770f684300ede842a3b5` và cad3d `722e364c94152e11e545f2a4bf0257655f45578c`; commit sau đó chỉ đổi tài liệu. Hướng dẫn cài: [PERSONAL-SETUP.md](../PERSONAL-SETUP.md).

**Chưa ai cài trên máy của chủ dự án.** Mọi kết quả Windows dưới đây là trên máy Windows Server 2025 của GitHub Actions, trong hồ sơ người dùng tạm, không đăng nhập client nào. Lần thử đầu trên máy của chủ dự án dừng ở Setup vì PowerShell bị khóa; xem mục dưới.

| Tầng | Trạng thái | Bằng chứng |
|---|---|---|
| Dựng từ mã nguồn, máy chỉ có Git và một client | PASS | Lượt [51739552006](https://github.com/vansyson1308/labwired-core/actions/runs/51739552006) |
| MCP: bốn công cụ chỉ đọc, cùng kho với giao diện | PASS | Cùng lượt, bước Setup và Verify |
| Bài thử trong kho tạm: 808619, nhập sang CAD3D, lỗi một bit, chặn mốc chưa duyệt, mở lại | PASS | Cùng lượt, "Thử trong kho tạm" |
| Claude Code, Codex đọc đúng cấu hình | PASS | Cùng lượt, `claude mcp get` và `codex mcp get` |
| Claude Desktop thật 20.3155.1, bản `.msix`: hai mục còn đúng sau khi tắt và mở lại, gỡ được | PASS cho tệp cấu hình. **Chưa chứng minh nó nạp MCP**: máy thử không đăng nhập | Cùng lượt, job Claude Desktop, bước cuối |
| Setup gọi từ bên trong gói của Claude Desktop | PASS: dừng trước khi tải, không để lại thư mục | Cùng bước |
| PowerShell khóa ở `ConstrainedLanguage`, `__PSLockdownPolicy = 4` cấp máy | PASS, trọn 10 bước | Cùng lượt, job Claude Code và Claude Desktop |
| Đổi phiên bản, quay lại, sửa bản hỏng, ngắt, gỡ | PASS | Cùng lượt |
| Cả bộ test của cad3d trên Windows, bằng đúng bộ Rust và cờ của bộ cài | PASS, 285 đạt, 0 trượt | Cùng lượt, job Codex |
| PowerShell chặn script | PASS: dừng, không tải gì | Cùng lượt, chính sách `Restricted` chỉ cho tiến trình con |
| Các lệnh trong PERSONAL-SETUP.md tới Doctor, từ thư mục trống, PowerShell 5.1 | PASS | Cùng lượt |
| Máy có Defender nhưng dịch vụ không trả lời | Gặp thật ở [lượt 51689082453](https://github.com/vansyson1308/labwired-core/actions/runs/51689082453), khi đó bộ cài báo nhầm là có phát hiện. Đã sửa, có phép thử đơn vị; **chưa gặp lại trên Windows** | `personal/scan.mjs` |
| Engine dựng sẵn khớp nguồn | PASS | Lượt [51739552342](https://github.com/vansyson1308/labwired-core/actions/runs/51739552342), bước so từng byte |
| `OWNER_CONNECTED` | **Chưa thử** | Chỉ có khi phiên Claude Desktop, Claude Code hoặc Codex của chủ máy gọi được công cụ |
| Windows 10, 11 thật; Smart App Control bật | **Chưa thử** | Không có máy |
| Ký số | Bộ khung có, chưa ký lần nào | `package/sign.mjs`, `test/audit.test.mjs` |
| `TRIAL`, `PUBLIC` | **BLOCKED** | `node apps/hardware-demo/package/gate.mjs`. Không liên quan tới bản cá nhân |

## Thời gian đo được

Lượt [51739552006](https://github.com/vansyson1308/labwired-core/actions/runs/51739552006), commit Lab `41f516f9`, cad3d `722e364c`. Máy GitHub Actions 4 luồng, Windows Server 2025, mạng của trung tâm dữ liệu. Máy ở nhà sẽ khác. Mỗi số là một lần đo; ba máy khác CPU nên không so được client với nhau.

| Việc | Codex (EPYC 9V45) | Claude Code, bị khóa (EPYC 9V74) | Claude Desktop, bị khóa (EPYC 7763) |
|---|---|---|---|
| Setup lần đầu, từ máy chưa có gì | 5 phút 46 giây | 8 phút 58 giây | 8 phút 36 giây |
| Setup lần hai, không có gì phải làm | 3,2 giây | 4,2 giây | 3,5 giây |
| Verify | 2,0 giây | 3,6 giây | 3,0 giây |
| Mở lại sau khi ứng dụng bị tắt ngang | 14,3 giây | 5,4 giây | 5,6 giây |
| Đổi sang commit khác | 1 phút 24 giây | 1 phút 53 giây | 1 phút 32 giây |
| Rollback | 19,0 giây | 16,1 giây | 13,6 giây |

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

## PowerShell bị khóa và Claude Desktop

Máy của chủ dự án có `__PSLockdownPolicy = 4`, nên PowerShell chạy `ConstrainedLanguage` và bộ cài cũ dừng ở dòng đặt TLS. Bộ cài nay chỉ dùng lệnh mà chế độ đó cho phép, và Doctor nói ra khóa. Nó không gỡ biến, không đổi chế độ. Phép thử đặt đúng biến đó ở cấp máy ảo; đó không phải chính sách App Control thật.

Claude Desktop không có lệnh thêm MCP, nên bộ cài sửa đúng hai mục trong `claude_desktop_config.json`, sau khi sao lưu. Những điều đo được trên Windows Server 2025:

| Điều | Đo được |
|---|---|
| Tệp cấu hình | Bản `.exe`: `%APPDATA%\Claude`. Bản `.msix` trên máy mới: `%LOCALAPPDATA%\Claude-Data\claude_…`; nếu `%APPDATA%\Claude` có sẵn thì dùng nơi đó. Chỉ có sau lần mở đầu |
| Đóng cửa sổ | Còn 6 đến 7 tiến trình chạy ngầm, nên phải Quit từ khay |
| Lệnh chạy bên trong gói `.msix` | Thư mục gốc mới trong AppData bị giấu vào gói |

**Lỗi tìm ra khi thử với ứng dụng thật:** lệnh cài mở ứng dụng bằng `start` của `cmd`, và ứng dụng giữ luôn ống ra của lệnh. Agent đọc kết quả qua ống phải chờ tới khi ứng dụng tắt: Verify xong sau 3,6 giây mà bị giữ thêm 5 phút ([lượt 51736383123](https://github.com/vansyson1308/labwired-core/actions/runs/51736383123)). Phép thử cũ chỉ đợi tiến trình thoát nên đã không thấy. Nay mở bằng `Start-Process`, ống đóng ngay ([đo năm cách](https://github.com/vansyson1308/labwired-core/actions/runs/51739230873)), và phép thử báo trượt nếu ống còn bị giữ sau 10 giây.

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
- Bản `.msix` cũ để cấu hình trong `%LOCALAPPDATA%\Packages\Claude_…`: bộ cài có tìm ở đó, nhưng nơi này chỉ theo báo cáo của người dùng khác, chưa đo.
- Thẻ Code và Cowork trong Claude Desktop có thấy hai máy chủ này không: chưa thử. Tổ chức có thể tắt MCP cục bộ.
- Khi PowerShell bị khóa, Doctor chạy lúc chưa có Node in sai dấu tiếng Việt trong đường dẫn.
