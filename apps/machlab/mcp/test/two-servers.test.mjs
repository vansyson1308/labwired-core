// SPDX-License-Identifier: MIT
// Thử CHÍNH KỊCH BẢN liên thông bằng máy chủ CAD GIẢ: ca nào phải đỏ thì có đỏ không.
// Test này xanh không có nghĩa là đã nối được với CAD3D thật. Bằng chứng thật chỉ đến
// từ `npm run integration:real`, xem README.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { decodePng, findLamp } from '../integration/png.mjs';
import { missingEvidence, SERVER } from '../integration/evidence.mjs';

const dir = mkdtempSync(join(tmpdir(), 'hai mcp ')); // cố ý có dấu cách
after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
const SCRIPT = join(import.meta.dirname, '../integration/two-servers.mjs');
const fake = (mode) => ({ command: process.execPath, args: [join(import.meta.dirname, 'fixture-cad.mjs'), mode] });

let runs = 0;
function go(config, args = ['--require-real'], env = {}) {
  runs += 1;
  const at = join(dir, `lan ${runs}`);
  const temp = join(at, 'tmp');
  mkdirSync(temp, { recursive: true });
  writeFileSync(join(at, 'cau hinh.json'), JSON.stringify(config));
  const started = Date.now();
  return new Promise((done, failed) => {
    const options = { env: { ...process.env, TMPDIR: temp, TEMP: temp, TMP: temp, ...env }, encoding: 'utf8', maxBuffer: 1 << 24 };
    execFile(process.execPath, [SCRIPT, '--config', join(at, 'cau hinh.json'), '--out', join(at, 'ra'), ...args], options, (error, stdout, stderr) => {
      if (!stdout) { failed(Object.assign(new Error(stderr), { code: error?.code })); return; }
      done({ code: error?.code ?? 0, seconds: (Date.now() - started) / 1000, out: join(at, 'ra'), left: readdirSync(temp).filter((n) => n.startsWith('hai-mcp-')), stderr, ...JSON.parse(stdout) });
    });
  });
}
const withCad = (mode) => ({ mcpServers: { cad: fake(mode) } });

