# Kết quả vòng 7.2, nâng cấp bản cá nhân và đối chiếu trace

Nhánh `claude/hardware-studio-demo`, không mở PR, không phát hành. Cặp đã thử: labwired-core `bb5d25a8e8440a54597a86bf0b38a4f4a7f3bb87` và cad3d `bb2e5b8cb6cc6799dff623092983e37ce004f59f`. Commit bàn giao là commit chứa tệp này: nó chỉ thêm tài liệu, và cũng có lượt CI Personal của chính nó. Cặp trước, đã bàn giao ở [vòng 7.1](round7.1-results.md): `41f516f940a881a39a83770f684300ede842a3b5` và `722e364c94152e11e545f2a4bf0257655f45578c`.

**Chủ dự án báo đã mở được ứng dụng trên máy của mình.** Chưa có báo cáo nào ghi rõ commit, client và phiên bản Windows của lần đó, nên bảng dưới không tính nó là bằng chứng cho cặp nào. Trang "Bản đang chạy" ở vòng này sinh ra để lần sau biết được.

**Vòng này chưa chạy trên máy của chủ dự án.** Mọi kết quả Windows là trên Windows Server 2025 của GitHub Actions, trong hồ sơ người dùng tạm, không đăng nhập client nào.

## Bảng kết quả

