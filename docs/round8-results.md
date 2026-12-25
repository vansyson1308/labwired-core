# Kết quả vòng 8, thiết kế tham số

**CHỜ TÍCH HỢP.** Chưa có cặp SHA nào để bàn giao cho vòng này. CAD3D chưa chốt commit ứng viên, nên phần đối chiếu cuối chưa chạy trên CI. Bản dùng được vẫn là cặp [vòng 7.2](round7.2-results.md): labwired-core `038826f247bd25e55fc877fb0a5c1f9a2433d9e1`, cad3d `bb2e5b8cb6cc6799dff623092983e37ce004f59f`.

Nhánh `claude/hardware-studio-r8`, không mở PR, không phát hành. Nhánh này đang ghim cad3d `1dd122845b2de3b1b493efca7cc2b3467da16fba`, là bản **chưa có** thiết kế tham số.

| Việc | Trạng thái | Bằng chứng |
|---|---|---|
| Ứng dụng đọc hợp đồng `hsa.parametric-model/v1`, màn Thiết kế tham số | Xong phía ứng dụng | `npm test`, có máy chủ CAD giả ghi rõ chỉ để thử |
| CAD3D chưa có khả năng này: ứng dụng nói đúng, chức năng cũ còn nguyên | Xong | `e2e/tham-so.mjs` thoát mã 3 với CAD3D `bb2e5b8c` |
| Bài hộp đen với CAD3D thật | **CHƯA ĐẠT, chờ CAD3D** | Commit phát triển `78b294e6` chưa có trang duyệt mô hình, và báo sai chi tiết "không đổi" khi lỗ bị dời |
| STEP, manifest, BOM do Open CASCADE đọc lại | Công cụ xong; chưa có lượt CI trên cặp cuối | `cham-hinh/` |
| Personal và gói Windows trên cặp cuối | **Chờ SHA của CAD3D** | |
| `OWNER_CONNECTED`, Windows 10 và 11 thật | **Chưa thử** | Chỉ máy của chủ dự án chứng minh được |
| `TRIAL`, `PUBLIC` | **BLOCKED** | Không đổi so với vòng 7.1 |

Hướng dẫn cho client mới: [thiet-ke-tham-so.md](thiet-ke-tham-so.md).
