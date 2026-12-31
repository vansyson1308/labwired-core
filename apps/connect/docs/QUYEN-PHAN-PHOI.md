# Nguồn gốc và quyền phân phối, gói 0.1.0-b303d156-de5f00f5

Lập bằng `node apps/connect/phat-hanh/quyen.mjs` từ 1610 tệp, 212,9 MB, của gói Linux (cùng nguồn; gói Windows có tệp .exe thay cho tệp ELF) đã giải nén. Đây là kiểm kê, **không phải ý kiến pháp lý**; người có thẩm quyền vẫn phải xem trước khi công khai.

| Thành phần | Tệp | Cỡ | Nguồn | Giấy phép | Phân phối lại |
|---|---|---|---|---|---|
| Node.js 22.24.0, tệp chính thức, không sửa | 1 | 123,6 MB | nodejs.org, so SHA-256 khi dựng | MIT và giấy phép các thư viện nó mang theo | Được phân phối lại, giữ nguyên chữ ký của OpenJS Foundation |
| cad3d-mcp và plate-studio | 2 | 57,6 MB | Mã của dự án, repo cad3d; thư viện Rust trong sbom.cdx.json | MIT OR Apache-2.0 | Được phân phối lại kèm nguyên văn |
| Engine mô phỏng, WebAssembly | 3 | 21,8 MB | labwired-core, dịch với --no-default-features, không có ROM ESP32 | MIT; thư viện Rust trong sbom.cdx.json | Được phân phối lại kèm nguyên văn |
| Firmware ATmega328P đã dịch | 52 | 0,053 MB | Dự án tự viết, mã C đi kèm trong gói; liên kết avr-libc 2.0.0 và libgcc | MIT; avr-libc BSD-3-Clause; libgcc GPL-3.0 kèm GCC Runtime Library Exception | Được phân phối lại kèm nguyên văn của avr-libc |
| Thư viện của máy chủ MCP | 1415 | 7,4 MB | npm, khóa bằng package-lock.json | xem bảng giấy phép npm | Được phân phối lại kèm nguyên văn |
| smol-toml 1.9.1, đọc config.toml | 3 | 0,031 MB | npm smol-toml | BSD-3-Clause | Được phân phối lại kèm nguyên văn |
| Hình trong gói | 2 | 0,113 MB | Dự án tự vẽ: biểu tượng SVG và một bản vẽ kỹ thuật mẫu | MIT | Được phân phối lại |
| Mô hình STEP mẫu | 3 | 0,17 MB | Dự án tự dựng bằng cad3d | MIT | Được phân phối lại |
| Nguyên văn giấy phép và danh sách thành phần | 9 | 0,861 MB | Lập khi đóng gói | như từng văn bản | Bắt buộc đi cùng gói |
| Mã và tài liệu của dự án | 120 | 1,4 MB | labwired-core | MIT | Được phân phối lại, giữ thông báo bản quyền |

Không có phông chữ, tệp ROM của nhà sản xuất chip hay tệp nào không xếp được vào bảng.

## Giấy phép của thư viện, theo sbom.cdx.json

| Loại | Giấy phép | Số thư viện |
|---|---|---|
| generic | nêu trong mô tả của sbom | 3: gcc-avr 1:7.3.0+Atmel3.7.0-1, avr-libc 1:2.0.0+Atmel3.7.0-1, binutils-avr 2.26.20160125+Atmel3.7.0-2 |
| generic | MIT | 1: node 22.24.0 |
| generic | MIT OR Apache-2.0 | 1: rust-std 1.99.0 |
| npm | MIT | 82 |
| npm | ISC | 7 |
| npm | BSD-3-Clause | 2: fast-uri 3.1.9, qs 6.17.2 |
| npm | BSD-2-Clause | 1: json-schema-typed 8.0.2 |
| cargo | MIT OR Apache-2.0 | 135 |
| cargo | MIT | 48 |
| cargo | Apache-2.0 OR MIT | 26 |
| cargo | Unlicense OR MIT | 6 |
| cargo | (MIT OR Apache-2.0) AND Unicode-3.0 | 3: unicode-ident 1.0.24, unicode-normalization 0.1.26, unicode-ident 1.0.27 |
| cargo | Apache-2.0 | 3: rmcp 3.17.0, rmcp-macros 3.17.0, unicode-general-category 1.1.0 |
| cargo | MIT OR Zlib OR Apache-2.0 | 2: miniz_oxide 0.8.9, miniz_oxide 0.9.1 |
| cargo | BSD-3-Clause OR MIT OR Apache-2.0 | 2: num_enum 0.5.11, num_enum_derive 0.5.11 |
| cargo | Zlib | 2: foldhash 0.1.5, zlib-rs 0.6.10 |
| cargo | 0BSD | 1: managed 0.8.0 |
| cargo | Apache-2.0 OR BSL-1.0 | 1: ryu 1.0.23 |
| cargo | 0BSD OR MIT OR Apache-2.0 | 1: adler2 2.0.1 |
| cargo | Apache-2.0 WITH LLVM-exception OR Apache-2.0 OR MIT | 1: wasmparser 0.228.0 |
| cargo | BSD-3-Clause | 1: subtle 2.6.1 |
| cargo | CC0-1.0 OR MIT-0 OR Apache-2.0 | 1: constant_time_eq 0.6.2 |
| cargo | Zlib OR Apache-2.0 OR MIT | 1: tinyvec 1.13.3 |

## Lỗi

Không có.
