# Tài nguyên bên thứ ba trong bộ bài

| Thành phần | Giấy phép | Có trong bộ bài? |
|---|---|---|
| LabWired Core, `crates/wasm` dịch sang WASM và hai YAML mô tả bo, chip | MIT, © 2026 Andrii Shylenko | Có. Không dùng logo hay tài nguyên thương hiệu |
| Phụ thuộc Rust của engine | Bảng và nguyên văn ở [`engine-dung-san/rust-labwired-wasm.txt`](engine-dung-san/rust-labwired-wasm.txt). Thư viện chuẩn của Rust: MIT OR Apache-2.0 | Có, trong WASM |
| Preact 11.3.0 | MIT | Có |
| Be Vietnam Pro (qua `@fontsource/be-vietnam-pro` 5.3.1) | SIL OFL 1.1 | Có |
| avr-libc 2.0.0 | BSD sửa đổi | Phần khởi động liên kết vào ELF |
| libgcc (GCC 7.3.0) | GPLv3 kèm GCC Runtime Library Exception | Phần liên kết vào ELF, nếu có |
| esbuild, binaryen, Playwright | MIT, Apache-2.0, Apache-2.0 | Không, chỉ dùng lúc dịch và kiểm thử |

Hình sân trường, sơ đồ mạch và biểu tượng được vẽ riêng cho Mạch Lab dưới dạng SVG.
