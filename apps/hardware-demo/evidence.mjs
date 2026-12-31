// SPDX-License-Identifier: MIT
// Kiểm hồ sơ ZIP cùng đúng tệp trace đã sinh ra nó, và nhớ kết quả.
//
// Ba điều khác nhau, không gộp: hình học của gói (plate-studio verify GÓI.zip), gói có đúng là
// lấy từ mẫu đó của trace không (plate-studio verify GÓI.zip TRACE.json), và cơ cấu thật, thứ
// chưa ai kiểm. Thiếu trace là "chưa đối chiếu", không phải đạt. Trace luôn là đúng từng byte
// gốc, nhận ra bằng SHA-256 mà gói ghi; tệp có mã khác thì không bao giờ được gắn vào gói.
//
// Không tin câu chữ của verifier, và không tin một mã thoát 0 đứng một mình: lần đạt nào cũng đi kèm
// một lần đối chứng, cho nó đúng tệp đó sai một byte. Nó nhận cả tệp sai thì nó không hề kiểm.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { readTarget } from '../machlab/truc/bao-cao.js';
import { zipEntry } from './path.mjs';
import { Problem } from './problem.mjs';
import { SOURCES, sourcesFault, targetOfPackage } from './sources.mjs';
import { WAY, readConclusion, wayVerdict } from './web/way.js';

export const MAX_PACKAGE = 32 * 1024 * 1024;
export const MAX_TRACE = 64 * 1024;
const MOST = 200; // số gói nhớ kết quả
const HASH = /^[0-9a-f]{64}$/;
const KINDS = { 'morph-one/package': 'digit', 'lightdock/package': 'lightdock', 'plate-studio/package': 'plate', 'cad3d-parametric/package': 'parametric', 'cad3d-parametric/motion': 'motion' };
/** Câu trả lời có cấu trúc của `plate-studio verify GÓI [TRACE] --json`. Bản cũ chưa có thì đọc mã thoát như trước. */
const ANSWER = 'cad3d.verify/v1';
const SCHEMA = 'hardware-studio.evidence';
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const bad = (say) => { throw new Problem('input', say); };

/** Nội dung manifest.json trong ZIP. Chỉ để biết gói nói gì; đúng hay sai là việc của verifier. */
export const readManifest = (zip) => readEntry(zip, 'manifest.json');
function readEntry(zip, wanted) {
  let end = -1;
  for (let at = zip.length - 22; at >= Math.max(0, zip.length - 22 - 0xffff); at -= 1) if (zip.readUInt32LE(at) === 0x06054b50) { end = at; break; }
  if (end < 0) bad('Tệp này không phải ZIP, hoặc bị cụt phần cuối.');
  try {
    let found = null;
    for (let left = zip.readUInt16LE(end + 10), at = zip.readUInt32LE(end + 16); left > 0; left -= 1) {
      if (zip.readUInt32LE(at) !== 0x02014b50) throw new Error('mục lục');
      const [method, packed, size, name, extra, note, from] = [zip.readUInt16LE(at + 10), zip.readUInt32LE(at + 20), zip.readUInt32LE(at + 24), zip.readUInt16LE(at + 28), zip.readUInt16LE(at + 30), zip.readUInt16LE(at + 32), zip.readUInt32LE(at + 42)];
      if (zip.toString('utf8', at + 46, at + 46 + name) === wanted) {
        if (found || size > 1 << 20) throw new Error('tệp lạ');
        const data = from + 30 + zip.readUInt16LE(from + 26) + zip.readUInt16LE(from + 28);
        const raw = zip.subarray(data, data + packed);
        found = JSON.parse((method === 8 ? inflateRawSync(raw, { maxOutputLength: 1 << 20 }) : raw).toString('utf8'));
      }
      at += 46 + name + extra + note;
    }
    if (found === null || typeof found !== 'object') throw new Error('không có tệp');
    return found;
  } catch { return bad(`Không đọc được ${wanted} trong ZIP. Đây không phải hồ sơ của CAD3D, hoặc tệp đã hỏng.`); }
}

