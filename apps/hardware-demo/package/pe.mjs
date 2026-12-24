// SPDX-License-Identifier: MIT
// Tên các DLL mà một tệp .exe x64 cần khi mở. Dùng để chắc rằng máy sạch, chưa cài
// Visual C++ Redistributable, vẫn mở được.
export function importsOf(exe) {
  const pe = exe.readUInt32LE(0x3c);
  if (exe.toString('latin1', 0, 2) !== 'MZ' || exe.toString('latin1', pe, pe + 4) !== 'PE\0\0' || exe.readUInt16LE(pe + 4) !== 0x8664) throw new Error('không phải tệp chạy Windows x64');
  const sections = pe + 24 + exe.readUInt16LE(pe + 20);
  const count = exe.readUInt16LE(pe + 6);
  const at = (rva) => {
    for (let i = 0; i < count; i += 1) {
      const s = sections + i * 40;
      const start = exe.readUInt32LE(s + 12);
      if (rva >= start && rva < start + exe.readUInt32LE(s + 16)) return rva - start + exe.readUInt32LE(s + 20);
    }
    throw new Error('địa chỉ nằm ngoài mọi vùng của tệp');
  };
  const names = [];
  const optional = pe + 24;
  // Bảng nhập thường (mục 1, mỗi dòng 20 byte, tên ở byte 12) và nhập trễ (mục 13, 32 byte, tên ở byte 4).
  for (const [entry, size, name] of [[1, 20, 12], [13, 32, 4]]) {
    const table = exe.readUInt32LE(optional + 112 + entry * 8);
    if (!table) continue;
    for (let row = at(table); exe.readUInt32LE(row + name); row += size) {
      const text = at(exe.readUInt32LE(row + name));
      names.push(exe.toString('latin1', text, exe.indexOf(0, text)).toLowerCase());
    }
  }
  return [...new Set(names)].sort();
}

/** DLL phải cài thêm mới có. Các DLL còn lại đi cùng Windows 10 và 11. */
export const needsInstall = (dlls) => dlls.filter((d) => /^(vcruntime|msvcp|msvcr|concrt|vcomp|mfc)\d/.test(d) || /^lib.*\.dll$/.test(d));
