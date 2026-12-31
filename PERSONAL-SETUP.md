# Hardware Studio AI Personal: hướng dẫn cho agent cài trên máy của chủ dự án

Người đọc tài liệu này là một agent chạy được lệnh trên máy Windows của người dùng, hoặc chính người dùng. Việc cần làm: dựng ứng dụng từ một commit cố định của repo này, cài vào hồ sơ người dùng, mở nó, rồi nối hai máy chủ MCP của nó với **client mà người dùng sẽ trò chuyện**. Người dùng không phải ghép repo hay chép cấu hình.

| Người dùng trò chuyện ở đâu | `-Client` |
|---|---|
| Claude Desktop, cửa sổ trò chuyện | `desktop` |
| Claude Code, dòng lệnh | `claude` |
| Codex CLI | `codex` |

Dùng nhiều client thì chạy Setup với một client, rồi `Connect` với từng client còn lại. Chúng dùng chung một kho.

Cần Windows 10 hoặc 11 x64, Git, mạng, khoảng 5 GB trống lúc dựng, và một trong ba client đã đăng nhập. Không cần quyền quản trị, Visual Studio, WSL, Rust, Node hay npm có sẵn. Không cần các client khác.

## Luật cho agent

- Dùng đúng commit mà người dùng đưa, đủ 40 ký tự. Không tự chọn nhánh mới nhất.
- Không đổi ExecutionPolicy, không dùng `-ExecutionPolicy Bypass`, không gỡ dấu tệp tải về, không tắt hay thêm ngoại lệ cho Defender, SmartScreen, Smart App Control. Bị chặn thì **dừng** và báo nguyên văn câu lỗi cho người dùng.
- Không dùng tệp ZIP vòng 6 đã bị Chrome chặn hay artifact `cach-ly-chua-duyet`. Bộ cài cũng từ chối chúng.
- Không tự sửa tệp cấu hình của client. Bộ cài thêm và gỡ đúng hai mục: với Claude Code và Codex bằng lệnh `mcp` của chính nó; với Claude Desktop, vốn không có lệnh nào, bằng cách sửa hai mục trong `claude_desktop_config.json` sau khi sao lưu.
- Không gỡ biến `__PSLockdownPolicy`, không mở một PowerShell khác để tránh chế độ khóa.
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

PowerShell bị khóa ở `ConstrainedLanguage` (App Control, AppLocker, hoặc biến `__PSLockdownPolicy`) thì bộ cài vẫn chạy được trong chế độ đó, và Doctor nói ra. Không cần và không nên mở khóa. Chính sách App Control thật có thể chặn cả tệp `.exe` chưa ký mà bộ cài vừa dựng: nếu thế thì dừng và báo nguyên văn.

## Nối Claude Desktop: chạy lệnh từ PowerShell mở ở menu Start

Bản `.msix` của Claude Desktop chạy trong một gói. Lệnh chạy từ bên trong gói đó mà tạo thư mục mới trong AppData thì Windows giấu thư mục khỏi mọi chương trình khác. Setup nhận ra việc này và dừng trước khi tải gì; khi ấy người dùng mở PowerShell từ menu Start và chạy lại đúng lệnh.

Claude Desktop phải được mở ít nhất một lần trước đó, để có tệp cấu hình.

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

Đã có thư mục `hardware-studio` từ lần trước thì đứng trong đó, chạy `git fetch origin <SHA>` rồi `git -c core.longpaths=true checkout --detach <SHA>`, không cần clone lại.

Dưới đây dùng `claude`. Thay bằng `desktop` hoặc `codex` theo bảng ở đầu trang. Doctor chỉ đọc, không ghi gì:

```powershell
.\apps\hardware-demo\personal.ps1 -Action Doctor -Client claude
```

Setup tải công cụ, dựng, thử, cài, mở và nối. Lần đầu mất khoảng 7 đến 10 phút trên máy thử ([số đo](docs/round8-results.md)), máy ở nhà có thể lâu hơn, nên chạy nền hoặc đặt hạn giờ dài. Bị ngắt giữa chừng thì chạy lại đúng lệnh này; phần đã xong không làm lại.