/** Luật nguồn mà gói phạm, nói cho người đọc. */
const FAULT = {
  shape: 'không đúng dạng', sources_places: 'thiếu hoặc thừa chỗ so với đường mục tiêu', sources_value: 'ghi trị khác đường mục tiêu trong gói', sources_usual: 'ghi "trị thường dùng" cho một trị không phải vậy',
  sources_from: 'suy ra từ chỗ không có hoặc suy vòng tròn', sources_rule: 'nói theo luật mà không đúng luật',
};
/**
 * Nguồn của số và giả định đi cùng gói (sources.json): hsa.sources/v1 ở gói dạng thứ hai, hsa.sources/v2 ở
 * dạng thứ ba, có thêm nguồn từng chỗ của đường mục tiêu. null là gói dạng cũ, không mang theo. Sai dạng thì
 * ném lỗi: không được im lặng coi như không có số nào chưa rõ nguồn.
 */
function readSources(zip, m) {
  const schema = { 2: SOURCES.whole, 3: SOURCES.places }[m.schemaVersion];
  if (!schema) return null;
  const s = readEntry(zip, 'sources.json');
  const by = (f) => f?.source?.by;
  const all = Object.entries(s.figures ?? {});
  const wrong = (what) => bad(`sources.json trong gói ${what}, nên không biết ai cho các số.`);
  if (s.schema !== schema || s.contentHash !== m.contentHash || !Array.isArray(s.assumptions) || !s.assumptions.every((a) => typeof a?.code === 'string' && typeof a.says === 'string')) wrong('không đúng dạng hoặc thuộc nội dung khác');
  let [raw, target] = [null, null];
  try { raw = zipEntry(zip, 'target.json'); target = raw && JSON.parse(raw); if (target) readTarget(target); } catch { bad('Không đọc được target.json trong gói.'); }
  if (schema === SOURCES.places) { const fault = sourcesFault(s, target, raw && sha256(Buffer.from(raw))); if (fault) wrong(FAULT[fault]); } else if (!all.every(([, f]) => ['user', 'agent', 'unknown'].includes(by(f)))) wrong('không đúng dạng hoặc thuộc nội dung khác');
  // Tham số đếm riêng; từng chỗ của đường mục tiêu có bảng riêng, không gộp vào một con số.
  const figures = schema === SOURCES.places ? all.filter(([k]) => k !== 'target' && !k.startsWith('target.')) : all;
  const of = (who) => figures.filter(([, f]) => by(f) === who).map(([k]) => k.replace(/^parameters\./, '').slice(0, 80));
  return { figures: figures.length, user: of('user').length, agent: of('agent').length, usual: of('default').length, unknown: of('unknown').length, unknownIds: of('unknown').slice(0, 20), assumptions: [...new Set(s.assumptions.map((a) => a.says.slice(0, 300)))].slice(0, 20), target: targetOfPackage(s, target) };
}

/** Những gì gói nói về chính nó, đã lọc: trường lạ hay sai dạng thì là null. */
export function readPackage(zip) {
  const m = readManifest(zip);
  const kind = KINDS[m.format];
  if (!kind) bad('ZIP này không phải hồ sơ tấm, vỏ đèn, chữ số, mô hình tham số hay hành trình của CAD3D.');
  const r = kind === 'plate' ? m.revision : { id: m.revision, contentHash: m.contentHash };
  const text = (v, most = 120) => (typeof v === 'string' ? v.slice(0, most) : null);
  const of = m.stand?.of;
  const whole = (v) => (Number.isInteger(v) ? v : null);
  return {
    kind, name: text(m.project), revision: text(r?.id, 12), contentHash: HASH.test(r?.contentHash ?? '') ? r.contentHash : null, exportedAt: text(m.exportedAt, 40),
    stand: m.stand ? { mask: whole(m.stand.mask), before: whole(m.stand.before), turnDegrees: Number.isFinite(m.stand.turnDegrees) ? m.stand.turnDegrees : null } : null,
    ...(['parametric', 'motion'].includes(kind) && { sources: readSources(zip, m) }),
    trace: of && HASH.test(of.sha256 ?? '') ? { sha256: of.sha256, sample: whole(of.sample), digit: whole(of.digit), source: text(of.source, 40) } : null,
  };
}

