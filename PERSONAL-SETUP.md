# Hardware Studio AI Personal: hướng dẫn cho agent cài trên máy của chủ dự án

Người đọc tài liệu này là Claude Code hoặc Codex CLI đang chạy trên máy Windows của người dùng. Việc của bạn: dựng ứng dụng từ một commit cố định của repo này, cài vào hồ sơ người dùng, mở nó, rồi nối hai máy chủ MCP của nó với **chính client bạn đang chạy trong đó**. Người dùng không phải ghép repo hay chép cấu hình.

Cần Windows 10 hoặc 11 x64, Git, mạng, khoảng 5 GB trống lúc dựng, và một trong hai client đã đăng nhập. Không cần quyền quản trị, Visual Studio, WSL, Rust, Node hay npm có sẵn. Không cần client còn lại.

## Luật cho agent

- Dùng đúng commit mà người dùng đưa, đủ 40 ký tự. Không tự chọn nhánh mới nhất.
- Không đổi ExecutionPolicy, không dùng `-ExecutionPolicy Bypass`, không gỡ dấu tệp tải về, không tắt hay thêm ngoại lệ cho Defender, SmartScreen, Smart App Control. Bị chặn thì **dừng** và báo nguyên văn câu lỗi cho người dùng.
- Không dùng tệp ZIP vòng 6 đã bị Chrome chặn hay artifact `cach-ly-chua-duyet`. Bộ cài cũng từ chối chúng.
- Không tự sửa tệp cấu hình của client. Bộ cài thêm và gỡ hai mục bằng lệnh `mcp` của chính client, và in ra điều nó đã làm.
- Không bấm nút duyệt bản vẽ thay người dùng.
- Kết quả của bộ cài ở dòng cuối: `KẾT QUẢ: PASS`, `FAIL` hoặc `BLOCKED`, mã thoát 0, 1, 3. `BLOCKED` là thiếu điều kiện: báo người dùng, đừng tìm đường vòng.

## Trước hết: máy có cho chạy script PowerShell không

Bộ cài bắt đầu bằng một tệp `.ps1`. Xem chính sách đang có hiệu lực; lệnh này chỉ đọc:

```powershell
Get-ExecutionPolicy
```

- `RemoteSigned`, `Unrestricted`: đi tiếp. Mã nguồn lấy bằng `git clone` không mang dấu "tải từ Internet" nên chạy được.
- `Restricted` hoặc `AllSigned`: **dừng, chưa tải gì.** `Restricted` là mặc định của Windows PowerShell 5.1 trên Windows 10 và 11, nên gặp nó là bình thường. Nói cho người dùng hai lựa chọn, và để họ quyết định:
  - Máy đã có PowerShell 7 (`pwsh`): nó có chính sách riêng, thường là `RemoteSigned`. Chạy `Get-ExecutionPolicy` trong `pwsh`; được phép thì chạy mọi lệnh dưới đây trong `pwsh`.
  - Người dùng tự gõ `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`. Lệnh này cho phép mọi script viết trên máy và mọi script tải về có chữ ký, chỉ với tài khoản của họ. Agent không gõ thay, trừ khi người dùng đã hiểu và bảo làm.
- Không đổi được vì máy do cơ quan quản lý: dừng, người dùng hỏi quản trị viên.

## Đường 1: chưa có ứng dụng, dựng từ mã nguồn

Thay `<SHA>` bằng commit được đưa. Chọn nơi để mã nguồn mà người dùng đồng ý; dưới đây là thư mục đang đứng.

```powershell
git clone --filter=blob:none --no-checkout https://github.com/vansyson1308/labwired-core.git hardware-studio
```

```powershell
git -C hardware-studio -c core.longpaths=true checkout --detach <SHA>
```

```powershell
Set-Location hardware-studio
```

Dưới đây dùng `codex`. Nếu bạn là Claude Code thì thay bằng `claude`. Doctor chỉ đọc, không ghi gì:

```powershell
.\apps\hardware-demo\personal.ps1 -Action Doctor -Client codex
```

Setup tải công cụ, dựng, thử, cài, mở và nối. Lần đầu mất khoảng 6 đến 9 phút trên máy thử ([số đo](docs/round7.1-results.md)), máy ở nhà có thể lâu hơn, nên chạy nền hoặc đặt hạn giờ dài. Bị ngắt giữa chừng thì chạy lại đúng lệnh này; phần đã xong không làm lại.

