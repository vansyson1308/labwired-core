// SPDX-License-Identifier: MIT
// Mở nguội nhiều lần: mỗi lần một thư mục dữ liệu mới, không có tiến trình nào của gói còn
// chạy. Đếm lỗi và đo thời gian; không thử lại lần hỏng, không bỏ lần chậm.
import assert from 'node:assert/strict';
import { gone, log, newHome, processes, report, start, step, trial, untouched } from './harness.mjs';

const TIMES = Number(process.argv[4] ?? 30);
await trial(async () => {
  assert.deepEqual(processes(), []);
  report.failures = [];
  for (let i = 1; i <= TIMES; i += 1) {
    try {
      const app = await start(newHome());
      const broken = Object.entries(app.state.parts).filter(([, p]) => p.status !== 'ready');
      if (broken.length) report.failures.push({ time: i, parts: broken });
      report.startupMs.push(app.ms);
      await fetch(`http://127.0.0.1:${app.port}/api/quit`, { method: 'POST', headers: { origin: `http://127.0.0.1:${app.port}` }, body: '{}' });
      await gone();
    } catch (error) {
      report.failures.push({ time: i, error: error.message });
      log(`     lần ${i} hỏng: ${error.message}`);
      for (const p of processes()) try { process.kill(p.pid, 'SIGKILL'); } catch { /* vừa thoát */ }
      await gone();
    }
  }
  const sorted = [...report.startupMs].sort((a, b) => a - b);
  const at = (p) => sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)];
  report.timings = { n: sorted.length, first: report.startupMs[0], min: sorted[0], p50: at(0.5), p95: at(0.95), max: sorted.at(-1) };
  log(`mở nguội ${TIMES} lần, hỏng ${report.failures.length}; ms: ${JSON.stringify(report.timings)}`);
  assert.deepEqual(report.failures, []);
  step(`${TIMES} lần mở nguội, không lần nào hỏng`, report.timings);
  await untouched({ connections: false });
});
