# Đọc trước: CONNECT-02

Bộ cài, màn Kết nối trong Studio, tiện ích Claude Desktop và trang hướng dẫn cho Hardware AI Studio trên Windows x64.

**Tình trạng: RC_INTERNAL.** Đây là bản nội bộ để kiểm.

| Cổng | Trạng thái |
|---|---|
| Phép thử máy tự làm | Xem [kết quả](docs/KET-QUA.md): Linux và Windows Server trên CI |
| CLIENT_VERIFIED | NOT_RUN: chưa có phiên Codex hay Claude đã đăng nhập nào chạy |
| Chữ ký số | SIGNING_BLOCKED: chưa có chứng thư |
| Kiểm chéo với CAD | SELF_TESTED: chưa nhận ZIP của agent CAD |
| Windows 10, Windows 11 | NOT_RUN: CI chỉ có Windows Server |
| Tải thật qua HTTPS | NOT_RUN: chưa có nơi để gói |

## Bắt đầu từ đâu

- Có máy Windows với ứng dụng AI đã đăng nhập: [thẻ 10 phút](docs/THE-10-PHUT.md).
- Cần quyết định gì: [việc của chủ dự án](docs/QUYET-DINH.md).
- Tiếp tục công việc sau khi đổi phiên: [tiến độ](docs/PROGRESS.md).

## Người dùng sẽ làm gì

Giải nén, mở `Cai-dat.cmd`, gõ 1. Studio tự mở. Trong màn Kết nối, bấm nối Codex hoặc Claude Desktop, xem hai mục sẽ thêm, đồng ý, mở lại ứng dụng đó, rồi bấm “Bắt đầu thử”. Studio tự đối chiếu và chỉ báo “Đã chạy thử” khi chính trợ lý đã sửa đúng bản nháp trong kho này.

## Dựng gói Windows

Bộ này không kèm gói Windows dựng sẵn: gói CI chưa ký, không được đưa ra ngoài. Trên Windows, với Git, mạng và Node 22.24.0:

```powershell
node apps\connect\installer\dung.mjs --out C:\goi
```

Commit CAD chỉ nằm trong bản sao cục bộ thì thêm `--cad-tu THƯ_MỤC`; gói sẽ tự ghi là nguồn CAD chưa công khai.

## Tổng kiểm bằng một lệnh

Giải nén `Kiem-thu-Connect-02.zip`. Dùng tài khoản thường, không cần mạng:

```bat
Tong-kiem.cmd C:\goi\GÓI.zip MÃ_SHA256 C:\goi\Hardware-AI-Studio.mcpb C:\goi\ket-qua
```

Chi tiết, cách thêm ZIP của agent CAD và nghĩa của mã thoát: [kiểm trên Windows](docs/KIEM-TREN-WINDOWS.md).

## Xem trang

```bash
node xem-thu.mjs trang-xem-thu
```

Mở địa chỉ lệnh in ra; nó chỉ nghe trên máy này. `trang-du-lieu-mau` là cùng trang với một gói bịa có nhãn.

## Trong bộ này

| Chỗ | Là gì |
|---|---|
| `Hardware-AI-Studio.mcpb` | Tiện ích cho tab Chat của Claude Desktop, chưa ký |
| `Kiem-thu-Connect-02.zip` | Bộ kiểm ngoại tuyến cho Windows |
| `adapter` | Adapter và launch spec cho phép kiểm của agent CAD |
| `bang-chung` | Kết quả máy đọc được và báo cáo, tách theo môi trường |
| `trang-xem-thu`, `trang-du-lieu-mau`, `loi-nhac` | Trang và lời nhắc đã sinh |
| `vong-truoc/CONNECT-01-QC-A.zip` | Gói QC của vòng trước, giữ nguyên byte |
| `connect-02.bundle` | Mọi commit của nhánh. Trong một clone có `f8b01ab4`: `git fetch connect-02.bundle feature/connect-02-windows-pilot` |
| `release.json`, `BAN-GIAO.json`, `SHA256SUMS` | Bản mô tả phát hành, SHA nguồn, mã băm |

## Tài liệu

[Hướng dẫn](docs/HUONG-DAN.vi.md) · [Guide](docs/GUIDE.en.md) · [Điều kiện](docs/DIEU-KIEN.md) · [Quyền phân phối](docs/QUYEN-PHAN-PHOI.md) · [Ký số](phat-hanh/KY-SO.md) · [Client khác](docs/CLIENT-KHAC.md) · [Vòng thử kín](docs/THU-KIN.md) · [CONNECT-03](docs/CONNECT-03.md) · [Nguồn](docs/NGUON.md)