```powershell
.\apps\hardware-demo\personal.ps1 -Action Setup -Client codex
```

Codex chạy lệnh trong sandbox: lệnh này cần mạng và cần ghi vào `%LOCALAPPDATA%`, nên hãy xin người dùng duyệt chạy ngoài sandbox. Từ Git Bash, gọi `powershell -NoProfile -File apps/hardware-demo/personal.ps1 -Action Setup -Client claude`.

Kiểm lại bất cứ lúc nào:

```powershell
.\apps\hardware-demo\personal.ps1 -Action Verify -Client codex
```

## Đường 2: đã có ứng dụng trên máy

Đã từng chạy Setup thì chỉ cần Verify; thiếu cấu hình thì Connect:

```powershell
.\apps\hardware-demo\personal.ps1 -Action Connect -Client codex
```

Thư mục ứng dụng được chép sang chỗ khác thì chỉ đường dẫn. Đường này không cần và không kiểm Rust hay npm:

```powershell
.\apps\hardware-demo\personal.ps1 -Action Setup -Client codex -AppRoot "D:\Ứng dụng\Hardware-Studio-AI"
```

Chỉ nhận bản do bộ cài trên chính máy này đã dựng: có biên nhận, còn nguyên từng byte. Bản từ máy khác hoặc không rõ nguồn thì bị từ chối; dùng đường 1.

## Bước cuối: chứng minh chính client gọi được

Client chỉ nạp MCP khi mở phiên. Sau Setup hoặc Connect, đưa người dùng câu mà bộ cài in ra ở "BƯỚC CUỐI": mở lại client ở thư mục nào, và dán câu gì. Trong phiên mới, gọi bốn công cụ chỉ đọc: `cad_capabilities`, `cad_list_projects` của `hardware-studio-cad`; `lab_capabilities`, `lab_list_presets` của `hardware-studio-lab`. `dataFolder` phải đúng thư mục mà Verify in ra. Được cả bốn thì báo `OWNER_CONNECTED: PASS`. Đừng báo thế khi chỉ có bộ cài gọi được.

| Tầng | Ai chứng minh |
|---|---|
| `PERSONAL_BUILD` | Bộ cài: dựng từ đúng cặp commit, từng tệp đúng mã băm |
| `MCP_SMOKE` | Bộ cài, qua MCP SDK: hai máy chủ trả lời, cùng kho với giao diện |
| `CLIENT_CONFIG` | Chính client đọc lại đúng hai mục |
| `OWNER_CONNECTED` | Chỉ phiên thật của người dùng |
| `TRIAL`, `PUBLIC` | Giao cho người khác. Đang `BLOCKED`, không liên quan tới máy cá nhân |

## Các lệnh

| Lệnh | Việc |
|---|---|
| `Doctor` | Chỉ đọc: máy, client, commit, bản đã cài, dữ liệu, cổng, cấu hình MCP sẽ đổi gì |
| `Setup` | Dựng hoặc nhận bản có sẵn, thử trong kho tạm, sao lưu, chuyển sang, mở, nối, kiểm |
| `Verify` | Kiểm từng tệp, mở ứng dụng nếu chưa mở, so kho thật với giao diện mà không ghi, đọc lại cấu hình client |
| `Start` | Mở ứng dụng. Đang mở thì không mở thêm. Không cần `-Client` |
| `Connect` | Thêm hai mục MCP. Đã đúng thì không ghi |
| `Disconnect` | Gỡ hai mục đó. Ứng dụng và dữ liệu giữ nguyên |
| `Rollback` | Về bản trước, cả cấu hình client. Không cần `-Client` |

## Cái gì tự dựng, cái gì tái sử dụng

| Phần | Nguồn |
|---|---|
| `cad3d-mcp.exe`, `plate-studio.exe` | Dịch trên máy này, `cargo --locked`, từ commit cad3d ghi trong [`cad-sha.txt`](apps/hardware-demo/package/cad-sha.txt) của chính commit Lab |
| Rust | Bản chính thức, host `x86_64-pc-windows-gnu`, qua `rustup-init.exe` đã khóa SHA-256. Nằm riêng, không đụng Rust có sẵn |
| Engine Mạch Lab (WASM) | **Tái sử dụng** [`engine-dung-san/`](apps/machlab/engine-dung-san): có mã git của nguồn và SHA-256. CI dịch lại từ nguồn và so từng byte |
| Firmware ATmega328P (ELF) | **Tái sử dụng** bản trong repo, có SHA-256 |
| Node | ZIP chính thức từ nodejs.org, khóa SHA-256 |
| MCP SDK và phụ thuộc | `npm ci` theo lockfile, không chạy script cài đặt |

