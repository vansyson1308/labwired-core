// SPDX-License-Identifier: MIT
// Trình duyệt cho phép thử. CHROME trỏ tới một chương trình (Edge, Chrome); không có thì dùng Chromium có sẵn.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? new URL('../../machlab/package.json', import.meta.url))('playwright-core');
const program = process.env.CHROME ?? ['/opt/pw-browsers/chromium'].find((f) => existsSync(f));
export const launch = (options = {}) => chromium.launch({ ...(program && { executablePath: program }), ...options });
