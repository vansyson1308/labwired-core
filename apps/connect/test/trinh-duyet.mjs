// SPDX-License-Identifier: MIT
// Trình duyệt cho phép thử. CHROME trỏ tới một chương trình (Edge, Chrome); không có thì dùng bản đầu tiên tìm thấy.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? new URL('../../machlab/package.json', import.meta.url))('playwright-core');
const places = ['ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA'].map((k) => process.env[k]).filter(Boolean);
/** Edge và Chrome đã cài trên máy Windows, hoặc Chromium, Chrome có sẵn của máy thử Linux. */
export const browsers = () => (process.platform === 'win32' ? [['edge', 'Microsoft/Edge/Application/msedge.exe'], ['chrome', 'Google/Chrome/Application/chrome.exe']].flatMap(([name, path]) => places.map((p) => [name, join(p, path)])) : [['chromium', '/opt/pw-browsers/chromium'], ['chrome', '/usr/bin/google-chrome']]).filter(([, path]) => existsSync(path));
const program = process.env.CHROME ?? browsers()[0]?.[1];
export const launch = (options = {}) => chromium.launch({ ...(program && { executablePath: program }), ...options });
