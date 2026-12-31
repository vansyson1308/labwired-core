// SPDX-License-Identifier: MIT
// Hai bên có đang làm trên cùng một kho không. workspace.id là mã băm của đường dẫn, nên hai kho khác nhau ở
// cùng một đường dẫn (Windows làm vậy với ứng dụng MSIX), hay một bản sao đặt đúng chỗ cũ, có cùng mã, cùng
// thư mục. Cổng cũng dùng lại được. Vì vậy cần đủ: hai bên đang mở cùng lúc, cùng địa chỉ gốc do chính máy chủ
// nói, và mã phiên của địa chỉ đó không đổi từ trước tới sau khi hỏi. Thiếu một điều thì là "chưa biết".

/** Gốc của địa chỉ bàn làm việc; phần sau dấu # hay tên trang không được tham gia phép so. Chỉ nhận loopback. */
export function originOf(url) {
  const m = /^http:\/\/127\.0\.0\.1:(\d{1,5})(?:[/?#]|$)/.exec(url ?? '');
  return m && Number(m[1]) > 0 && Number(m[1]) < 65536 ? `http://127.0.0.1:${Number(m[1])}` : null;
}

/** Phần của cad_capabilities nói về kho. */
export const storeOf = (can) => ({ id: can.workspace?.id ?? null, folder: can.dataFolder ?? can.workspace?.folder ?? null, origin: originOf(can.workbench?.url), serves: can.workbench?.servedByThisProcess === true });

/** Địa chỉ đó đang phục vụ kho nào, ở phiên nào. Chỉ hỏi địa chỉ loopback mà một máy chủ thật vừa đưa. */
export async function sessionAt(origin) {
  if (!origin) return null;
  try {
    const { place, run } = await (await fetch(`${origin}/api/meta`, { signal: AbortSignal.timeout(5000), redirect: 'error' })).json();
    return typeof place === 'string' && typeof run === 'string' && run ? { place, run } : null;
  } catch { return null; }
}

const SAY = {
  CLOSED: 'Có một bên chưa mở kho, nên chưa so được.',
  STORE_OTHER: 'Hai bên mở hai kho khác nhau.',
  STORE_TWIN: 'Hai bên mở hai kho khác nhau, dù cùng đường dẫn và cùng mã kho.',
  PORT_REUSED: 'Địa chỉ đó đang trả lời cho một kho khác.',
  NO_SESSION: 'Bàn làm việc không nói mã phiên, nên chưa đủ bằng chứng.',
  RESTARTED: 'Bàn làm việc vừa mở lại trong lúc so. Kiểm lại lần nữa.',
  SAME: 'Cùng địa chỉ, cùng phiên, cùng kho.',
};
/**
 * `a` và `b` là storeOf của hai bên đang mở cùng lúc; `before`, `after` là sessionAt của địa chỉ, hỏi trước và sau.
 * @returns {{verdict: 'same'|'other'|'unknown', code: keyof typeof SAY, say: string}}
 */
export function sameStore(a, b, before, after) {
  const told = (verdict, code) => ({ verdict, code, say: SAY[code] });
  if (!a?.origin || !b?.origin || !a.id || !b.id) return told('unknown', 'CLOSED');
  if (a.id !== b.id) return told('other', 'STORE_OTHER');
  if (a.origin !== b.origin || (a.serves && b.serves)) return told('other', 'STORE_TWIN');
  if (!before || !after) return told('unknown', 'NO_SESSION');
  if (before.place !== a.id || after.place !== a.id) return told('other', 'PORT_REUSED');
  if (before.run !== after.run) return told('unknown', 'RESTARTED');
  return told('same', 'SAME');
}

/** Hỏi hai bên theo đúng thứ tự: phiên, bên một, bên hai, bên một lần nữa, phiên. */
export async function compareStores(askA, askB) {
  const first = storeOf(await askA());
  const before = await sessionAt(first.origin);
  const b = storeOf(await askB());
  const a = storeOf(await askA());
  return { ...sameStore(a, b, before, await sessionAt(a.origin)), a, b };
}