/** Phần hành trình mà verifier tự tính lại từ gói. Thiếu trường nào thì là null, cả câu trả lời bị bỏ. */
function readTravel(m) {
  const { scan } = m ?? {};
  if (typeof m?.approved !== 'boolean' || !Number.isInteger(m.angles) || !Array.isArray(m.poses) || !m.poses.every(Number.isFinite)) return null;
  return { approved: m.approved, angles: m.angles, steps: m.poses, ...(m.conclusion !== undefined && { said: readConclusion(m.conclusion) }), ...(m.path !== undefined && { path: { status: m.path?.status in WAY ? m.path.status : 'INCONCLUSIVE' } }), scan: scan ? { from: scan.from, to: scan.to, coverage: scan.coverage, wholeRange: scan.wholeRange ?? null, verdict: scan.verdict, unverified: scan.unproved?.intervals ?? null, counts: scan.counts ?? null } : null };
}
/**
 * Kết luận kỹ thuật về cả hành trình của gói, theo số của chính phép quét chứ không theo chữ PASS. Kết quả cũ
 * trên đĩa không có `wholeRange` và `counts`; khi đó "continuous" của CAD3D, tức mọi cặp trên cả khoảng, là đủ.
 */
export function wayOf(r) {
  const s = r.motion?.scan;
  const { said } = r.motion ?? {};
  if (!s) return wayVerdict(null);
  const own = { clear: 'apart', contact: 'declared' };
  const c = s.counts;
  const missing = Boolean(c) && (!c.pairs || ['clear', 'contact', 'touching', 'inconclusive', 'overlap'].reduce((n, k) => n + (c[k] ?? NaN), 0) !== c.pairs);
  const way = wayVerdict({ from: s.from, to: s.to, coverage: s.coverage, wholeRange: s.wholeRange ?? s.coverage === 'continuous', verdict: own[s.verdict] ?? s.verdict, unverified: s.unverified ?? undefined, counts: c ?? {}, missing, said });
  // Bộ kiểm gói xét nhiều hơn các số ở đây, ví dụ khớp vượt giới hạn: nó không cho đạt thì không đạt.
  return way.state === 'PASS' && r.geometryVerified !== true ? { state: 'INCONCLUSIVE', why: ['bộ kiểm gói không xác nhận hình học cả hành trình'] } : way;
}
const SCANNED = { clear: 'mọi cặp tách rời', contact: 'chỉ chạm trong vùng đã khai', touching: 'có cặp chạm nhau ngoài vùng đã khai', inconclusive: 'có đoạn chưa chứng minh được', overlap: 'CÓ CẶP LẤN VÀO NHAU' };
/** Ba dòng của hồ sơ hành trình: gói có đúng với chính nó không, ai duyệt, và cả đoạn đã chứng minh tới đâu. */
function travel(r, { approved, angles, steps, scan: s, path }) {
  const way = wayOf(r);
  return [
    ['Gói', 'good', `Đúng với chính nó. Giải lại ${angles} góc và quét lại từ đầu đều ra đúng những gì gói ghi. ${steps.length ? `${steps.length} tệp STEP, mỗi tệp đúng một tư thế, ở ${steps.map((g) => `${g}°`).join(', ')}.` : 'Không có tệp STEP nào.'}`],
    ['Duyệt', approved ? 'good' : 'bad', approved ? `Ghi là mốc ${r.revision} đã được duyệt.` : 'CHẨN ĐOÁN, CHƯA ĐẠT. Nội dung này chưa được duyệt; chỉ dùng để tìm lỗi, không bàn giao.'],
    ['Cả hành trình', WAY[way.state][0], `${WAY[way.state][1]}${way.why.length ? `: ${way.why.join('; ')}` : ''}. ` + (!s ? 'Gói không có phép quét nào.' : `Quét từ ${s.from}° tới ${s.to}°: ${SCANNED[s.verdict] ?? 'kết luận lạ'}. ${s.coverage === 'continuous' ? 'Đã xét hết mọi góc ở giữa.' : `CHƯA chứng minh hết${s.unverified === null ? '' : `, còn ${s.unverified} khoảng`}.`}`)],
    ...(path ? [['Đường của đầu công tác', WAY[path.status][0], `${path.status === 'PASS' ? 'ĐẠT' : WAY[path.status][1]} so với đường mục tiêu trong gói: bộ kiểm giải lại đường từ hình và khớp rồi mới so. Chưa nói gì về bước, thời gian hay mất bước của trục.`]] : []),
  ];
}

