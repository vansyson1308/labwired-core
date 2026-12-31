// SPDX-License-Identifier: MIT
// Hai việc của lần đổi bản không được phép làm mất kho hay che lý do thật: đổi chỗ kho, và trả về bản trước.
import { existsSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { Stop, copyTree } from './place.mjs';

/**
 * Đổi chỗ kho đang dùng lấy một bản sao. Kho đang dùng chỉ đổi tên, không xóa, không chép đè. Dừng giữa hai lần đổi
 * tên thì kho cũ về đúng chỗ: không bao giờ để trống, vì lần mở sau sẽ lập một kho rỗng ở đó.
 * @returns nơi kho đang dùng vừa được dời tới
 */
export function swapStore(data, from, rename = renameSync) {
  const live = join(data, 'workspaces');
  const half = `${live}.dang-chep`;
  const drop = () => rmSync(half, { recursive: true, force: true, maxRetries: 5 });
  drop();
  copyTree(from, half);
  const aside = `${live}-${new Date().toISOString().replace(/\D/g, '').slice(0, 17)}`;
  try { rename(live, aside); } catch (error) {
    drop();
    throw new Stop(`Còn chương trình đang mở kho (${error.code}), nên kho chưa đổi. Đóng hẳn Claude, Codex và trang CAD3D rồi chạy lại.`);
  }
  try { rename(half, live); } catch (error) {
    try { rename(aside, live); } catch (again) {
      throw new Stop(`Không đặt được kho vào chỗ của nó (${error.code}), rồi cũng không trả lại được (${again.code}). Kho còn đủ ở ${aside}. Đừng mở ứng dụng: nó sẽ lập một kho rỗng. Đóng hẳn các chương trình đang dùng thư mục đó, đổi tên ${aside} thành ${live}, rồi chạy lại.`, 'FAIL');
    }
    drop();
    throw new Stop(`Không đặt được kho mới vào chỗ của nó (${error.code}). Kho cũ đã về đúng chỗ. Đóng hẳn các chương trình đang dùng thư mục đó rồi chạy lại.`);
  }
  if (!existsSync(live)) throw new Stop(`Không thấy kho ở ${live} sau khi đổi. Kho cũ còn ở ${aside}.`, 'FAIL');
  return aside;
}

/** Trả về bản trước rồi ném lại đúng lỗi đã làm hỏng lần đổi. Trả về không trọn thì nói cả hai điều. */
export async function undo(back, error) {
  let left;
  try { left = await back(); } catch (again) { left = [again.message]; }
  if (left?.length) throw new Stop(`${error instanceof Stop ? error.message : error.stack}\nVà chưa trả hết về như trước lúc chạy:\n- ${left.join('\n- ')}`, 'FAIL');
  throw error;
}
