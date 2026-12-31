# Đọc trước: CONNECT-04

Tệp cài `.exe` theo tài khoản, plugin cho Claude, Antigravity và Codex, trang tải bản thử kín và hồ sơ nộp cho Hardware AI Studio trên Windows x64.

**Tình trạng: RC_INTERNAL.** Đây là bản nội bộ để kiểm. Chưa nộp, chưa ký, chưa có ở danh mục nào. TRIAL và PUBLIC vẫn đóng.

| Cổng | Bây giờ |
|---|---|
| Tự kiểm trên Linux và trên Windows CI | Số đo và mã ca: [KET-QUA-04](docs/KET-QUA-04.md) |
| Kiểm chéo bằng bộ v4 của agent CAD | Như trên, ghi theo từng đường và từng mã băm |
| Trợ lý thật đã đăng nhập trên Windows 11 | **Chưa chạy** |
| Chữ ký số | **Chưa có chứng thư** |
| Hồ sơ nộp | **DRAFT**, nằm trong ZIP riêng, không ở đây và không ở git |

## Bắt đầu từ đâu

- **Việc chỉ chủ dự án làm được:** `OWNER-REVIEW.vi.md` trong ZIP hồ sơ. Bản không có tên người: [bảng việc](submissions/shared/owner-actions.vi.md).
- **Có một máy Windows để thử:** giải nén `Kiem-thu-Connect.zip` và làm mục dưới.
- **Muốn xem sản phẩm:** `bang-chung/clip/demo-technical-preview.mp4`, dưới 90 giây, phụ đề tiếng Anh.
- **Tiếp tục sau khi đổi phiên:** [tiến độ](docs/PROGRESS.md).

## Thử trên Windows

Bộ này không kèm gói Windows dựng sẵn: gói chưa ký không được đưa ra ngoài. Người dựng cần Git và mạng, không cần Visual Studio, Node, Rust hay quyền quản trị.

1. Giải nén `Kiem-thu-Connect.zip`, bấm đúp `Dung-tu-nguon.cmd`. Lệnh này lấy đúng commit trong `nguon.bundle`, dựng gói, tiện ích và tệp `.exe` rồi xếp vào `dau-vao`.
2. Bấm đúp `Bat-dau.cmd`. Máy tự kiểm trong hồ sơ tạm và để một ZIP kết quả đã lọc ra Desktop. Không gửi gì đi.
3. Làm `The-thu-tay.md` với một trợ lý đã đăng nhập. Chỉ bước này cho ra CLIENT_VERIFIED.

## Trong bộ này

| Chỗ | Là gì |
|---|---|
| `plugin/` | Ba plugin nháp và marketplace cục bộ để thử |
| `submissions/` | Hồ sơ nộp từng kênh, bản nháp |
| `Hardware-AI-Studio.mcpb` | Tiện ích cho tab Chat của Claude Desktop, chưa ký, cài tay, không nộp danh mục |
| `Kiem-thu-Connect.zip` | Bộ kiểm cho Windows, có sẵn ZIP kiểm chéo của agent CAD |
| `adapter/` | Adapter cho phép kiểm của agent CAD |
| `bang-chung/` | Kết quả máy đọc được, tách theo môi trường |
| `trang-xem-thu`, `trang-du-lieu-mau`, `loi-nhac` | Trang và lời nhắc đã sinh. Xem bằng `node xem-thu.mjs trang-xem-thu` |
| `connect-04.bundle` | Các commit sau nhánh 03. Trong một clone có `29cc9ba7`: `git fetch connect-04.bundle feature/connect-04-directory-rc` |
| `release.json`, `BAN-GIAO.json`, `SHA256SUMS` | Bản mô tả phát hành, SHA nguồn, mã băm |

## Tài liệu

[Hướng dẫn](docs/HUONG-DAN.vi.md) · [Guide](docs/GUIDE.en.md) · [CONNECT-04](docs/CONNECT-04.md) · [Điều kiện](docs/DIEU-KIEN.md) · [Quyền phân phối](docs/QUYEN-PHAN-PHOI.md) · [Ký số](phat-hanh/KY-SO.md) · [Client khác](docs/CLIENT-KHAC.md) · [Kiểm trên Windows](docs/KIEM-TREN-WINDOWS.md) · [Vòng thử kín](docs/THU-KIN.md) · [Nguồn](docs/NGUON.md)