const WHO = [['user', 'người dùng cho'], ['agent', 'chương trình tự chọn'], ['derived', 'suy từ chỗ khác'], ['default', 'trị thường dùng của CAD3D'], ['unknown', 'CHƯA RÕ NGUỒN']];
/** Một dòng cho đường mục tiêu; bảng từng đoạn ở trang mô hình. Gói cũ chỉ nói được về cả đường. */
function ofTarget(t) {
  if (t.detail !== 'places') return ['Nguồn đường mục tiêu', 'notice', `Gói dạng cũ: ${t.whole ? `chỉ có một lời cho cả đường (${WHO.find(([k]) => k === t.whole.by)[1]})` : 'không ghi nguồn của đường'}, KHÔNG có chi tiết từng đoạn. Không biết điểm, góc hay đoạn nào do ai cho.`];
  const some = WHO.filter(([k]) => t.count[k]).map(([k, say]) => `${t.count[k]} ${say}`);
  return ['Nguồn đường mục tiêu', t.unknown.length ? 'notice' : '', `${Object.values(t.count).reduce((a, b) => a + b, 0)} chỗ, đúng trị trong target.json: ${some.join(', ')}.${t.unknown.length ? ` Chưa rõ: ${t.unknown.slice(0, 12).map((p) => p.slice(7)).join(', ')}${t.unknown.length > 12 ? ', …' : ''}.` : ''} Là lời khai ghi trong gói, chưa ai xác minh danh tính.`];
}

/** Ai cho các số và điều gì được coi là đúng mà chưa ai kiểm. Tách khỏi kết luận, để không lẫn vào chữ đạt. */
function given(s) {
  if (!s) return [['Nguồn số', '', 'Gói dạng cũ, không kèm nguồn số và giả định.']];
  const some = [[s.user, 'người dùng cho'], [s.agent, 'chương trình tự chọn'], [s.usual, 'trị thường dùng của CAD3D'], [s.unknown, `CHƯA RÕ NGUỒN (${s.unknownIds.join(', ')}${s.unknown > s.unknownIds.length ? ', …' : ''})`]].filter(([n]) => n > 0).map(([n, say]) => `${n} ${say}`);
  return [
    ['Nguồn số', s.unknown ? 'notice' : '', s.figures ? `${s.figures} số: ${some.join(', ')}. Đây là lời ghi trong gói, chưa đối chiếu với vật thật.` : 'Mô hình không có tham số nào.'],
    ...(s.target ? [ofTarget(s.target)] : []),
    ...(s.assumptions.length ? [['Giả định', 'notice', s.assumptions.join(' ')]] : []),
  ];
}

