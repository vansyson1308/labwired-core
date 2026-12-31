// SPDX-License-Identifier: MIT
// Dò từng đoạn 16 byte của một tệp ROM trong một tệp .wasm.
const SIZE = 16;
const HEX_TABLE = /^[0-9A-Fa-f\0]*$/;

/** Vị trí trong `rom` của mọi đoạn cũng nằm trong `wasm`. Bỏ qua đoạn có ít hơn 6 giá trị
 *  byte khác nhau (trùng ngẫu nhiên được) và đoạn chỉ gồm chữ số hex với byte 0: bảng
 *  "0123456789abcdef" cũng có trong mã định dạng số của Rust, không riêng của ROM. */
export function romWindows(rom, wasm) {
  const at = [];
  for (let i = 0; i + SIZE <= rom.length; i++) {
    const part = rom.subarray(i, i + SIZE);
    if (new Set(part).size >= 6 && !HEX_TABLE.test(part.toString('latin1')) && wasm.includes(part)) at.push(i);
  }
  return at;
}
