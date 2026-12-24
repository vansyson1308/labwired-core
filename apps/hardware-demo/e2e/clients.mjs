// SPDX-License-Identifier: MIT
// Chạy đúng các lệnh mà màn Kết nối đưa ra, bằng Claude Code và Codex CLI thật, trong một
// thư mục nhà tạm, không đăng nhập. Phép này chứng minh cấu hình; nó không chứng minh AI
// đọc được bản vẽ hay gọi được công cụ.
//
//   node clients.mjs GÓI BẰNG_CHỨNG THƯ_MỤC_CÓ_LỆNH_claude_VÀ_codex
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gone, log, newHome, openBrowser, openPage, out, plainEnv, report, start, stateOf, step, trial, until, untouched, windows } from './harness.mjs';

const bin = resolve(process.argv[4]);
const user = join(out, 'nha tạm của Ân');
mkdirSync(user, { recursive: true });
// Codex trên Windows hỏi hệ thống thư mục nhà, không theo USERPROFILE. CODEX_HOME mới tách được.
const codexHome = join(user, 'codex của Ân');
mkdirSync(codexHome);
const path = `${bin}${windows ? ';' : ':'}${plainEnv().PATH}`;
const env = { PATH: path, HOME: user, USERPROFILE: user, APPDATA: join(user, 'AppData', 'Roaming'), LOCALAPPDATA: join(user, 'AppData', 'Local'), PATHEXT: '.COM;.EXE;.BAT;.CMD', CODEX_HOME: codexHome, DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' };
mkdirSync(env.LOCALAPPDATA, { recursive: true });
mkdirSync(env.APPDATA, { recursive: true });

const SHELLS = windows ? { 'Windows PowerShell 5.1': join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'), 'PowerShell 7': join(process.env.ProgramFiles, 'PowerShell/7/pwsh.exe') } : { bash: '/bin/bash' };
/** Dán cả khối vào một cửa sổ dòng lệnh. Trả đầu ra và mã thoát của lệnh cuối. Không được
 *  chặn vòng lặp: máy chủ đóng kết nối rảnh sau 5 giây, và yêu cầu kế tiếp sẽ hỏng oan. */
function paste(shell, text) {
  const file = join(out, windows ? 'dan.ps1' : 'dan.sh');
  writeFileSync(file, windows ? `\ufeff[Console]::OutputEncoding=[Text.Encoding]::UTF8\r\n${text.replaceAll('\n', '\r\n')}\r\nexit $LASTEXITCODE\r\n` : text);
  const args = windows ? ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file] : [file];
  return new Promise((done) => {
    const from = Date.now();
    const child = execFile(SHELLS[shell], args, { cwd: user, env: plainEnv(env), encoding: 'utf8', timeout: 120000, windowsHide: true }, (error, stdout, stderr) => {
      log(`     ${shell}, ${text.split('\n')[0].split(' ').slice(0, 3).join(' ')}…: ${Date.now() - from} ms`);
      done({ code: error ? error.code : 0, said: error ? `${stdout}${stderr}` : stdout });
    });
    child.stdin.end();
  });
}
const shells = Object.keys(SHELLS);

await trial(async () => {
  await openBrowser();
  const app = await start(newHome(), { env });
  assert.equal(app.state.parts.store.status, 'ready');
  const { commands, servers, mcpFile } = app.state.connect;
  const page = await openPage(app.port, '#/ket-noi');
  const askApp = async (client) => {
    const before = (await stateOf(app.port)).connect.clients[client]?.at;
    await page.locator(`[data-ask="${client}"]`).click();
    return until(`ứng dụng hỏi xong ${client}`, async () => { const seen = (await stateOf(app.port)).connect.clients[client]; return seen?.at !== before && seen; }, 90000);
  };
  const statuses = (seen) => [seen.servers.cad.status, seen.servers.lab.status];

  assert.deepEqual(JSON.parse(readFileSync(mcpFile, 'utf8')).mcpServers, { 'hardware-studio-cad': { type: 'stdio', ...servers.cad }, 'hardware-studio-lab': { type: 'stdio', ...servers.lab } });
  report.clients = {};
  for (const client of ['claude', 'codex']) {
    const c = commands[client];
    const one = shells[0];
    const two = shells.at(-1);
    // Cấu hình người dùng đã có từ trước, không liên quan.
    const theirs = await paste(one, `${client} mcp add ${client === 'claude' ? '--scope user ' : ''}cad3d '--' 'cua-nguoi-dung'`);
    assert.equal(theirs.code, 0, theirs.said);
    let seen = await askApp(client);
    assert.ok(seen.installed, seen.say);
    assert.deepEqual(statuses(seen), ['none', 'none']);

    for (const shell of shells) {
      const added = await paste(shell, c.add);
      assert.equal(added.code, 0, added.said);
      seen = await askApp(client);
      assert.deepEqual(statuses(seen), ['same', 'same'], JSON.stringify([shell, seen, servers]));
      const checked = await paste(shell, c.check);
      assert.equal(checked.code, 0, checked.said);
      if (client === 'claude') assert.equal(checked.said.match(/Connected/g)?.length, 2, checked.said);
      if (shell === one) report.clients[client] = { version: seen.version, check: checked.said };
      const removed = await paste(shell, c.remove);
      assert.equal(removed.code, 0, removed.said);
      assert.deepEqual(statuses(await askApp(client)), ['none', 'none']);
    }
    step(`${client} ${seen.version}: thêm, kiểm, gỡ bằng ${shells.join(' và ')}; ứng dụng đọc đúng từng trạng thái${client === 'claude' ? '; chính claude mở được cả hai máy chủ' : ''}`);

    // Hồ sơ cũ cùng tên, trỏ chỗ khác, như sau khi chuyển thư mục cài.
    const stale = await paste(two, c.add.replaceAll('app', 'app-cu'));
    assert.equal(stale.code, 0, stale.said);
    assert.deepEqual(statuses(await askApp(client)), ['other', 'other']);
    await page.locator(`#${client} .notice`).first().waitFor();
    await page.screenshot({ path: join(out, `${client}-ho-so-cu.png`), fullPage: true });
    if (client === 'claude') { const again = await paste(two, c.add); assert.match(again.said, /already exists/); assert.deepEqual(statuses(await askApp(client)), ['other', 'other']); }
    await paste(two, c.remove);
    assert.equal((await paste(two, c.add)).code, 0);
    assert.deepEqual(statuses(await askApp(client)), ['same', 'same']);
    const kept = await paste(one, `${client} mcp get cad3d`);
    assert.match(kept.said, /cua-nguoi-dung/, 'Cấu hình của người dùng bị đụng');
    step(`${client}: hồ sơ cũ cùng tên bị chỉ ra, gỡ rồi thêm lại thì đúng; cấu hình "cad3d" có sẵn không bị đụng`);
  }

  // Khối TOML dán tay phải được Codex đọc ra đúng như lệnh.
  const config = join(codexHome, 'config.toml');
  assert.ok(existsSync(config));
  writeFileSync(config, commands.codex.toml);
  const seen = await askApp('codex');
  assert.deepEqual(statuses(seen), ['same', 'same']);
  step('Khối config.toml dán tay: Codex đọc ra đúng đường dẫn');
  await page.screenshot({ path: join(out, 'ket-noi.png'), fullPage: true });
  assert.deepEqual((await stateOf(app.port)).connect.writes, {}, 'Trang báo đã có cuộc gọi trong khi chưa AI nào gọi');
  await page.click('#quit');
  await gone();
  await untouched({ connections: false });
  log(`     ${JSON.stringify(report.clients)}`);
});