/** Từng dòng của mức xác nhận, dùng chung cho trang và báo cáo. */
export function levels(r) {
  const { trace: t, motion: m } = r;
  const rows = m ? travel(r, m) : [['Hình học', r.geometryVerified ? 'good' : 'bad', r.geometryVerified ? 'Đạt. Mọi tệp trong gói cùng nói một khối danh nghĩa, khớp bảng số và manifest.' : `Không đạt: ${r.say}`]];
  if (r.sources !== undefined && r.traceStatus !== 'unchecked') rows.push(...given(r.sources));
  rows.push(['Trong kho này', r.cad === 'recorded' ? 'good' : '', {
    recorded: `Dự án ${r.project}, mốc ${r.revision}: kho ghi đúng gói này và mã nội dung trùng.`,
    'same-content': `Dự án ${r.project}, mốc ${r.revision} có cùng mã nội dung, nhưng kho không ghi lần xuất ra gói này.`,
    none: 'Không mốc nào trong kho này trùng với gói. Có thể gói thuộc kho khác.',
    unknown: 'Chưa đọc được kho lúc kiểm, nên chưa so.',
  }[r.cad]]);
  const trace = {
    match: ['good', () => `Đã đối chiếu với đúng tệp trace gốc: mẫu ${t.sample}, số ${t.digit}, mặt nạ ${r.stand.mask}.`],
    mismatch: ['bad', () => `KHÔNG KHỚP trace gốc: ${r.traceSay}`],
    missing: ['notice', () => 'Chưa đối chiếu trace. Chữ số, số mẫu và nguồn mới chỉ là lời của gói.'],
    none: ['', () => 'Tư thế do người xuất chọn theo mặt nạ, không lấy từ trace nào.'],
    unsupported: ['', () => 'Chưa hỗ trợ. Gói vỏ đèn chỉ có hình học, không ghi trace nào, nên không nói gì về đèn sáng hay tắt.'],
    plate: ['', () => 'Không áp dụng cho tấm.'],
    moving: ['', () => 'Không áp dụng. Góc trong gói là số cho trước, không lấy từ firmware hay phép đo nào.'],
    still: ['', () => 'Không áp dụng. Mô hình tham số là cụm tĩnh, gói không ghi tín hiệu hay trace nào.'],
    unchecked: ['', () => 'Chưa xét, vì hình học của gói không đạt.'],
  }[r.traceStatus];
  rows.push(['Trace', trace[0], trace[1]()]);
  if (r.firmware) rows.push(['Chạy lại firmware', r.firmware.ok ? 'good' : 'bad', r.firmware.message]);
  if (t) rows.push(['Mã trace gốc', '', t.sha256]);
  rows.push(['Cơ cấu thật', 'notice', r.kind === 'motion' ? 'Chưa kiểm: đây là chuyển động lý tưởng của khối danh nghĩa. Không có lực, độ rơ, dung sai, động cơ hay phép đo nào.' : 'Chưa kiểm: không có truyền động, lực, thời gian lật, dung sai hay bo thật.']);
  return rows;
}
/**
 * Kết luận theo đúng chữ của `cad3d.evidence-check` v1 (apps/cad3d-mcp/scenario/evidence.mjs của CAD3D),
 * để hai bên nói cùng một điều về cùng một gói. Suy ra lúc đọc, nên kết quả cũ trên đĩa vẫn dùng được.
 */
export function conclude(r) {
  const traceState = { match: 'verified', mismatch: 'refused', missing: 'missing', none: 'none-named', unsupported: 'not-supported', plate: 'not-supported', still: 'not-supported', moving: 'not-supported', unchecked: 'not-checked' }[r.traceStatus] ?? 'not-checked';
  const geometryVerified = r.geometryVerified === true;
  const traceVerified = { verified: true, refused: false }[traceState] ?? null;
  const open = !['verified', 'none-named', 'not-supported'].includes(traceState);
  // Hồ sơ hành trình nguyên vẹn mà chưa duyệt, hoặc chưa chứng minh sạch cả hành trình, thì là chưa đủ, không phải đạt.
  const way = r.motion && (r.motion.approved && geometryVerified && wayOf(r).state === 'PASS' ? 'PASS' : 'INCOMPLETE');
  return {
    verdict: way ? way : !geometryVerified || traceVerified === false ? 'FAIL' : open ? 'INCOMPLETE' : 'PASS',
    geometryVerified, traceVerified, traceState, notChecked: ['mechanism', 'observed-faces', 'author'],
  };
}
/** Một câu cho danh sách. */
export const verdict = (r) => (r.motion ? !r.motion.approved ? ['bad', 'dữ liệu chẩn đoán, CHƯA ĐẠT'] : { PASS: ['good', 'hành trình lý tưởng đạt, đã chứng minh cả đoạn'], FAIL: ['bad', 'gói đúng và đã duyệt, nhưng hành trình KHÔNG đạt'] }[wayOf(r).state] ?? ['notice', 'gói đúng, chưa chứng minh sạch cả hành trình'] : !r.geometryVerified ? ['bad', 'gói không đạt'] : {
  match: ['good', 'hình học đạt, trace khớp'], mismatch: ['bad', 'hình học đạt, trace KHÔNG khớp'], missing: ['notice', 'hình học đạt, chưa đối chiếu trace'],
  none: ['good', 'hình học đạt, không lấy từ trace'], unsupported: ['', 'hình học đạt, tín hiệu đèn chưa hỗ trợ đối chiếu'], plate: ['good', 'hình học đạt'], still: ['good', 'hình học danh nghĩa của cụm tĩnh đạt'],
}[r.traceStatus]);

