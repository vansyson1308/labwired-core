// SPDX-License-Identifier: MIT
// Tệp PE có mang bảng chứng thư hay không. Chỉ nói "có" hoặc "không có": chữ ký có hợp lệ hay không là việc của
// SignTool verify /pa trên Windows, và chỉ kết quả đó mới được ghi là đã ký.
export function embedded(bytes) {
  if (bytes.length < 0x40 || bytes.toString('latin1', 0, 2) !== 'MZ') return 'không áp dụng';
  const pe = bytes.readUInt32LE(0x3c);
  if (bytes.toString('latin1', pe, pe + 4) !== 'PE\0\0') return 'không áp dụng';
  const wide = bytes.readUInt16LE(pe + 24) === 0x20b;
  const entry = pe + 24 + (wide ? 112 : 96) + 4 * 8;
  const [at, size] = [bytes.readUInt32LE(entry), bytes.readUInt32LE(entry + 4)];
  return at && size && at + size <= bytes.length ? 'có chữ ký nhúng' : 'không có';
}
