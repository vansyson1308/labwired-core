// SPDX-License-Identifier: MIT
// Lời nhắc và liên kết mở ứng dụng, một nguồn cho trang /connect và màn Kết nối trong ứng dụng.
// Chỉ ghép chữ từ bản phát hành đã kiểm; không đọc máy, không gửi gì. Lời nhắc chỉ được điền sẵn:
// người dùng đọc rồi tự bấm gửi.

/** `add` là chữ đứng sau `Cai-dat.cmd connect`, `source` là -Client của personal.ps1. */
export const CLIENTS = {
  codex: { name: 'Codex', add: 'codex', source: 'codex', open: 'codex' },
  'claude-code': { name: 'Claude Desktop, tab Code', add: 'desktop', source: 'desktop', open: 'claude-code' },
  'claude-chat': { name: 'Claude Desktop, tab Chat', add: 'desktop', source: 'desktop', open: 'claude-chat' },
  'codex-cli': { name: 'Codex CLI', add: 'codex', source: 'codex' },
  'claude-cli': { name: 'Claude Code CLI', add: 'claude', source: 'claude' },
};
const NAME_EN = { 'claude-code': 'Claude Desktop, Code tab', 'claude-chat': 'Claude Desktop, Chat tab' };
export const clientName = (client, lang = 'vi') => (lang === 'en' && NAME_EN[client]) || CLIENTS[client].name;

/** Địa chỉ HTTPS của trang /connect. Trùng `page` trong apps/connect/release.json; null là chưa đăng nên Studio không hiện liên kết. */
export const CONNECT_PAGE = null;

const TOOL = (r) => `%LOCALAPPDATA%\\HardwareStudioAI\\cong-cu\\${r.id}\\Cai-dat.cmd`;

