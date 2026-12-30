# Đọc trước: CONNECT-03

Tệp cài `.exe` theo tài khoản, plugin cho Claude, Antigravity và Codex, trang tải bản thử kín và hồ sơ nộp cho Hardware AI Studio trên Windows x64.

**Tình trạng: RC_INTERNAL.** Đây là bản nội bộ để kiểm. Chưa nộp, chưa ký, chưa có ở danh mục nào. TRIAL và PUBLIC vẫn đóng.

| Cổng | Trạng thái |
|---|---|
| Phép thử máy tự làm | Xem [kết quả](docs/KET-QUA-03.md): Linux; tệp `.exe` mới chạy dưới Wine |
| Windows CI, Windows 10, Windows 11 | NOT_RUN cho bản này |
| Kiểm chéo với CAD | CROSS_CHECKED trên Linux; Windows NOT_RUN |
| CLIENT_VERIFIED | NOT_RUN: chưa có phiên trợ lý đã đăng nhập nào chạy |
| Chữ ký số | SIGNING_BLOCKED: chưa có chứng thư |
| Danh mục Claude | DRAFT, PORTAL_VALIDATION_NOT_RUN |
| Danh mục Antigravity | DRAFT |
| Danh mục ChatGPT/Codex | ELIGIBILITY_BLOCKED |

## Bắt đầu từ đâu

- **Việc chỉ chủ dự án làm được:** [bảng việc](submissions/shared/owner-actions.vi.md).
- **Có một máy Windows để thử:** giải nén `Kiem-thu-Connect.zip` và làm mục dưới.
- **Muốn xem sản phẩm:** `bang-chung/clip/demo-technical-preview.mp4`, 89 giây, phụ đề tiếng Anh.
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
| `connect-03.bundle` | Các commit chưa push. Trong một clone có `9cd777cf`: `git fetch connect-03.bundle feature/connect-03-directory` |
| `release.json`, `BAN-GIAO.json`, `SHA256SUMS` | Bản mô tả phát hành, SHA nguồn, mã băm |

## Tài liệu

[Hướng dẫn](docs/HUONG-DAN.vi.md) · [Guide](docs/GUIDE.en.md) · [CONNECT-03](docs/CONNECT-03.md) · [Điều kiện](docs/DIEU-KIEN.md) · [Quyền phân phối](docs/QUYEN-PHAN-PHOI.md) · [Ký số](phat-hanh/KY-SO.md) · [Client khác](docs/CLIENT-KHAC.md) · [Kiểm trên Windows](docs/KIEM-TREN-WINDOWS.md) · [Vòng thử kín](docs/THU-KIN.md) · [Nguồn](docs/NGUON.md)
