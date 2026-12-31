// SPDX-License-Identifier: MIT
// Tự kiểm kết nối: mở hai máy chủ MCP bằng đúng lệnh đưa cho client, như một client lạ, và
// so những gì chúng nói với ứng dụng. Đây là kiểm lệnh và kho; nó không nói gì về việc
// Claude Code hay Codex đã được cấu hình.
import { existsSync, mkdirSync, mkdtempSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { Session } from '../machlab/mcp/integration/session.mjs';
import { compareStores } from './cung-kho.mjs';
import { DESIGN_TOOLS, saidBy } from './studio.mjs';

const LAB_TOOLS = ['lab_export_segment_trace', 'lab_verify_segment_trace', 'lab_export_trace', 'lab_verify_trace'];
const TRACE_TOOLS = ['cad_create_digit', 'cad_import_segment_trace', 'cad_digit_frame'];
const DIGITS = [8, 0, 8, 6, 1, 9];
const same = (a, b) => (process.platform === 'win32' ? resolve(a).toLowerCase() === resolve(b).toLowerCase() : resolve(a) === resolve(b));
const need = (ok, say) => { if (!ok) throw new Error(say); };

/**
 * `mine` hỏi cad_capabilities của chính ứng dụng, để so hai bên đang mở cùng lúc.
 * @param {{servers: object, folder: string, home: string, mine: () => Promise<object>, projects: {id: string, version: number, contentHash: string}[], onStep?: (steps: object[]) => void}} options
 * @returns {Promise<{ok: boolean, at: string, steps: {name: string, ok: boolean, say: string, ms: number}[]}>}
 */
export async function selfTest({ servers, folder, home, mine, projects, onStep = () => {} }) {
  const steps = [];
  const open = [];
  const place = join(home, 'tu-kiem');
  mkdirSync(place, { recursive: true });
  const here = mkdtempSync(join(place, 'lan-'));
  const start = async (name, server, tools) => {
    need(server.command && existsSync(server.command), `Thiếu tệp ${server.command}. Giải nén lại gói.`);
    const session = new Session(name, { ...server, cwd: here }, { log: join(here, `${name}.txt`), timeoutMs: 30000, name: 'hardware-studio-tu-kiem' });
    open.push(session);
    await session.open();
    const missing = tools.filter((t) => !session.tools.includes(t));
    need(!missing.length, `Lệch phiên bản: thiếu công cụ ${missing.join(', ')}.`);
    return session;
  };
  const step = async (name, work) => {
    const began = performance.now();
    let result;
    try { result = { ok: true, say: await work() }; } catch (error) { result = { ok: false, say: saidBy(error) }; }
    steps.push({ name, ...result, ms: Math.round(performance.now() - began) });
    onStep(steps);
    return result.ok;
  };
  let cad;
  let lab;
  let file;
  try {
    const cadUp = await step('CAD3D mở được bằng lệnh đưa cho client', async () => {
      cad = await start('kho', servers.cad, [...DESIGN_TOOLS, ...TRACE_TOOLS]);
      return `${cad.tools.length} công cụ`;
    });
    if (cadUp) {
      await step('Đúng kho của ứng dụng', async () => {
        const can = await cad.call('cad_capabilities');
        need(same(can.dataFolder, folder), `Nhầm kho: client thấy ${can.dataFolder}, ứng dụng dùng ${folder}.`);
        const found = await compareStores(mine, () => cad.call('cad_capabilities'));
        need(found.verdict === 'same', `${found.verdict === 'unknown' ? 'Chưa xác minh được cùng kho. ' : ''}${found.say}`);
        need(can.segmentTrace?.version === 1 && can.lightTrace?.version === 1, 'Lệch phiên bản: CAD3D không nhận hợp đồng tín hiệu phiên bản 1.');
        return `${can.dataFolder}. ${found.say}`;
      });
      await step('Cùng dự án, cùng phiên bản, cùng mã nội dung', async () => {
        const seen = (await cad.call('cad_list_projects')).projects;
        const [mine, theirs] = [projects.map((p) => p.id), seen.map((p) => p.project)].map((l) => l.sort());
        need(isDeepStrictEqual(mine, theirs), `Danh sách khác nhau: ứng dụng ${mine.length} dự án, client ${theirs.length}. Có thể vừa có người thêm; kiểm lại.`);
        const [first] = projects;
        if (first) {
          const o = await cad.call('cad_open', { project: first.id });
          need(o.version === first.version && o.contentHash === first.contentHash, `Dự án ${first.id} khác nhau giữa hai bên. Có thể vừa có người sửa; kiểm lại.`);
        }
        return `${mine.length} dự án${first ? `; ${first.id} phiên bản ${first.version}, mã ${first.contentHash.slice(0, 12)}` : ''}`;
      });
    }
    const labUp = await step('Mạch Lab mở được bằng lệnh đưa cho client', async () => {
      lab = await start('mach-lab', servers.lab, LAB_TOOLS);
      return `${lab.tools.length} công cụ`;
    });
    if (labUp) {
      await step('Firmware chạy 808619, và bắt được một bit bị đổi', async () => {
        file = await lab.call('lab_export_segment_trace', { digits: DIGITS });
        need((await lab.call('lab_verify_segment_trace', { trace: file.trace })).status === 'match', 'Firmware chạy lại không khớp chính nó.');
        const masks = file.trace.masks.map((m, i) => (i === 3 ? m ^ 1 : m));
        const caught = await lab.call('lab_verify_segment_trace', { trace: { ...file.trace, masks } });
        need(caught.status === 'mismatch' && caught.firstMismatch === 4, 'Đổi một bit ở mẫu 4 mà không bị bắt đúng chỗ.');
        return `Mặt nạ ${file.trace.masks.join(' ')}; bit đổi ở mẫu 4 bị bắt đúng`;
      });
    }
    if (cadUp && file) {
      await step('Tín hiệu đi từ Mạch Lab sang CAD3D (trong kho thử riêng)', async () => {
        const trial = await start('kho-thu', { command: servers.cad.command, args: ['--data-dir', join(here, 'cad')] }, TRACE_TOOLS);
        const digit = await trial.call('cad_create_digit', { name: 'Tự kiểm' });
        const kept = await trial.call('cad_import_segment_trace', { json: file.text, sha256: file.sha256 });
        for (const [i, mask] of file.trace.masks.entries()) {
          const f = await trial.call('cad_digit_frame', { project: digit.project, trace: kept.trace, sample: i + 1, stateOnly: true });
          need(f.mask === mask, `Mẫu ${i + 1}: Mạch Lab ghi ${mask}, CAD3D hiện ${f.mask}.`);
        }
        return `${file.trace.masks.length} mẫu khớp`;
      });
    }
  } finally { await Promise.all(open.map((s) => s.close())); }
  return { ok: steps.every((s) => s.ok) && steps.length === 6, at: new Date().toISOString(), steps };
}
