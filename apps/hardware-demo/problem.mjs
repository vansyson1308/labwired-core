// SPDX-License-Identifier: MIT
/** Lỗi có câu nói cho người dùng. Mã `input` là yêu cầu sai, còn lại là việc chưa làm được. */
export class Problem extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
