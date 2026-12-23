# MCP cho bài đèn Mạch Lab

Máy chủ MCP qua STDIO. Trợ lý như Claude Code hoặc Codex gọi được firmware bài đèn, so hai cách đặt ngưỡng và lấy tín hiệu cho CAD3D. Kết quả là mô phỏng, chưa đối chiếu với bo thật.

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

Giới hạn: 24 mẫu mỗi lần, hai phiên chạy cùng lúc, tám phiên chờ, 20 giây mỗi lần, tin tối đa 1 MiB.

Máy chủ không nhận mã, đường dẫn, địa chỉ hay lệnh; không ghi tệp và không đọc bài làm của học sinh. Nó chỉ chạy ELF trong `firmware/prebuilt`, đã khớp mã băm. Log ra stderr.

## Vì sao không dùng `@labwired/mcp`

LabWired có hai MCP: dịch vụ ở `api.labwired.com`, và gói npm `@labwired/mcp` 0.9.0. Repo này chỉ có tài liệu của chúng, không có mã nguồn. Tôi đọc tài liệu và gói đó, chưa chạy thử với bài đèn:

- Dịch vụ trên mạng cần tài khoản và gửi firmware ra ngoài. Mạch Lab phải chạy ngoại tuyến.
- Gói npm gọi lệnh `labwired` cài riêng và nhận firmware bất kỳ. Ở đây chỉ được chạy firmware đã đăng ký.
- Gói npm không có công cụ đưa dãy mức sáng vào A0 theo giao thức đo của Mạch Lab, cũng không đối chiếu PB5 với quyết định của firmware.

Vì vậy đây là lớp mỏng gọi đúng worker, WASM và ELF của bản web. Không có CPU hay luật bật tắt nào viết lại.

## Nối với MCP của CAD3D

Chép `integration/config.example.json`, điền đường dẫn thật và tên công cụ nhập của CAD, rồi:

```bash
npm run integration -- --config cau-hinh.json --report bao-cao.json
```

Trong `cad.steps`, `"$trace"` là đối tượng JSON, `"$text"` là nguyên văn tệp, `"$file"` là đường dẫn tệp tạm. Kịch bản chạy firmware, đưa tín hiệu cho CAD, rồi đòi CAD trả lại đúng 11 giá trị `outputs`, đổi ở mẫu 6 và 11.

| `status` | Nghĩa | Mã thoát |
|---|---|---|
| `passed` | CAD trả lại đúng dãy của firmware | 0 |
| `skipped` | CAD chưa sẵn sàng, xem `reason` | 0 |
| `failed` | CAD hoặc firmware trả sai | 1 |

**Trạng thái ngày 23/12/2026: `skipped`, lí do "cad_capabilities chưa khai hsa.light-trace".** Đã chạy với `cad3d-mcp` thật, dựng từ `cad3d` ở `db9f72d`: hai máy chủ cùng kết nối, firmware chạy và xuất tín hiệu, nhưng CAD chưa có công cụ nhập. Test tự động dùng máy chủ giả ghi nhãn `fixture-khong-phai-cad3d`, không phải bằng chứng đã nối.
