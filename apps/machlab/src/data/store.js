// SPDX-License-Identifier: MIT
// Lưu bài và chuyển bài, tách khỏi giao diện.
//
// Pilot chỉ có hai kênh: localStorage trên máy này và tệp JSON. Khi có đồng bộ
// LAN, thêm một lớp cùng hai hàm send()/receive() như FileTransport là đủ; màn
// hình không cần đổi. Chưa có lớp LAN nào ở đây, và giao diện không giả vờ có.

export class LocalStore {
  constructor(key, storage = globalThis.localStorage) {
    this.key = key;
    this.storage = storage;
  }

  load() {
    try {
      return JSON.parse(this.storage.getItem(this.key) ?? 'null');
    } catch {
      return null; // dữ liệu cũ hỏng thì bắt đầu lại
    }
  }

  /** @returns {boolean} false khi trình duyệt chặn hoặc hết chỗ lưu */
  save(value) {
    try {
      this.storage.setItem(this.key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  clear() {
    try {
      this.storage.removeItem(this.key);
    } catch {
      /* không có gì để xóa */
    }
  }
}

export class FileTransport {
  send(name, value) {
    const blob = new Blob([`${JSON.stringify(value, null, 2)}\n`], { type: 'application/json' });
    downloadBlob(name, blob);
  }

  /** @param {FileList} fileList */
  async receive(fileList) {
    return Promise.all(Array.from(fileList, async (file) => ({
      name: file.name,
      // Chặn trước khi đọc: tệp vài GB chọn nhầm không được làm treo máy.
      text: file.size > 1024 * 1024 ? ' '.repeat(65 * 1024) : await file.text(),
    })));
  }
}

export function downloadBlob(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
