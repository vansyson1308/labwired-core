# Chấm lại bài vẽ từ bằng chứng đã tải

Thư mục này không có ứng dụng. Nó có `du-lieu` (đề, hồ sơ có STEP, trace từng xung, báo cáo của ứng dụng) và
`chuong-trinh` (bộ chấm viết riêng). Bộ chấm tự tính lại đường từ STEP rồi mới so với những gì ứng dụng nói.

Cần Python **3.13, 64-bit**, Windows x64 hoặc Linux x86-64 có glibc từ 2.28, và khoảng 700 MB trống. Bộ đọc
STEP phải là `cadquery-ocp` đúng bản 8.0.1.1.0: chương trình dùng `OCP.collections`, dòng 7.x chưa có. Mọi bản
và mã băm nằm trong `chuong-trinh/cham-hinh/requirements.txt`. Máy Mac và Python khác bản chưa thử.

Chạy trong thư mục đã giải nén. Bước cài tải ba gói từ PyPI; bước chấm không dùng mạng.

Linux:

```bash
python3.13 -m venv moi-truong
moi-truong/bin/python -m pip install --require-hashes --no-deps --only-binary :all: -r chuong-trinh/cham-hinh/requirements.txt
moi-truong/bin/python -I chuong-trinh/ve-duong/bai.py du-lieu --ghi ket-qua.json
```

Windows, trong PowerShell:

```powershell
py -3.13 -m venv moi-truong
.\moi-truong\Scripts\python.exe -m pip install --require-hashes --no-deps --only-binary :all: -r chuong-trinh\cham-hinh\requirements.txt
.\moi-truong\Scripts\python.exe -I chuong-trinh\ve-duong\bai.py du-lieu --ghi ket-qua.json
```

Mất vài phút. Dòng cuối nói `PASS`, `FAIL` hoặc `BLOCKED`; mã thoát tương ứng là 0, 1 và 2. `ket-qua.json` có
từng điều kiện, ngưỡng, số tính lại, chỗ xấu nhất, bản tiêu chí và bản Python đã dùng.

| Thấy | Nghĩa là |
|---|---|
| `đúng` | Việc này ra đúng điều đã chốt trước, và ứng dụng nói đúng như số tính lại. Một lần chạy phải trượt mà trượt đúng chỗ cũng là `đúng` |
| `SAI` | Có phản ví dụ: ra khác điều đã chốt, hoặc ứng dụng nói khác số tính lại |
| `CHƯA` | Thiếu thứ để kết luận, ví dụ báo cáo do bản cũ lập. Không bao giờ được đọc là đạt |
| `CHƯA CHẤM: không dùng được Open CASCADE` | Sai bản Python hoặc sai bản `cadquery-ocp`; cài lại đúng ba lệnh trên |

Trace có chữ `TEST` trong tên là nguồn thử: giờ phát xung do phép thử dời đi, không phải firmware phát. Mọi
số ở đây là tính toán. Chưa có gì được đo trên máy thật.
