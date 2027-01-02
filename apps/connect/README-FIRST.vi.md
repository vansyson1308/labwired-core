# Đọc trước: CONNECT-06

**Anh mở tệp nào trước:** giải nén `1-Xem-demo.zip`, bấm đúp `Xem-demo.html`.

**Một bước tiếp theo:** trên máy Windows 11, giải nén `2-Bo-kiem-thu.zip` rồi bấm đúp `Thu-Windows.cmd`. Lần đầu máy tự dựng gói và tự kiểm; xong thì làm theo `THE-10-PHUT.md` với một trợ lý thật.

**Tình trạng: RC_INTERNAL.** Chưa ký, chưa nộp, chưa phát hành. Thử kín và công khai vẫn đóng.

## Ba phần

| Tệp | Là gì |
|---|---|
| `1-Xem-demo.zip` | Trang ba cảnh, tiếng Việt và tiếng Anh, mở không cần mạng. Kèm clip có phụ đề, ảnh, bản mô tả |
| `2-Bo-kiem-thu.zip` | Bộ thử nội bộ: `Thu-Windows.cmd`, tài liệu, plugin nháp, bằng chứng, bộ đọc độc lập |
| `3-Ho-so-rieng.zip` | Hồ sơ có tên và email của anh. **Giữ riêng, không đưa lên GitHub** |
| `report.json` | Kết quả máy đọc được, do `cong/doc.mjs` tự đếm từ báo cáo thô |

@@KET-QUA@@

## Đọc thêm, trong `2-Bo-kiem-thu/tai-lieu/docs`

| Tệp | Trả lời câu gì |
|---|---|
| `PROGRESS.md` | Còn thiếu gì, làm tiếp gì |
| `YEU-CAU-HIEN-HANH.md` | Từng nơi nhận đòi gì, và ký tệp cài bằng cách nào khi ở Việt Nam |
| `THAY-CONG-A01-A10.md` | Mười phép so cũ được thay bằng gì |
| `pr/VE-MAIN.md` | Đường đưa mã về `main`, và cách gỡ từng mảng |

## Làm lại từ nguồn

Cần Git, Node 22, Rust và mạng. Cả hai kho đều có trên GitHub.

```bash
git clone https://github.com/vansyson1308/labwired-core && cd labwired-core && git checkout @@COMMIT@@
```

```bash
npm ci --ignore-scripts --prefix apps/machlab && npm ci --ignore-scripts --prefix apps/machlab/mcp
```

```bash
node apps/connect/phat-hanh/ban-qa.mjs --out ../ra
```

Các bước kiểm sau đó, đúng thứ tự và đúng tham số, nằm trong `.github/workflows/connect-06.yml`. ZIP mang giờ dựng nên mã của nó đổi mỗi lần; `.mcpb` và ba plugin phải ra đúng mã cũ.

Muốn tự đếm lại từ báo cáo thô thì dùng `cong/doc.mjs`; cách gọi ở đầu tệp đó. Nó chỉ cần Node.

## Quay lại bản trước

- **Trên máy đã cài:** mở `Cai-dat.cmd`, chọn **6 Quay lại bản trước**. Bản vẽ giữ nguyên.
- **Trong mã:** nhánh 04 và 05 không đổi. 05 đứng ở `6725e750f4caa846a42c2e4af3f0586c5c579a77`, 04 ở `f3dda0becd2541f7bd7792871393263e00452074`.