/**
 * Một câu trả lời cad3d.verify/v1, hoặc null nếu không phải thế. Lệch mã thoát, lệch tệp hay thiếu
 * trường thì cũng là null: không nhặt phần nghe có vẻ đạt. `shas` là mã của gói, rồi của trace nếu có.
 */
export function readAnswer(stdout, code, [pack, trace = null]) {
  let j;
  try { j = JSON.parse(stdout); } catch { return null; }
  if (j?.schema !== ANSWER || j.exitCode !== code || typeof j.geometryVerified !== 'boolean' || j.package?.sha256 !== pack || (j.trace?.sha256 ?? null) !== trace || !Array.isArray(j.problems)) return null;
  const right = { PASS: 0, FAIL: 1, INCOMPLETE: 3 }[j.verdict] === code;
  if (!right) return null;
  // Hồ sơ hành trình: gói đúng với chính nó là một chuyện, cả hành trình có sạch hay không là chuyện khác.
  const way = j.kind === 'motion' && j.verdict !== 'FAIL' ? readTravel(j.holds?.motion) : null;
  if (j.kind === 'motion' && j.verdict !== 'FAIL' && !way) return null;
  const ok = (way !== null || j.geometryVerified) && (trace === null || j.traceVerified === true);
  const says = j.problems.map((p) => `${p.file && !p.message.startsWith(`${p.file}:`) ? `${p.file}: ` : ''}${p.message} [${p.code}]`).join('\n').slice(0, 600);
  const step = Array.isArray(j.holds?.stepReadBack) ? ` Đọc lại ${j.holds.stepReadBack.length} khối STEP.` : '';
  return { ok, ...(way && { motion: way }), say: says || `${j.verdict}: hình học ${j.geometryVerified ? 'đạt' : 'không đạt'}, trace ${j.traceState}.${step}`, answer: { verdict: j.verdict, geometryVerified: j.geometryVerified, traceVerified: j.traceVerified ?? null, traceState: j.traceState } };
}

export class Evidence {
  /**
   * @param {{place: {evidence: string, traces: string, cad: string}, verifier: string, home: string, sessions?: () => string[]}} options
   * `home` là thư mục phiên, nơi giữ tạm ZIP; `sessions` trả các kho bài mẫu cũng có thể có trace gốc.
   */
  constructor({ place, verifier, home, sessions = () => [] }) {
    Object.assign(this, { place, verifier, home, sessions });
    this.note = '';
    this.kept = [];
    if (!existsSync(place.evidence)) return;
    try {
      const read = JSON.parse(readFileSync(place.evidence, 'utf8'));
      if (read.schema !== SCHEMA || read.version !== 1 || !Array.isArray(read.packages)) throw new Error('lạ');
      this.kept = read.packages;
    } catch {
      const aside = `${place.evidence}.khong-doc-duoc-${Date.now()}`;
      try { renameSync(place.evidence, aside); this.note = `Không đọc được kết quả kiểm cũ. Tệp cũ được giữ ở ${aside}.`; } catch { this.note = 'Không đọc được kết quả kiểm cũ.'; }
    }
  }

