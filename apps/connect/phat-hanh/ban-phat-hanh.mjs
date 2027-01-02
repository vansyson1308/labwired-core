// SPDX-License-Identifier: MIT
// Đường dựng 2 trong 2: bản có chữ ký để chủ dự án phát hành. Chạy trên máy Windows của người giữ chứng thư.
//
//   node ban-phat-hanh.mjs dung     --out THƯ_MỤC_MỚI --ky-exe CẤU_HÌNH_KÝ.json --nha-phat-hanh "TÊN TRÊN CHỨNG THƯ" [--key ED25519.pem] [--cho-dung THƯ_MỤC]
//   node ban-phat-hanh.mjs kiem-lai --goc THƯ_MỤC_ĐÃ_DỰNG --tai THƯ_MỤC_TẢI_VỀ --nha-phat-hanh "TÊN TRÊN CHỨNG THƯ"
//
// Thiếu bất cứ điều kiện nào thì dừng trước khi dựng, mã 3 SIGNING_BLOCKED, và không để lại bản chưa ký nào mang tên bản phát hành.
// Thứ tự: ký chương trình của dự án và lệnh mở cửa nối -> đóng gói -> SignTool từng tệp trong gói -> ký chương trình gỡ và tệp
// cài -> SignTool tệp cài -> bảng thành phần và SHA256SUMS.txt. Tải lên là việc của người, sau đó `kiem-lai` so chính byte đã ký.
// Không tạo chứng thư, không đọc khóa riêng, không ký tệp của bên thứ ba. Mã thoát: 0 đạt, 1 hỏng, 3 thiếu điều kiện.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { readConfig } from '../../hardware-demo/package/sign.mjs';
import { findSigntool } from './kiem-chu-ky.mjs';

const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const REPO = resolve(import.meta.dirname, '../../..');

/** Mọi điều còn thiếu để được dựng bản phát hành. Rỗng là được đi tiếp. */
export function missing({ platform, config, publisher, release, dirty, read = readConfig }) {
  const no = [];
  if (platform !== 'win32') no.push('Phải chạy trên Windows: Authenticode chỉ ký và kiểm được ở đó');
  if (!publisher?.trim()) no.push('Thiếu --nha-phat-hanh, đúng tên trên chứng thư');
  if (!config) no.push('Thiếu --ky-exe: chưa có cấu hình trỏ tới chứng thư ký mã trong kho của Windows');
  else if (platform === 'win32') {
    try {
      const { subject } = read(config);
      if (publisher && !subject.split(/,\s*(?=[A-Z]+=)/).includes(`CN=${publisher}`) && !subject.split(/,\s*(?=[A-Z]+=)/).includes(`CN="${publisher}"`)) no.push('Tên trên chứng thư không phải --nha-phat-hanh');
    } catch (error) { no.push(error.message); }
  }
  if (release.channel === 'internal-qa') no.push('release.json còn ở kênh internal-qa: chủ dự án chưa mở kênh phát hành');
  if (dirty) no.push('Cây mã còn thay đổi chưa commit');
  return no;
}

const blocked = (why) => { console.log(why.map((w) => `THIẾU  ${w}`).join('\n')); console.log('SIGNING_BLOCKED'); process.exitCode = 3; };
const script = (file) => join(import.meta.dirname, '..', file);
const run = (file, ...a) => execFileSync(process.execPath, [script(file), ...a], { stdio: 'inherit' });
const checkSigned = (folder, publisher, out) => { if (spawnSync(process.execPath, [script('phat-hanh/kiem-chu-ky.mjs'), folder, '--nha-phat-hanh', publisher, '--ra', out], { stdio: 'inherit' }).status !== 0) throw new Error(`Chữ ký trong ${folder} không đạt. Dừng phát hành.`); };
const SENT = /^(Hardware-AI-Studio-.*\.(zip|exe)|Hardware-AI-Studio\.mcpb)$/;

