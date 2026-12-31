// SPDX-License-Identifier: MIT
// Dựng trang hỗ trợ từ khuôn trong git và tệp riêng của chủ dự án nằm ngoài git:
//
//   node dung.mjs --chu TỆP_RIÊNG.json --out THƯ_MỤC_MỚI
//
// TỆP_RIÊNG cần displayName và supportEmail. Không có địa chỉ mặc định, không in giá trị ra màn hình, không cho tệp riêng nằm trong git.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const HERE = import.meta.dirname;
const text = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Tệp riêng mà git đang theo dõi, hay nằm trong cây git và không bị bỏ qua, thì sớm muộn cũng vào một commit. */
export function insideGit(file) {
  const git = (...a) => { try { execFileSync('git', ['-C', dirname(file), ...a], { stdio: 'ignore' }); return true; } catch { return false; } };
  return git('rev-parse', '--is-inside-work-tree') && !git('check-ignore', '-q', file);
}

export const SAY = {
  vi: {
    title: 'Hỗ trợ Hardware AI Studio', lead: 'Viết cho người làm Studio khi cài, nối, gỡ, hoặc khi Studio cho kết quả sai.', other: ['en/', 'en', 'English'],
    mail: 'Viết email', copy: 'Chép địa chỉ', copied: 'Đã chép địa chỉ', select: 'Chọn địa chỉ rồi nhấn Ctrl+C', person: 'Người trả lời', email: 'Email', time: 'Thời gian trả lời', timeSay: 'Một người trả lời, không cam kết giờ.',
    first: 'Xem trước khi viết', head: ['Bạn thấy', 'Hãy làm'],
    rows: [
      ['Trợ lý không thấy công cụ nào', 'Thoát hẳn trợ lý, kể cả biểu tượng cạnh đồng hồ, rồi mở lại. Dùng plugin thì chạy lại bộ cài và chọn mục cho plugin của trợ lý.'],
      ['<code>already-connected</code>', 'Studio đã nối trợ lý này. Giữ đường đó và tắt plugin.'],
      ['<code>other-route-open</code>', 'Tiện ích <code>.mcpb</code> và plugin cùng mở. Tắt một cái.'],
      ['<code>blocked</code>, hoặc tệp không khớp', 'Chạy lại bộ cài. Bản vẽ được giữ nguyên.'],
      ['Windows cảnh báo hoặc chặn bộ cài', 'Dừng lại, chép nguyên câu báo rồi viết cho chúng tôi. Đừng tắt bảo vệ.'],
    ],
    log: 'Lấy báo cáo đã lọc', steps: [
      'Mở Studio, chọn <b>Bản đang chạy</b>, bấm <b>Kiểm lại</b>.',
      'Chép khối <b>Báo cáo để gửi</b>. Khối này không có đường dẫn, tên người dùng, tên dự án, khóa hay cuộc trò chuyện.',
      'Đọc lại một lượt, rồi dán vào email cùng tên và phiên bản trợ lý, phiên bản Windows, việc bạn làm và điều bạn thấy.',
    ], closed: 'Studio không mở được? Cho biết câu báo trên màn hình và lúc xảy ra. Đừng gửi nguyên thư mục <code>nhat-ky-cai</code> hay <code>phien-…</code>: nhật ký ở đó có tên tài khoản Windows của bạn.',
    never: 'Đừng gửi', nots: ['Mật khẩu, khóa API, mã đăng nhập', 'Tệp cấu hình của trợ lý, hay thư mục <code>sao-luu</code>: trong đó có thể có khóa của công cụ khác', 'Bản vẽ cá nhân, bản vẽ của khách, hay cuộc trò chuyện'], why: 'Chúng tôi không bao giờ hỏi những thứ này.',
    safe: 'Lỗi bảo mật', safeSay: 'Viết vào cùng địa chỉ, ghi “Bảo mật” ở tiêu đề. Đừng đăng chi tiết lên nơi công khai.',
    scope: 'Gói thuê bao, hạn mức và đăng nhập của trợ lý do hãng làm trợ lý đó hỗ trợ.',
  },
  en: {
    title: 'Hardware AI Studio support', lead: 'Write to the person who makes Studio about installing, connecting, removing, or a wrong result.', other: ['../', 'vi', 'Tiếng Việt'],
    mail: 'Write an email', copy: 'Copy the address', copied: 'Address copied', select: 'Select the address, then press Ctrl+C', person: 'Who answers', email: 'Email', time: 'Reply time', timeSay: 'One person answers. No reply time is promised.',
    first: 'Before you write', head: ['What you see', 'What to do'],
    rows: [
      ['The assistant shows no tools', 'Quit the assistant completely, also from the icon near the clock, and open it again. For a plugin, run the installer again and tick the option for assistant plugins.'],
      ['<code>already-connected</code>', 'Studio already connected this assistant. Keep that and turn the plugin off.'],
      ['<code>other-route-open</code>', 'The <code>.mcpb</code> extension and the plugin are both open. Turn one off.'],
      ['<code>blocked</code>, or files do not match', 'Run the installer again. Your drawings are kept.'],
      ['Windows warns about or blocks the installer', 'Stop, copy the exact message and write to us. Do not turn off protection.'],
    ],
    log: 'Get a filtered report', steps: [
      'In Studio, open <b>Bản đang chạy</b> (Running build) and press <b>Kiểm lại</b> (Check again).',
      'Copy the block <b>Báo cáo để gửi</b> (Report to send). It has no paths, user name, project names, keys or conversation.',
      'Read it once, then paste it into your email with the assistant and its version, your Windows version, what you did and what you saw.',
    ], closed: 'Studio does not open? Tell us the message on the screen and the time. Do not send the whole <code>nhat-ky-cai</code> or <code>phien-…</code> folder: those logs contain your Windows account name.',
    never: 'Please do not send', nots: ['Passwords, API keys or sign-in codes', 'Your assistant’s settings file, or the <code>sao-luu</code> folder: it can contain keys for other tools', 'Personal drawings, a client’s drawings, or conversations'], why: 'We never ask for these.',
    safe: 'Security problems', safeSay: 'Use the same address and put “Security” in the subject. Do not post the details in public.',
    scope: 'Your assistant’s plan, limits and sign-in are supported by its own maker.',
  },
};

