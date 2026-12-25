// SPDX-License-Identifier: MIT
// Fixture `morph-ring-lab/v1`: trục đi quanh một vòng mười chữ số. Dữ liệu thử, ngoài production:
// không thay cho hsa.segment-trace, không nhập được vào kho thiết kế. Khác với `morph-cycle-lab/v1`
// của cad3d, vốn ghi góc của từng thanh; nguồn quan sát thì khai cùng một cách.
//
// Ba thứ tách riêng trong từng lệnh: `requested` là chữ số được yêu cầu; `simulated` là vị trí
// và mặt nạ do phép tính này suy ra; `observed` là mặt đọc được trên cơ cấu thật, và chỉ được
// khác null khi nêu `source`: một nguồn đo không lấy từ lệnh, bộ đếm bước, mặt nạ hay mô phỏng.
import { changed, move } from './vong.mjs';

export const SCHEMA = 'morph-ring-lab/v1';
const need = (ok, say) => { if (!ok) throw new Error(say); };
/** Cùng ba từ với morph-cycle-lab/v1 của cad3d. */
export const SOURCES = ['angleSensor', 'camera', 'measuredByHand'];
const said = (v) => typeof v === 'string' && /\S/.test(v);
const isSource = (s) => SOURCES.includes(s?.kind) && said(s.with) && said(s.part) && said(s.at);
const isDigit = (d) => Number.isInteger(d) && d >= 0 && d <= 9;

/** @param {{id: string, order: number[], masks: number[], ride: object}} given */
export function session({ id, order, masks, ride }) {
  const state = (position) => ({ position, digit: order[position], mask: masks[order[position]] });
  return {
    id, digits: ride.digits, order, start: state(ride.start),
    commands: ride.moves.map((m) => ({ requested: { digit: m.digit, mask: masks[m.digit] }, simulated: { direction: m.direction, steps: m.steps, passed: m.passed.map(state), stop: state(m.to), changedBits: m.bits }, observed: null })),
  };
}

/** Đọc và soát một fixture; hỏng ở đâu nói ở đó. Tính lại từng bước, không tin số ghi sẵn. */
export function check(fixture) {
  need(fixture?.schema === SCHEMA, `schema phải là ${SCHEMA}`);
  need(fixture.production === false, 'production phải là false');
  need(/^[0-9a-f]{64}$/.test(fixture.trace?.sha256 ?? ''), 'Thiếu SHA-256 của trace gốc');
  const { masks } = fixture;
  need(Array.isArray(masks) && masks.length === 10 && masks.every((m) => Number.isInteger(m) && m > 0 && m < 128) && new Set(masks).size === 10, 'masks phải là mười mặt nạ bảy đoạn khác nhau, theo chữ số 0 tới 9');
  for (const s of fixture.sessions) {
    const where = (i) => `${s.id}, lệnh ${i + 1}`;
    need([...s.order].sort((a, b) => a - b).join() === '0,1,2,3,4,5,6,7,8,9', `${s.id}: order không phải mười chữ số`);
    need(s.digits.every(isDigit) && s.commands.length === s.digits.length - 1, `${s.id}: số lệnh không khớp digits`);
    const same = (state, position, say) => need(state.position === position && state.digit === s.order[position] && state.mask === masks[s.order[position]], say);
    let at = s.order.indexOf(s.digits[0]);
    same(s.start, at, `${s.id}: vị trí đầu sai`);
    s.commands.forEach((c, i) => {
      need(c.requested.digit === s.digits[i + 1] && c.requested.mask === masks[c.requested.digit], `${where(i)}: yêu cầu không khớp digits`);
      const m = move(s.order, at, c.requested.digit);
      need(c.simulated.direction === m.direction && c.simulated.steps === m.steps, `${where(i)}: chiều hoặc số bước sai`);
      need(c.simulated.passed.length === Math.max(0, m.steps - 1), `${where(i)}: thiếu trạng thái trung gian`);
      c.simulated.passed.forEach((state, k) => same(state, m.positions[k], `${where(i)}: trạng thái trung gian ${k + 1} sai`));
      same(c.simulated.stop, m.to, `${where(i)}: vị trí dừng sai`);
      const path = [at, ...m.positions];
      need(c.simulated.changedBits === path.slice(1).reduce((n, p, k) => n + changed(masks[s.order[path[k]]], masks[s.order[p]]), 0), `${where(i)}: tổng bit đổi sai`);
      need(c.observed === null || (isDigit(c.observed?.digit) && isSource(c.observed.source)), `${where(i)}: có mặt quan sát mà không nêu nguồn đo độc lập`);
      at = m.to;
    });
  }
  return { sessions: fixture.sessions.length, commands: fixture.sessions.reduce((n, s) => n + s.commands.length, 0), observed: fixture.sessions.some((s) => s.commands.some((c) => c.observed)) };
}