| Việc | Trạng thái | Bằng chứng |
|---|---|---|
| CAD `bb2e5b8c`: checkout riêng, đủ bộ test | PASS, 298 đạt | Chạy trên Linux. Hai nhánh `claude/round7-approval` và `claude/verify-dock-digit` cùng trỏ commit này |
| CAD `bb2e5b8c`: bộ test trên Windows bằng đúng bộ Rust của bộ cài | PASS, 297 đạt, 0 trượt | [Lượt 51821693897](https://github.com/vansyson1308/labwired-core/actions/runs/51821693897), job Codex |
| CI của repo cad3d tại đúng SHA | Phiên CAD báo 16/16 job đạt; vòng này **không tự đọc được** lượt đó | Hai lượt mà phiên CAD nêu: [51738877465](https://github.com/vansyson1308/cad3d/actions/runs/51738877465), [51756379329](https://github.com/vansyson1308/cad3d/actions/runs/51756379329) |
| Chữ số: ZIP và đúng trace gốc | PASS | `e2e/ho-so.mjs`: hồ sơ xuất từ trang CAD3D thật, trace lấy từ kho theo SHA-256 |
| Chữ số: trace bị sửa, trace của hồ sơ khác | PASS: bị từ chối | Cùng phép thử |
| Chữ số: chỉ có ZIP | PASS: ghi "chưa đối chiếu trace", không tính là đạt | Cùng phép thử |
| STEP hỏng | PASS: hình học không đạt | Cùng phép thử |
| Vỏ đèn | Hình học PASS, trace **chưa hỗ trợ** | Hồ sơ LightDock của CAD3D không mang trace; ứng dụng nói đúng như vậy |
| Cơ cấu lật | **Chưa kiểm** | Ứng dụng luôn ghi riêng dòng này |
| Nâng cấp từ cặp 7.1 có dữ liệu thật | PASS, 8 bước | [Lượt 51821693897](https://github.com/vansyson1308/labwired-core/actions/runs/51821693897), job nâng cấp, PowerShell bị khóa; và trên Linux |
| Cài mới, một client: Claude Desktop, Claude Code, Codex | PASS | Cùng lượt, ba job |
| Gói dựng ở một máy, đối chiếu tĩnh và quét Defender, rồi mở trên máy Windows khác: ứng dụng, duyệt, kiểm hồ sơ, mở nguội 30 lần, hai client | PASS, không có kết nối nào ra ngoài | [Lượt 51821693909](https://github.com/vansyson1308/labwired-core/actions/runs/51821693909) |
| Trang "Bản đang chạy" | PASS | Trong hai phép thử trên: đúng hai SHA theo biên nhận, đúng client, không lộ đường dẫn, tên người hay tên dự án |
| Phạm vi MCP theo thư mục, trả về mọi thư mục, ngắt | PASS, với Claude Code | Job nâng cấp. Claude Desktop và Codex không có phạm vi này |
| `OWNER_CONNECTED` với cặp mới | **Chưa thử** | Chỉ phiên thật của chủ máy chứng minh được |
| Windows 10, 11 thật; Smart App Control bật | **Chưa thử** | Không có máy |
| `TRIAL`, `PUBLIC` | **BLOCKED** | Không đổi so với vòng 7.1 |

## Nâng cấp trên hồ sơ có dữ liệu

Phép thử cài cặp 7.1 bằng chính bộ cài của nó, rồi làm dữ liệu như người dùng: ảnh HS-06 gắn với dự án, duyệt R1 dày 6 mm, sửa riêng độ dày thành 8 mm, duyệt R2, một dự án chữ số có trace, một vỏ đèn, bốn hồ sơ đã xuất. Tổng cộng 13 tệp thiết kế.

| Kiểm | Trước và sau |
|---|---|
| 13 tệp trong kho, gồm trace gốc, ảnh, hồ sơ, khóa niêm phong lần duyệt | Cùng SHA-256 từng tệp sau Setup, Setup lần hai và Verify |
| Mốc R1, R2: mã nội dung, trạng thái đã duyệt | Không đổi |
| Liên kết ảnh với dự án | Còn, ứng dụng đọc lại được |
| Bốn hồ sơ xuất từ bản cũ, kiểm bằng bản mới | Tấm và đèn đạt hình học; chữ số khớp trace gốc |
| Các mục MCP khác và mục khác của người dùng trong ba client | Không đổi |
| Phiên client cũ còn mở kho suốt lúc nâng cấp | Setup vẫn xong; phiên cũ đọc ra đúng dự án |
| Tắt ngang rồi mở lại; mất một tệp của ứng dụng; kho chỉ đọc (Windows) | Dữ liệu còn nguyên; Verify nói đúng tên tệp; Setup dừng trước khi đổi gì |
| Rollback | Bản cũ mở **kho sao lưu**, trùng từng byte. Kho của bản mới được giữ riêng |
| Rollback lần nữa | Về bản mới với đúng kho của nó, còn cả dự án làm sau khi nâng cấp |

Mã băm ở lượt Windows, trước và sau bằng nhau (mười sáu ký tự đầu; danh sách đủ trong `report.json` của artifact `nang-cap`, giữ 14 ngày):

| Thứ | SHA-256 |
|---|---|
| R1 của tấm HS-06, mã nội dung; hồ sơ | `9a0b898947bc09bf`; `15749c764642aa0a` |
| R2 của tấm HS-06, mã nội dung; hồ sơ | `32b868dd61e050da`; `b1ec083e0921eea0` |
| R1 của chữ số, mã nội dung; hồ sơ | `b53590da6e0e038c`; `3982deb1741ad180` |
| R1 của vỏ đèn, mã nội dung; hồ sơ | `8a634c688d9b8ee6`; `cb34412ccfe4e549` |
| Trace gốc 808619 trong kho | `0281542018244c8b` |
| Ảnh HS-06, ở ứng dụng và ở CAD3D | `8544fc2be61a4084` |
| Bảng liên kết ảnh và dự án | `ddbc0bc8be674734` |

Tệp phiên của bàn làm việc (`app.key`, `app.port`, `app.lock`) không tính: CAD3D tạo mới mỗi lần mở.

## Lỗi tìm ra và đã sửa

| Lỗi | Ảnh hưởng | Nay |
|---|---|---|
| Setup hỏi ứng dụng khi nó chưa đọc xong kho | **Kho có dữ liệu thì Setup báo FAIL và trả về bản cũ.** Phép thử kho trống không thấy | Đợi lần đọc đầu xong |
| Rollback mở kho mới bằng phần mềm cũ | Phần mềm cũ có thể đọc sai | Dùng kho sao lưu lúc rời bản cũ; không có thì dừng |
| Nâng cấp hỏng sau khi bản mới đã ghi vào kho | Bản cũ nhận kho đã đổi | Trả về cả kho sao lưu |
| `plate-studio` cũ nhận tham số trace mà lặng lẽ bỏ qua, vẫn báo đạt | Tưởng đã đối chiếu | Chỉ nhận là khớp khi verifier nói đúng câu đó; Doctor thử với cả trace sai |
| Tạo dự án qua MCP khi không mở trang nào | Danh sách của ứng dụng cũ, Verify báo lệch | Verify làm ứng dụng đọc lại trước khi so |
| Sao lưu kho đọc cả `app.lock` | Windows có thể không cho đọc khi kho đang mở, và nâng cấp dừng. Phát hiện từ phép thử, chưa gặp trong bộ cài | Không đọc tệp đó: nó luôn rỗng |
| Hồ sơ mẫu dạng ZIP nằm trong gói | Cổng đối chiếu tĩnh từ chối gói, đúng như nó phải làm | Ứng dụng mang sáu tệp rời đọc được, ghép lại lúc thử. Cổng không đổi |
| Kho chỉ đọc | Chờ 90 giây rồi báo chung chung | Dừng ngay, nói đúng lý do |
| Git trên Windows đổi xuống dòng của trace mẫu | Doctor báo nhầm là không đối chiếu được trace | Khóa nguyên byte bằng `.gitattributes` |

## Thời gian đo được

[Lượt 51821693897](https://github.com/vansyson1308/labwired-core/actions/runs/51821693897). Máy GitHub Actions 4 luồng, Windows Server 2025, mạng của trung tâm dữ liệu; máy ở nhà sẽ khác. Mỗi số là một lần đo.

| Nâng cấp từ cặp 7.1, PowerShell bị khóa | Thời gian |
|---|---|
| Setup bản mới. Công cụ có sẵn từ lần cài cũ | 4 phút 27 giây; ở lượt trước, trên máy khác, 5 phút 51 giây |
| Setup lần hai | 2,2 giây |
| Verify | 2,2 giây |
| Thêm client thứ hai | 3,3 giây |
| Mở lại sau khi bị tắt ngang | 3,5 giây |
| Rollback; đi tới lần nữa | 10,2 giây; 10,0 giây |

| Cài mới, từ máy chưa có gì | Setup lần đầu |
|---|---|
| Claude Desktop, PowerShell bị khóa | 7 phút 35 giây |
| Claude Code, PowerShell bị khóa | 8 phút 17 giây |
| Codex | 6 phút 24 giây |

Phép thử vẫn báo trượt nếu ống ra của lệnh cài còn bị giữ sau 10 giây; không lệnh nào bị.

## Chạy lại

Cần Node 22, Git, Claude Code trong một thư mục riêng, và Playwright (`PLAYWRIGHT_FROM` trỏ tới một `package.json` đã cài nó). Mọi thứ nằm trong thư mục ra, không đụng bản cài hay cấu hình của máy.

```bash
node apps/hardware-demo/e2e/nang-cap.mjs . /tmp/thu-nang-cap /thu/muc/co/lenh/claude
```

```bash
cd apps/hardware-demo && npm test
```

## Thí nghiệm vòng đếm

Ở [`experiments/morph-cycle-lab`](../experiments/morph-cycle-lab/README.md), ngoài ứng dụng, không dùng khi chạy bản cá nhân. Thứ tự đếm có đỉnh 5 và tổng 30 bit đổi; thứ tự ít bit đổi nhất có đỉnh 2 và tổng 16. Nó hơn ở chuỗi 808619 nhưng thua khi đếm 0…9, nên chưa có vòng nào tốt cho mọi tải. Chỉ là phép tính trên mặt nạ, chưa đo gì trên cơ cấu.

## Giới hạn

- `main` **chưa có** ứng dụng này. Cách đưa vào, khi chủ dự án duyệt: [vòng 7.1](round7.1-results.md#đưa-vào-main-khi-chủ-dự-án-duyệt).
- Đối chiếu trace chứng minh tệp trace và mặt nạ trong hồ sơ khớp nhau. Nó không chứng minh cơ cấu thật lật đúng.
- Hồ sơ cũ không kèm trace thì vẫn mở được và vẫn ghi "chưa đối chiếu trace".
- Claude Desktop đã nạp MCP hay chưa: ứng dụng chỉ biết tệp cấu hình đúng, và chỉ thấy được dấu ghi trong kho. Việc chỉ đọc không để lại dấu.
- Các giới hạn khác của [vòng 7.1](round7.1-results.md#giới-hạn) còn nguyên.
