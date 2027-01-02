# Vòng 7: Chrome chặn tệp Hardware Studio AI R6

**Khuyến nghị hiện hành: không mở, không chạy gói R6, kể cả bản đã giải nén từ trước. Giữ nguyên bảo vệ của Chrome và Windows. Chưa có bản thay thế nào được khuyến nghị tải.**

Nguyên nhân: **chưa xác định**. Tài liệu này chưa kết luận gói an toàn, chưa kết luận gói có mã độc, và chưa kết luận Chrome báo nhầm.

## Sự cố

| | |
|---|---|
| Tệp | `Hardware-Studio-AI-win-x64.zip`, 56.010.041 byte |
| SHA-256 | `e195548ccaeb614bec9433b107c0acd33b5d367486f7018e30071e5692b613ca` |
| Lượt dựng | [51562254471](https://github.com/vansyson1308/labwired-core/actions/runs/51562254471), artifact 17759418945, 24/12/2026 |
| Nguồn | labwired-core `caa6fbb5897d792d12e32c2c05f1676d99b0db86`, cad3d `51fcfc20968c733d535ce93c4fe1d054bb70101f` |
| Điều chủ dự án thấy | Chrome ghi nguyên văn “Tệp này có chứa nội dung nguy hiểm”, lúc tải, trước khi mở ZIP |

Artifact cũ được giữ nguyên làm bằng chứng. Không tải lại trên máy người dùng và không gửi mẫu cho dịch vụ nào.

SHA-256 trùng chỉ cho biết tệp không đổi trên đường đi. Nó không cho biết nội dung có an toàn hay không.

## Bốn lớp bảo vệ khác nhau

| Lớp | Lúc nào | Xét điều gì, theo tài liệu của hãng | Đã quan sát với R6 | Chưa rõ |
|---|---|---|---|---|
| Chrome Safe Browsing | Khi tải xong | Google nêu các nhóm: nguy hiểm, đáng ngờ, chưa xác minh, không an toàn ([Google](https://support.google.com/chrome/answer/6261569?hl=vi)) | Bị chặn, câu chữ như trên | Chrome xếp vào nhóm nào; do nội dung tệp, địa chỉ tải hay độ phổ biến; bản Chrome, mức bảo vệ đang bật |
| Microsoft Defender SmartScreen | Khi chạy tệp tải về | Danh tiếng của nhà phát hành và của đúng mã băm; tệp chưa ký phải tích lũy lại ở mỗi bản ([Microsoft](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation)) | Chưa tới bước này | Toàn bộ |
| Defender hoặc phần mềm diệt virus khác | Khi ghi, mở hoặc quét tệp | Chữ ký nhận diện, hành vi, hỏi đám mây | Không có thông báo nào được ghi lại | Máy đó dùng phần mềm nào. Kết quả quét trong máy cách ly: xem bảng dưới |
| Chính sách của máy hoặc tổ chức | Bất kỳ lúc nào | Quy định do quản trị viên đặt | Không có dữ liệu | Máy có bị quản lý không |

Chrome có thể nhờ phần mềm diệt virus trên máy kiểm tệp tải về, nên chỉ nhìn câu thông báo thì chưa tách được lớp 1 với lớp 3. Muốn tách, cần nội dung trang `chrome://downloads`, `chrome://policy` và nhật ký Lịch sử bảo vệ của Windows, do chính chủ máy xem. Không cần tải lại tệp.

Không quy nguyên nhân cho việc chưa ký số, tệp `.cmd`, PowerShell hay GitHub: chưa có chứng cứ cho điều nào trong số đó.

## Chuỗi nguồn gốc của R6

| Bước | Đầu vào | Kiểm được bằng |
|---|---|---|
| Job Linux dựng engine `.wasm` | labwired-core, Rust và `wasm-pack` 0.13.1 theo lockfile | artifact `tu-linux` cùng lượt |
| Job Windows dựng `cad3d-mcp.exe`, `plate-studio.exe` | cad3d, `cargo build --release --locked`, rustc 1.99.0 | mã trong `release-manifest.json` và nhật ký. Không dựng lại cho ra đúng từng byte được |
| `node.exe` 22.24.0 | ZIP chính thức của nodejs.org, SHA-256 ghim trong `build.mjs` | nodejs.org và chữ ký Authenticode |
| 92 gói npm | `npm ci --ignore-scripts` theo `package-lock.json` | registry.npmjs.org, mã `integrity` |
| Mã và tài liệu | hai commit | `git show`, từng byte |
| Nén bằng `tar.exe` của Windows | `Hardware-Studio-AI/`, `thu-ai/` | ZIP trung gian `goi-chua-kiem` |

Máy dựng là runner của GitHub, ảnh `win25-vs2026` 20261213.340.1. Workflow chỉ có quyền đọc, không có bí mật, không giữ token sau checkout, và mọi action được ghim bằng SHA.

`node.exe` trong R6 có SHA-256 `f691be7921d1e32d13307f3ed4ef16958d2ea36b69586c5a51043cbd220ca825`. Tôi tải lại ZIP chính thức từ nodejs.org ngày 24/12/2026 và tính ra đúng mã đó.

## Gói R6 làm gì khi chạy

Kê ra để người xem xét biết, không phải lời giải thích cho cảnh báo.

- `Start-Hardware-Studio.cmd` gọi `powershell.exe -WindowStyle Hidden` để mở `node.exe` không có cửa sổ. **Đã bỏ trong mã vòng 7:** tệp `.cmd` chạy thẳng `node.exe` của gói trong cửa sổ nhìn thấy; đóng cửa sổ là tắt ứng dụng. Lý do là để người dùng thấy cái gì đang chạy, không phải để đổi kết quả của bộ lọc.
- `node.exe` mở hai tiến trình `cad3d-mcp.exe` và một luồng chạy firmware. Khi người dùng bấm, nó chạy `plate-studio.exe`.
- Mở trình duyệt bằng `rundll32 url.dll,FileProtocolHandler` với địa chỉ `http://127.0.0.1`.
- Trước khi tự tắt, gọi `tasklist.exe` và `netstat.exe` để xem còn ai dùng kho không.
- Khi người dùng bấm “Hỏi client”, gọi `cmd.exe /c claude …` hoặc `codex …` với tham số cố định.
- Chỉ nghe ở `127.0.0.1`. Ghi vào `%LOCALAPPDATA%\HardwareStudioAI`. Không đòi quyền quản trị, không ghi registry, không tự khởi động cùng Windows. Trên Windows Server, R6 có 0 lần thử gọi ra ngoài.
- `thu-ai\Thu-Bang-Chung.cmd` chạy `node.exe` của gói với kịch bản đọc kho, và chỉ đọc nhật ký AI khi người dùng tự đưa đường dẫn.

`README-VI.txt` của R6 hướng dẫn chọn “Run anyway” khi mã SHA-256 khớp. **Hướng dẫn đó sai** và không áp dụng nữa.

## Kết quả đối chiếu tĩnh và quét R6

Workflow [`hardware-studio-r6-tinh.yml`](../.github/workflows/hardware-studio-r6-tinh.yml) làm việc này trên máy của GitHub, không chạy tệp nào trong gói. Defender đã tắt gửi mẫu và tắt hỏi đám mây trước khi quét, có đối chứng bằng tệp thử EICAR.

| Phép kiểm | Kết quả |
|---|---|
| Đúng tệp đã giao; trùng ZIP trung gian | Đúng: 56.010.041 byte, SHA-256 `e195548c…13ca`, trùng từng byte |
| Cấu trúc ZIP: đường dẫn, tên trùng, liên kết, dữ liệu thừa | Không thấy gì lạ trong 1.613 tệp |
| Mọi tệp, cả `thu-ai`, có nguồn khai báo | Có. Ba tệp PE, hai tệp `.cmd`, một `.wasm`; 51 tệp ELF là firmware AVR cho bài mẫu, không phải tệp chạy của Windows |
| So từng byte với git, npm, nodejs.org | Khớp git 117, npm 1.484, nodejs.org 2, job Linux cùng lượt 4. Sáu tệp chỉ có mã lúc dựng, gồm hai tệp `.exe` tự xây |
| Chữ ký của `node.exe`; trạng thái ký của hai tệp tự xây | `node.exe` hợp lệ, OpenJS Foundation, có dấu thời gian. `cad3d-mcp.exe` và `plate-studio.exe`: **chưa ký** |
| Defender: phiên bản engine, chữ ký nhận diện | Sản phẩm 4.18.26100.4, engine 1.1.26110.10, chữ ký 1.467.152.0 ngày 24/12/2026. Bảo vệ thời gian thực của máy CI đang tắt sẵn; đây là quét theo lệnh. Nhật ký Windows không cấp ID lần quét |
| Defender: ZIP và cây giải nén | Không phát hiện, mã 0 cả hai. Đối chứng: EICAR bị bắt cả khi nằm trong ZIP, tệp chữ thường thì không |

Defender không thấy gì cũng chỉ nói về bộ chữ ký trên máy đó vào lúc đó. Nó không giải thích được cảnh báo của Chrome.

Lượt chạy: [51646408772](https://github.com/vansyson1308/labwired-core/actions/runs/51646408772), 24/12/2026. Điều này **không** chứng minh gói an toàn và **không** chứng minh Chrome báo nhầm. Hai tệp `.exe` tự xây không dựng lại cho ra đúng từng byte được, nên nguồn của chúng dựa vào nhật ký của lượt dựng.

## Quy trình của bản mới

1. `build.mjs` ghi nguồn của từng tệp khi chép vào gói. Tệp không rõ nguồn thì dừng dựng. Báo cáo nằm ngoài ZIP: `danh-muc-tep.json`, `SHA256SUMS` và bảng thành phần `sbom.cdx.json` (CycloneDX 1.6).
2. Artifact `cach-ly-chua-duyet` chỉ để kiểm tra, không phải bản mời tải.
3. Job đối chiếu so lại từng nguồn, xem chữ ký, quét Defender. Không đạt hoặc không quét được thì gói **không được chạy thử**.
4. Đạt rồi mới chạy thử trên bốn máy Windows Server khác.
5. [`gate.mjs`](../apps/hardware-demo/package/gate.mjs) đọc [`phan-phoi.json`](../apps/hardware-demo/package/phan-phoi.json). Bản dùng thử chỉ được giao khi mọi bằng chứng nói về đúng một SHA-256 và có người duyệt.

Có một ngoại lệ của thứ tự trên: lúc dựng, `cad3d-mcp.exe` vừa dịch được chạy một lần trên chính máy dựng để hỏi nó có những khả năng gì.

## Ký số: UNSIGNED

`cad3d-mcp.exe` và `plate-studio.exe` chưa ký. Phát hành công khai bị chặn cho tới khi có:

- Danh tính nhà phát hành hợp lệ, là cá nhân hoặc tổ chức đã được nhà cung cấp chứng thư xác minh. Chủ dự án tự đứng tên và tự giữ khóa trong dịch vụ ký hoặc thiết bị phần cứng. Không gửi khóa cho ai, không đưa khóa vào repo hay workflow.
- Bước ký SHA-256 kèm dấu thời gian RFC 3161, đặt trong job đóng gói **trước khi nén**. Chỉ ký hai tệp tự xây; `node.exe` giữ nguyên chữ ký của OpenJS Foundation.
- Mọi phép đối chiếu, quét và chạy thử làm trên tệp đã ký. `audit-windows.ps1` đã từ chối chữ ký sai, chữ ký thiếu dấu thời gian, và `node.exe` mất chữ ký gốc.

Chữ ký không bảo đảm Chrome hay SmartScreen chấp nhận. Microsoft ghi rằng danh tiếng tích lũy dần, chứng thư EV cũng không còn được bỏ qua ngay.

Tệp `.cmd` không mang được chữ ký Authenticode. Khi có chứng thư, nên thay nó bằng một launcher `.exe` nhỏ được ký, để Windows hiện tên nhà phát hành. Trước lúc đó, thêm một `.exe` chưa ký không làm rõ hơn điều gì.

## Nếu có phát hiện, hoặc nghi báo nhầm

- Có phát hiện: dừng phân phối, giữ nguyên tệp trong artifact, xác định đúng thành phần, sửa ở nguồn rồi dựng lại từ đầu. Không đổi định dạng, đổi tên hay thử nhiều biến thể để xem bản nào lọt.
- Nghi báo nhầm: chuẩn bị SHA-256, lượt dựng, danh mục tệp, bảng thành phần, kết quả quét và ảnh cảnh báo. **Chủ dự án quyết định** có gửi cho Google hay Microsoft không. Chưa có gì được gửi.

Bước tiếp theo cần người: [danh sách kiểm bằng Chrome](round7-chrome-checklist.md), chỉ làm với bản mới đã qua đối chiếu và quét.
