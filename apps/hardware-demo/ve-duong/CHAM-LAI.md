# Chấm lại bài vẽ từ bằng chứng đã tải

Thư mục này không có ứng dụng. Nó có `du-lieu` (đề, hồ sơ có STEP, trace từng xung, báo cáo của ứng dụng),
`ghim` (hợp đồng và ngưỡng, byte gốc của commit CAD3D đã ghim) và `chuong-trinh` (bộ chấm viết riêng). Bộ chấm tự tính lại đường từ STEP rồi mới so với những gì ứng dụng nói.

Cần Python **3.13, 64-bit**, Windows x64 hoặc Linux x86-64 có glibc từ 2.28, và khoảng 700 MB trống. Bộ đọc
STEP phải là `cadquery-ocp` đúng bản 8.0.1.2.0: chương trình dùng `OCP.collections`, dòng 7.x chưa có, còn 8.0.1.1.0 đã
bị nơi phát hành rút vì thiếu giấy phép. Mọi bản
và mã băm nằm trong `chuong-trinh/cham-hinh/requirements.txt`. Máy Mac và Python khác bản chưa thử.

Chạy trong thư mục đã giải nén. Bước cài tải ba gói từ PyPI; hai bước chấm không dùng mạng.

Linux:

```bash
python3.13 -m venv moi-truong
moi-truong/bin/python -m pip install --require-hashes --no-deps --only-binary :all: -r chuong-trinh/cham-hinh/requirements.txt
moi-truong/bin/python -I chuong-trinh/ve-duong/bai.py du-lieu --ghi ket-qua.json
moi-truong/bin/python -I chuong-trinh/ve-duong/tai_hien_r11.py du-lieu
```

Windows, trong PowerShell:

```powershell
py -3.13 -m venv moi-truong
.\moi-truong\Scripts\python.exe -m pip install --require-hashes --no-deps --only-binary :all: -r chuong-trinh\cham-hinh\requirements.txt
.\moi-truong\Scripts\python.exe -I chuong-trinh\ve-duong\bai.py du-lieu --ghi ket-qua.json
.\moi-truong\Scripts\python.exe -I chuong-trinh\ve-duong\tai_hien_r11.py du-lieu
```

Mất vài phút. Ở lệnh thứ ba, dòng cuối nói `PASS`, `FAIL` hoặc `BLOCKED`; mã thoát tương ứng là 0, 1 và 2. `ket-qua.json` có
từng điều kiện, ngưỡng, số tính lại, chỗ xấu nhất, bản tiêu chí và bản Python đã dùng.

Lệnh thứ tư sửa đúng một chỗ trong bằng chứng rồi băm lại mọi mã cho khớp, và phải thấy từng ca bị chặn đúng tên
trường. Đó là lỗi tiêm vào để thử bộ chấm, không phải trace do firmware phát, và không tệp nào trên đĩa bị đổi.

## Khi không muốn tin cả gói này

Mã băm trong một báo cáo chỉ có nghĩa khi đối với thứ nằm ngoài báo cáo. `ghim` vẫn nằm trong gói, nên hãy lấy lại
nó từ repo CAD3D và nêu hai SHA mà mình biết từ nơi khác. SHA đúng nằm ở `ghim/ghim.json` và `du-lieu/bai.json`; so
chúng với hai SHA của lần bàn giao trước khi dùng.

```text
git clone https://github.com/vansyson1308/cad3d.git
moi-truong/bin/python -I chuong-trinh/ve-duong/ghim.py cad3d SHA_CAD3D ghim-lay-lai
moi-truong/bin/python -I chuong-trinh/ve-duong/bai.py du-lieu --ghim ghim-lay-lai --cad-sha SHA_CAD3D --lab-sha SHA_LABWIRED --ghi ket-qua.json
```

## Đọc kết quả

| Thấy | Nghĩa là |
|---|---|
| `đúng` | Việc này ra đúng điều đã chốt trước, và ứng dụng nói đúng như số tính lại. Một lần chạy phải trượt mà trượt đúng chỗ cũng là `đúng` |
| `SAI` | Có phản ví dụ: ra khác điều đã chốt, hoặc ứng dụng nói khác số tính lại |
| `CHƯA` | Thiếu thứ để kết luận, ví dụ báo cáo do bản cũ lập. Không bao giờ được đọc là đạt |
| `CHƯA CHẤM: không dùng được Open CASCADE` | Sai bản Python hoặc sai bản `cadquery-ocp`; cài lại đúng hai lệnh đầu |
| `CHƯA CHẤM: … ghim …` | Thiếu bộ ghim, hoặc nó của commit khác. Không có nó thì không còn gì ngoài báo cáo để đối |

Trace có chữ `TEST` trong tên là nguồn thử: giờ phát xung do phép thử dời đi, không phải firmware phát. Mọi
số ở đây là tính toán. Chưa có gì được đo trên máy thật. Đạt ở đây nói về một đầu công tác đã nêu tên, không nói
cả máy đạt; chi tiết và khớp chưa chấm nằm ở mục `scope` của từng báo cáo tích hợp.
