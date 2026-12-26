# Kết quả vòng 10, từ đường mong muốn tới cơ cấu và firmware

> **Bản đang làm.** Phần dựng cơ cấu từ đường mong muốn còn chờ CAD3D. Bảng dưới ghi đúng thứ đã có bằng chứng ở thời điểm này.

Nhánh `claude/hardware-studio-r10`, không mở PR, không phát hành. Commit cad3d đang ghim nằm trong [`cad-sha.txt`](../apps/hardware-demo/package/cad-sha.txt). Hợp đồng chung là `docs/round10-contract.json` của chính commit đó; Lab đọc thẳng từ đó, không giữ bản chép.

**Mọi con số là mô phỏng trên hình danh nghĩa.** Không có động cơ, bo mạch hay phép đo nào trên vật thật.

## Bảng kết quả

| Việc | Trạng thái | Bằng chứng |
|---|---|---|
| Lời duyệt tách khỏi kết luận kỹ thuật: khe chưa chứng minh được thì vẫn lưu được để xem lại, nhưng trang, MCP, lệnh kiểm và hồ sơ đều không gọi là đạt | PASS trên Linux và Windows Server | `e2e/ket-luan.mjs`, CAD3D thật |
| Sáu cách sửa hồ sơ rồi tính lại mã băm; chỉ đóng lại ZIP thì vẫn đạt | PASS trên Linux và Windows Server: bắt đủ sáu | Cùng phép thử |
| Nguồn của số và giả định đi cùng lời duyệt; đổi nguồn thì mất lời duyệt, giữ phép quét | PASS trên Linux và Windows Server | Cùng phép thử |
| Nâng cấp từ cặp vòng 9: mốc cũ y nguyên, nháp cũ được hỏi duyệt lại một lần, tệp dạng cũ được giữ trong `backup/models`, chép về chỗ cũ thì đủ từng byte, Rollback | PASS trên Linux và Windows Server | `e2e/nang-cap.mjs` với cặp 9 |
| Trục mô phỏng qua MCP và trên trang: về gốc, công tắc kẹt, dừng, đảo chiều, mất bước | PASS trên Linux và Windows Server | `e2e/truc.mjs`, `test/truc*.test.mjs` |
| X = 12·cos θ, 800 bước mỗi vòng, mất một bước ở 90° | PASS: lệch 0,09425 mm, mã chuỗi lệnh không đổi | `e2e/truc.mjs` |
| Bộ chấm đường, bộ tái lập đường từ STEP, bộ chấm theo thời gian | PASS trên **máy tự dựng để thử**, không phải cơ cấu của CAD3D | `ve-duong/test_*.py` |
| Bài vẽ 10B, ba biến thể, hai đề không thể, R2, lệch pha | **BLOCKED** ở cặp đang ghim: chưa có `cad_path_synthesize` và `cad_path_check` | `e2e/duong.mjs` thoát mã 3 |
| Cùng bài đó, thử sớm trên Linux với CAD3D `b075bef8`, chưa ghim | **Chưa đủ.** Mọi phần chạy được đều đúng, còn thiếu hai điều ở dưới | Xem mục kế |
| `OWNER_CONNECTED`; Windows 10 và 11 thật | **Chưa thử** | Chỉ máy của chủ dự án chứng minh được |
| `TRIAL`, `PUBLIC` | **BLOCKED** | Không đổi |

## Lần thử sớm với CAD3D `b075bef8`

Chạy trên Linux, chưa qua CI, chưa phải cặp bàn giao.

- Đề chung, ba biến thể kín và R2 đều dựng được. Bộ chấm riêng so khoảng 3800 góc mỗi bài: XY lệch nhiều nhất khoảng 0,0012 mm (ngưỡng 0,10), RMS 0,0005 mm (ngưỡng 0,05).
- Đề chung được tính lại chỉ từ khối STEP ở 0°, danh sách khớp và góc: lệch 0,00122 mm ở 45,6°, trùng bộ giải của CAD3D. Lần này khớp được đọc từ `motion.json` bằng bộ chuyển tạm, vì gói chưa có `assembly.json`.
- Hai đề không thể bị từ chối đúng đoạn. Xoay một cam 10° thì bị báo sai và nêu đúng cam. R1 xuất lại đúng từng byte sau khi có R2 và mở lại.
- **Thiếu thứ nhất: chuỗi truyền động chưa có hình đủ.** Ba cam cách trục 0,1 mm và ba con lăn cách bàn trượt 0,1 mm, không có then hay chốt. Bộ chấm ghi BLOCKED cho tầng này; ngưỡng không nới.
- **Thiếu thứ hai: gói chưa có** `target.json`, `path-proof.json`, `samples.csv`, `assembly.json` và STEP từng chi tiết, nên chưa lập được báo cáo tích hợp.

## Điều đã biết trước về số bước

Với bài 10B, 800 bước mỗi vòng ở 360°/s **không đạt** ngưỡng 0,10 mm theo thời gian, kể cả khi cơ cấu hoàn hảo: ngay trước mỗi xung đầu bút còn đứng ở bước cũ, chỗ nhanh nhất trễ 0,126 mm. 3200 bước thì đạt, 0,032 mm. Ngưỡng không đổi; hai mức bước và tốc độ đã ghi trong [`tieu-chi.json`](../apps/hardware-demo/ve-duong/tieu-chi.json) trước khi thấy cơ cấu nào.
