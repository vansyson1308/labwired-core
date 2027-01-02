# Hardware Studio AI: tiến độ

Phạm vi: Mạch Lab (`apps/machlab`), tín hiệu đèn cho CAD3D và MCP. Cập nhật 24/12/2026. Chỉ ghi "đạt" khi có lệnh chạy lại được.

| Mốc | Nhánh | PR | Trạng thái |
|---|---|---|---|
| Lát cắt dọc đầu tiên, QC vòng 1 | `claude/great-turing-bk45cm` | [PR 1](https://github.com/vansyson1308/labwired-core/pull/1) | Đạt, CI xanh, chờ người gộp |
| A. Hỏi lại khi mơ hồ, báo giới hạn thời gian | `claude/machlab-light-trace` | [PR 2](https://github.com/vansyson1308/labwired-core/pull/2) | Đạt trên máy, CI xem thẻ Checks |
| B. Xuất tín hiệu PB5 | `claude/machlab-light-trace` | [PR 2](https://github.com/vansyson1308/labwired-core/pull/2) | Đạt trên máy, CI xem thẻ Checks |
| C. MCP qua STDIO | `claude/machlab-mcp` | [PR 3](https://github.com/vansyson1308/labwired-core/pull/3) | Đạt, CI xem thẻ Checks |
| D. Hai MCP thật với nhau | `claude/machlab-mcp` | [PR 3](https://github.com/vansyson1308/labwired-core/pull/3) | **Đạt với CAD3D thật**, Linux; CI xem thẻ Checks |
| E. MORPH ONE, một chữ số bảy đoạn | `claude/machlab-morph-one` | [PR 4](https://github.com/vansyson1308/labwired-core/pull/4), nháp | Đạt với CAD3D thật `162f58f4`; CI xem thẻ Checks |
| F. Bản xem thử Windows x64 | `claude/hardware-studio-demo`, từ nhánh E | Chưa mở PR, theo đặc tả vòng 5 | **Đạt trên Windows Server 2025** ở `afff4562`; chưa thử Windows 10, 11 và máy trường học |
| G. Thiết kế từ bản vẽ, một kho chung, nối Claude Code và Codex | `claude/hardware-studio-demo` | Không mở PR, theo đặc tả vòng 6 | **ĐÃ RÚT KHUYẾN NGHỊ DÙNG.** Phép thử đạt trên Windows Server 2025 ở `caa6fbb5` với CAD3D `51fcfc20`, nhưng Chrome trên máy người dùng chặn tệp tải về |
| H. Điều tra gói bị chặn, dùng trọn với một client, so sánh hai client | `claude/hardware-studio-demo` | Không mở PR, theo đặc tả vòng 7 | Xem [kết quả vòng 7](round7-results.md) |

PR của A và B nhắm vào nhánh của PR 1; PR của C và D nhắm vào nhánh A và B; PR của E nhắm vào nhánh C và D. Thứ tự gộp: A/B, C/D, E, sau PR 1. Không gộp tự động.

## A. Trải nghiệm giáo viên

| Câu | Trước (`ccbe880d`) | Sau |
|---|---|---|
| Công nghệ 8 đèn tự bật khi trời tối | Lớp trống, không báo, dựng được | Hỏi "lớp 8 hay 8 đèn?", chặn tới khi trả lời |
| Lớp 8 đèn tự bật khi trời tối sau 5 giây | Không báo, dựng được | Báo chưa mô phỏng thời gian, chặn tới khi xác nhận |
| lớp 8 máy bơm chạy khi đất khô | Lớp trống, không báo | Lớp 8 |
| lớp 7 lắp 8 đèn | Không báo | Báo bài chỉ có một thiết bị |

Hai dòng cuối là lỗi cùng loại, tìm thấy khi sửa.

```bash
cd apps/machlab && node --test test/pham-vi.test.mjs test/interpret.test.mjs
```

```bash
cd apps/machlab && node --test browser-test/pham-vi.test.mjs
```

## B. Tín hiệu PB5

```bash
cd apps/machlab && npm run export:light-trace
```

```bash
cd apps/machlab && node --test test/light-trace.test.mjs browser-test/tin-hieu.test.mjs
```

- Tệp trình duyệt lưu giống từng byte với tệp dòng lệnh.
- Đổi bất kỳ đầu ra nào trong 11 mẫu, lệnh kiểm đều chỉ đúng mẫu bị đổi.
- Hợp đồng: [`apps/machlab/tests/contracts/light-trace-v1`](https://github.com/vansyson1308/labwired-core/tree/claude/machlab-light-trace/apps/machlab/tests/contracts/light-trace-v1).

## C. MCP

```bash
cd apps/machlab/mcp && npm ci && npm test
```

- Sáu công cụ `lab_*`. Kết quả và mã băm giống dòng lệnh, kiểm bằng client viết tay qua tiến trình thật.
- Đã thử thêm: SDK MCP của Python 2.3.0 gọi được công cụ; Claude Code 2.1.357 báo Connected. Codex 0.180.0 mới nhận cấu hình.
- Lí do không dùng `@labwired/mcp`: [`apps/machlab/mcp/README.md`](https://github.com/vansyson1308/labwired-core/blob/claude/machlab-mcp/apps/machlab/mcp/README.md).

## D. Hai MCP thật

Hai tiến trình STDIO trong cùng một lần: `server.mjs` của repo này và `cad3d-mcp` dựng bằng cargo từ checkout của `cad3d`. Đèn đọc từ `led.on` của `cad_light_frame`, 11 mẫu × 2 cấu hình.

| Ngày | LabWired | CAD3D | Phép kiểm | Kết quả |
|---|---|---|---|---|
| 23/12/2026 | `7b3390f5` | `db9f72d` | Kịch bản cũ | `skipped`: `cad_capabilities` chưa khai `hsa.light-trace` |
| 23/12/2026 | `e56552c5` | `17d37d3f` | `lightdock-qc.mjs` của QC, nguyên bản | `passed`, 22 khung |
| 23/12/2026 | `f7dc6979` | `17d37d3f` | `two-servers.mjs --require-real` và `lightdock-qc.mjs` | `passed`, 22 khung, 10 ảnh, 44 ca bị từ chối |
| 23/12/2026 | `e4c4eb3e` | `17d37d3f` | Như trên, CI [Linux và Windows](https://github.com/vansyson1308/labwired-core/actions/runs/51372579204) | `passed` cả hai hệ |
| 23/12/2026 | `e4c4eb3e` | `8967f047` | Như trên, và `labwired.mjs` của repo CAD3D; Linux, chạy trên máy | `passed` cả ba phép kiểm |
| 24/12/2026 | `f8b7b280` | `162f58f4` | Như trên; Linux, chạy trên máy | `passed` cả ba phép kiểm |

| Mẫu | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Mức sáng | 80 | 49 | 51 | 48 | 52 | 20 | **51** | 49 | 52 | 48 | 80 |
| LED ở CAD, 50/50 | 0 | 1 | 0 | 1 | 0 | 1 | **0** | 1 | 0 | 1 | 0 |
| LED ở CAD, 40/60 | 0 | 0 | 0 | 0 | 0 | 1 | **1** | 1 | 1 | 1 | 0 |

```bash
cd apps/machlab/mcp && npm run integration:real -- --cad-checkout /duong/dan/cad3d --out out/hai-mcp
```

Lỗi đã sửa trong vòng này:

- **Đạt giả.** Kịch bản cũ tìm `outputs` ở bất kỳ đâu trong câu trả lời, nên CAD chỉ cần dội lại tệp nhập là đạt. Nay một máy chủ như vậy bị `failed`.
- **Hai bên đọc khác nhau.** Mạch Lab nhận `80.0`, `8e1`, `-0`, khóa lặp và BOM; CAD3D từ chối. Nay cùng từ chối. Hợp đồng v1 không đổi.
- Kịch bản cũ chuyển nguyên `process.env` cho hai tiến trình. Nay chỉ chuyển biến hệ thống cần thiết.

CAD nhận tệp bị sửa nếu SHA cũng được tính lại, vì tệp đó nguyên vẹn. Chỉ `lab_verify_trace` phát hiện, do chạy lại firmware.

## E. MORPH ONE, một chữ số bảy đoạn

Thử nghiệm, ngoài danh mục bài học và ngoài bản web. Chi tiết: [`apps/machlab/morph-one`](../apps/machlab/morph-one/README.md). Hợp đồng: [`segment-trace-v1`](../apps/machlab/tests/contracts/segment-trace-v1/README.md).

```bash
cd apps/machlab && npm run export:segment-trace && node --test test/segment-trace.test.mjs
```

- Firmware thật cho đúng vector của đặc tả: `63 6 91 79 102 109 125 7 127 111 63`. Thêm chuỗi ngược, hai số 8 liền nhau và mọi cặp chữ số.
- Bảy đoạn nằm trên hai cổng, nên đoạn g đổi muộn một chu kỳ. Mạch Lab chỉ chụp sau khi firmware xác nhận.
- Đảo từng đoạn trong firmware: tín hiệu ghi đúng cái sai, chứng tỏ mã JavaScript không thay mức chân bằng bảng.
- Engine hỗ trợ đủ `PD2`..`PD7` và `PB0`; không cần đổi chân trong hợp đồng.

| Ngày | LabWired | CAD3D | Phép kiểm | Kết quả |
|---|---|---|---|---|
| 23/12/2026 | `e4c4eb3e` | `17d37d3f`, `8967f047` | `npm run integration:digit` | `skipped`: CAD chưa có `cad_create_digit`, `cad_import_segment_trace`, `cad_digit_frame` |
| 24/12/2026 | `f8b7b280` | `162f58f4` | `npm run integration:digit`, bản cũ, chưa đọc điểm ảnh | `passed`, 26 khung |
| 24/12/2026 | `f8b7b280` | `162f58f4` | `morph.mjs` của CAD3D, rồi `verify_morph.py --full` | `passed`: 26 ảnh MCP và 26 ảnh trang, 52/52 mã băm ảnh đúng |

Kịch bản sau các lần trên: đọc từng thanh bằng điểm ảnh, thêm chuỗi `8 0 8 6 1 9`, sửa một bit ở mẫu 7 với SHA tính lại, và 77 tệp trái hợp đồng (45 của CAD3D, 32 của Mạch Lab). Kết quả ở commit mới xem mô tả của PR 4, vì tệp này không thể ghi SHA của chính nó.

Mã SHA-256 của tín hiệu do CAD3D lưu khác tín hiệu do CI của Mạch Lab tạo, vì `engineSha256` ghi trong tệp khác nhau: hai bản dựng WebAssembly không giống nhau từng byte. `digits` và `masks` giống nhau. Không sửa tệp nào cho khớp.

## F. Bản xem thử Windows x64

Một ZIP: giải nén, bấm đúp, gõ dãy số, xem bảy thanh lật theo firmware. Chi tiết: [`apps/hardware-demo`](../apps/hardware-demo/README.md).

Lượt CI [51503261624](https://github.com/vansyson1308/labwired-core/actions/runs/51503261624), 24/12/2026, `afff4562294335a8240ba3df99a6538a3fd6f7de` với CAD3D `162f58f4`. Máy mở gói không có mã nguồn; ứng dụng chạy với PATH chỉ có thư mục của Windows; thư mục "Phòng STEM 8" bị cấm ghi; ba tệp `.exe` bị tường lửa chặn gọi ra ngoài. Cấm ghi và chặn mạng đều có phép đối chứng.

| Phép kiểm trên gói | Kết quả |
|---|---|
| Ba bài bắt buộc (26 mẫu) và `808619` | 32/32 đúng, đọc cả bằng điểm ảnh |
| Đèn, hai cấu hình | 22/22 đúng; mẫu 3 và 7 cùng 51, 40/60 cho tắt rồi sáng |
| Sửa một bit ở mẫu 7 | Firmware chỉ mẫu 7; SHA cũ thì bị từ chối |
| Đổi dự án, mở hai lần, mất CAD3D, tắt ngang, tự tắt, trình duyệt mặc định | Đạt, không còn tiến trình |
| Thiếu ELF, ELF sai mã | Báo đúng tệp, không chạy |
| Mạng | 31 kết nối ghi được đều trong máy; 0 lần thử gọi ra ngoài |
| `npm test`, gồm 100 cặp chữ số và khung bị xé giữa hai cổng | 36/36 trên Linux và Windows |

Các lượt trước đều đỏ ở job mở gói: `51492160065` và `51495974418` do lỗi kịch bản kiểm thử, `51499774377` do đếm nhầm trang `edge://` là mạng. Lượt `51499774377` cũng cho thấy trang hiện sau 12 đến 18 giây. Nguyên nhân là `New-Object` trong tệp `.cmd`: riêng lệnh đó mất 22 đến 30 giây trên máy thử, còn `[Type]::new()` mất 0,2 giây.

Thời gian máy tính trên máy Windows của GitHub, mili giây, không phải thời gian vật lý:

| Bước | p50 | p95 |
|---|---|---|
| Mở tới khi sẵn sàng, lần đầu (1 lần) | 1.798 | |
| Mở tới khi sẵn sàng, các lần sau (2 lần) | 2.023 | 2.838 |
| Firmware chữ số (5 lần) | 34 | 367 |
| Chạy lại để kiểm (5 lần) | 16 | 32 |
| CAD3D nhận tín hiệu (5 lần) | 4 | 4 |
| Một khung chữ số có ảnh (38 khung) | 437 | 489 |
| Một khung đèn có ảnh (22 khung) | 423 | 434 |

Với không quá 5 lần đo, p95 chính là lần chậm nhất. Trang hiện sau 0,6 đến 0,8 giây. ZIP 52,6 MB, giải nén 140 MB, 1.596 tệp.

Chưa thử: Windows 10 và 11, hộp thoại SmartScreen khi bấm đúp tệp tải về, máy bị quản trị chặn PowerShell, máy hoàn toàn chưa cài gì (máy của GitHub có sẵn công cụ, ứng dụng không dùng tới).

Engine của các lượt trên có 1.484 byte trích từ boot ROM của ESP32. Từ `2c586032`, `npm run engine` dịch không kèm đoạn đó, dò lại tệp `.wasm` và dừng nếu còn thấy. Việc còn lại trước khi phát hành công khai: [`CAN-XEM-LAI.txt`](../apps/hardware-demo/package/CAN-XEM-LAI.txt).

## G. Thiết kế từ bản vẽ, một kho chung

> **Không dùng gói của vòng này.** Chrome trên máy người dùng chặn nó với câu "Tệp này có chứa nội dung nguy hiểm". Chưa biết nguyên nhân. Bảng dưới đây chỉ nói phần mềm chạy đúng trên máy của GitHub, không nói tệp an toàn. Xem [bản điều tra](round7-download-investigation.md).

Kho thiết kế nằm ở `%LOCALAPPDATA%\HardwareStudioAI\workspaces\v1\cad`, tách khỏi phiên. Ứng dụng, trang CAD3D và hai client AI mở cùng kho đó bằng cùng một lệnh `cad3d-mcp --data-dir`. Bài mẫu và phép tự kiểm có kho riêng trong phiên.

Lượt CI [51562254471](https://github.com/vansyson1308/labwired-core/actions/runs/51562254471), 24/12/2026, `caa6fbb5897d792d12e32c2c05f1676d99b0db86` với ứng viên CAD3D `51fcfc20968c733d535ce93c4fe1d054bb70101f`. ZIP mở trên bốn máy Windows Server 2025 không có mã nguồn; thư mục cấm ghi, tên tiếng Việt, PATH tối giản, ba tệp `.exe` bị chặn gọi ra ngoài.

| Phép thử trên gói | Kết quả |
|---|---|
| `design.mjs`: HS-06, biến thể HS-07, hai tiến trình MCP độc lập cùng trang, tắt mở lại, xung đột, kho chỉ đọc, 808619 sang CAD3D | Đạt |
| `cold.mjs`: 30 lần mở, mỗi lần tiến trình mới và kho mới | 0 lỗi; p50 1.376 ms, p95 1.463 ms, chậm nhất 1.524 ms |
| `driver.mjs`: hai bài mẫu, mất tiến trình, thiếu và sai ELF, mạng | Đạt; 0 lần thử gọi ra ngoài |
| `clients.mjs`: dán lệnh vào Claude Code 2.1.358 và Codex 0.180.0 bằng PowerShell 5.1 và 7, không đăng nhập | Đạt; Claude Code tự báo kết nối được cả hai máy chủ |
| Tải lại artifact, so với tệp đã thử | Khớp từng byte |

ZIP 56.010.041 byte, SHA-256 `e195548ccaeb614bec9433b107c0acd33b5d367486f7018e30071e5692b613ca`, chưa ký số. Ba mươi lần mở chạy trên một máy, nên tệp đã nằm trong bộ nhớ đệm từ lần thứ hai.

| Lượt | Cặp | Kết quả |
|---|---|---|
| `51543911105` | `42577276` + `ba00340` | Đạt, bản cũ chưa có phần thiết kế |
| `51548935231` | `add4d81a` + `ba00340` | Hỏng ở `clients.mjs`: kịch bản thử dùng lại kết nối đã đóng |
| `51552969143` | `c5ea4253` + `ba00340` | Hỏng ở `clients.mjs`: kịch bản thử tìm hồ sơ Codex sai thư mục |
| `51556873619` | `d1e76571` + `ba00340` | Đạt, giao ZIP `0416f19b…7c3a` |
| `51562254471` | `caa6fbb5` + `51fcfc20` | Đạt, bản giao |

`npm run integration:real` và `integration:digit` ở `caa6fbb5` + `51fcfc20`, Linux: `passed` cả hai. Kho do bản `ba00340` tạo mở được bằng bản mới; bốn mốc và bốn hồ sơ còn nguyên.

Engine không còn ROM ESP32: dò từng đoạn 16 byte ra 0, engine cũ ra 1.449. 155 kết quả firmware của hai engine giống nhau, chỉ khác mã băm của engine.

### Mô hình ngôn ngữ đọc bản vẽ, chưa phải Claude Code hay Codex

24/12/2026, Linux, gói dựng từ `add4d81a` + `ba00340`. Bốn trợ lý AI độc lập, mỗi trợ lý chỉ được xem một ảnh và gọi MCP thật qua một cầu dòng lệnh. Lời nhờ là nguyên văn do ứng dụng đưa ra. Người lập phép thử đóng vai người duyệt và giữ đáp án riêng.

| Việc | Kết quả |
|---|---|
| Đọc HS-06, dựng R1 | 13/13 số đúng; dừng chờ duyệt trước khi lưu |
| Đọc HS-07, bản vẽ khác hẳn, dựng R1 | 13/13 số đúng; dừng chờ duyệt |
| Tắt ứng dụng, mở lại; trợ lý khác mở HS-06 theo ID, đổi dày 8 mm | R2 đúng; tám tâm lỗ không dịch; R1 giữ mã nội dung |
| Dời tâm B của HS-06 tới (16; 10) | Gọi đúng tên A.NE và B.NE chồng nhau; không áp dụng, R2 không đổi |
| Dời tâm B của HS-07 tới (28; 12) | Phát hiện hở 2,96 mm, thiếu 0,04 mm; không tự hạ ngưỡng, đưa phương án để chọn |
| Bốn hồ sơ xuất | `plate-studio verify` đạt cả bốn |

Phép này cho thấy lời nhờ và công cụ đủ rõ để một mô hình làm đúng. Nó không thay cho phép thử bằng Claude Code và Codex đã đăng nhập trên Windows; phần đó **BỊ CHẶN** vì cần máy và tài khoản của chủ máy. Cách thử: [`HUONG-DAN-THU-AI.md`](../apps/hardware-demo/package/thu-ai/HUONG-DAN-THU-AI.md).

Đội CAD3D báo đã chạy một phiên Claude Code 2.1.358 đã đăng nhập trên Linux, từ ảnh HS-06 tới R2: [bản ghi trong repo của họ](https://github.com/vansyson1308/cad3d/blob/51fcfc20968c733d535ce93c4fe1d054bb70101f/apps/cad3d-mcp/fixtures/claude-code/phien-hs06.md). Phiên đó không dùng ZIP này.

### Còn lại

- `cad_create_plate` nay nêu tên số nó tự điền trong `startingValues`, và lời nhờ của ứng dụng bắt AI báo lại. Danh sách đó không nằm trong dự án, nên trang chỉ đánh dấu được những dòng trùng số tự điền. Cần CAD3D lưu nó cùng dự án.
- Nhập bản sao từ kho cũ mới làm được với dự án tấm; CAD3D chưa có đường nhập dự án chữ số và đèn.

## Chưa có bằng chứng

- Bo Arduino Nano thật, người dùng thật, Firefox và Safari.
- Vỏ LightDock gia công thật; ánh sáng thật qua cửa sổ nắp. Ảnh CAD chỉ tô màu đèn theo tín hiệu.
- Cơ cấu MORPH ONE thật: động cơ, trục, lực, thời gian lật. CAD chỉ xoay bảy khối theo mặt nạ.
- Claude Code và Codex đã đăng nhập, tự đọc bản vẽ và gọi công cụ, trên Windows 10 hoặc 11.
