# Kết quả vòng 7

Ngày 24/12/2026 (UTC). Nhánh `claude/hardware-studio-demo`, không mở PR.

**Chưa có gói nào được khuyên dùng.** Gói vòng 6 bị Chrome trên máy người dùng chặn và chưa rõ nguyên nhân. Gói vòng 7 chỉ là bản cách ly để kiểm tra.

PASS chỉ ghi cho điều đã chạy và có link hoặc lệnh chạy lại. BLOCKED là chưa có điều kiện để thử, không phải đã thử và hỏng.

## Tóm tắt

| Phần | Trạng thái | Bằng chứng | Bước tiếp theo |
|---|---|---|---|
| Nguyên nhân Chrome chặn gói R6 | **CHƯA RÕ** | [Tài liệu điều tra](round7-download-investigation.md) | Chủ máy xem `chrome://downloads`, `chrome://policy`, Lịch sử bảo vệ. Không tải lại |
| Đối chiếu tĩnh gói R6 | PASS | [Lượt 51646408772](https://github.com/vansyson1308/labwired-core/actions/runs/51646408772): 1.613 tệp, không thấy điều gì lệch | Không. Đây không phải kết luận an toàn |
| Defender trên gói R6 | PASS, chỉ với chữ ký tại máy | Cùng lượt: engine 1.1.26110.10, chữ ký 1.467.152.0 | Không |
| Ứng dụng: chọn một client hoặc nhập tay | PASS, trừ phần cần CAD3D mới | [lượt 51650323332](https://github.com/vansyson1308/labwired-core/actions/runs/51650323332), phép `design` và `clients` | Xem dòng duyệt bên dưới |
| Gói vòng 7: đối chiếu tĩnh, Defender | PASS, chỉ với chữ ký tại máy | [lượt 51650323332](https://github.com/vansyson1308/labwired-core/actions/runs/51650323332), job "đối chiếu và quét" | Quét lại khi đổi byte |
| Gói vòng 7: thử trên Windows Server 2025 | PASS | [lượt 51650323332](https://github.com/vansyson1308/labwired-core/actions/runs/51650323332): `driver`, `design`, `cold`, `clients` | Windows Server không thay cho Windows 10/11 |
| Duyệt trên trang CAD3D, nối thật | PASS trên Linux với `0433f9f1`; trên Windows **chưa chạy** | Xem [mục CAD3D vòng 7](#cad3d-vòng-7). Gói Windows vẫn ghim `51fcfc20` | Ghim commit CAD3D được bàn giao, để CI chạy trên Windows |
| Nhập bản sao LightDock và chữ số | **FAIL** với `0433f9f1` | CAD3D khai nhập được, nhưng `api/docks/import` và `api/digits/import` trả 404. Nhập tấm thì PASS | Đã báo phía CAD3D. Phép thử giữ nguyên yêu cầu, chờ commit sau |
| Tải bằng Chrome trên Windows 10 và 11 | **BLOCKED** | Không có máy Windows 10/11. Tải qua API hay CI không được tính | Người được phép làm theo [danh mục kiểm](round7-chrome-checklist.md) |
| SmartScreen lúc mở | **BLOCKED** | Như trên | Chỉ làm sau khi tải hợp lệ |
| Chữ ký số | **BLOCKED**, UNSIGNED | `cad3d-mcp.exe`, `plate-studio.exe` chưa ký; `node.exe` có chữ ký hợp lệ của OpenJS Foundation | Chủ dự án quyết định danh tính nhà phát hành và hạ tầng ký. Không gửi khóa cho ai |
| Claude Code đã đăng nhập làm trọn bài | **BLOCKED** | Chưa có tài khoản và sự đồng ý dùng hạn mức | `thu-ai/HUONG-DAN-THU-AI.md`, với đúng một client |
| Codex CLI đã đăng nhập làm trọn bài | **BLOCKED** | Như trên | Như trên |
| So tốc độ hai client | **BLOCKED**, chưa có lượt nào | Bộ đo đã có và có phép thử | `thu-ai/so-sanh/HUONG-DAN-SO-SANH.md`, tối thiểu 3 lượt mỗi client mỗi ảnh |
| Giấy phép | `void` 1.0.2 đã bỏ; chưa có người có thẩm quyền xem | `LICENSES/CAN-XEM-LAI.txt`, `LICENSES/sbom.cdx.json` | Chủ dự án xem trước khi phát hành công khai |
| Chế tạo thật, bo thật | **BLOCKED** | Chỉ có mô phỏng firmware và hình danh nghĩa | Đối chiếu trên bo và xưởng |

## Đã làm gì

### Điều tra và quy trình gói

- Đối chiếu tĩnh gói R6 trong máy cách ly, không chạy tệp nào trong gói. Từng tệp được so với hai commit, gói npm và bản Node chính thức. Hai tệp `.exe` tự xây không dựng lại cho ra đúng từng byte được, nên nguồn của chúng dựa vào nhật ký dựng.
- Quy trình mới: dựng, đối chiếu và quét, rồi mới chạy thử. Defender không quét được thì ghi BLOCKED và phép thử không chạy.
- Ngoại lệ đã biết: `cad3d-mcp.exe` được chạy một lần trên máy dựng, trước khi quét, để hỏi nó có những khả năng nào.
- Không lượt nào tự giao gói. [Cổng giao](../.github/workflows/hardware-studio-giao.yml) cần đủ bằng chứng cho đúng một tệp ZIP và lời duyệt của người.
- `void` 1.0.2 vào engine qua `cortex-m`, một phụ thuộc khai mà không dùng. Đã bỏ. 155 câu trả lời của firmware không đổi một byte so với engine cũ, và phép hồi quy này chạy trong CI đóng gói.

### Ứng dụng

- Màn bắt đầu có Claude Code, Codex CLI và nhập tay. Chỉ kiểm client đã chọn cùng hai máy chủ MCP. Thiếu client kia là bình thường.
- Trước khi đưa lệnh cho client, ứng dụng nói ảnh sẽ gửi tới đâu và chờ đồng ý. Ứng dụng không tự sửa cấu hình của client.
- Nguồn của 13 số và lời duyệt được đọc từ CAD3D. Không còn đoán theo giá trị mặc định; không có dữ liệu thì ghi "chưa rõ". Ứng dụng không tự duyệt.
- CAD3D thiếu khả năng của vòng 7 thì vẫn xem, đo và so được, còn lưu mốc, xuất và tải hồ sơ bị khóa.
- Launcher chạy thẳng `node.exe` của gói trong cửa sổ nhìn thấy, không qua PowerShell. Đóng cửa sổ là tắt. Lý do là minh bạch, không phải để đổi kết quả bộ lọc.

### Bộ đo so sánh

Nằm ở `thu-ai/so-sanh/`, ngoài thư mục ứng dụng. Nó tạo kho riêng cho từng lượt, đo thời gian từng công cụ ở máy chủ, chấm 13 số và hình học, rồi xuất JSON, CSV và bảng đọc offline. Số lượt ít thì ghi "chưa đủ dữ liệu". Lượt chạy bằng SDK được ghi nhãn `sdk` và không tính là AI.

## Phép thử đã chạy

Trên Windows Server 2025, thư mục chỉ đọc, đường dẫn có tiếng Việt và dấu nháy, tường lửa chặn ba tệp chạy gọi ra ngoài. [lượt 51650323332](https://github.com/vansyson1308/labwired-core/actions/runs/51650323332), Lab `cc17aa70`, CAD3D `51fcfc20968c733d535ce93c4fe1d054bb70101f`, ZIP SHA-256 `82c9707b29bd038961a361794fe220f5d23e88c3c280a3068f5e671c8f06df81`.

| Phép thử | Kết quả |
|---|---|
| `driver` | 32 mẫu chữ số, 22 khung đèn, sửa một bit bị bắt đúng mẫu, mất tiến trình, thiếu hoặc sai ELF |
| `design` | Lập dự án, R1 còn nguyên sau R2, dời cụm B tới (16, 10) báo A.NE cắt B.NE, xung đột hai client, kho chỉ đọc, 808619, nhập bản sao tấm từ phiên cũ |
| `cold` | 30 lần mở nguội, không lần nào hỏng, trung vị 1.629 ms |
| `clients` | Thêm, kiểm, gỡ bằng PowerShell 5.1 và 7 với Claude Code 2.1.358 và Codex CLI 0.180.0, trong hồ sơ tạm. Không có AI nào chạy |
| Gọi ra ngoài | 0 lần ở cả bốn máy |
| `npm test` của ứng dụng | 72/72 trên Linux và trên Windows |
| Hồi quy firmware | 155/155 câu trả lời không đổi |

Trong phép `design`, R1 và R2 do phép thử lưu thẳng qua MCP của CAD3D cũ, vốn chưa đòi duyệt. Vì vậy nó chứng minh hình học, kho và việc ứng dụng khóa lại, **không** chứng minh luồng duyệt.

## CAD3D vòng 7

Commit `0433f9f1b223bbb2e7473902172cc53bdb5e9097`, nhánh `claude/round7-approval`, đẩy lúc 19:26 UTC. Đóng gói trọn bộ và chạy **trên Linux**, bấm nút duyệt thật trên trang CAD3D bằng Chromium. Người bấm là phép thử, không phải người.

| Điều kiểm | Kết quả |
|---|---|
| `cad_capabilities.contract` có đủ khả năng bắt buộc | PASS |
| Chưa duyệt thì ứng dụng và MCP đều không lưu được: `approval_required` | PASS |
| Duyệt xong lưu và xuất R1; sửa độ dày thành 8 mm thì phải duyệt lại: `stale_approval`; R2 xuất được, R1 giữ nguyên từng byte | PASS |
| Nguồn của từng số: được đưa vào, CAD tự điền, đã sửa. Còn đúng sau khi tắt, mở lại | PASS |
| Ảnh gốc gắn với dự án bằng SHA-256 của các byte | PASS |
| Mốc từ kho vòng 6 vẫn là chưa duyệt, không xuất được | PASS |
| Nhập bản sao LightDock và chữ số | **FAIL**, CAD3D trả 404 |
| `driver`, `cold` 5 lần, `clients` | PASS |
| Bộ đo so sánh, lượt SDK trên HS-06 và HS-07 | PASS về phần mềm. Không phải lượt AI |

Chưa ghim commit này vì hợp đồng của nó khai một khả năng chưa có.

Chạy lại khi có commit CAD3D mới:

```bash
echo SHA_ĐỦ_40_KÝ_TỰ > apps/hardware-demo/package/cad-sha.txt
```

Commit và đẩy lên nhánh thì CI tự dựng, đối chiếu, quét và thử. Phép `design` tự chuyển sang bấm nút duyệt thật khi hợp đồng có đủ khả năng.

## Lỗi đã gặp và đã sửa trong vòng này

- `README-VI.txt` của R6 khuyên chọn "Run anyway". Đó là hướng dẫn sai của tôi, đã bỏ và thay bằng: bị chặn thì dừng.
- Bản vẽ đã gỡ liên kết tự gắn lại theo mã trong tên dự án.
- Lượt quét Defender đầu tiên hỏng do kịch bản đọc nhầm thư mục `CurrentVersion`. Đã sửa và quét lại.
- Phép thử lệnh Codex trên PowerShell hỏng ở lượt 51646834789 vì PowerShell nuốt mất `--` không có nháy. Chỉ phép thử sai; lệnh in cho người dùng không bị. Đã sửa và chạy lại cả lượt.

## Lỗi có sẵn, không sửa trong vòng này

`cargo test --locked -p labwired-wasm`: 208 đạt, 4 hỏng, 11 bỏ qua. Bốn phép hỏng cũng hỏng trên mã chưa sửa: hai phép ESP32 trong `mechanical.rs`, hai phép `playground_secure_boot_repro` do máy này thiếu bộ dịch firmware.
