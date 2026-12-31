# Đọc trước: CONNECT-05

**Một lệnh:** trên máy Windows 11 x64, giải nén `Kiem-thu-Connect.zip` rồi bấm đúp **`Thu-Windows.cmd`**.

Lần đầu, lệnh đó dựng gói từ đúng commit đã ghim và cho máy tự kiểm, không cài gì vào máy. Xong, nó chỉ chỗ tệp `Thu-Windows.cmd` thứ hai: bấm tệp đó ở một tài khoản Windows riêng để thử với một trợ lý thật, theo [thẻ 10 phút](docs/THE-10-PHUT.md). Cần Git và mạng; không cần quyền quản trị, Visual Studio, Node hay Rust. Windows chặn thì dừng, chép nguyên câu báo; đừng tắt bảo vệ.

**Tình trạng: RC_INTERNAL.** Bản nội bộ. Chưa ký, chưa nộp, chưa phát hành, chưa đẩy lên GitHub.

| Cổng | Bây giờ |
|---|---|
| Máy tự kiểm trên Linux, đúng byte gói này | [KET-QUA-05](docs/KET-QUA-05.md) |
| Windows | **Chưa chạy với bản 05.** Lệnh Windows và quy trình CI mới chỉ được soạn |
| Trợ lý thật đã đăng nhập | **NOT_RUN** |
| Chữ ký số | **SIGNING_BLOCKED**, chưa có chứng thư |
| Từng kênh | [Bảng GO/NO-GO](docs/KENH-GO-NOGO.md) |

Bộ này không kèm gói Windows dựng sẵn, vì gói chưa ký không được đưa ra ngoài. Hồ sơ có tên và email nằm ở ZIP riêng, không ở đây.

## Trong bộ này

| Chỗ | Là gì |
|---|---|
| `Kiem-thu-Connect.zip` | Bộ thử cho Windows, có đủ mã và các commit chưa có trên GitHub |
| [docs/PROGRESS.md](docs/PROGRESS.md) | Tiến độ một trang, việc chưa chạy, việc làm tiếp |
| [docs/CONNECT-05.md](docs/CONNECT-05.md) | Vòng này đổi gì, bảng thay cổng kiểm, ba điều từng chặn |
| [docs/pr](docs/pr/README.md) | Nháp hai PR, diff 04 sang 05, đường về `main` |
| `bang-chung/linux/goi/` | Bảng thành phần của gói đã đo: SHA nguồn, toolchain, mã băm từng tệp |
| `bang-chung/` | Kết quả máy đọc được và nhật ký đã lọc |
| `plugin/`, `Hardware-AI-Studio.mcpb` | Ba plugin nháp và tiện ích, đúng tệp đã đo |
| `submissions/` | Hồ sơ kênh, bản không có thông tin riêng |
| `trang-xem-thu`, `trang-du-lieu-mau`, `loi-nhac` | Trang tải và lời nhắc đã sinh |
| `connect-05.bundle` | Mã nguồn 05 |
| `cad-runtime.bundle` | Một commit CAD3D `434e8225…`, bản sửa hủy lệnh, chưa có trên GitHub |
| `SHA256SUMS`, `BAN-GIAO.json`, `release.json` | Mã băm và mô tả |

## Dựng lại từ nguồn

Cần Git, Node 22, Rust và mạng. Runtime CAD lấy từ bundle, vì commit đó chưa có trên GitHub. Trong một clone của [labwired-core](https://github.com/vansyson1308/labwired-core), với hai tệp bundle đặt ở gốc clone:

```
git fetch connect-05.bundle feature/connect-05-owner-rc
git worktree add --detach ../connect-05 FETCH_HEAD
git clone --no-checkout https://github.com/vansyson1308/cad3d ../cad3d-05
git -C ../cad3d-05 fetch "$PWD/cad-runtime.bundle" '+refs/heads/*:refs/heads/bundle/*'
cd ../connect-05
node apps/connect/phat-hanh/ban-qa.mjs --out RA --cad-tu ../cad3d-05
npm ci --ignore-scripts --prefix apps/machlab
npm ci --ignore-scripts --prefix apps/machlab/mcp
node apps/connect/tong-kiem/tong-kiem.mjs --goi GÓI.zip --goi-sha MÃ_GÓI --tien-ich RA/Hardware-AI-Studio.mcpb --out KẾT_QUẢ
```

`GÓI.zip` là tệp `Hardware-AI-Studio-…-x64.zip` trong `RA`; `MÃ_GÓI` là SHA-256 của nó, ở mục `package` của `RA/thanh-phan.json`. Thiếu trợ lý, chữ ký hay gói của agent CAD thì tổng kiểm ghi BLOCKED và thoát mã 3; mã 1 mới là có ca hỏng.

`ban-qa.mjs` dựng một lần và luôn ghi UNSIGNED. ZIP mang giờ dựng nên mã của nó đổi mỗi lần; `.mcpb` và ba plugin thì phải ra đúng mã trong `SHA256SUMS`. So một bản dựng với bảng: `node apps/connect/phat-hanh/thanh-phan.mjs kiem`.
