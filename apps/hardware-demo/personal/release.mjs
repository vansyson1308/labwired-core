// SPDX-License-Identifier: MIT
// Đọc một gói cài đã giải nén: phat-hanh.json nói trong gói có gì, ung-dung/ là chính ứng dụng.
//
// Mã băm nằm cạnh tệp chỉ nói tệp chưa hỏng, không nói ai làm ra nó. Nguồn gốc cần chữ ký: Ed25519 trên
// nguyên văn phat-hanh.json, và mã của khóa phải lấy từ nơi khác với nơi tải gói (--khoa). Chưa có chữ ký
// thì chỉ kênh internal-qa được cài, và bộ cài nói rõ điều đó.
import { createHash, createPublicKey, verify } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Stop } from './place.mjs';

export const BUNDLE = 'hardware-studio.bundle';
/** Loại ứng dụng mà mỗi kênh được mang. Bản cách ly không có kênh nào nên không bao giờ qua được. */
const KINDS = { 'internal-qa': 'INTERNAL_PREVIEW', trial: 'TRIAL', public: 'PUBLIC' };
const hash = (data) => createHash('sha256').update(data).digest('hex');
export const fingerprint = (pem) => hash(createPublicKey(pem).export({ type: 'spki', format: 'der' }));

/** @returns {{id: string, version: string, channel: string, lab: string, cad: string, kind: string, root: string, sums: string, trust: string}} */
export function readBundle(folder, wantKey) {
  const at = (name) => join(folder, name);
  if (!existsSync(at('phat-hanh.json'))) throw new Stop(`${folder} không phải gói cài: thiếu phat-hanh.json. Giải nén cả tệp ZIP ra một thư mục rồi chạy lại.`);
  const raw = readFileSync(at('phat-hanh.json'));
  let m;
  try { m = JSON.parse(raw); } catch { throw new Stop('phat-hanh.json không đọc được. Tải lại gói.', 'FAIL'); }
  if (m.schema !== BUNDLE || m.version !== 1) throw new Stop('phat-hanh.json thuộc phiên bản khác của bộ cài.');
  const kind = KINDS[m.channel];
  if (!kind) throw new Stop(`Không biết kênh phát hành "${m.channel}".`);
  if (m.platform !== `${process.platform}-${process.arch}`) throw new Stop(`Gói này dành cho ${m.platform}, máy này là ${process.platform}-${process.arch}.`);

  const [sig, pem] = ['phat-hanh.json.sig', 'khoa-cong-khai.pem'].map((n) => (existsSync(at(n)) ? readFileSync(at(n), 'utf8') : null));
  let trust = 'CHƯA KÝ: bản kiểm thử nội bộ, chỉ dùng khi chính chủ dự án đưa cho bạn';
  if (sig || pem || wantKey) {
    let print = null;
    try { print = fingerprint(pem); } catch { /* thiếu hoặc hỏng */ }
    if (!sig || !print || !verify(null, raw, pem, Buffer.from(sig.trim(), 'base64'))) throw new Stop('Chữ ký của gói không hợp lệ. Không cài gói này.', 'FAIL');
    if (wantKey && print !== wantKey.toLowerCase()) throw new Stop(`Gói được ký bằng khóa ${print}, không phải khóa bạn đưa. Không cài gói này.`, 'FAIL');
    trust = wantKey ? 'Chữ ký hợp lệ, đúng khóa đã đưa' : `Chữ ký hợp lệ. Mã khóa ${print}: hãy so với mã trên trang phát hành`;
  } else if (m.channel !== 'internal-qa') throw new Stop(`Gói kênh ${m.channel} phải có chữ ký mà gói này không có. Không cài.`, 'FAIL');

  const root = at('ung-dung');
  const sums = existsSync(join(root, 'SHA256SUMS')) ? hash(readFileSync(join(root, 'SHA256SUMS'))) : null;
  if (!sums || sums !== m.payload?.sums) throw new Stop('Danh mục tệp của ứng dụng không khớp phat-hanh.json. Gói tải chưa đủ hoặc đã bị sửa; tải lại.', 'FAIL');
  const own = JSON.parse(readFileSync(join(root, 'release-manifest.json'), 'utf8'));
  if (own.kind !== kind) throw new Stop(`Ứng dụng trong gói thuộc loại ${own.kind}, không hợp với kênh ${m.channel}.`, 'FAIL');
  if (own.labwired?.sha !== m.lab?.sha || own.cad3d?.sha !== m.cad?.sha) throw new Stop('Hai commit trong phat-hanh.json khác với ứng dụng.', 'FAIL');
  if (!/^[\w.-]{1,80}$/.test(m.id)) throw new Stop('Tên bản phát hành không hợp lệ.', 'FAIL');
  return { id: m.id, version: own.version, channel: m.channel, lab: m.lab.sha, cad: m.cad.sha, kind, root, sums, trust };
}
