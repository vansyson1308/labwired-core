# MCP của Mạch Lab

Máy chủ MCP qua STDIO. Trợ lý như Claude Code hoặc Codex gọi được firmware bài đèn, chữ số và trục động cơ bước, rồi lấy tín hiệu và báo cáo cho CAD3D. Người dùng Hardware Studio AI không phải cài tay gói này: [bộ cài](../../../PERSONAL-SETUP.md) làm việc đó và đặt tên nó là `hardware-studio-lab`. Kết quả là mô phỏng, chưa đối chiếu với bo thật.

Đây là gói riêng: bản web không cần nó, và nó không sửa engine.

## Cài

Trước tiên dựng engine theo [README của Mạch Lab](../README.md) (`npm ci`, `npm run engine`). Rồi, trên Windows hay Linux:

```bash
cd apps/machlab/mcp
```

```bash
npm ci
```

```bash
npm test
```

### Claude Code

Linux, macOS (chạy ở gốc repo):

```bash
claude mcp add machlab-light -- node "$PWD/apps/machlab/mcp/server.mjs"
```

Windows PowerShell (chạy ở gốc repo):

```powershell
claude mcp add machlab-light -- node "$PWD\apps\machlab\mcp\server.mjs"
```

Nếu PowerShell báo lỗi ở `--`, viết `'--'` trong nháy đơn.

Kiểm:

```bash
claude mcp list
```

### Codex

Linux, macOS:

```bash
codex mcp add machlab-light -- node "$PWD/apps/machlab/mcp/server.mjs"
```

Windows PowerShell:

```powershell
codex mcp add machlab-light -- node "$PWD\apps\machlab\mcp\server.mjs"
```

