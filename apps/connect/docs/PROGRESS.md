# Tiến độ CONNECT-01

Nhánh `feature/connect-01`, tách từ `f8b01ab43d467e4b8f92e8bf8b3ecc214bd372a4`. Chỉ có commit cục bộ và bundle trong bộ bàn giao; **chưa push** vì hợp đồng yêu cầu chủ dự án cho phép.

## Đã xong

- Bộ cài người dùng: Install, Connect, Verify, Disconnect, Rollback, Uninstall tách rời; Codex không cần CLI.
- Tiện ích `.mcpb` một cửa vào hai máy chủ.
- Trang /connect hai ngôn ngữ; cổng chặn bản công khai; màn Kết nối của Studio dùng chung lời nhắc.
- Công thức dựng từ cặp đã ghim; bộ thử chạy ngoại tuyến; lệnh kiểm gói bàn giao của B.
- Workflow `.github/workflows/connect-01.yml` viết sẵn, **chưa chạy lần nào**.

## Làm tiếp, theo thứ tự

1. Chủ dự án cho phép push `feature/connect-01`. Workflow tự chạy; sửa những gì chỉ Windows mới lộ ra.
2. Dựng gói trên Windows bằng `installer/dung.mjs`, điền `bytes`, `sha256` của gói vào `release.json`.
3. Chạy `KIEM-TREN-WINDOWS.md` phần 2 cho từng ứng dụng, ghi `status`, `version`, `evidence` vào `release.json`.
4. Khi B có `connect-handoff/v1`: chạy lệnh trong `KET-QUA.md`, mục CAD.
5. Muốn màn Kết nối mới đi trong gói thì ghim lại Lab sang một commit của nhánh này, rồi chạy lại toàn bộ. Cặp R11 đang ghim vẫn mang màn Kết nối cũ.

## Lưu ý cho người làm tiếp

- Hai phép thử mở `cad3d-mcp` không được chạy cùng lúc: bộ cài nhìn tiến trình của cả máy.
- Sửa mã bộ cài xong phải đóng gói lại; gói từ chối chạy khi một tệp lệch `SHA256SUMS`.
- Phép thử bộ cài và tiện ích phải chạy từ ZIP đã giải nén. Lỗi thiếu dấu `/` trong ZIP chỉ lộ ra ở đó.
- Không dùng artifact `cach-ly-chua-duyet` của CI.