  get list() { return this.kept; }
  get(sha) { return this.kept.find((r) => r.packageSha256 === sha) ?? null; }
  #zip(sha) { return join(this.home, 'ho-so-kiem', `${sha}.zip`); }
  /** ZIP đã đưa vào trong lần mở này, để thêm trace mà không phải chọn lại. */
  held(sha) { return HASH.test(sha ?? '') && existsSync(this.#zip(sha)); }

  /** Tệp trace gốc có đúng mã này, từ bất kỳ nơi nào đang giữ nó. Chỉ đọc; tệp sai mã thì bỏ qua. */
  trace(sha) {
    const id = `s-${sha.slice(0, 16)}.json`;
    for (const file of [join(this.place.traces, `${sha}.json`), ...[this.place.cad, ...this.sessions()].map((cad) => join(cad, 'segment-traces', id))]) {
      try { const bytes = readFileSync(file); if (sha256(bytes) === sha) return bytes; } catch { /* không có ở đây */ }
    }
    return null;
  }

  /** Giữ lại bản gốc, đúng từng byte, dưới tên là mã của nó. Không bao giờ ghi đè. */
  #keepTrace(sha, bytes) {
    const file = join(this.place.traces, `${sha}.json`);
    mkdirSync(this.place.traces, { recursive: true });
    if (existsSync(file)) {
      if (sha256(readFileSync(file)) === sha) return;
      renameSync(file, `${file}.hong-${Date.now()}`);
    }
    writeFileSync(file, bytes, { flag: 'wx' });
  }

  /** `file` đạt, và verifier từ chối chính `spoiled` khi nó sai một byte. `args` dựng lệnh từ tệp đó. */
  async #held(file, spoiled, args = (x) => [x]) {
    const wrong = `${file}.doi-chung`;
    writeFileSync(wrong, spoiled);
    const [real, control] = await Promise.all([this.#verify(...args(file)), this.#verify(...args(wrong))]).finally(() => { try { rmSync(wrong); } catch { /* nằm trong thư mục phiên, để lại cũng không hại */ } });
    if (real.ok && control.ok) throw new Problem('verifier', 'plate-studio đi kèm nhận cả tệp đã sửa một byte, tức là nó không kiểm. Gói chưa được kiểm.');
    return real;
  }

  /**
   * Hỏi verifier. Bản mới trả JSON: đi theo trường của nó, và nó phải nói về đúng tệp vừa đưa, đúng mã
   * thoát của nó. Bản cũ không biết `--json`: đọc mã thoát, vẫn có lần đối chứng ở trên.
   */
  async #verify(...files) {
    if (this.structured !== false) {
      const { code, stdout } = await new Promise((done) => {
        execFile(this.verifier, ['verify', ...files, '--json'], { timeout: 120000, windowsHide: true, encoding: 'utf8', maxBuffer: 1 << 24 }, (error, out) => done({ code: error ? error.killed ? null : error.code : 0, stdout: out }));
      });
      const said = readAnswer(stdout, code, files.map((f) => sha256(readFileSync(f))));
      if (said) { this.structured = true; return said; }
      if (this.structured) throw new Problem('verifier', 'plate-studio không trả kết quả có cấu trúc như lần trước, hoặc nói về tệp khác. Gói chưa được kiểm.');
      this.structured = false;
    }
    return this.#plain(...files);
  }

  /** @returns {Promise<{ok: boolean, say: string}>} Không chạy được verifier thì ném lỗi, không coi là gói hỏng. */
  #plain(...files) {
    return new Promise((done, failed) => {
      execFile(this.verifier, ['verify', ...files], { timeout: 120000, windowsHide: true, encoding: 'utf8' }, (error, stdout, stderr) => {
        if (!error) done({ ok: true, say: stdout.trim() });
        else if (typeof error.code === 'number' && !error.killed) done({ ok: false, say: String(stderr || stdout).split('\n\n')[0].trim().replace(/^Lỗi: /, '').slice(0, 600) });
        else failed(new Problem('verifier', `Không chạy được plate-studio verify (${error.code ?? 'quá thời gian'}). Gói chưa được kiểm.`));
      });
    });
  }