describe('chế độ bắt buộc: mọi ca này đều phải đỏ', { concurrency: 4 }, () => {
  const cases = [
    ['chưa có CAD', {}, 'skipped', /Chưa có CAD3D/],
    ['CAD không mở được', { mcpServers: { cad: { command: join(dir, 'khong-co') } } }, 'skipped', /Không mở được máy chủ CAD/],
    ['checkout CAD không đúng', { cadCheckout: dir }, 'skipped', /không có apps\/cad3d-mcp/],
    ['CAD không có công cụ nào', withCad('none'), 'skipped', /thiếu cad_capabilities/],
    ['CAD không khai hợp đồng', withCad('no-contract'), 'failed', /Hợp đồng CAD khai/],
    ['dội lại outputs đúng nhưng không có cad_light_frame', withCad('echo-only'), 'failed', /thiếu cad_light_frame, không đọc được đèn/],
    ['sai duy nhất LED ở mẫu 7', withCad('led7'), 'failed', /^LED mẫu 7, cấu hình 40-60: nhận 0, cần 1/],
    ['LED là số thay vì true/false', withCad('led-number'), 'failed', /led\.on không phải true hoặc false/],
    ['dự án tự đổi phiên bản khi phát', withCad('bump'), 'failed', /phiên bản dự án/],
    ['khung cũ của mẫu trước', withCad('stale'), 'failed', /^Mẫu 2, số thứ tự trong khung: nhận 1, cần 2/],
    ['khung của dự án khác nội dung', withCad('other-dock'), 'failed', /mã nội dung dự án/],
    ['CAD giữ sai SHA', withCad('wrong-sha'), 'failed', /SHA-256 mà CAD giữ/],
    ['CAD nhận tệp đã bị sửa', withCad('accepts-altered'), 'failed', /sai SHA-256: CAD phải từ chối nhưng đã nhận/],
    ['CAD nhận tệp trái hợp đồng', withCad('accepts-bad'), 'failed', /Tệp trái hợp đồng: wrong-schema: CAD phải từ chối/],
    ['ảnh mẫu 7 trái với trạng thái', withCad('picture7'), 'failed', /led-40-60-mau-07\.png: đèn phải sáng/],
    ['ảnh cũ', withCad('old-picture'), 'failed', /mau-03\.png, thẻ sample/],
    ['CAD thoát giữa chừng', withCad('exit'), 'failed', /cad_light_frame: .*[Cc]losed/],
    ['máy chủ giả làm đúng hết', withCad('good'), 'unproven', /Không có checkout CAD3D/],
    ['máy chủ giả tự xưng là cad3d-mcp', withCad('liar'), 'unproven', /Không có checkout CAD3D/],
    ['Mạch Lab bị thay bằng tiến trình khác', { mcpServers: { cad: fake('good'), lab: { command: process.execPath, args: ['--no-warnings', SERVER] } } }, 'unproven', /Mạch Lab không phải/],
  ];
  for (const [name, config, status, reason] of cases) {
    test(name, async () => {
      const report = await go(config);
      assert.equal(report.status, status, report.reason);
      assert.match(report.reason, reason);
      assert.equal(report.code, 1);
      assert.deepEqual(report.left, [], 'thư mục tạm phải được dọn');
      assert.equal(JSON.parse(readFileSync(join(report.out, 'report.json'), 'utf8')).status, status);
    });
  }
  test('CAD treo: dừng theo hạn giờ', async () => {
    const report = await go(withCad('hang'), ['--require-real', '--timeout', '5']);
    assert.deepEqual([report.status, report.code], ['failed', 1]);
    assert.match(report.reason, /cad_light_frame: .*timed out/i);
    assert.ok(report.seconds < 60, `${report.seconds} giây`);
  });
});

describe('luồng chữ số, chế độ bắt buộc', { concurrency: 4 }, () => {
  const cases = [
    ['CAD chưa có công cụ chữ số', 'good', 'skipped', /thiếu cad_create_digit/],
    ['máy chủ giả làm đúng hết', 'digit', 'unproven', /Không có checkout CAD3D/],
    ['sai một đoạn ở mẫu 7', 'digit-one-segment', 'failed', /^Bảy đoạn mẫu 7, 0-9-0:/],
    ['đoạn xếp ngược g tới a', 'digit-reversed', 'failed', /^Bảy đoạn mẫu 1, 0-9-0:/],
    ['chỉ ảnh mẫu 7 sai', 'digit-picture7', 'failed', /^Mặt nạ đọc bằng điểm ảnh, digit-0-9-0-mau-07\.png: nhận 127, cần 125/],
    ['trang nằm ở máy khác', 'digit-far-page', 'failed', /^Mẫu 1: địa chỉ trang không nằm trên máy này/],
    ['không cảnh báo mặt nạ lạ', 'digit-no-warning', 'failed', /^Cảnh báo của CAD về tệp bị sửa mẫu 7/],
  ];
  for (const [name, mode, status, reason] of cases) {
    test(name, async () => {
      const report = await go(withCad(mode), ['--require-real', '--flow', 'digit']);
      assert.deepEqual([report.status, report.code, report.flow], [status, 1, 'digit'], report.reason);
      assert.match(report.reason, reason);
    });
  }
});