export function page(lang, { name, mail }) {
  const s = SAY[lang]; const up = lang === 'en' ? '../' : '';
  return `<!doctype html>
<html lang="${lang}">
<meta charset="utf-8"><meta name="viewport" content="width=device-width">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'">
<title>${s.title}</title><link rel="icon" href="${up}icon.png"><link rel="stylesheet" href="${up}ho-tro.css"><script src="${up}ho-tro.js" defer></script>
<header><b><img src="${up}icon.png" alt="" width="32" height="32">Hardware AI Studio</b><a href="${s.other[0]}" lang="${s.other[1]}" hreflang="${s.other[1]}">${s.other[2]}</a></header>
<main>
<h1>${s.title}</h1><p>${s.lead}</p>
<section class="contact"><dl><dt>${s.person}</dt><dd>${text(name)}</dd><dt>${s.email}</dt><dd id="address">${text(mail)}</dd><dt>${s.time}</dt><dd>${s.timeSay}</dd></dl>
<p class="row"><a class="button primary" href="mailto:${text(mail)}">${s.mail}</a><button type="button" id="copy" data-done="${s.copied}" data-select="${s.select}">${s.copy}</button><span id="say" role="status"></span></p></section>
<section><h2>${s.first}</h2><table><thead><tr><th scope="col">${s.head[0]}</th><th scope="col">${s.head[1]}</th></tr></thead><tbody>${s.rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</tbody></table></section>
<section><h2>${s.log}</h2><ol>${s.steps.map((x) => `<li>${x}</li>`).join('')}</ol><p>${s.closed}</p></section>
<section class="never"><h2>${s.never}</h2><ul>${s.nots.map((x) => `<li>${x}</li>`).join('')}</ul><p>${s.why}</p></section>
<section><h2>${s.safe}</h2><p>${s.safeSay}</p><p>${s.scope}</p></section>
</main>
</html>
`;
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const { values: v } = parseArgs({ options: { chu: { type: 'string' }, out: { type: 'string' } } });
  if (!v.chu || !v.out) throw new Error('Cần --chu và --out');
  const file = resolve(v.chu); const out = resolve(v.out);
  if (insideGit(file)) throw new Error('Tệp riêng đang nằm trong cây git. Để nó ở ngoài.');
  const o = JSON.parse(readFileSync(file, 'utf8'));
  if (!o.displayName?.trim() || !/^[^@\s<>"?&]+@[^@\s<>"?&]+\.[a-z]{2,}$/i.test(o.supportEmail ?? '')) throw new Error('Tệp riêng thiếu displayName hoặc supportEmail hợp lệ');
  if (existsSync(out) && readdirSync(out).length) throw new Error('--out phải là thư mục mới');
  mkdirSync(join(out, 'en'), { recursive: true });
  const who = { name: o.displayName, mail: o.supportEmail };
  writeFileSync(join(out, 'index.html'), page('vi', who)); writeFileSync(join(out, 'en/index.html'), page('en', who));
  for (const f of ['ho-tro.css', 'ho-tro.js']) copyFileSync(join(HERE, f), join(out, f));
  copyFileSync(join(HERE, '../../hinh/icon.png'), join(out, 'icon.png'));
  console.log('Đã dựng trang hỗ trợ, hai thứ tiếng');
}