Hoặc sửa `~/.codex/config.toml` (Windows: `%USERPROFILE%\.codex\config.toml`). Nháy đơn giữ nguyên dấu `\`:

```toml
[mcp_servers.machlab-light]
command = "node"
args = ['C:\duong\dan\labwired-core\apps\machlab\mcp\server.mjs']
```

### Đã thử với client nào

| Client | Kết quả |
|---|---|
| Client JSON-RPC viết tay, trong `test/` | Mọi công cụ, trên Linux và Windows qua CI |
| SDK MCP của Python 2.3.0 | Khởi tạo, liệt kê, chạy, xuất, kiểm: đúng, trên Linux |
| Claude Code 2.1.357 | `claude mcp list` báo Connected trên Linux. Chưa thử trợ lý tự gọi công cụ |
| Codex 0.180.0 | Nhận cấu hình trên Linux. **Chưa thử nối** |
| Claude Code, Codex trên Windows | **Chưa thử** |

## Công cụ

Mọi kết quả có `apiVersion: 1` và `outputSchema`. Tham số lạ bị từ chối.

| Công cụ | Việc |
|---|---|
| `lab_capabilities` | Bo, giới hạn, mã băm engine, hợp đồng hỗ trợ |
| `lab_list_presets` | 25 cặp ngưỡng có firmware dịch sẵn |
| `lab_run_light` | Chạy một dãy, trả ADC và mức PB5 từng mẫu |
| `lab_compare_light` | Cùng một dãy, hai cặp ngưỡng, mẫu nào khác nhau |
| `lab_export_trace` | Tín hiệu [hsa.light-trace v1](../tests/contracts/light-trace-v1/README.md), nguyên văn và mã băm |
| `lab_verify_trace` | Chạy lại firmware theo một tín hiệu, chỉ mẫu bị sửa |
| `lab_run_digit` | Thử nghiệm [MORPH ONE](../morph-one/README.md): một chữ số bảy đoạn, mức bảy chân từng mẫu |
| `lab_export_segment_trace` | Thử nghiệm: tín hiệu [hsa.segment-trace v1](../tests/contracts/segment-trace-v1/README.md) |
| `lab_verify_segment_trace` | Thử nghiệm: chạy lại firmware chữ số theo một tín hiệu |
| `lab_run_axis` | [Trục mô phỏng](../../../docs/truc-mo-phong.md): firmware phát STEP/DIR, mô hình trục và công tắc gốc đi theo từng xung. Trả `angles.grid` để hỏi CAD một lần cho cả vòng |
| `lab_read_axis_run` | Từng xung, từng sườn chân, hoặc các góc cần hỏi CAD, theo trang |
| `lab_report_axis_run` | Kết luận từng tầng từ tư thế CAD đã giải: `onPath`, `onTime`, phần chưa chấm. Mặc định trả bản ngắn; `include` xin thêm bảng. Lần sau cùng cơ cấu thì không phải gửi lại tư thế |
| `lab_verify_axis_run` | Chạy lại trục theo cấu hình rồi so mã băm |

Giới hạn: 24 mẫu mỗi lần, hai phiên chạy cùng lúc, tám phiên chờ, 20 giây mỗi lần, tin tối đa 1 MiB. Trục mô phỏng có hàng riêng: một phiên, 8 giây mô phỏng, 55 giây mỗi lần.

Lỗi thường gặp ở trục: `timeout` là máy quá chậm, không có kết quả dở nào được giữ; `run-gone` là lần chạy đã bị đẩy khỏi bộ nhớ, chạy lại đúng cấu hình thì ra đúng mã cũ; `programs-mismatch` là lời gọi khai một bản hợp đồng hay commit khác với bản đã đóng gói. Lần chạy, số bước hay tư thế thiếu thì tầng tương ứng là `BLOCKED` hoặc `INCONCLUSIVE`, không bao giờ là `PASS`.

Máy chủ không nhận mã, đường dẫn, địa chỉ hay lệnh; không ghi tệp và không đọc bài làm của học sinh. Nó chỉ chạy ELF trong `firmware/prebuilt`, `morph-one/firmware/prebuilt` và `truc/firmware/prebuilt`, đã khớp mã băm. Log ra stderr.

## Vì sao không dùng `@labwired/mcp`

LabWired có hai MCP: dịch vụ ở `api.labwired.com`, và gói npm `@labwired/mcp` 0.9.0. Repo này chỉ có tài liệu của chúng, không có mã nguồn. Tôi đọc tài liệu và gói đó, chưa chạy thử với bài đèn:

- Dịch vụ trên mạng cần tài khoản và gửi firmware ra ngoài. Mạch Lab phải chạy ngoại tuyến.
- Gói npm gọi lệnh `labwired` cài riêng và nhận firmware bất kỳ. Ở đây chỉ được chạy firmware đã đăng ký.
- Gói npm không có công cụ đưa dãy mức sáng vào A0 theo giao thức đo của Mạch Lab, cũng không đối chiếu PB5 với quyết định của firmware.

Vì vậy đây là lớp mỏng gọi đúng worker, WASM và ELF của bản web. Không có CPU hay luật bật tắt nào viết lại.

## Nối với MCP của CAD3D

Phép thử chạy hai máy chủ thật trong cùng một lần. Mạch Lab chạy firmware và xuất hai tín hiệu; CAD3D nhập, rồi trả từng khung LightDock. Không cần đăng nhập Claude hay Codex.

Cần: Node 22 trở lên, engine đã dựng (`npm run engine`), Rust, và một checkout của [cad3d](https://github.com/vansyson1308/cad3d) ở nhánh có LightDock. Checkout đó chỉ để đọc.

Linux, macOS, đứng ở `apps/machlab/mcp`:

```bash
npm run integration:real -- --cad-checkout "/home/ban/du an/cad3d" --out out/hai-mcp
```

Windows PowerShell:

```powershell
node integration/two-servers.mjs --require-real --cad-checkout "C:\Users\ban\Du an\cad3d" --out out\hai-mcp
```

Muốn dùng tệp cấu hình thì chép `integration/config.example.json` (Windows: `config.example.windows.json`) rồi thay `--cad-checkout` bằng `--config`.

Kịch bản tự dựng `cad3d-mcp` và `plate-studio` bằng `cargo build --release --locked`, để biết chắc tệp chạy khớp commit. Lần đầu mất vài phút.

### Kiểm những gì

- 22 khung: 11 mẫu, hai cấu hình. Trạng thái đèn đọc từ `led.on` của `cad_light_frame`, không từ `outputs` mà CAD dội lại khi nhập.
- Mỗi khung phải đúng dự án, đúng tín hiệu, đúng số mẫu, đúng mức sáng, và dự án không đổi phiên bản.
- Mẫu 7 cùng mức 51: một ngưỡng tắt, hai ngưỡng sáng.
- 10 ảnh, mẫu 1, 3, 6, 7, 11. Đèn sáng hay tắt được đếm bằng điểm ảnh, không đọc chữ trên ảnh.
- 44 ca phải bị từ chối: sai SHA, sửa mẫu 7, nhầm dự án, sai số mẫu, 22 tệp âm của CAD3D và 12 cách viết JSON sai.

Sửa mẫu 7 rồi **tính lại SHA** thì CAD nhận, vì tệp vẫn nguyên vẹn theo SHA mới. Chỉ `lab_verify_trace` phát hiện được, vì nó chạy lại firmware.

### Kết quả

| `status` | Nghĩa | Mã thoát thường | Với `--require-real` |
|---|---|---|---|
| `passed` | Luồng đúng và đủ bằng chứng hai bên là bản thật | 0 | 0 |
| `unproven` | Luồng đúng nhưng thiếu bằng chứng, ví dụ máy chủ giả hoặc còn tệp chưa commit | 0 | 1 |
| `skipped` | Chưa chạy được vì thiếu CAD | 0 | 1 |
| `failed` | Có gì đó sai, xem `reason` | 1 | 1 |

Bằng chứng là commit sạch của hai repo, tệp CAD do cargo vừa dựng từ checkout đó, và mã băm engine, ELF, bo khớp tệp trên đĩa. Tên mà máy chủ tự xưng không được tính.

Thư mục `--out` có `report.json`, `log.txt`, stderr của hai máy chủ, hai tín hiệu nguyên văn, 10 ảnh và `SHA256SUMS`. Tiến trình con chỉ nhận biến hệ thống cần thiết, không nhận toàn bộ môi trường của bạn.

`--flow digit` (hoặc `npm run integration:digit`) chạy luồng chữ số thay cho đèn: 32 khung, mỗi thanh đọc cả bằng điểm ảnh, 77 tệp trái hợp đồng. Cần CAD3D từ `162f58f4`. Dùng thư mục `--out` riêng cho mỗi luồng. `--explore` chỉ liệt kê công cụ của máy chủ CAD. `--timeout` là hạn giờ mỗi lần gọi, mặc định 120 giây.

Phép kiểm thứ hai, do bên QC viết riêng:

```bash
node integration/lightdock-qc.mjs "$PWD/server.mjs" "/home/ban/du an/cad3d/apps/target/release/cad3d-mcp" out/qc
```

Workflow [`machlab-two-mcp`](../../../.github/workflows/machlab-two-mcp.yml) chạy cả hai luồng, phép kiểm trên, và `morph.mjs` của CAD3D trên Linux và Windows, ở SHA cố định. Bước cuối, `integration/confirm.mjs`, đọc lại mọi báo cáo và mã băm rồi ghi `release-candidate.json`. Nó tùy chọn, không phải điều kiện của bài học.

Lịch sử các cặp đã thử: [`docs/hardware-studio-progress.md`](../../../docs/hardware-studio-progress.md). `npm test` dùng máy chủ giả để thử chính kịch bản; xanh ở đó không phải bằng chứng đã nối.
