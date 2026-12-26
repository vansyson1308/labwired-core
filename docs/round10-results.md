# Kết quả vòng 10, từ đường mong muốn tới cơ cấu và firmware

> **Bản đang làm.** Cơ cấu dựng từ đường mong muốn đã chạy đúng đường, nhưng chuỗi truyền động còn thiếu hình nối nên cả bài chưa đạt. Bảng dưới ghi đúng thứ đã có bằng chứng ở thời điểm này.

Nhánh `claude/hardware-studio-r10`, không mở PR, không phát hành. Commit cad3d đang ghim nằm trong [`cad-sha.txt`](../apps/hardware-demo/package/cad-sha.txt). Hợp đồng chung là `docs/round10-contract.json` của chính commit đó; Lab đọc thẳng từ đó, không giữ bản chép.

**Mọi con số là mô phỏng trên hình danh nghĩa.** Không có động cơ, bo mạch hay phép đo nào trên vật thật.

## Bảng kết quả

| Việc | Trạng thái | Bằng chứng |
|---|---|---|
| Lời duyệt tách khỏi kết luận kỹ thuật: khe chưa chứng minh được thì vẫn lưu được để xem lại, nhưng trang, MCP, lệnh kiểm và hồ sơ đều không gọi là đạt | PASS trên Linux và Windows Server | `e2e/ket-luan.mjs`, CAD3D thật |
| Sáu cách sửa hồ sơ rồi tính lại mã băm; chỉ đóng lại ZIP thì vẫn đạt | PASS trên Linux và Windows Server: bắt đủ sáu | Cùng phép thử |
| Nguồn của số và giả định đi cùng lời duyệt; đổi nguồn thì mất lời duyệt, giữ phép quét | PASS trên Linux và Windows Server | Cùng phép thử |
| Nâng cấp từ cặp vòng 9: mốc cũ y nguyên, nháp cũ được hỏi duyệt lại một lần, tệp dạng cũ được giữ trong `backup/models`, chép về chỗ cũ thì đủ từng byte, Rollback | **FAIL** với CAD3D `8cb7f8f2` đang ghim: hồ sơ hành trình lành của vòng 9 bị bộ kiểm mới báo sai. PASS trên Linux và Windows Server với `e2d72769` | `e2e/nang-cap.mjs` với cặp 9 |
| Trục mô phỏng qua MCP và trên trang: về gốc, công tắc kẹt, dừng, đảo chiều, mất bước | PASS trên Linux và Windows Server | `e2e/truc.mjs`, `test/truc*.test.mjs` |
| X = 12·cos θ, 800 bước mỗi vòng, mất một bước ở 90° | PASS: lệch 0,09425 mm, mã chuỗi lệnh không đổi | `e2e/truc.mjs` |
| Bộ chấm đường, bộ tái lập đường từ STEP, bộ chấm theo thời gian | PASS trên **máy tự dựng để thử**, không phải cơ cấu của CAD3D | `ve-duong/test_*.py` |
| Bài vẽ 10B: đề chung, ba biến thể kín, R2, đo bằng đường tính lại từ STEP | Đường, bảng tọa độ và STEP cả cụm đạt trên Linux và Windows Server; **tầng chuỗi truyền động BLOCKED**, nên cả bài **chưa đạt** | `e2e/duong.mjs`, rồi `ve-duong/bai.py` |
| Hai đề không thể, xoay một cam 10°, R1 sau khi mở lại, 8 cách làm hỏng hồ sơ có và không tính lại mã băm | Đạt trên Linux và Windows Server: bắt đủ 16/16 | Cùng hai chương trình đó |
| Firmware mô phỏng kéo cơ cấu của bài | Trên Linux và Windows Server: 3200 bước mỗi vòng đạt, 0,0319 mm; 800 bước **không đạt**, 0,1261 mm | Cùng hai chương trình đó |
| `OWNER_CONNECTED`; Windows 10 và 11 thật | **Chưa thử** | Chỉ máy của chủ dự án chứng minh được |
| `TRIAL`, `PUBLIC` | **BLOCKED** | Không đổi |

## Bài vẽ với CAD3D `8cb7f8f2`

Bản này là ứng viên để thử, chưa phải commit cuối của CAD3D. Biến thể sinh từ một seed ngẫu nhiên sau khi gói đã dựng xong.

- Bộ chấm riêng so 3800 góc mỗi bài. Đề chung: XY lệch nhiều nhất 0,00122 mm ở 45,6° (ngưỡng 0,10).
- Đường được tính lại trong một tiến trình riêng, chỉ có STEP từng chi tiết, `assembly.json` và góc. Nó cách `samples.csv` nhiều nhất 0,0000014 mm, và cách STEP cả cụm ở 8 góc nhiều nhất 0,0000011 mm.
- Hai đề không thể bị từ chối đúng đoạn. Xoay một cam 10° mà giữ đề cũ thì CAD3D báo sai, nêu đúng cam và không cho lưu.
- **Chỗ chặn: chuỗi truyền động chưa có hình đủ.** Ba cam cách trục 0,1 mm và ba con lăn cách bàn trượt 0,1 mm, không có then hay chốt nối. Bộ chấm đòi hai khối của khớp cố định cách nhau không quá 0,01 mm, nên ghi BLOCKED cho tầng này. Ngưỡng không nới. Đã báo CAD3D.
- **Hồi quy với hồ sơ cũ.** CAD3D viết lại câu chú thích `convention.travel` và bộ kiểm so nguyên văn cả câu, nên hồ sơ hành trình xuất từ vòng 9 bị báo sai dù mọi con số giống hệt. Đã báo CAD3D; phải sửa trước khi chốt.
- **Giả định còn thiếu trong gói.** Câu "Then, chốt hay vít kẹp chưa vẽ" chỉ có trong câu trả lời lúc tổng hợp, không đi cùng lời duyệt và gói.
- Trong lúc đó, tầng cơ khí trên trang, trong MCP và trong báo cáo tích hợp luôn ghi kèm: chưa kiểm hai chi tiết khai là gắn cứng có hình nối thật.

## Điều đã biết trước về số bước

Với bài 10B, 800 bước mỗi vòng ở 360°/s **không đạt** ngưỡng 0,10 mm theo thời gian, kể cả khi cơ cấu hoàn hảo: ngay trước mỗi xung đầu bút còn đứng ở bước cũ, chỗ nhanh nhất trễ 0,126 mm. 3200 bước thì đạt, 0,032 mm. Ngưỡng không đổi; hai mức bước và tốc độ đã ghi trong [`tieu-chi.json`](../apps/hardware-demo/ve-duong/tieu-chi.json) trước khi thấy cơ cấu nào.
