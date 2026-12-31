# Tín hiệu cho mô hình CAD3D

Mạch Lab lưu dãy bật tắt PB5 của bài đèn thành tệp JSON nhỏ. Mô hình CAD nhập tệp đó và phát lại. Hợp đồng, lược đồ và tệp mẫu: [`tests/contracts/light-trace-v1/`](../tests/contracts/light-trace-v1/README.md).

## Xuất bằng dòng lệnh

Cần engine và bản dựng trước:

```bash
npm ci
```

```bash
npm run engine
```

```bash
npm run build
```

```bash
npm run export:light-trace
```

Lệnh tạo ba tệp trong `out/light-trace/`:

| Tệp | Nội dung |
|---|---|
| `light-50.json` | Một ngưỡng 50/50. Đèn đổi trạng thái 10 lần. |
| `light-40-60.json` | Hai ngưỡng 40/60. Đèn đổi ở mẫu 6 và 11. |
| `evidence.json` | Commit, mã bản dựng, mã băm của hai tệp, ELF, ADC đọc được, kết quả 20 lần khởi động lại và ca sát ngưỡng. |

Thiếu engine hoặc bản dựng thì lệnh dừng và không tạo tệp. Mỗi cấu hình chạy 22 lần; khác nhau một chu kỳ cũng coi là lỗi.

Chạy lại một tệp để biết nó có bị sửa không:

```bash
npm run verify:light-trace -- out/light-trace/light-40-60.json
```

## Xuất từ trình duyệt

Giáo viên dựng và kiểm chứng một bài đèn theo ánh sáng, rồi bấm **Xuất tín hiệu cho CAD3D**. Trang chạy lại firmware hai lần lúc bấm, không lấy từ phiếu học sinh. Đã tải trang và engine thì không cần mạng.

Nút không có ở bài quạt, bơm hay sưởi: PB5 ở đó không phải là đèn. Đổi ngưỡng hoặc rời trang giữa chừng thì lần xuất bị bỏ.

## Khi nào từ chối đóng gói

- Thiếu mẫu, sai thứ tự, sai đầu vào, ADC không khớp mức.
- Mức PB5 (máy phân tích logic, PINB, đèn trên bo) khác quyết định firmware ghi ra UART.
- ELF, WASM hoặc cấu hình bo khác bộ bài đang mở. Mã băm tính từ chính byte đang chạy.
- Hai lần chạy khác nhau, bị hủy, hoặc bộ bài đổi phiên bản giữa chừng.

`outputs` lấy từ mức PB5 do máy phân tích logic của engine ghi, không tính lại từ ngưỡng.

## Lấy tệp từ CI

Mỗi lượt workflow `machlab` lưu artifact `lightdock-traces`, gồm ba tệp trên và bản do Chromium lưu trong `tu-trinh-duyet/`. CI so hai bản từng byte.

```bash
gh run download <mã lượt chạy> -R vansyson1308/labwired-core -n lightdock-traces
```

`evidence.json` của CI ghi hai commit: `commit` là commit gộp mà GitHub tạo để thử, `prHeadCommit` là commit của nhánh.
