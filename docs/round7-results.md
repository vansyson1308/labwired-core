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
| Ứng dụng: chọn một client hoặc nhập tay | PASS | [lượt 51665000418](https://github.com/vansyson1308/labwired-core/actions/runs/51665000418), phép `design` và `clients` | Người thật dùng thử, sau khi có gói được duyệt |
| Gói vòng 7: đối chiếu tĩnh, Defender | PASS, chỉ với chữ ký tại máy | [lượt 51665000418](https://github.com/vansyson1308/labwired-core/actions/runs/51665000418), job "đối chiếu và quét" | Quét lại khi đổi byte |
| Gói vòng 7: thử trên Windows Server 2025 | PASS | [lượt 51665000418](https://github.com/vansyson1308/labwired-core/actions/runs/51665000418): `driver`, `design`, `cold`, `clients` | Windows Server không thay cho Windows 10/11 |
| Duyệt trên trang CAD3D, nối thật | PASS trên Linux và Windows Server, với CAD3D `d00a74f0` | Phép `design` của cùng lượt, xem [mục CAD3D vòng 7](#cad3d-vòng-7) | Phép thử bấm nút duyệt, chưa có người dùng thật nào thử |
| Nhập bản sao tấm, LightDock và chữ số từ kho vòng 6 | PASS trên Linux và Windows Server | Phép `design` của cùng lượt | Không |
| CAD3D trong gói | Đã bàn giao: `d00a74f0` | Theo phía CAD3D, [CI của họ](https://github.com/vansyson1308/cad3d/actions/runs/51664481433) đạt 11/11 việc. Phiên này không có quyền đọc lượt đó | Không |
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
- `package/phan-phoi.json` đã chọn lượt 51665000418 và ghi bốn bằng chứng do máy làm. Chrome, chữ ký, giấy phép, hai lượt AI và lời duyệt vẫn trống, nên cổng giao vẫn đóng. Không lượt nào tự giao gói. [Cổng giao](../.github/workflows/hardware-studio-giao.yml) cần đủ bằng chứng cho đúng một tệp ZIP và lời duyệt của người.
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

Trên Windows Server 2025, thư mục chỉ đọc, đường dẫn có tiếng Việt và dấu nháy, tường lửa chặn ba tệp chạy gọi ra ngoài. [lượt 51665000418](https://github.com/vansyson1308/labwired-core/actions/runs/51665000418), Lab `ae5ec00ca1f80f5450fe98c6258b37389534cd78`, CAD3D `d00a74f0e853962c9279cf63812d5aa567ff0f5a`, ZIP 56.691.973 byte, SHA-256 `296c0c21cc1a45438937da9bbdc19aef85d9171b7b1704edd7dd8431b9600476`. Defender: engine 1.1.26110.10, chữ ký 1.467.152.0.

| Phép thử | Kết quả |
|---|---|
| `driver` | 32 mẫu chữ số, 22 khung đèn, sửa một bit bị bắt đúng mẫu, mất tiến trình, thiếu hoặc sai ELF |
| `design` | Lập dự án, chưa duyệt thì không lưu được, duyệt trên trang CAD3D, R1 còn nguyên sau R2, dời cụm B tới (16, 10) báo A.NE cắt B.NE, xung đột hai client, kho chỉ đọc, 808619, nhập bản sao tấm, đèn, chữ số từ kho vòng 6 |
| `cold` | 30 lần mở nguội, không lần nào hỏng, trung vị 1.659 ms |
| `clients` | Thêm, kiểm, gỡ bằng PowerShell 5.1 và 7 với Claude Code 2.1.358 và Codex CLI 0.180.0, trong hồ sơ tạm. Không có AI nào chạy |
| Gọi ra ngoài | 0 lần ở cả bốn máy |
| `npm test` của ứng dụng | 72/72 trên Linux và trên Windows |
| Hồi quy firmware | 155/155 câu trả lời không đổi |

Người bấm nút duyệt trong phép `design` là chương trình thử, không phải người.

## CAD3D vòng 7

Commit `d00a74f0e853962c9279cf63812d5aa567ff0f5a`, nhánh `claude/round7-approval`.

- `0433f9f1` khai nhập được LightDock và chữ số nhưng trả 404. Không được ghim. Phía CAD3D xác nhận là lỗi của họ và đã sửa.
- `1136db53` đạt trọn trên Windows ở [lượt 51657975285](https://github.com/vansyson1308/labwired-core/actions/runs/51657975285).
- `d00a74f0` thay cho nó sau một lượt soát độc lập của phía CAD3D: theo họ, mười lỗi quanh bước duyệt, chín đã sửa, một là giới hạn. Mọi phép thử dưới đây đã chạy lại với bản này.

Dữ liệu đi một chiều, theo phía CAD3D: tấm đã lưu bằng bản này thì bản vòng 6 từ chối mở, nhưng không làm hỏng tệp.

Giới hạn của bước duyệt, theo hợp đồng của CAD3D:

- AI đi qua MCP không duyệt được. Một chương trình có quyền chạy lệnh hoặc điều khiển trình duyệt thay người dùng thì bấm được nút đó.
- Trên máy dùng chung, chương trình của tài khoản hệ điều hành khác đang chạy cùng lúc cũng gửi được lời duyệt.

| Điều kiểm | Linux | Windows Server |
|---|---|---|
| `cad_capabilities.contract` có đủ khả năng bắt buộc | PASS | PASS |
| Chưa duyệt thì ứng dụng và MCP đều không lưu được: `approval_required` | PASS | PASS |
| Duyệt xong lưu và xuất R1; sửa độ dày thành 8 mm thì phải duyệt lại: `stale_approval`; R2 xuất được, R1 giữ nguyên từng byte | PASS | PASS |
| Nguồn của từng số: được đưa vào, CAD tự điền, đã sửa. Còn đúng sau khi tắt, mở lại | PASS | PASS |
| Ảnh gốc gắn với dự án bằng SHA-256 của các byte | PASS | PASS |
| Nhập bản sao tấm, LightDock, chữ số từ kho vòng 6: mốc giữ mã nội dung, tệp cũ không đổi, tệp hỏng bị từ chối | PASS | PASS |
| Mốc tấm vòng 6 vẫn là chưa duyệt, không xuất được | PASS | PASS |
| Mở thẳng một bản chép của kho vòng 6 bằng CAD3D mới: đọc đủ, tệp không đổi | PASS | Chưa chạy |
| Mạch Lab và CAD3D thật, luồng đèn và luồng chữ số (`integration:real`, `integration:digit`) | PASS | Chưa chạy |
| Bộ đo so sánh, lượt SDK trên HS-06 và HS-07 | PASS về phần mềm, không phải lượt AI | Chưa chạy |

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