/** Tệp tải về phải đúng từng byte tệp đã ký. */
export function compareDownloads(made, got) {
  const names = readdirSync(made).filter((f) => SENT.test(f));
  if (!names.some((f) => f.endsWith('.exe'))) return ['Bản gốc không có tệp cài'];
  return names.flatMap((f) => (!existsSync(join(got, f)) ? [`Chưa tải về: ${f}`] : sha(join(got, f)) !== sha(join(made, f)) ? [`Khác byte đã ký: ${f}`] : []));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = { type: 'string' };
  const { values: v, positionals: [job] } = parseArgs({ allowPositionals: true, options: { out: s, 'ky-exe': s, 'nha-phat-hanh': s, key: s, 'cho-dung': s, goc: s, tai: s } });
  const publisher = v['nha-phat-hanh'];
  try {
    if (job === 'dung' && v.out) {
      const out = resolve(v.out);
      const git = (...a) => execFileSync('git', ['-C', REPO, ...a], { encoding: 'utf8' }).trim();
      const no = missing({ platform: process.platform, config: v['ky-exe'] && resolve(v['ky-exe']), publisher, release: JSON.parse(readFileSync(script('release.json'), 'utf8')), dirty: Boolean(git('status', '--porcelain')) });
      if (no.length) blocked(no);
      else {
        const config = ['--ky-exe', resolve(v['ky-exe'])];
        const home = ['--cho-dung', resolve(v['cho-dung'] ?? `${out}-cho-dung`)]; // ngoài chỗ ra: bộ dịch của bên khác không lẫn vào phép kiểm chữ ký
        run('installer/dung.mjs', '--out', out, ...home, ...config, ...(v.key ? ['--key', resolve(v.key)] : []));
        const built = JSON.parse(readFileSync(join(out, 'da-dung.json'), 'utf8'));
        const folder = join(out, built.installer.name.replace(/\.zip$/, ''));
        checkSigned(folder, publisher, join(out, 'chu-ky-goi.json'));
        run('exe/dung-exe.mjs', '--goi', folder, '--out', out, '--nha', publisher, ...home, ...config);
        const exe = readdirSync(out).find((f) => /^Hardware-AI-Studio-Setup-.*\.exe$/.test(f));
        if (/UNSIGNED/.test(exe)) throw new Error('Tệp cài ra tên UNSIGNED trên đường phát hành');
        checkSigned(out, publisher, join(out, 'chu-ky.json')); // cả tệp cài lẫn mọi tệp trong gói
        run('plugins/dung.mjs', '--out', join(out, 'plugin'));
        run('phat-hanh/thanh-phan.mjs', 'ghi', '--tu', out, '--ra', join(out, 'thanh-phan.json'), '--plugin', join(out, 'plugin'), '--exe', join(out, exe), '--chu-ky', join(out, 'chu-ky.json'));
        writeFileSync(join(out, 'SHA256SUMS.txt'), readdirSync(out).filter((f) => SENT.test(f)).sort().map((f) => `${sha(join(out, f))}  ${f}\n`).join(''));
        console.log(`\nĐã ký ${built.build}. Chưa đăng ở đâu. Sau khi chủ dự án tải lên, tải lại từ một máy khác rồi chạy kiem-lai.`);
      }
    } else if (job === 'kiem-lai' && v.goc && v.tai) {
      if (process.platform !== 'win32' || !findSigntool() || !publisher) blocked(['Cần Windows có signtool.exe, và --nha-phat-hanh']);
      else {
        const wrong = compareDownloads(resolve(v.goc), resolve(v.tai));
        if (wrong.length) throw new Error(wrong.join('; '));
        checkSigned(resolve(v.tai), publisher, join(resolve(v.goc), 'chu-ky-tai-ve.json'));
        console.log('Đúng: byte tải về là byte đã ký, và SignTool nhận.');
      }
    } else { console.error('Xem cách gọi ở đầu tệp.'); process.exitCode = 2; }
  } catch (error) { console.error(`HỎNG  ${error.message}`); process.exitCode = 1; }
}