```powershell
.\apps\hardware-demo\personal.ps1 -Action Setup -Client claude
```

Codex chạy lệnh trong sandbox: lệnh này cần mạng và cần ghi vào `%LOCALAPPDATA%`, nên hãy xin người dùng duyệt chạy ngoài sandbox. Từ Git Bash, gọi `powershell -NoProfile -File apps/hardware-demo/personal.ps1 -Action Setup -Client claude`.

Kiểm lại bất cứ lúc nào:

```powershell
.\apps\hardware-demo\personal.ps1 -Action Verify -Client claude
```

## Đường 2: đã có ứng dụng trên máy

Đã từng chạy Setup thì chỉ cần Verify; thiếu cấu hình thì Connect:

```powershell
.\apps\hardware-demo\personal.ps1 -Action Connect -Client claude
```

Thư mục ứng dụng được chép sang chỗ khác thì chỉ đường dẫn. Đường này không cần và không kiểm Rust hay npm:

```powershell
.\apps\hardware-demo\personal.ps1 -Action Setup -Client claude -AppRoot "D:\Ứng dụng\Hardware-Studio-AI"
```

Chỉ nhận bản do bộ cài trên chính máy này đã dựng: có biên nhận, còn nguyên từng byte. Bản từ máy khác hoặc không rõ nguồn thì bị từ chối; dùng đường 1.

## Bước cuối: chứng minh chính client gọi được

Client chỉ nạp MCP khi mở phiên. Riêng Claude Desktop phải **thoát hẳn**: chuột phải vào biểu tượng cạnh đồng hồ, chọn Quit, rồi mở lại; đóng cửa sổ thì nó vẫn chạy ngầm. Sau Setup hoặc Connect, đưa người dùng câu mà bộ cài in ra ở "BƯỚC CUỐI": mở lại client ở thư mục nào, và dán câu gì. Trong phiên mới, gọi bốn công cụ chỉ đọc: `cad_capabilities`, `cad_list_projects` của `hardware-studio-cad`; `lab_capabilities`, `lab_list_presets` của `hardware-studio-lab`. `dataFolder` phải đúng thư mục mà Verify in ra. Được cả bốn thì báo `OWNER_CONNECTED: PASS`. Đừng báo thế khi chỉ có bộ cài gọi được.

