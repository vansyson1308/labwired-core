# MORPH ONE: một chữ số bảy đoạn

Thử nghiệm. Firmware ATmega328P nhận chữ số qua UART và bật bảy chân; Mạch Lab đọc mức chân từ engine rồi đóng gói thành tín hiệu [hsa.segment-trace v1](../tests/contracts/segment-trace-v1/README.md) cho CAD3D phát lại.

Không nằm trong danh mục bài học, và bản web không mang theo phần này.

## Làm được gì

- Một chữ số, 1 đến 24 mẫu mỗi lần, mỗi lần là một máy mới với mọi đoạn tắt.
- Mặt nạ là mức của `PD2`..`PD7` (a đến f) và `PB0` (g) do máy phân tích logic trong engine ghi. Bảng hình chữ số chỉ có trong `firmware/chu_so_bay_doan.c`; mã JavaScript không biết nó.

Không có: bốn chữ số, quét chân, dòng điện, điện trở, độ sáng, thời gian thật, PCB, cơ khí. Chưa đối chiếu với bo thật.

## Chụp không bị xé

Bảy đoạn nằm trên hai cổng, firmware phải ghi hai lệnh. Trong engine, đoạn g đổi sau sáu đoạn kia một chu kỳ, nên có một lúc chữ số là nửa cũ nửa mới.

1. Mạch Lab gửi một byte `'0'`..`'9'`.
2. Firmware ghi cả hai cổng, đọc lại `PIND` và `PINB`, rồi mới gửi `S,<n>,<chữ số>,<định ghi>,<đọc lại>`.
3. Mạch Lab chờ dòng đó rồi mới chụp.

Một mẫu bị từ chối nếu số thứ tự sai, mức chân khác điều firmware ghi hoặc đọc lại, một chân đổi hai lần, các đoạn đổi lệch nhau quá 4 chu kỳ, chân còn đổi sau khi đã xác nhận, hoặc có chân thả nổi. Byte không phải chữ số thì firmware trả `E` và giữ nguyên chân.

## Chạy

Đứng ở `apps/machlab`, sau `npm ci` và `npm run engine`. Giống nhau trên Windows và Linux.

```bash
npm run export:segment-trace
```

```bash
npm run verify:segment-trace -- out/segment-trace/segment-0-9-0.json
```

```bash
node --test test/segment-trace.test.mjs
```

`out/segment-trace/` có ba tín hiệu (0 đến 9 rồi 0, chuỗi ngược, hai số 8 liền nhau) và `evidence.json` với mã băm, mặt nạ, số chu kỳ lệch giữa hai cổng.

Dịch lại firmware (Linux, cần đúng bộ dịch AVR ghim trong `firmware/avr.mjs`):

```bash
npm run firmware:morph
```

## Nối với CAD3D

Ba công cụ MCP: `lab_run_digit`, `lab_export_segment_trace`, `lab_verify_segment_trace`. Kịch bản liên thông:

```bash
cd mcp && npm run integration:digit -- --cad-checkout "/home/ban/du an/cad3d" --out out/hai-mcp-chu-so
```

Đạt với CAD3D `162f58f4`: 32 khung, gồm 26 khung của ba bài mẫu và chuỗi `8 0 8 6 1 9`. Mỗi khung đọc ba lần: `segments` không kèm ảnh, `segments` kèm ảnh, và từng thanh bằng điểm ảnh. Các trường được đọc ghi ở cuối [hợp đồng](../tests/contracts/segment-trace-v1/README.md).

Sửa một bit ở mẫu 7 rồi tính lại SHA: CAD nhận, hiện đúng bit trong tệp và cảnh báo; `lab_verify_segment_trace` chạy lại firmware và chỉ đúng mẫu 7.
