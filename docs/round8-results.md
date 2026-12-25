# Kết quả vòng 8, thiết kế tham số

**CHỜ CI.** CAD3D đã chốt commit; chưa bàn giao cặp nào cho vòng này tới khi CI của cặp đạt hết. Bản dùng được vẫn là cặp [vòng 7.2](round7.2-results.md): labwired-core `038826f247bd25e55fc877fb0a5c1f9a2433d9e1`, cad3d `bb2e5b8cb6cc6799dff623092983e37ce004f59f`.

Nhánh `claude/hardware-studio-r8`, không mở PR, không phát hành. Nhánh này đang ghim cad3d `1ee641896dc4c731adff2a60ca924a8215c6e637`; CI của cặp này đang chạy.

| Việc | Trạng thái | Bằng chứng |
|---|---|---|
| Ứng dụng đọc hợp đồng `hsa.parametric-model/v1`, màn Thiết kế tham số | Xong phía ứng dụng | `npm test`, có máy chủ CAD giả ghi rõ chỉ để thử |
| CAD3D chưa có khả năng này: ứng dụng nói đúng, chức năng cũ còn nguyên | Xong | `e2e/tham-so.mjs` thoát mã 3 với CAD3D `bb2e5b8c` |
| Bài hộp đen với CAD3D thật, kể cả bấm duyệt trên trang | Đạt trên Linux, chờ CI trên cặp cuối | Commit `1ee64189`, seed 9001 và 20261225: đạt trọn, 17 trên 17 tệp STEP mỗi lần ra đúng kết quả mong đợi. Commit `b7c642cc` trước đó trượt vì CAD3D báo giá đỡ "không đổi" khi lỗ của nó bị dời |
| Nâng cấp từ 7.2 khi phiên client cũ còn mở | Đạt trên Linux, chờ CI trên cặp cuối | `e2e/nang-cap.mjs` với commit `1ee64189`. Commit `ab0bfd5f` trước đó trượt: phiên cũ không vào được kho nữa cho tới khi mở lại |
| STEP, manifest, BOM do Open CASCADE đọc lại | Công cụ xong; chưa có lượt CI trên cặp cuối | `cham-hinh/` |
| Personal và gói Windows trên cặp cuối | **Chờ SHA của CAD3D** | |
| `OWNER_CONNECTED`, Windows 10 và 11 thật | **Chưa thử** | Chỉ máy của chủ dự án chứng minh được |
| `TRIAL`, `PUBLIC` | **BLOCKED** | Không đổi so với vòng 7.1 |

Hướng dẫn cho client mới: [thiet-ke-tham-so.md](thiet-ke-tham-so.md).