Bản này **UNSIGNED**: không có chữ ký số. Dựng xong không có nghĩa là đã được chứng nhận an toàn. Setup quét thư mục vừa dựng bằng Microsoft Defender và dừng nếu Defender báo. Defender không làm việc trên máy (thường vì có phần mềm diệt virus khác) thì Setup ghi `CHƯA QUÉT` và đi tiếp; hãy nói lại điều đó cho người dùng.

## Nằm ở đâu

| Thư mục | Nội dung |
|---|---|
| `%LOCALAPPDATA%\HardwareStudioAI\versions\<bản>` | Ứng dụng. Mở tay bằng `Start-Hardware-Studio.cmd` trong đó |
| `…\workspaces\v1` | **Dự án của người dùng.** Bộ cài không xóa. Nên sao lưu |
| `…\sao-luu` | Bản sao cấu hình client và kho trước mỗi lần đổi, chỉ tài khoản này đọc được. Bản sao cấu hình có thể chứa khóa của MCP khác: đừng gửi cho ai |
| `…\ca-nhan.json`, `…\nhat-ky-cai` | Đang dùng bản nào, bản trước, biên nhận; nhật ký |
| `…\tools` | Node, Rust, mã nguồn cad3d. Tên người dùng có dấu thì Rust và mã nguồn nằm ở `C:\ProgramData\HardwareStudioAI-build-…`, chỉ tài khoản này vào được, vì trình liên kết không đọc được đường dẫn có dấu |

Có đặt `HARDWARE_STUDIO_DATA` thì dữ liệu theo biến đó, và bộ cài nhớ lại nơi ấy.

## Khi có lỗi

| Thấy gì | Làm gì |
|---|---|
| "running scripts is disabled", "is not digitally signed" | PowerShell trên máy này chặn script. Dừng và làm theo [mục đầu](#trước-hết-máy-có-cho-chạy-script-powershell-không): người dùng quyết định |
| Smart App Control, Defender hoặc quản trị viên chặn một tệp `.exe` | Dừng, báo nguyên văn. Đừng dựng lại nhiều lần để thử vận may |
| "Không ghi đè cấu hình có sẵn" | Đã có mục cùng tên trỏ chương trình khác. Người dùng xem và tự gỡ nếu không cần |
| "Bản … không còn nguyên" | Chạy lại Setup. Nó dựng bản thay cạnh bản hỏng |
| "Nếu Claude Code hoặc Codex còn mở với bản cũ" | Đóng các phiên đó rồi chạy lại |
| "Không tải được" | Mạng hoặc proxy. Chạy lại sau |
| "Không thấy lệnh claude/codex trong PATH" | Cần bản dòng lệnh của client đó |
| Trang không mở | `Start`, rồi đọc cửa sổ dòng lệnh của ứng dụng |

## Cập nhật

Lấy commit mới do người dùng đưa, `git fetch origin`, `git checkout --detach <SHA mới>`, rồi Setup. Bản cũ được giữ cho Rollback, kho được sao lưu trước khi chuyển.

## Gỡ

Chạy Disconnect, bấm "Tắt ứng dụng" trên trang, rồi đưa người dùng danh sách thư mục ở trên để họ tự xóa `versions`, `tools`, `HardwareStudioAI-build-…`. Giữ `workspaces` trừ khi người dùng nói rõ là bỏ dự án.

## Giới hạn

- Đã thử trên Windows Server 2025 của GitHub Actions, trong hồ sơ người dùng tạm, không đăng nhập client. Chưa có ai chạy trên Windows 10 hoặc 11 thật.
- Đã thử với Claude Code 2.1.358 và Codex CLI 0.180.0. Bản khác thì Doctor ghi chú.
- Ứng dụng không gọi mạng ngoài và không gọi AI. Khi bạn đưa ảnh bản vẽ cho Claude Code hay Codex thì chính client đó gửi ảnh cho nhà cung cấp của nó.
- Chưa duyệt thì chưa lưu mốc, chưa xuất được. Giới hạn của nút duyệt: [README của ứng dụng](apps/hardware-demo/README.md#duyệt-nằm-ở-cad3d).