const TEXT = {
  vi: {
    install: (r, client, c) => [
      `Hãy thiết lập Hardware AI Studio bản ${r.id} cho ${client} trên máy Windows cục bộ này. Chỉ dùng hướng dẫn cố định ${r.guide ?? 'HUONG-DAN.txt nằm trong gói'} và gói ${r.installer.url ?? `${r.installer.name} mà chủ dự án đã đưa cho tôi`} có SHA-256 ${r.installer.sha256}.`,
      `Kiểm tra nguồn, chữ ký theo chính sách và bản đã cài trước. Nếu đúng phiên bản thì chỉ kết nối. Nếu cần, cài riêng cho tài khoản này, giữ nguyên dữ liệu và các kết nối khác.`,
      `Sau khi so mã, giải nén ra một thư mục mới rồi chạy lần lượt: Cai-dat.cmd install, Cai-dat.cmd connect ${c.add}, Cai-dat.cmd verify ${c.add}. Lệnh nào in phần xem trước rồi dừng thì đưa tôi xem và chờ tôi đồng ý.`,
      `Mở Studio, kết nối cả Mạch Lab và CAD3D, kiểm tra kho. Tôn trọng mọi yêu cầu cấp quyền. Bị chặn thì dừng và báo nguyên văn. Không đổi chính sách hoặc cần khóa API.`,
      `Báo chính xác bước nào đã xác minh và cho tôi câu thử trong phiên mới.`,
    ],
    source: (r, client, c) => [
      `Hãy dựng Hardware AI Studio từ mã nguồn rồi thiết lập cho ${client} trên máy Windows cục bộ này.`,
      `Clone ${r.lab.repo} vào một thư mục mới và checkout đúng commit ${r.lab.sha}. Xác nhận git rev-parse HEAD là commit đó, và apps/hardware-demo/package/cad-sha.txt là ${r.cad.sha}. Lệch một ký tự thì dừng.`,
      `Đọc PERSONAL-SETUP.md ở commit đó và chỉ làm theo nó: Doctor, Setup rồi Verify của personal.ps1 với -Client ${c.source}.`,
      `Giữ nguyên dữ liệu và các kết nối khác. Tôn trọng mọi yêu cầu cấp quyền. Bị chặn thì dừng và báo nguyên văn, không đổi ExecutionPolicy hay chính sách nào.`,
      `Báo chính xác bước nào đã xác minh và cho tôi câu thử trong phiên mới.`,
    ],
    connect: (r, client, c) => [
      `Hardware AI Studio đã cài trên máy Windows cục bộ này. Chỉ nối thêm ${client}, không cài lại và không sửa dự án.`,
      `Dùng ${TOOL(r)}: chạy connect ${c.add} rồi verify ${c.add}. Lệnh in phần xem trước rồi dừng thì đưa tôi xem và chờ tôi đồng ý. Không có tệp đó thì ứng dụng được dựng từ mã nguồn: trong thư mục labwired-core đã dùng, chạy personal.ps1 với -Action Connect -Client ${c.source}.`,
      `Giữ nguyên các kết nối khác. Có mục cùng tên của chương trình khác thì dừng, không ghi đè. Báo chính xác bước nào đã xác minh và cho tôi câu thử trong phiên mới.`,
    ],
    disconnect: (r, client, c) => [
      `Hãy ngắt Hardware AI Studio khỏi ${client} trên máy Windows cục bộ này bằng ${TOOL(r)} disconnect ${c.add}. Không có tệp đó thì trong thư mục labwired-core đã dùng, chạy personal.ps1 với -Action Disconnect -Client ${c.source}.`,
      `Chỉ gỡ hai mục hardware-studio-cad và hardware-studio-lab. Giữ ứng dụng, bản vẽ và mọi kết nối khác. Báo mục nào đã gỡ.`,
    ],
    check: () => ['Kiểm tra kết nối Hardware AI Studio bằng lab_capabilities và cad_capabilities. Cho tôi mã kho CAD và các khả năng thực sự có. Không sửa dự án.'],
    tryout: () => ['Tạo một bản nháp đèn LightDock riêng. Thử dãy 80, 51, 20, 51, 80 với ngưỡng 40/60. Kiểm chứng tín hiệu rồi mở mô hình 3D và giải thích tại sao hai lần 51 khác nhau.'],
  },
  en: {
    install: (r, client, c) => [
      `Set up Hardware AI Studio ${r.id} for ${client} on this local Windows computer. Use only the pinned guide ${r.guide ?? 'HUONG-DAN.txt inside the package'} and the package ${r.installer.url ?? `${r.installer.name} that the project owner gave me`} with SHA-256 ${r.installer.sha256}.`,
      `First check the source, the signature under this computer's policy, and any version already installed. If it is the right version, only connect it. If needed, install it for this account only and keep my data and my other connections as they are.`,
      `After the hash matches, unzip it into a new folder and run in order: Cai-dat.cmd install, Cai-dat.cmd connect ${c.add}, Cai-dat.cmd verify ${c.add}. If a command prints a preview and stops, show it to me and wait for my approval.`,
      `Open Studio, connect both Mạch Lab and CAD3D, and check the store. Respect every permission request. If something is blocked, stop and quote the message. Do not change any policy and do not ask for an API key.`,
      `Tell me exactly which steps you verified, and give me a test sentence for a new session.`,
    ],
    source: (r, client, c) => [
      `Build Hardware AI Studio from source and set it up for ${client} on this local Windows computer.`,
      `Clone ${r.lab.repo} into a new folder and check out exactly commit ${r.lab.sha}. Confirm that git rev-parse HEAD is that commit and that apps/hardware-demo/package/cad-sha.txt is ${r.cad.sha}. Stop if a single character differs.`,
      `Read PERSONAL-SETUP.md at that commit and follow only that: Doctor, Setup, then Verify of personal.ps1 with -Client ${c.source}.`,
      `Keep my data and my other connections. Respect every permission request. If something is blocked, stop and quote the message; do not change ExecutionPolicy or any other policy.`,
      `Tell me exactly which steps you verified, and give me a test sentence for a new session.`,
    ],
    connect: (r, client, c) => [
      `Hardware AI Studio is already installed on this local Windows computer. Only connect ${client}; do not reinstall and do not change any project.`,
      `Use ${TOOL(r)}: run connect ${c.add}, then verify ${c.add}. If a command prints a preview and stops, show it to me and wait for my approval. If that file is missing, the app was built from source: in the labwired-core folder used for it, run personal.ps1 with -Action Connect -Client ${c.source}.`,
      `Keep my other connections. If an entry with the same name belongs to another program, stop and do not overwrite it. Tell me exactly which steps you verified, and give me a test sentence for a new session.`,
    ],
    disconnect: (r, client, c) => [
      `Disconnect Hardware AI Studio from ${client} on this local Windows computer with ${TOOL(r)} disconnect ${c.add}. If that file is missing, run personal.ps1 with -Action Disconnect -Client ${c.source} in the labwired-core folder used for it.`,
      `Remove only the two entries hardware-studio-cad and hardware-studio-lab. Keep the app, my drawings and every other connection. Tell me which entries were removed.`,
    ],
    check: () => ['Check the Hardware AI Studio connection with lab_capabilities and cad_capabilities. Give me the CAD store id and the capabilities it really has. Do not change any project.'],
    tryout: () => ['Create a separate LightDock lamp draft. Try the series 80, 51, 20, 51, 80 with thresholds 40/60. Verify the signal, then open the 3D model and explain why the two 51 readings differ.'],
  },
};
export const KINDS = Object.keys(TEXT.vi);

