# Bộ kiểm động học độc lập

Kiểm câu trả lời chuyển động của CAD3D bằng công thức viết riêng ở đây. Không nằm trong ứng dụng hay bộ
cài, không gọi CAD3D, không lấy đáp án từ kết quả nào của nó.

| Tệp | Việc |
|---|---|
| `tieu-chi.json` | Dung sai và số góc phải thử. Chốt trước khi thấy kết quả chuyển động đầu tiên của CAD3D |
| `loi_giai.py` | Công thức kín của từng cơ cấu, và khoảng góc hai trụ thật sự lấn nhau |
| `hinh.py` | Khối của từng chi tiết: vật liệu, thể tích, mặt trụ |
| `kiem.py` | Hành trình, lời khai va chạm, CSV. Chỉ cần Python |
| `kiem_step.py` | STEP cả cụm ở từng góc, đọc bằng Open CASCADE |
| `mau_chuyen_dong.py`, `test_kiem.py` | Thử chính bộ kiểm, kể cả những câu trả lời cố ý sai |

Cơ cấu đang có công thức: hai con trượt có rãnh trên một trục (bài công khai), tay quay với thanh truyền
và con trượt, chốt quay trong rãnh của cần lắc, và một chốt đi ngang trụ đứng yên. Mỗi bài quay, dời cả
cụm hoặc đảo chiều trục dẫn được.

```bash
python -I test_kiem.py
```

```bash
python -I kiem.py bai THU_MUC_BANG_CHUNG
```

Dạng của `bai.json` và các tệp đi kèm ghi ở đầu `kiem.py`. Mã thoát 0 là đúng, 1 là sai ít nhất một
điều, 2 là chưa kiểm được. Thiếu Open CASCADE là chưa kiểm được; `--khong-step` bỏ qua STEP và kết quả
ghi rõ như vậy.

Bộ kiểm không nói gì về vật thật, ma sát, độ rơ, độ bền, hay những góc nằm giữa các mẫu.