  /**
   * Kiểm một ZIP. `find` so với kho; `replay` cho firmware chạy lại theo trace.
   * @param {Buffer} zip
   * @param {{find: (said: object, sha: string) => Promise<object>, replay: (trace: object) => Promise<object|null>, given?: Buffer}} help
   */
  async check(zip, { find, replay, given }) {
    if (zip.length > MAX_PACKAGE) bad('ZIP lớn hơn 32 MB.');
    const said = readPackage(zip);
    const packageSha256 = sha256(zip);
    const want = said.trace?.sha256;
    if (given) {
      const got = sha256(given);
      if (!want) bad(said.kind === 'digit' ? 'Gói này không lấy tư thế từ trace nào, nên không gắn trace vào nó.' : 'Chỉ hồ sơ chữ số đối chiếu được với trace.');
      if (got !== want) bad(`Tệp này có mã ${got.slice(0, 16)}…, còn gói lấy từ trace ${want.slice(0, 16)}…. Không gắn trace khác vào hồ sơ cũ. Tìm đúng tệp gốc; tạo lại trace mới không thay được.`);
    }
    mkdirSync(join(this.home, 'ho-so-kiem'), { recursive: true });
    const file = this.#zip(packageSha256);
    writeFileSync(file, zip);
    const bent = Buffer.from(zip);
    bent[bent.length >> 1] ^= 1;
    const shape = await this.#held(file, bent);
    const r = { packageSha256, ...said, ...await find(said, packageSha256), geometryVerified: said.kind === 'motion' ? shape.answer?.geometryVerified === true : shape.ok, ...(shape.motion && { motion: shape.motion }), traceVerified: null, traceStatus: null, say: shape.say, traceSay: null, firmware: null, at: new Date().toISOString() };
    let told = shape.answer;
    const bytes = want ? given ?? this.trace(want) : null;
    if (!shape.ok) r.traceStatus = 'unchecked';
    else if (said.kind !== 'digit') r.traceStatus = { plate: 'plate', parametric: 'still', motion: 'moving' }[said.kind] ?? 'unsupported';
    else if (!want) r.traceStatus = 'none';
    else if (!bytes) r.traceStatus = 'missing';
    else {
      const trace = join(this.home, 'ho-so-kiem', `${want}.json`);
      writeFileSync(trace, bytes);
      const held = await this.#held(trace, Buffer.concat([bytes, Buffer.from('\n')]), (x) => [file, x]);
      told = held.answer;
      Object.assign(r, { traceVerified: held.ok, traceStatus: held.ok ? 'match' : 'mismatch', ...(held.ok ? { say: held.say } : { traceSay: held.say }) });
      r.firmware = await replay(JSON.parse(bytes.toString('utf8')));
      if (r.firmware) r.firmware = { ok: r.firmware.ok === true, status: r.firmware.status, message: String(r.firmware.message).slice(0, 300) };
    }
    // Hai bên suy kết luận riêng; khác nhau thì không bên nào được coi là đúng.
    const mine = conclude(r);
    // Một chỗ biết trước là khác: chạm ngoài vùng đã khai thì CAD3D chỉ nhắc (path_touching), ứng dụng không cho đạt.
    if (told && r.motion?.scan?.verdict === 'touching' && told.verdict === 'PASS') told = { ...told, verdict: mine.verdict };
    if (told && Object.keys(told).some((k) => told[k] !== mine[k])) throw new Problem('verifier', `CAD3D kết luận ${told.verdict}/${told.traceState}, ứng dụng suy ra ${mine.verdict}/${mine.traceState}. Gói chưa được coi là đã kiểm.`);
    this.#keep(r, r.traceStatus === 'match' ? bytes : null);
    return r;
  }

  #keep(r, trace) {
    this.kept = [r, ...this.kept.filter((x) => x.packageSha256 !== r.packageSha256)].slice(0, MOST);
    try {
      if (trace) this.#keepTrace(r.trace.sha256, trace);
      writeFileSync(`${this.place.evidence}.moi`, `${JSON.stringify({ schema: SCHEMA, version: 1, packages: this.kept }, null, 2)}\n`);
      renameSync(`${this.place.evidence}.moi`, this.place.evidence);
      this.note = '';
    } catch (error) { this.note = `Kết quả kiểm vẫn hiện ở đây nhưng chưa lưu được xuống đĩa (${error.code ?? error.message}).`; }
  }

  zipOf(sha) {
    if (!this.held(sha)) throw new Problem('gone', 'Ứng dụng không còn giữ ZIP này. Chọn lại tệp ZIP.');
    return readFileSync(this.#zip(sha));
  }
}

/** Các kho bài mẫu của những lần mở trước: người dùng có thể đã xuất hồ sơ từ đó. */
export function sampleStores(data) {
  try { return readdirSync(data).filter((n) => /^phien-\d+$/.test(n)).sort().reverse().map((n) => join(data, n, 'cad')); } catch { return []; }
}