describe('ngoài chế độ bắt buộc', { concurrency: 4 }, () => {
  test('thiếu CAD thì thoát 0 nhưng không bao giờ ghi passed', async () => {
    for (const [config, status] of [[{}, 'skipped'], [withCad('good'), 'unproven']]) {
      const report = await go(config, []);
      assert.deepEqual([report.code, report.status], [0, status]);
    }
  });
  test('sai thì vẫn thoát 1', async () => assert.equal((await go(withCad('led7'), [])).code, 1));
  test('khám phá chỉ liệt kê công cụ', async () => {
    const report = await go(withCad('good'), ['--explore']);
    assert.equal(report.status, 'skipped');
    assert.ok(report.cad.tools.includes('cad_light_frame'));
    assert.equal(report.cad.capabilities.lightTrace.version, 1);
  });
  test('không chuyển biến môi trường riêng cho tiến trình con, không ghi giá trị ra báo cáo', async () => {
    const report = await go(withCad('env'), [], { MY_API_TOKEN: 'bi-mat-123' });
    const seen = readFileSync(join(report.out, 'cad.stderr.txt'), 'utf8');
    assert.match(seen, /\bPATH\b/i);
    assert.doesNotMatch(seen, /MY_API_TOKEN/);
    for (const name of readdirSync(report.out)) assert.ok(!readFileSync(join(report.out, name)).includes('bi-mat-123'), name);
  });
  test('từ chối cấu hình cũ, cấu hình có env và JSON hỏng', async () => {
    for (const config of [{ cad: { steps: [] } }, { mcpServers: { cad: { ...fake('good'), env: { A: '1' } } } }]) await assert.rejects(go(config), { code: 2 });
  });
  test('hai cấu hình mẫu đọc được và không còn chỗ phải tự viết', () => {
    for (const name of ['config.example.json', 'config.example.windows.json']) {
      const config = JSON.parse(readFileSync(join(import.meta.dirname, '../integration', name), 'utf8'));
      assert.ok(config.cadCheckout.includes(' '), `${name}: phải có dấu cách để người đọc thấy là được`);
      assert.deepEqual(Object.keys(config), ['cadCheckout']);
    }
  });
});

describe('bằng chứng', () => {
  const lab = { clean: true, changed: 0, engine: { sha256: 'e' }, boardSha256: 'b', firmware: { f: 'bat40-tat60' } };
  const cad = { clean: true, changed: 0, native: true, command: process.execPath };
  const full = { lab, cad, labSpec: { command: process.execPath, args: [SERVER] }, cadSpec: { command: process.execPath }, flow: { cases: [{ name: '40-60', preset: 'bat40-tat60', engineSha256: 'e', boardSha256: 'b', elfSha256: 'f' }] } };
  test('đủ thì không thiếu gì', () => assert.deepEqual(missingEvidence(full), []));
  const holes = {
    'repo LabWired chưa commit': { lab: { ...lab, clean: false, changed: 1 } },
    'checkout CAD bị sửa': { cad: { ...cad, clean: false, changed: 1 } },
    'CAD là script': { cad: { ...cad, native: false } },
    'CAD chạy tệp khác tệp vừa dựng': { cadSpec: { command: SCRIPT } },
    'engine khác tệp trên đĩa': { lab: { ...lab, engine: { sha256: 'x' } } },
    'ELF của cấu hình khác': { lab: { ...lab, firmware: { f: 'bat50-tat50' } } },
  };
  for (const [name, hole] of Object.entries(holes)) test(name, () => assert.equal(missingEvidence({ ...full, ...hole }).length, 1));
});

describe('đọc ảnh', () => {
  const real = (name) => decodePng(readFileSync(join(import.meta.dirname, 'anh-cad3d', name)));
  test('ảnh thật của CAD3D: đèn sáng và tắt', () => {
    const on = findLamp(real('sang.png'));
    assert.ok(on.size > 600 && on.size < 800, `${on.size}`);
    assert.ok(on.total > on.size, 'ô màu trong chú thích không được tính là đèn');
    assert.equal(findLamp(real('tat.png')).total, 0);
    assert.equal(real('sang.png').tags.sample, '6');
  });
  test('ảnh cụt hoặc không phải PNG thì báo lỗi', () => {
    const bytes = readFileSync(join(import.meta.dirname, 'anh-cad3d/sang.png'));
    assert.throws(() => decodePng(bytes.subarray(0, 5000)));
    assert.throws(() => decodePng(Buffer.from('khong phai anh, chi la chu')));
  });
});
