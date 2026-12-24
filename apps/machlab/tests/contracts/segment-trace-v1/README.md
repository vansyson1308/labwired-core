# hsa.segment-trace v1

Bảy đoạn của **một** chữ số, từng mẫu, để mô hình CAD phát lại. Mạch Lab là bên duy nhất ghi `labwired-wasm`. CAD là bên đọc. Hợp đồng này không đụng tới `hsa.light-trace`.

- `schema.json`: hợp đồng, trường đóng.
- `fixture-*.json`: tệp mẫu, `source` là `fixture`, mã băm là chuỗi giữ chỗ. **Không phải kết quả của firmware.**
- `rejected.json`: các tệp bên đọc phải từ chối, nguyên văn.

## Trường

| Trường | Nghĩa |
|---|---|
| `digits` | Chữ số gửi cho firmware, 0 đến 9, từ 1 đến 24 mẫu |
| `masks` | Mức của bảy chân sau từng mẫu, 0 đến 127. Bit 1 là đoạn bật |
| `order` | `abcdefg`: bit 0 là a, bit 6 là g |
| `pins` | Chân của từng đoạn, cùng thứ tự: a đến f ở `PD2`..`PD7`, g ở `PB0` |
| `timebase` | Số thứ tự mẫu, bắt đầu từ 1. Không suy ra giây |
| `engineSha256`, `elfSha256`, `boardSha256` | Như `hsa.light-trace` |

```text
     a            bit 0  a  trên cùng      bit 4  e  trái dưới
   f   b          bit 1  b  phải trên      bit 5  f  trái trên
     g            bit 2  c  phải dưới      bit 6  g  giữa
   e   c          bit 3  d  đáy
     d
```

## Luật ngoài JSON Schema

1. Tệp UTF-8 không BOM, tối đa 64 KiB.
2. `digits` và `masks` dài bằng nhau.
3. Số viết dạng số nguyên: `63.0`, `6e0`, `-0` bị từ chối. Không khóa nào ghi hai lần.

**Phát lại đúng `masks`.** Không suy hình từ `digits`: khi đó hình không còn là kết quả của firmware. Nếu `masks` khác hình quen thuộc của chữ số thì vẫn phát đúng như tệp ghi.

**Mã băm không chứng minh nội dung.** Muốn biết tệp có bị sửa hay không phải chạy lại firmware: `lab_verify_segment_trace` hoặc `npm run verify:segment-trace -- tệp.json`.

## Khung mà CAD trả về

Phép thử hai MCP gọi `cad_create_digit`, `cad_import_segment_trace({json, sha256})`, rồi `cad_digit_frame({project, trace, sample, stateOnly})` cho từng mẫu. Các trường nó đọc, đúng như CAD3D `162f58f4` trả:

| Trường | Giá trị |
|---|---|
| `project`, `version`, `contentHash`, `trace.trace` | Như `cad_light_frame` |
| `frame.sample`, `frame.digit` | Số mẫu, từ 1; chữ số trong tệp |
| `mask` | Mặt nạ trong tệp |
| `segments` | Mảng 7 giá trị `true`/`false`, theo thứ tự a đến g |
| `page` | Trang của CAD mở đúng mẫu đó, luôn ở `127.0.0.1` |

`unlikeDigits` của `cad_import_segment_trace` liệt kê mẫu có mặt nạ khác hình quen thuộc của chữ số.

Mỗi bên có một bộ tệp phải từ chối: `rejected.json` của Mạch Lab (32) và [`cad3d/rejected.json`](cad3d/README.md) của CAD3D (45). Cả hai bên đều được thử với cả hai bộ.
