// SPDX-License-Identifier: MIT
// Nơi lấy engine, ELF và worker: từ máy chủ (bản web) hoặc từ trong trang (bản một tệp).
/* global STANDALONE */
const fromBase64 = (s) => {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
};

function unpack(lab, wasm) {
  return {
    release: lab.release,
    systemYaml: lab.systemYaml,
    chipYaml: lab.chipYaml,
    elfs: Object.fromEntries(Object.entries(lab.elfs).map(([id, b64]) => [id, fromBase64(b64)])),
    wasm,
  };
}

async function get(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Không tải được ${path} (${response.status})`);
  return response;
}

const web = {
  createWorker: () => new Worker('worker.js'),
  async loadAssets() {
    const [lab, wasm] = await Promise.all([get('lab.json').then((r) => r.json()), get('labwired.wasm').then((r) => r.arrayBuffer())]);
    return unpack(lab, wasm);
  },
};

const embedded = {
  createWorker: () => new Worker(URL.createObjectURL(new Blob([document.getElementById('lab-worker').textContent.replace(/<\\\/(script)/gi, '</$1').replace(/<\\!--/g, '<!--')], { type: 'text/javascript' }))),
  async loadAssets() {
    if (!globalThis.DecompressionStream) throw new Error('Trình duyệt này quá cũ để mở bản một tệp. Hãy dùng Chrome, Edge hoặc Firefox bản mới.');
    const packed = fromBase64(document.getElementById('lab-wasm').textContent);
    const wasm = await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    return unpack(JSON.parse(document.getElementById('lab-data').textContent), wasm);
  },
};

export const assetSource = STANDALONE ? embedded : web;
export const isStandalone = STANDALONE;

/** Lưu trọn bộ bài vào trình duyệt. @returns {Promise<number>} số tệp đã lưu */
export async function saveOffline(onProgress) {
  if (STANDALONE) return 0;
  if (!globalThis.isSecureContext || !navigator.serviceWorker) {
    throw Object.assign(new Error('Trình duyệt chỉ cho lưu ngoại tuyến khi trang mở bằng https hoặc localhost.'), { code: 'insecure' });
  }
  await navigator.serviceWorker.register('sw.js');
  const { active } = await navigator.serviceWorker.ready;
  return new Promise((resolve, reject) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = ({ data }) => {
      if (data.error) reject(new Error(`Chưa lưu được: ${data.error}`));
      else if (data.complete) resolve(data.total);
      else onProgress(data);
    };
    active.postMessage({ op: 'save' }, [port2]);
  });
}