/** Lời nhắc dạng chữ thường. `release` chỉ cần cho những loại nhắc tới một bản cụ thể. */
export function prompt(kind, { lang = 'vi', client, release } = {}) {
  const say = TEXT[lang]?.[kind];
  if (!say) throw new Error(`Không có lời nhắc ${lang}/${kind}`);
  const c = CLIENTS[client];
  if (say.length && !c) throw new Error(`Không biết client ${client}`);
  if (say.length && kind === 'install' && !/^[0-9a-f]{64}$/.test(release?.installer?.sha256 ?? '')) return null; // chưa có gói thì chưa có lời nhắc cài
  if (kind === 'source' && [release?.lab, release?.cad].some((x) => x?.public === false)) return null; // người ngoài không lấy được commit đó
  return say(release, c && clientName(client, lang), c).join('\n\n');
}

/** Đúng những dạng liên kết có trong tài liệu chính thức. Mã hóa đúng một lần. */
const LINKS = { codex: 'codex://new?prompt=', 'claude-code': 'claude://code/new?q=', 'claude-chat': 'claude://claude.ai/new?q=' };
export const openLink = (client, text) => { const base = LINKS[CLIENTS[client]?.open]; return base && text ? base + encodeURIComponent(text) : null; };

/** Câu cho lần thử mà ứng dụng tự kiểm. `t` là bản nháp ứng dụng đã tạo; không thấy nó thì trợ lý phải dừng. */
export const trialPrompt = (t) => [
  `Đây là phép thử kết nối của Hardware AI Studio, trên bản nháp riêng ${t.project} mà ứng dụng đã tạo sẵn.`,
  `1. Gọi cad_open với project "${t.project}". Nếu không tìm thấy thì dừng ngay, nói “Trợ lý đang mở kho khác” và không tạo dự án nào.`,
  `2. Chỉ trong bản nháp đó, đổi ${t.path} từ ${t.from} thành ${t.to}: cad_propose rồi cad_apply.`,
  `3. Gọi lab_export_trace với cấu hình ${t.preset} (sáng khi dưới ${t.onBelow}, tắt từ ${t.offAtOrAbove}) và dãy ${t.samples.join(', ')}. Kiểm bằng lab_verify_trace. Đưa nguyên văn text và sha256 vừa nhận cho cad_import_light_trace.`,
  `4. Gọi cad_light_frame cho mẫu 2 và mẫu 4, rồi nói một câu vì sao cùng số đọc 51 mà đèn khác nhau.`,
  'Không sửa dự án khác, không lưu mốc, không xuất hồ sơ.',
].join('\n');
