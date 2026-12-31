# Mạch Lab

Bản thử nghiệm của một phòng thí nghiệm STEM ảo cho trường học Việt Nam, dựng trên engine LabWired. Bài đầu tiên: **"Vì sao đèn sân trường nhấp nháy lúc chạng vạng?"** (lớp 8, khoảng 45 phút).

Mọi trạng thái đèn trên màn hình đến từ firmware AVR đã biên dịch, chạy trên mô hình ATmega328P của LabWired. Giao diện JavaScript không tự tính đèn bật hay tắt.

Mạch Lab là tên thử nghiệm. Hiệu quả sư phạm chưa được kiểm chứng, kết quả chưa đối chiếu với bo Arduino thật, và chưa cơ quan giáo dục nào phê duyệt. Đọc [docs/gioi-han.md](docs/gioi-han.md) trước khi mang vào lớp.

![Giáo viên mở lại hai lần đọc 51 cho hai kết quả khác nhau](docs/anh/4-bang-chung-51.png)

## Chạy từ bản clone sạch

Cần Node 22 trở lên, Rust (bản ghim trong `rust-toolchain.toml` của repo) và wasm-pack 0.13.1.

```bash
rustup target add wasm32-unknown-unknown
```

```bash
cargo install wasm-pack --version 0.13.1 --locked
```

```bash
cd apps/machlab && npm ci
```

Dịch engine một lần. Trên máy 4 nhân, bước Rust mất khoảng 12 phút và `wasm-opt` khoảng 10 phút.

```bash
npm run engine
```

```bash
npm run build
```

```bash
npm run serve
```

Mở http://127.0.0.1:8080. Bản một tệp để chép USB nằm ở `dist/mach-lab-mot-tep.html`.

ELF đã có sẵn trong `firmware/prebuilt/`, nên không cần bộ dịch AVR. Muốn dịch lại thì dùng đúng phiên bản gói ghi trong `firmware/build.mjs` rồi chạy `npm run firmware`; `npm run firmware:check` so từng byte.

## Đường dẫn

| Trang | Dành cho |
|---|---|
| `#/` | Học sinh, vào thẳng bài mẫu |
| `#/giao-vien` | Soạn bài bằng lời hoặc chọn bài có sẵn, tải bộ ngoại tuyến |
| `#/giao-vien/nhan-phieu` | Nhập nhiều phiếu JSON, xem theo nhóm, phát lại |
| `#/chieu/den-san-truong` | Chiếu lớp |
| `#/phieu-in/den-san-truong` | Phiếu giấy một trang A4 |

## Kiểm thử

```bash
npm test
```

```bash
npx playwright install chromium && npm run test:browser
```

Workflow `.github/workflows/machlab.yml` chạy lại đúng các bước trên từ checkout sạch cho mỗi pull request, không dùng cache.

`npm run measure` đo hiệu năng, `npm run samples` sinh lại 20 phiếu thử trong `samples/`. Các phiếu này do máy tạo và có nhãn dữ liệu thử.

## Tài liệu

- [Kiến trúc và cách thêm bài, linh kiện, môn học](docs/kien-truc.md)
- [Xuất tín hiệu đèn cho mô hình CAD3D](docs/tin-hieu-cad.md)
- [Máy chủ MCP cho Claude Code và Codex](mcp/README.md)
- [Giới hạn đã biết](docs/gioi-han.md)
- [Giáo án 45 phút](docs/giao-an-45-phut.md)
- [Báo cáo kiểm thử và hiệu năng](reports/bao-cao-kiem-thu.md)
- [Giấy phép bên thứ ba](THIRD_PARTY.md)
