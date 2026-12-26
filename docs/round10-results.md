# Kết quả vòng 10, từ đường mong muốn tới cơ cấu và firmware

> **Bản đang làm.** Phần dựng cơ cấu từ đường mong muốn còn chờ CAD3D. Bảng dưới ghi đúng thứ đã có bằng chứng ở thời điểm này.

Nhánh `claude/hardware-studio-r10`, không mở PR, không phát hành. Commit cad3d đang ghim nằm trong [`cad-sha.txt`](../apps/hardware-demo/package/cad-sha.txt). Hợp đồng chung là `docs/round10-contract.json` của chính commit đó; Lab đọc thẳng từ đó, không giữ bản chép.

**Mọi con số là mô phỏng trên hình danh nghĩa.** Không có động cơ, bo mạch hay phép đo nào trên vật thật.

## Bảng kết quả

| Việc | Trạng thái | Bằng chứng |
|---|---|---|
| Lời duyệt tách khỏi kết luận kỹ thuật: khe chưa chứng minh được thì vẫn lưu được để xem lại, nhưng trang, MCP, lệnh kiểm và hồ sơ đều không gọi là đạt | PASS trên Linux | `e2e/ket-luan.mjs`, CAD3D thật |
| Sáu cách sửa hồ sơ rồi tính lại mã băm; chỉ đóng lại ZIP thì vẫn đạt | PASS trên Linux: bắt đủ sáu | Cùng phép thử |
| Nguồn của số và giả định đi cùng lời duyệt; đổi nguồn thì mất lời duyệt, giữ phép quét | PASS trên Linux | Cùng phép thử |
| Nâng cấp từ cặp vòng 9: mốc cũ y nguyên, nháp cũ được hỏi duyệt lại một lần, tệp dạng cũ được giữ trong `backup/models`, chép về chỗ cũ thì đủ từng byte, Rollback | PASS trên Linux | `e2e/nang-cap.mjs` với cặp 9 |
| Trục mô phỏng qua MCP và trên trang: về gốc, công tắc kẹt, dừng, đảo chiều, mất bước | PASS trên Linux | `e2e/truc.mjs`, `test/truc*.test.mjs` |
| X = 12·cos θ, 800 bước mỗi vòng, mất một bước ở 90° | PASS: lệch 0,09425 mm, mã chuỗi lệnh không đổi | `e2e/truc.mjs` |
| Bộ chấm đường, bộ tái lập đường từ STEP, bộ chấm theo thời gian | PASS trên **máy tự dựng để thử**, không phải cơ cấu của CAD3D | `ve-duong/test_*.py` |
| Bài vẽ 10B, ba biến thể, hai đề không thể, R2, lệch pha | **BLOCKED**: CAD3D đang ghim chưa có `cad_path_synthesize` và `cad_path_check` | `e2e/duong.mjs` thoát mã 3 |
| `OWNER_CONNECTED`; Windows 10 và 11 thật | **Chưa thử** | Chỉ máy của chủ dự án chứng minh được |
| `TRIAL`, `PUBLIC` | **BLOCKED** | Không đổi |

## Điều đã biết trước về số bước

Với bài 10B, 800 bước mỗi vòng ở 360°/s **không đạt** ngưỡng 0,10 mm theo thời gian, kể cả khi cơ cấu hoàn hảo: ngay trước mỗi xung đầu bút còn đứng ở bước cũ, chỗ nhanh nhất trễ 0,126 mm. 3200 bước thì đạt, 0,032 mm. Ngưỡng không đổi; hai mức bước và tốc độ đã ghi trong [`tieu-chi.json`](../apps/hardware-demo/ve-duong/tieu-chi.json) trước khi thấy cơ cấu nào.
