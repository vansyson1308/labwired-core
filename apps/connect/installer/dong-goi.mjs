// SPDX-License-Identifier: MIT
/**
 * Đóng gói cài cho người dùng từ một thư mục Hardware-Studio-AI đã dựng và đã thử:
 *
 *   node dong-goi.mjs --app THƯ_MỤC/Hardware-Studio-AI --lenh hardware-ai-studio-mcp[.exe] --out THƯ_MỤC [--key khoa-rieng.pem]
 *
 *   Hardware-AI-Studio-<id>/
 *     Cai-dat.cmd        cửa vào duy nhất
 *     HUONG-DAN.txt      cách cài và nối, tiếng Việt
 *     phat-hanh.json     kênh, hai commit, mã băm, giấy phép, chữ ký, cách quay lại
 *     ung-dung/          nguyên thư mục đã dựng, không đổi một byte
 *     bo-cai/            đúng những tệp mã mà bộ cài và cửa nối MCP nạp; bin/ có lệnh mở cửa nối cho plugin
 *     SHA256SUMS         mọi tệp trong gói
 *
 * Không dựng, không ký số Authenticode, không tải. Ký Ed25519 khi được đưa khóa; khóa không vào gói.
 */
import { createHash, createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { checkPackage } from '../../hardware-demo/layout.mjs';
import { copyTree } from '../../hardware-demo/personal/place.mjs';
import { BUNDLE, fingerprint } from '../../hardware-demo/personal/release.mjs';
import { git } from '../../hardware-demo/personal/source.mjs';
import { embedded } from '../phat-hanh/chu-ky-pe.mjs';
import { graph } from './phu-thuoc.mjs';

const REPO = resolve(import.meta.dirname, '../../..');
const { values } = parseArgs({ options: { app: { type: 'string' }, lenh: { type: 'string' }, out: { type: 'string' }, key: { type: 'string' }, 'cad-chua-cong-khai': { type: 'boolean' } } });
if (!values.app || !values.lenh || !values.out) throw new Error('Cần --app, --lenh và --out');
const app = resolve(values.app);
const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const files = (root) => readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => relative(root, join(f.parentPath, f.name)).replaceAll('\\', '/')).sort();

const own = JSON.parse(readFileSync(join(app, 'release-manifest.json'), 'utf8'));
if (own.kind !== 'INTERNAL_PREVIEW') throw new Error(`Chỉ đóng gói INTERNAL_PREVIEW cho kênh internal-qa, thư mục này là ${own.kind}`);
const { missing, changed } = await checkPackage(app);
if (missing.length || changed.length) throw new Error(`Thư mục ứng dụng không còn nguyên: ${[...missing, ...changed].slice(0, 5).join(', ')}`);

const id = `${own.version}-${own.labwired.sha.slice(0, 8)}-${own.cad3d.sha.slice(0, 8)}`;
const platform = existsSync(join(app, 'app/node/node.exe')) ? 'win32-x64' : 'linux-x64';
const root = join(resolve(values.out), `Hardware-AI-Studio-${id}-${platform}`);
rmSync(root, { recursive: true, force: true });
mkdirSync(root, { recursive: true });
copyTree(app, join(root, 'ung-dung'));
for (const file of [...graph(join(import.meta.dirname, 'cai.mjs')), ...graph(join(REPO, 'apps/connect/mcpb/index.mjs')), join(REPO, 'apps/connect/mcpb/manifest.json'), ...graph(join(REPO, 'apps/hardware-demo/personal/main.mjs')), ...['LICENSE', 'NGUON.txt'].map((n) => join(REPO, 'apps/hardware-demo/personal/smol-toml', n)), join(REPO, 'LICENSE')]) {
  const to = join(root, 'bo-cai', relative(REPO, file));
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(file, to);
}
const launcher = `hardware-ai-studio-mcp${platform === 'win32-x64' ? '.exe' : ''}`;
mkdirSync(join(root, 'bo-cai/bin'));
copyFileSync(resolve(values.lenh), join(root, 'bo-cai/bin', launcher));
writeFileSync(join(root, 'Cai-dat.cmd'), readFileSync(join(import.meta.dirname, 'Cai-dat.cmd'), 'utf8').replace(/\r?\n/g, '\r\n'));
writeFileSync(join(root, 'HUONG-DAN.txt'), `\ufeff${readFileSync(join(import.meta.dirname, '../docs/HUONG-DAN.vi.md'), 'utf8').replace(/\r?\n/g, '\r\n')}`);

const all = files(join(root, 'ung-dung'));
const programs = [...all.filter((f) => /\.(exe|dll|node|wasm)$/.test(f) || /(^|\/)(cad3d-mcp|plate-studio|node)$/.test(f)).map((f) => `ung-dung/${f}`), `bo-cai/bin/${launcher}`];
const recipe = git(REPO, 'rev-parse', 'HEAD');
const phat = {
  schema: BUNDLE, version: 1, id, build: `${id}-${recipe.slice(0, 8)}`, appVersion: own.version, channel: 'internal-qa', platform,
  lab: { repo: 'https://github.com/vansyson1308/labwired-core', sha: own.labwired.sha },
  cad: { repo: 'https://github.com/vansyson1308/cad3d', sha: own.cad3d.sha, ...(values['cad-chua-cong-khai'] && { public: false }) },
  installer: { repo: 'https://github.com/vansyson1308/labwired-core', sha: recipe, ...(git(REPO, 'status', '--porcelain', '--', 'apps') && { dirty: true }) },
  payload: { kind: own.kind, sums: sha256(join(root, 'ung-dung/SHA256SUMS')), files: all.length, bytes: all.reduce((n, f) => n + statSync(join(root, 'ung-dung', f)).size, 0) },
  programs: programs.map((f) => { const bytes = readFileSync(join(root, f)); return { path: f, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), authenticode: embedded(bytes) }; }),
  licenses: all.filter((f) => /licen[cs]e|notice|giay-phep/i.test(f) && !f.includes('node_modules')).map((f) => `ung-dung/${f}`),
  requires: { windows: '10 hoặc 11, x64', admin: false, network: 'không cần khi cài', clients: 'không cài kèm trợ lý nào' },
  authenticode: own.signed ? `cad3d-mcp.exe, plate-studio.exe và hardware-ai-studio-mcp.exe ký bởi ${own.signature.subject}` : 'cad3d-mcp.exe, plate-studio.exe và hardware-ai-studio-mcp.exe chưa ký',
  rollback: 'Cai-dat.cmd rollback: đưa bản trước và đúng kho đã sao lưu lúc rời bản đó trở lại',
};
const text = Buffer.from(`${JSON.stringify(phat, null, 2)}\n`);
writeFileSync(join(root, 'phat-hanh.json'), text);
if (values.key) {
  const key = createPrivateKey(readFileSync(values.key));
  const pem = createPublicKey(key).export({ type: 'spki', format: 'pem' });
  writeFileSync(join(root, 'phat-hanh.json.sig'), `${sign(null, text, key).toString('base64')}\n`);
  writeFileSync(join(root, 'khoa-cong-khai.pem'), pem);
  console.log(`Đã ký. Mã khóa, công bố ở nơi khác với nơi tải gói: ${fingerprint(pem)}`);
}
writeFileSync(join(root, 'SHA256SUMS'), files(root).map((f) => `${sha256(join(root, f))}  ${f}\n`).join(''));
console.log(root);
