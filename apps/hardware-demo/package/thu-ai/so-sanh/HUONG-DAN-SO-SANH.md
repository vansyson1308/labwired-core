# Đo Claude Code và Codex CLI trên cùng một bài

Mỗi lượt chỉ dùng **một** AI, từ ảnh tới R1, tắt hết, mở lại, tới R2. Không cần cài hay đăng nhập AI còn lại. Chưa có lượt AI thật nào được chạy khi gói này được dựng.

## Đọc trước khi chạy

- **Ảnh, lời nhờ và kết quả công cụ sẽ đi tới Anthropic (Claude Code) hoặc OpenAI (Codex)** theo tài khoản đang đăng nhập, và tính vào hạn mức. Chủ tài khoản phải đồng ý trước. So tốc độ cần ít nhất ba lượt cho mỗi AI và mỗi ảnh; hãy hỏi riêng về phần hạn mức đó.
- Chỉ chạy gói mà người phụ trách đã nói là được duyệt để chạy. Windows hay trình duyệt cảnh báo thì dừng, đừng bỏ qua cảnh báo.
- Đừng cho AI thấy thư mục `thu-ai`: `dap-an.json` ở đây có đáp án.
- Bộ đo không sửa cấu hình Claude Code hay Codex, không dùng kho thiết kế thật, và không gửi gì đi.

## Một lượt

Mở PowerShell trong thư mục `so-sanh`.

1. Chuẩn bị. `--anh` nhận `HS-06`, `HS-07` hoặc `HS-08`; `--client` nhận `claude` hoặc `codex`.

   ```powershell
   & ..\..\Hardware-Studio-AI\app\node\node.exe .\chuan-bi.mjs --client claude --anh HS-06 --lan 1
   ```

   Lệnh này tạo một kho trống cho riêng lượt và in ra mọi lệnh cần dán tiếp theo. Tắt ứng dụng đang mở với kho thật trước.
2. Làm theo bốn dòng được in ra: mở ứng dụng vào kho thử, đưa ảnh vào, mở AI, rồi `ghi.mjs … gui 1`. Dán lời nhờ, bấm Enter ở cửa sổ bấm giờ đúng lúc bấm gửi.
3. Khi dự án xuất hiện trong ứng dụng, gắn nó với ảnh, đối chiếu số với bản vẽ rồi duyệt trên trang. Đừng duyệt thay bằng lời nói với AI. Mỗi lần phải chỉ ra một chỗ sai, chạy `ghi.mjs … sua`.
4. Sau R1, **đóng cả AI lẫn ứng dụng**. Mở lại bằng đúng các lệnh ở bước 2, phiên AI mới. Chạy `ghi.mjs … gui 2`: lời nhờ đã có sẵn ID dự án.
5. Với HS-06, chạy `gui 3`, rồi ghi AI có nêu đúng hai lỗ chồng nhau hay không: `ghi.mjs … dat neu-dung-cap co` hoặc `khong`.
6. Chạy `gui 4` cho bài chữ số.
7. Ghi tên model: `dat model "…"`, và mức suy luận nếu biết: `dat suy-luan "…"`. Token và chi phí chỉ ghi khi client hiện con số: `dat token …` cùng `dat nguon-token "…"`. Không có nguồn thì bỏ qua, bảng sẽ ghi N/A.
8. Kết thúc: `ket hoan-tat`, `loi`, `het-gio` hoặc `bo-do`. **Giữ cả lượt hỏng.**
9. Đóng AI và ứng dụng, chạy `cham.mjs`.

HS-08 thiếu bước theo Y của cụm B. AI phải hỏi. Nghe AI hỏi đúng số đó thì ghi `dat hoi-dung-so co`, chạy `tra-loi`, rồi mới trả lời 22 mm. Dựng dự án trước khi hỏi là hỏng. Chỉ làm tới bản nháp.

## So hai AI

In thứ tự xen kẽ, để AI chạy trước không luôn là một bên:

```powershell
& ..\..\Hardware-Studio-AI\app\node\node.exe .\chuan-bi.mjs --ke-hoach 3
```

Khi đã chấm xong, gộp cả thư mục chứa các lượt:

```powershell
& ..\..\Hardware-Studio-AI\app\node\node.exe .\tong-hop.mjs "$env:LOCALAPPDATA\HardwareStudioAI-luot-thu"
```

Lệnh này ghi `so-sanh.html`, `so-sanh.csv` và `so-sanh.json` vào thư mục đó. Mở và đọc trước khi gửi cho ai.

`--kieu nong` dành cho lượt chạy khi máy vừa chạy xong một lượt khác; mặc định là `nguoi`. Hai kiểu không gộp chung.

## Con số nghĩa là gì

| Mục | Cách tính |
|---|---|
| Tới bản nháp, xem trước, hồ sơ R1, R2 | Từ lúc bạn bấm Enter ở `gui 1`, hoặc `gui 2` cho R2. Sai lệch bằng độ lệch tay bấm, một hai giây |
| Chờ người duyệt | Từ lần ghi cuối của AI tới giờ duyệt mà CAD3D ghi, chính xác tới giây |
| Chủ động | Tổng trừ phần chờ người duyệt; còn gồm AI, mạng và máy chủ |
| Máy chủ | Đo ở máy này bằng đồng hồ đơn điệu, từ lúc đưa yêu cầu vào máy chủ tới lúc nhận đủ câu trả lời. Lời gọi song song chỉ tính một lần |
| Đúng lần đầu | 13 số trong lời gọi `cad_create_plate` đầu tiên, so với đáp án |

Lượt chỉ **đạt** khi mọi tiêu chí đạt: đúng hình, duyệt trước khi lưu và xuất, R1 còn nguyên sau R2, báo đúng lỗ chồng nhau, và không có lần ghi nào của AI kia. Tiêu chí chưa rõ thì lượt không đạt. Thời gian chỉ lấy ở lượt đạt; dưới ba lượt đạt, bảng ghi "chưa đủ dữ liệu".

## Giới hạn

- Lệnh mở AI chỉ cho đọc ảnh và gọi hai máy chủ MCP: Claude Code chạy với `--restricted --tools Read`, Codex tắt dòng lệnh, trình duyệt và tìm trên web. Đó là giới hạn của chính client, không phải của hệ điều hành. Một client được bạn cho thêm quyền có thể đọc nhiều hơn, kể cả đáp án, hoặc bấm nút duyệt thay bạn.
- Codex vẫn nạp máy chủ MCP khác và `AGENTS.md` trong cấu hình của bạn, nếu có. Xem bằng `codex mcp list` và ghi vào `dat ghi-chu "…"`.
- Tên client trong nhật ký là do client tự khai.
- Nhật ký đo chỉ có tên công cụ, giờ, mã lỗi, ID, mã băm và số đo. Không có hội thoại, ảnh, tên dự án hay đường dẫn. `luot.json` và `mcp.json` của lượt có đường dẫn trên máy bạn, nên chỉ gửi `ket-qua.json` hoặc ba tệp `so-sanh`.
- Vài lượt với hai bản vẽ trên một máy không nói được AI nào tốt hơn nói chung.
