# Bộ chấm đường đầu công tác, vòng 10

Đề là lịch góc và tọa độ của một chu kỳ 360°. Bộ chấm so từng góc với đúng lịch đó, viết riêng từ đề,
không gọi hay chép mã của CAD3D. Không nằm trong ứng dụng hay bộ cài.

| Tệp | Việc |
|---|---|
| `tieu-chi.json` | Ngưỡng của đề. Chốt trước khi thấy cơ cấu nào của CAD3D |
| `de_bai.py` | Lịch bài chuẩn 10B, bộ sinh biến thể theo seed, hai bài không thể làm được |
| `cham.py` | Sinh các góc phải trả lời, rồi chấm CSV `goc,x,y,z` |
| `test_ve_duong.py` | Thử chính bộ chấm bằng đường sinh từ lịch rồi làm hỏng từng chỗ |

```bash
python -I test_ve_duong.py
```

CSV chỉ nên do một bộ tái lập từ STEP viết ra, và phải viết xong trước khi bộ chấm mở đề. Mã thoát 0 là
đạt, 1 là không đạt, 2 là chưa chấm được. Các góc đã thử là mẫu rời: bộ chấm không nói gì về khoảng giữa.
