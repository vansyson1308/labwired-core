# Kết quả vòng 8, thiết kế theo tham số

Nhánh `claude/hardware-studio-r8`, không mở PR, không phát hành. Cặp đã thử: labwired-core `723732f86bcd7bb41684a09328f5e0adcf26f331` và cad3d `1ee641896dc4c731adff2a60ca924a8215c6e637`. Commit bàn giao là commit chứa tệp này: nó chỉ thêm tài liệu, và cũng có lượt CI Personal của chính nó. Cặp [vòng 7.2](round7.2-results.md) vẫn dùng được: labwired-core `038826f247bd25e55fc877fb0a5c1f9a2433d9e1`, cad3d `bb2e5b8cb6cc6799dff623092983e37ce004f59f`.

**Vòng này chưa chạy trên máy của chủ dự án.** Mọi kết quả Windows là trên Windows Server 2025 của GitHub Actions, trong hồ sơ người dùng tạm, không đăng nhập AI nào.

Hai lượt CI của cặp, chạy một lần, không job nào phải chạy lại:

- [Lượt 51850847662](https://github.com/vansyson1308/labwired-core/actions/runs/51850847662), Personal: 5 trên 5 job đạt.
- [Lượt 51850847676](https://github.com/vansyson1308/labwired-core/actions/runs/51850847676), gói và thiết kế theo tham số: 13 trên 13 job đạt, không job nào bị bỏ qua.

## Bảng kết quả

| Việc | Trạng thái | Bằng chứng |
|---|---|---|
| Từ kho trống, một client: tạo, sửa, duyệt trên trang CAD3D, lưu, xuất, đóng, mở lại | PASS | `e2e/tham-so.mjs`, job tham-so trên Windows; và trên Linux |
| STEP của từng chi tiết và của cụm, đọc bằng Open CASCADE, so với công thức riêng của phía Lab | PASS, 17 trên 17 tệp ra đúng kết quả mong đợi, gồm một tệp cố ý sai phải bị bắt | Job "chấm STEP của cụm tham số" |
| Manifest và BOM so với khối đo được trong STEP | PASS | Cùng job |
| Trường hợp phải bị chặn: ống lệch 1 mm, đề xuất cũ, vòng tham chiếu, biên dạng hở, sai đơn vị | PASS: đúng tên lỗi, không duyệt, lưu hay xuất được | `e2e/tham-so.mjs` |
| Dời ống trong STEP rồi khai lại mã băm | PASS: bị bắt, kể cả khi sửa manifest theo | Cùng phép thử |
| CAD3D cũ chưa có khả năng này | PASS: màn mới nói rõ là chưa có, việc cũ chạy tiếp | `npm test`; `e2e/tham-so.mjs` thoát mã 3 với CAD3D `bb2e5b8c` |
| Cài mới: Claude Desktop, Claude Code, Codex | PASS | Lượt Personal, ba job |
| Nâng cấp từ cặp 7.1 và 7.2 có dữ liệu, phiên client cũ còn mở, Rollback, quay lại | PASS | Lượt Personal, hai job |
| Hồi quy: từ bản vẽ, 808619 và sai một bit, nhập và kiểm hồ sơ, hai MCP một kho, đổi chủ kho, 30 lần mở nguội | PASS | Sáu job "thử gói trên máy khác" còn lại |
| Phép thử nhỏ của ứng dụng | PASS: 117 trên Linux; 104 trên Windows, ở đó hai nhóm dùng máy chủ giả bị bỏ qua | `npm test` |
| Bộ test Rust của CAD3D đúng commit | PASS: Linux 404 của ứng dụng và 2655 của nhân, 3 bài dài CAD3D đánh dấu bỏ qua; Windows 402 | Linux chạy tay ở phía Lab; Windows ở job Codex |
| CI của repo cad3d tại đúng SHA | Phiên CAD3D báo 16 trên 16 job đạt; phía Lab **không tự đọc được** | [Lượt 51847765550](https://github.com/vansyson1308/cad3d/actions/runs/51847765550) |
| Trace của vỏ đèn | **Chưa hỗ trợ**, không tính là đạt | Job ho-so |
| Cơ cấu chuyển động | **Chưa kiểm** | Vòng này chỉ có cụm tĩnh |
| `OWNER_CONNECTED`; Windows 10 và 11 thật; Smart App Control | **Chưa thử** | Chỉ máy của chủ dự án chứng minh được |
| `TRIAL`, `PUBLIC` | **BLOCKED** | Không đổi so với vòng 7.1 |

## Bài nghiệm thu: giá đỡ, bích và ống lót

Ba chi tiết gốc. R2 đi từ R1 bằng một đề xuất. Thể tích dưới đây do phía Lab tính bằng công thức riêng; STEP đọc ra trùng trong sai số tương đối 1e-9.

| | R1: N=5, x=−6, D=20 | R2: N=7, x=4, D=24 |
|---|---|---|
| Số khối trong STEP của cụm | 7 | 9 |
| BOM: giá, bích, ống | 1, 1, 5 | 1, 1, 7 |
| Hộp bao | 148 × 100 × 14 mm | 148 × 100 × 14 mm |
| Giá đỡ | 113094,018 mm³ | 111101,494 mm³ |
| Bích | 23671,272 mm³ | 22176,880 mm³ |
| Một ống lót | 527,788 mm³ | 527,788 mm³ |
| Khe bán kính quanh ống | 0,2 mm | 0,2 mm |

Lưu R2 xong, R1 và ZIP của nó còn nguyên từng byte. Sửa riêng từng tham số trên một nháp khác thì chỉ chi tiết phụ thuộc mới đổi.

Bộ thử còn có một chi tiết chữ L, xoay quanh hai trục khác nhau, và một biến thể rút theo seed, in ra log trước khi dựng:

| Seed | Biến thể | Chạy ở |
|---|---|---|
| `51850847676-1` | N=4, x=−2,88, D=22,01, góc đầu 4,5° | CI, Windows |
| `9001` | N=4, x=−6,26, D=16,73, góc đầu 24,5° | Linux |
| `20261225` | N=4, x=6,59, D=16,63, góc đầu 23,5° | Linux |

STEP của cụm là assembly có tên chi tiết và vị trí từng lần đặt. STEP của từng chi tiết là tệp một khối.

## Bằng chứng tải về được

Trong [lượt 51850847676](https://github.com/vansyson1308/labwired-core/actions/runs/51850847676), không artifact nào dưới đây chứa ứng dụng:

| Artifact | Có gì | Giữ tới |
|---|---|---|
| `hinh-hoc-cum-tham-so` | ZIP xuất ra, STEP từng chi tiết và cụm, BOM, manifest, thiết kế mở lại được, tệp cố ý sai | 24/01/2027 |
| `cham-hinh-cum-tham-so` | Báo cáo đo độc lập, từng phép | 24/01/2027 |
| `kiem-thu-tham-so` | Ảnh màn hình trước và sau, các lệnh MCP đã lọc, thời gian, mã băm | 01/01/2027 |

## Lỗi tìm ra ở CAD3D trong vòng này, đã sửa trước khi chốt

| Lỗi | Ảnh hưởng | Nay |
|---|---|---|
| Lỗ bị dời mà chi tiết vẫn báo "không đổi" | Người duyệt có thể bỏ sót | So từng mặt, cạnh và đỉnh |
| Phiên client của bản 7.2 còn mở lúc nâng cấp mất đường vào kho | Phải mở lại client mới dùng tiếp được | Phiên cũ dùng tiếp được |

## Thời gian đo được

Máy GitHub Actions, Windows Server 2025; máy ở nhà sẽ khác. Mỗi số là một lần đo.

| Việc | Thời gian |
|---|---|
| Cài mới: Claude Desktop, Claude Code, Codex | 9 phút 02 giây; 8 phút 40 giây; 7 phút 35 giây |
| Nâng cấp từ 7.2; từ 7.1 | 7 phút 04 giây; 6 phút 46 giây |
| Setup lần hai; Verify | 3,5 giây; 3,8 giây |
| Rollback; đi tới lần nữa | 16,6 giây; 16,6 giây |
| Dựng cụm giá đỡ; xuất hồ sơ của biến thể (Linux) | 0,14 đến 0,16 giây; 0,5 giây |

Nâng cấp lâu hơn vòng 7.2, khi đó là 4 phút 27 giây đến 5 phút 51 giây. Phép thử không tách riêng được phần nào do CAD3D có thêm mã và phần nào do máy.

Đóng gói mất khoảng 5 phút. Gói sau khi bung nặng 156 MB, gồm 1625 tệp. Bản ZIP của gói vẫn **cách ly, chưa duyệt, không dùng để cài**.

## Kiểm và cập nhật

Bản 7.2 đang chạy tốt thì không bắt buộc cập nhật. Cách làm: [Cập nhật khi đã có ứng dụng](../PERSONAL-SETUP.md#cập-nhật-khi-đã-có-ứng-dụng). Hướng dẫn cho client mới: [thiet-ke-tham-so.md](thiet-ke-tham-so.md).

Chạy lại bài hộp đen và chấm STEP. Cần một gói đã dựng, Playwright, và Python có `cadquery-ocp==8.0.1.1.0`:

```bash
node apps/hardware-demo/e2e/tham-so.mjs /duong/dan/Hardware-Studio-AI /tmp/tham-so 20261225
```

```bash
python -I apps/hardware-demo/cham-hinh/cham.py bai /tmp/tham-so/hinh-hoc
```

## Giới hạn

- Chỉ cụm tĩnh. "Không thấy lấn vào nhau" nói về hình danh nghĩa, không nói về dung sai, độ bền, cách lắp hay gia công được.
- CAD3D không ghi ai đã cho từng con số. Ứng dụng chỉ phân biệt số ghi thẳng và số tính theo công thức; người duyệt vẫn phải đọc từng số.
- CAD3D vòng 8 gặp bàn làm việc 7.2 đang mở thì báo đóng bản đó trước. Chiều ngược lại dùng tiếp được.
- `main` **chưa có** ứng dụng này.
- Các giới hạn khác của [vòng 7.2](round7.2-results.md#giới-hạn) còn nguyên.
