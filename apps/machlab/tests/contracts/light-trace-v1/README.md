# hsa.light-trace v1

Dãy bật tắt của chân PB5 (D13) mà firmware bài đèn cho ra, để mô hình CAD phát lại. Mạch Lab là bên duy nhất ghi `labwired-wasm`. CAD là bên đọc.

- `schema.json`: hợp đồng, trường đóng.
- `fixture-*.json`: tệp mẫu để thử bên đọc. `source` là `fixture`, mã băm là chuỗi giữ chỗ. **Không phải kết quả của firmware.**

## Luật ngoài JSON Schema

Bên đọc phải tự kiểm ba điều này:

1. Tệp UTF-8, tối đa 64 KiB.
2. `onBelow` ≤ `offAtOrAbove`.
3. `samples` và `outputs` dài bằng nhau.

Không ép kiểu: `true`, `"1"` và `1.5` đều bị từ chối. Cách viết cũng tính: `80.0`, `8e1`, `-0`, khóa ghi hai lần và BOM ở đầu đều bị từ chối, vì có bộ đọc JSON nhận, có bộ đọc không. Các ca đó ở `rejected-text.json`; bộ ca âm của CAD3D ở `cad3d/`.

## Cách đọc

| Trường | Nghĩa |
|---|---|
| `samples` | Mức ánh sáng trên thang quy ước 0 đến 100. **Không phải lux.** |
| `outputs` | Mức PB5 sau từng mẫu, đọc từ engine. 1 là đèn sáng. |
| `initial` | Trạng thái trước mẫu 1, luôn là 0. |
| `onBelow`, `offAtOrAbove` | Bật khi mức **nhỏ hơn** `onBelow`. Tắt khi mức **từ** `offAtOrAbove` trở lên. Ở giữa thì giữ nguyên. |
| `timebase` | Số thứ tự mẫu, bắt đầu từ 1. Không suy ra giây. |
| `engineSha256`, `elfSha256` | Mã băm của tệp WASM và ELF đã chạy. |
| `boardSha256` | Mã băm của `arduino-nano.yaml`, một byte 0, rồi `atmega328p.yaml`. Xuống dòng kiểu LF. |

**Phát lại đúng `outputs`.** Không tính lại từ `samples`: khi đó hình ảnh không còn là kết quả của firmware.

**Mã băm không chứng minh nội dung.** Sửa một số trong `outputs` thì mã băm trong tệp vẫn đúng. Muốn biết tệp có bị sửa hay không phải chạy lại firmware: `npm run verify:light-trace -- tệp.json`.

## Thang quy ước và ADC

Mức `m` được đưa vào A0 thành `m × 50` mV. ADC 10 bit đọc `floor(m × 10,24)`, tối đa 1023. Firmware so mã ADC, không so mức:

| Mức | Mã ADC |
|---|---|
| 40 | 409 |
| 50 | 512 |
| 60 | 614 |
| 100 | 1023, không phải 1024 |

Vì làm tròn xuống, nhiều điện áp cho cùng một mã. Với mức nguyên từ 0 đến 100, so mức và so mã cho cùng quyết định ở mọi cấu hình đèn; `test/light-trace.test.mjs` kiểm điều này bằng engine.

## Dạng chuẩn

Mạch Lab ghi một dòng JSON, trường theo thứ tự trong `schema.json`, xuống dòng ở cuối. Bản lưu từ trình duyệt và từ dòng lệnh giống nhau từng byte nếu cùng engine. Bên đọc không được dựa vào thứ tự này.
