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
| `thanh-phan.json`, `ban.json` | Bảng thành phần của gói đã đo: SHA nguồn, toolchain, mã băm từng tệp |
| `bang-chung/` | Kết quả máy đọc được và nhật ký đã lọc |
| `plugin/`, `Hardware-AI-Studio.mcpb` | Ba plugin nháp và tiện ích, đúng tệp đã đo |
| `submissions/` | Hồ sơ kênh, bản không có thông tin riêng |
| `trang-xem-thu`, `trang-du-lieu-mau`, `loi-nhac` | Trang tải và lời nhắc đã sinh |
| `connect-05.bundle` | Mã nguồn 05 |
| `SHA256SUMS`, `BAN-GIAO.json`, `release.json` | Mã băm và mô tả |

## Dựng lại từ nguồn

Trong một clone của [labwired-core](https://github.com/vansyson1308/labwired-core):

```
git fetch connect-05.bundle feature/connect-05-owner-rc
git worktree add --detach ../connect-05 FETCH_HEAD
cd ../connect-05
node apps/connect/phat-hanh/ban-qa.mjs --out RA
node apps/connect/tong-kiem/tong-kiem.mjs
```

`ban-qa.mjs` dựng một lần và luôn ghi UNSIGNED. ZIP mang giờ dựng nên mã của nó đổi mỗi lần; `.mcpb` và ba plugin thì phải ra đúng mã trong `SHA256SUMS`. So một bản dựng với bảng: `node apps/connect/phat-hanh/thanh-phan.mjs kiem`.