| Tầng | Ai chứng minh |
|---|---|
| `PERSONAL_BUILD` | Bộ cài: dựng từ đúng cặp commit, từng tệp đúng mã băm |
| `MCP_SMOKE` | Bộ cài, qua MCP SDK: hai máy chủ trả lời, cùng kho với giao diện |
| `CLIENT_CONFIG` | Claude Code, Codex: chính client đọc lại đúng hai mục. Claude Desktop: chỉ là tệp cấu hình có đúng hai mục, chưa phải nó đã nạp |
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
| `Rollback` | Về bản trước với kho đã sao lưu lúc rời nó, cả cấu hình client. Không cần `-Client`. Xem [Cập nhật](#cập-nhật-khi-đã-có-ứng-dụng) |

Riêng Claude Code có thể giới hạn hai mục vào một thư mục: thêm `-Scope "D:\Dự án"` vào Setup hoặc Connect. Khi đó chỉ phiên Claude Code mở trong thư mục ấy thấy chúng. `-Scope user` trả về mọi thư mục. Không ghi `-Scope` thì bộ cài giữ phạm vi đang có, mặc định là mọi thư mục. Xem hai mục bằng `claude mcp get hardware-studio-cad`.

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
| "PowerShell ... bi khoa o che do ConstrainedLanguage" | Chỉ là ghi chú. Bộ cài chạy tiếp được, đừng mở khóa. Trước khi có Node, Doctor viết đường dẫn bằng tên biến, như `%LOCALAPPDATA%\HardwareStudioAI`, vì ở chế độ đó PowerShell không in được dấu tiếng Việt |
| "dang chay ben trong goi cua Claude Desktop" | Mở PowerShell từ menu Start, chạy lại đúng lệnh đó |
| "Claude Desktop đã cài nhưng chưa mở lần nào" | Mở nó một lần, đăng nhập, rồi chạy lại |
| Claude Desktop không thấy hai máy chủ | Chạy Verify. Mục đã mất thì thoát hẳn Claude Desktop rồi Connect. Mục còn thì xem Settings, Developer; nhật ký ở `%LOCALAPPDATA%\Claude\logs\mcp.log`. Máy do cơ quan quản lý có thể đã tắt MCP cục bộ |
| Smart App Control, Defender hoặc quản trị viên chặn một tệp `.exe` | Dừng, báo nguyên văn. Đừng dựng lại nhiều lần để thử vận may |
| "Không ghi được vào kho" | Thư mục kho chỉ đọc, thiếu quyền hoặc đĩa đầy. Chưa có gì bị đổi. Mở lại quyền ghi cho thư mục đó rồi chạy lại |
| "Còn chương trình đang mở kho" | Đóng hẳn Claude, Codex và trang CAD3D rồi chạy lại Rollback |
| "Không ghi đè cấu hình có sẵn" | Đã có mục cùng tên trỏ chương trình khác. Người dùng xem và tự gỡ nếu không cần |
| "Bản … không còn nguyên" | Chạy lại Setup. Nó dựng bản thay cạnh bản hỏng |
| "Nếu Claude hoặc Codex còn mở với bản cũ" | Đóng các phiên đó rồi chạy lại |
| CAD3D trả `would_lose_work` | Dựng lại cơ cấu sẽ làm mất phần bạn thêm hoặc sửa tay. Chưa có gì bị đổi. Xem danh sách, rồi [chọn cách](docs/tu-duong-ve.md#đổi-đường-của-dự-án-có-sẵn) |
| Báo cáo trục ghi "không khớp" kèm tên trường | Bằng chứng tự nói ngược hoặc của bản khác. Đừng sửa tệp cho khớp: chạy lại lần chạy đó |
| Lần chạy trục báo hết giờ | Máy chậm hơn 55 giây cho một lần. Chưa có kết quả nào được giữ; chạy lại, hoặc bớt số vòng, số bước |
| "Không tải được" | Mạng hoặc proxy. Chạy lại sau |
| "Không thấy lệnh claude/codex trong PATH" | Cần bản dòng lệnh của client đó |
| Trang không mở | `Start`, rồi đọc cửa sổ dòng lệnh của ứng dụng |

## Cập nhật khi đã có ứng dụng

Không bắt buộc. Bản đang chạy tốt thì cứ dùng. Muốn cập nhật thì đóng các phiên Claude, Codex còn mở, đứng trong thư mục mã nguồn cũ, rồi:

1. `git fetch origin <SHA mới>`
2. `git -c core.longpaths=true checkout --detach <SHA mới>`
3. `.\apps\hardware-demo\personal.ps1 -Action Setup -Client <client đang dùng>`
4. Mở lại client bằng một phiên mới, dán câu ở "BƯỚC CUỐI".

Setup dựng bản mới cạnh bản cũ, thử nó trong một kho tạm, sao lưu kho thật, rồi mới chuyển. Hỏng ở bước nào thì trả về bản cũ. Hồ sơ đã xuất và mốc đã lưu không bị ghi lại.

**Lên bản vòng 10, bản nháp có tham số đã duyệt từ trước sẽ được hỏi duyệt lại một lần.** Lời duyệt nay đi kèm nguồn của từng số và các giả định, mà lời duyệt cũ chưa có hai thứ đó. Mốc đã lưu vẫn là đã duyệt và xuất ra đúng từng byte như cũ. Trước lần ghi đầu ở dạng mới, tệp dự án cũ được chép nguyên vào `backup/models` trong kho CAD3D.

**Từ vòng 10 lên 10.1, không phải duyệt lại gì.** Cơ cấu dựng từ đường vẽ ở vòng 10 chỉ có một lời nguồn cho cả đường; trang ghi như vậy cho tới khi có người khai từng đoạn, và khai thêm thì phải duyệt lại. Báo cáo chạy trục của vòng 10 không được đọc là đạt nữa: chạy lại để có bảng điều kiện đầy đủ.

**Từ vòng 10.1 lên 11, không phải duyệt lại gì.** Báo cáo chạy trục của vòng 10.1 mở được nhưng không được đọc là đạt theo luật mới: luật mới xét thêm hạn của từng vòng, bước bị hụt và phần chưa ai chấm. Chạy lại để có báo cáo mới; tệp cũ giữ nguyên.

### Tự sao lưu và phục hồi

Setup tự sao lưu trước khi đổi bản. Muốn có thêm một bản của riêng mình: tắt ứng dụng, đóng hẳn Claude và Codex, rồi chép cả thư mục kho sang chỗ khác. Đây là lệnh người dùng tự chạy, không phải của bộ cài:

```powershell
Copy-Item -Recurse "$env:LOCALAPPDATA\HardwareStudioAI\workspaces" "$HOME\HardwareStudio-sao-luu-$(Get-Date -Format yyyyMMdd-HHmmss)"
```

Mỗi lần chạy là một thư mục mới có ngày giờ, nằm trong thư mục người dùng của bạn. Để phục hồi, đừng chép đè: đổi tên `workspaces` hiện tại trước, rồi mới chép bản sao về đúng tên đó. Kho đặt chỗ khác bằng `HARDWARE_STUDIO_DATA` thì chép thư mục ấy.

**Rollback mở lại bản cũ cùng kho đã sao lưu lúc cập nhật**, không cho phần mềm cũ mở kho mà bản mới đã ghi. Việc làm sau lần cập nhật không mất: kho đó được đổi tên thành `workspaces-<giờ>`, và chạy Rollback lần nữa là quay về nó. Chạy Rollback bằng `personal.ps1` của commit mới, đừng checkout commit cũ rồi mới chạy. Đóng hẳn Claude và Codex trước: Windows không cho đổi tên kho đang mở.

## Bản đang chạy

Trang **Bản đang chạy** trong ứng dụng, và cuối phần in ra của Doctor, Verify, có cùng một báo cáo để chép và gửi: hai commit của bản đang cài, client đã chọn, hai MCP, khả năng đối chiếu trace, lần tự kiểm và lỗi gần nhất. Hai commit lấy từ biên nhận của bản cài, không phải từ commit đang checkout; không biết thì ghi "chưa xác định". Báo cáo không có đường dẫn, tên người dùng hay tên dự án.

## Gỡ

Chạy Disconnect, bấm "Tắt ứng dụng" trên trang, rồi đưa người dùng danh sách thư mục ở trên để họ tự xóa `versions`, `tools`, `HardwareStudioAI-build-…`. Giữ `workspaces` trừ khi người dùng nói rõ là bỏ dự án.

## Giới hạn

- Đã thử trên Windows Server 2025 của GitHub Actions, trong hồ sơ người dùng tạm, không đăng nhập client. Chủ dự án báo đã mở được ứng dụng trên máy của mình; chưa có báo cáo nào ghi rõ commit, client và phiên bản Windows của lần đó.
- Đã thử với Claude Code 2.1.358 và Codex CLI 0.180.0. Bản khác thì Doctor ghi chú.
- Claude Desktop: đã mở bản `.msix` chính thức trên máy thử và thấy nó giữ nguyên hai mục sau khi tắt và mở lại. Máy thử không đăng nhập nên **chưa ai thấy nó nạp và gọi hai máy chủ**. Chưa thử tab Code và Cowork.
- Ứng dụng không gọi mạng ngoài và không gọi AI. Khi bạn đưa ảnh bản vẽ cho Claude hay Codex thì chính client đó gửi ảnh cho nhà cung cấp của nó.
- Chưa duyệt thì chưa lưu mốc, chưa xuất được. Giới hạn của nút duyệt: [README của ứng dụng](apps/hardware-demo/README.md#duyệt-nằm-ở-cad3d).
