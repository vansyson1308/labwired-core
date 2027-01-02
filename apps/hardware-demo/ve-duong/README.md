# Bộ chấm đường đầu công tác

Đề là lịch góc và tọa độ của một chu kỳ 360°. Bộ chấm so từng góc với đúng lịch đó, viết riêng từ đề,
không gọi hay chép mã của CAD3D hay của ứng dụng. Không nằm trong ứng dụng hay bộ cài.

Có bằng chứng tải từ CI và muốn chấm lại: [CHAM-LAI.md](CHAM-LAI.md).

| Tệp | Việc |
|---|---|
| `tieu-chi.json` | Ngưỡng của đề. Chốt trước khi thấy cơ cấu nào của CAD3D |
| `de_bai.py` | Lịch bài chuẩn 10B, bộ sinh biến thể theo seed, hai bài không thể làm được |
| `cham.py` | Sinh các góc phải trả lời, rồi chấm CSV `goc,x,y,z` |
| `kiem_duong.py` | Chấm một hồ sơ hành trình từng tầng: mã băm, đúng đề, bằng chứng tự nói ngược, đường tính lại từ STEP, bảng tọa độ, STEP từng góc. Lệnh `pha` làm hỏng hồ sơ từng chỗ, có và không băm lại, rồi nói tầng nào thấy |
| `cham_truc.py` | Chấm lần chạy trục theo thời gian từ chính trace xung và đường tính lại từ STEP. Một bảng điều kiện, mục nào cũng bắt buộc, đúng chính sách `hsa.timed-policy/v2`. Chỉ nhận đề đúng dạng bài 10B; dạng khác thì nói không chấm, không ra số; viết riêng với [`theo-gio.js`](../../machlab/truc/theo-gio.js) của ứng dụng để hai bên bắt lỗi của nhau |
| `ghim.py` | Lấy hợp đồng và chính sách bằng byte gốc từ đúng commit cad3d, để không phải tin mã băm mà báo cáo tự nêu |
| `pham_vi.py` | Tự tính từ mô hình trong gói: đầu nào được chấm, chi tiết và khớp nào chưa. Viết riêng với `pham-vi.js` |
| `phan_vi_du.py`, `tai_hien_r11.py` | Chín phản ví dụ: tám bằng chứng mâu thuẫn hoặc trễ hạn QC đã tìm ra ở vòng 10.1, và mất xung cuối. Đối chứng phải đạt, từng ca phải bị chặn đúng tên trường |
| `tai_hien_p0.py` | Tái hiện dương tính giả của vòng 10 trên bất kỳ bản nào của bộ chấm |
| `nguon.py` | Ai cho từng đoạn của đường mục tiêu: đủ chỗ, đúng trị, có chứng cứ, đúng điều đã khai |
| `bai.py` | Chấm trọn một lượt của [`e2e/duong.mjs`](../e2e/duong.mjs): đề bị từ chối, từng hồ sơ, phá hồ sơ, từng lần chạy trục, và ứng dụng có nói đúng số không |
| `noi_cum.py` | Chỗ duy nhất biết tên trường trong gói của CAD3D |
| `tai_lap.py` | Tính lại đường chỉ từ STEP từng chi tiết, khớp và góc. Vách cam lấy từ mặt cắt của khối, bán kính con lăn đo trên khối. Chạy trong tiến trình riêng, không nhận đề hay bảng tọa độ |
| `mau_may.py` | Chỉ để thử `tai_lap.py`: một máy ba cam tự dựng, đúng hoặc cố ý sai |
| `test_tai_lap.py` | Máy đúng phải ra lại đúng đường; lệch pha, tráo trục, mất đoạn, sai đơn vị, thiếu khớp phải bị thấy |
| `test_kiem_duong.py` | Thử `kiem_duong.py` bằng một hồ sơ giả dựng từ máy của `mau_may.py` |
| `test_cham_truc.py`, `test_bai.py`, `test_nguon.py` | Thử ba tệp trên bằng trace, câu trả lời và nguồn tự viết; đặt `CAD3D_SRC` thì chạy thêm đáp số của CAD3D |
| `test_ve_duong.py` | Thử chính bộ chấm bằng đường sinh từ lịch rồi làm hỏng từng chỗ |

```bash
python -I test_ve_duong.py
```

`tai_lap.py` và phép thử của nó cần Open CASCADE như [`cham-hinh`](../cham-hinh/requirements.txt). Nó trả
mã 3 khi tính được đường nhưng có khớp không thấy hình đỡ: lúc đó chuỗi truyền động là chưa xác nhận.
Con lăn luôn tì vào vách và điểm luôn nằm trên mặt phẳng là giả định, không phải điều đã kiểm.

CSV chỉ nên do một bộ tái lập từ STEP viết ra, và phải viết xong trước khi bộ chấm mở đề. Mã thoát 0 là
đạt, 1 là không đạt, 2 là chưa chấm được. Các góc đã thử là mẫu rời: bộ chấm không nói gì về khoảng giữa.
