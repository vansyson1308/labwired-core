// SPDX-License-Identifier: MIT
// Hiểu một câu yêu cầu tiếng Việt bằng quy tắc, và nói rõ chỗ không hiểu.
//
// Phần này KHÔNG chọn hộ giáo viên. Nó liệt kê: lớp, môn, sách được nhắc tới;
// những thí nghiệm được yêu cầu; thiết bị bị loại; phần chưa làm được; điều kiện
// trái với quy tắc có sẵn hoặc không hiểu. interpret.js quyết định hỏi gì.
//
// Nguyên tắc: hiểu thiếu thì hỏi thừa một câu, không im lặng bỏ qua.
import { ACTUATORS, NOT_AVAILABLE, PAIRINGS, SENSORS } from './registry.js';
import { SERIES, SUBJECTS } from './curriculum.js';

// ---------------------------------------------------------------- tách từ

export const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
// "hoá" và "hóa" là một: gom dấu của cả âm tiết về cuối.
const accent = (s) => {
  const d = s.toLowerCase().normalize('NFD');
  return d.replace(/\p{M}/gu, '') + [...d.matchAll(/\p{M}/gu)].map((m) => m[0]).sort().join('');
};

const wordToken = (raw, at) => ({ raw, at, end: at + raw.length, word: fold(raw), exact: accent(raw), plain: /^[\x00-\x7f]*$/.test(raw) });

/** Từ và dấu câu. Gạch nối trong từ bị bỏ: "HC-SR04" thành "hc", "sr04". */
export function tokenize(text) {
  const out = [];
  for (const m of text.matchAll(/[\p{L}\p{M}\d]+|[.,;:!?()/\n]|[-–—]/gu)) {
    const [raw] = m;
    const at = m.index;
    if (/[\p{L}\d]/u.test(raw)) {
      const glued = /^(lớp|lop|khối|khoi|khtn|cn)(\d{1,2})$/iu.exec(raw);
      if (glued) out.push(wordToken(glued[1], at), wordToken(glued[2], at + glued[1].length));
      else out.push(wordToken(raw, at));
    } else if (/[-–—]/.test(raw)) {
      if (/\s/.test(text[at - 1] ?? ' ') || /\s/.test(text[at + 1] ?? ' ')) out.push({ punct: ',', at, end: at + 1 });
      else if (/\d/.test(text[at - 1]) && /\d/.test(text[at + 1])) out.push({ punct: '-', at, end: at + 1 });
    } else {
      out.push({ punct: raw, at, end: at + 1 });
    }
  }
  return out;
}

const PHRASES = new Map();
function phrase(text) {
  if (!PHRASES.has(text)) {
    const strict = text.startsWith('='); // chỉ nhận khi gõ đúng dấu, vì bản không dấu trùng từ khác
    PHRASES.set(text, { strict, words: tokenize(strict ? text.slice(1) : text) });
  }
  return PHRASES.get(text);
}
/** Số từ khớp với cụm tại vị trí i, 0 nếu không khớp. Gõ thiếu dấu vẫn nhận, gõ dấu khác thì không. */
function matchAt(tokens, i, text) {
  const { strict, words } = phrase(text);
  for (let k = 0; k < words.length; k++) {
    const t = tokens[i + k];
    if (!t?.word || t.word !== words[k].word) return 0;
    if (t.exact !== words[k].exact && (strict || !t.plain)) return 0;
  }
  return words.length;
}
const longest = (tokens, i, list) => list.reduce((n, text) => Math.max(n, matchAt(tokens, i, text)), 0);
const at = (tokens, i, list) => longest(tokens, i, list) > 0;

/** Phần "Mục tiêu: ..." tới hết dòng và các gạch đầu dòng theo sau. */
export function goalSpan(text) {
  const m = /m[uụ]c\s+ti[eê]u[^:\n]*:\s*([^\n]+(?:\n\s*[-•*].+)*)/iu.exec(text);
  return m && { start: m.index, end: m.index + m[0].length, body: m[1] };
}

// ------------------------------------------------------- lớp, môn, bộ sách

const SUBJECT_WORDS = { 'Công nghệ': ['công nghệ'], 'Khoa học tự nhiên': ['khoa học tự nhiên', 'khtn'], 'Tin học': ['tin học'], 'Vật lí': ['vật lí', 'vật lý'], 'Hóa học': ['hóa học'], 'Sinh học': ['sinh học'], 'Toán': ['môn toán', 'toán học'] };
// Tên tắt chỉ đáng tin khi đứng ngay trước số lớp: "Toán 8", "CN 8".
const SUBJECT_SHORT = { 'Công nghệ': ['cn'], 'Vật lí': ['lí', 'lý'], 'Hóa học': ['hóa'], 'Toán': ['toán'] };
// Chữ trùng ngẫu nhiên: "học sinh học cách", "thông tin học sinh", "ứng dụng công nghệ".
const STRAY = { 'Sinh học': { before: ['học'] }, 'Tin học': { before: ['thông'] }, 'Công nghệ': { before: ['dụng'], after: ['thông tin', 'cao', 'mới'] } };
const SERIES_WORDS = { 'Kết nối tri thức với cuộc sống': ['kết nối tri thức', 'kntt'], 'Chân trời sáng tạo': ['chân trời sáng tạo', 'ctst'], 'Cánh Diều': ['cánh diều'] };
const GRADE_ANCHORS = ['lớp', 'khối', 'khối lớp', 'sgk', 'sách giáo khoa'];
const NUMBER_WORDS = ['một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười'];
// Số đứng trước các từ này là số lượng, không phải lớp.
const UNITS = ['tiết', 'phút', 'giờ', 'buổi', 'bài', 'tuần', 'ngày', 'tháng', 'tuổi', 'học sinh', 'em', 'bạn', 'nhóm', 'máy', 'cái', 'chiếc', 'lần', 'mẫu', 'độ', 'v', 'mv', 'lux', 'cảm biến', 'đèn', 'quạt', 'mạch', 'bơm', 'câu'];
const GROUP_UNITS = ['nhóm', 'tiết', 'phút', 'máy', 'buổi'];

/** "8 bài" là số lượng, "8 bài 14" thì không. */
const isUnit = (tokens, i, units) => { const n = longest(tokens, i, units); return n > 0 && !/^\d/.test(tokens[i + n]?.word ?? ''); };

function gradeAt(tokens, i, { words = false } = {}) {
  const t = tokens[i];
  if (!t?.word) return null;
  const m = /^(\d{1,2})([a-z]\d{0,2})?$/.exec(t.word);
  if (m) return Number(m[1]);
  const n = words ? NUMBER_WORDS.findIndex((w) => matchAt(tokens, i, w)) + 1 : 0;
  return n || null;
}
const inRange = (n) => n >= 1 && n <= 12;

function readGrades(tokens, subjectMarks) {
  const grades = new Set();
  /** Đọc "8", "8, 9", "8 và 9", "6-8", "6 đến lớp 8" bắt đầu từ i. */
  const readFrom = (i, units, words) => {
    let last = gradeAt(tokens, i, { words });
    if (last === null || !inRange(last) || isUnit(tokens, i + 1, units)) return false;
    grades.add(last);
    for (let j = i + 1; ;) {
      const range = tokens[j]?.punct === '-' || at(tokens, j, ['đến', 'tới']);
      const more = range || [',', '/'].includes(tokens[j]?.punct) || at(tokens, j, ['và', 'hoặc', 'hay']);
      if (!more) return true;
      const comma = tokens[j].punct === ',';
      j += 1;
      const named = longest(tokens, j, ['lớp', 'khối']);
      j += named;
      const n = gradeAt(tokens, j);
      const next = tokens[j + 1];
      if (n === null || !inRange(n) || isUnit(tokens, j + 1, UNITS)) return true;
      // "lớp 8, 9 ..." chỉ là danh sách lớp khi sau số không phải một danh từ lạ.
      if (comma && !named && next?.word && !at(tokens, j + 1, ['và', 'hoặc', 'môn', 'sách', 'bộ'])) return true;
      if (range) for (let g = Math.min(last, n); g <= Math.max(last, n); g++) grades.add(g);
      grades.add(n);
      last = n;
      j += 1;
    }
  };
  tokens.forEach((_, i) => {
    const n = longest(tokens, i, GRADE_ANCHORS);
    if (!n) return;
    const before = tokens.slice(Math.max(0, i - 3), i);
    if (before.some((t, k) => at(before, k, ['không', 'trừ', 'ngoài']) && !before.slice(k).some((x) => x.punct))) return;
    const skip = [':', '('].includes(tokens[i + n]?.punct) ? 1 : 0;
    readFrom(i + n + skip, GROUP_UNITS, true);
  });
  for (const m of subjectMarks) if (readFrom(m.end, UNITS, false)) m.graded = true;
  return [...grades].sort((a, b) => a - b);
}

function readLabels(tokens, table) {
  const marks = [];
  for (const [label, words] of Object.entries(table)) {
    tokens.forEach((_, i) => {
      const n = longest(tokens, i, words);
      if (!n || (STRAY[label]?.before && i && at(tokens, i - 1, STRAY[label].before)) || (STRAY[label]?.after && at(tokens, i + n, STRAY[label].after))) return;
      marks.push({ label, start: i, end: i + n, graded: false });
    });
  }
  return marks;
}
const labelsOf = (marks, order) => order.filter((x) => marks.some((m) => m.label === x));

// ------------------------------------------- cảm biến, thiết bị, phần lạ

/** Mọi chỗ nhắc tới một mục trong danh mục. Cụm dài hơn thắng: "đèn sưởi" không phải "đèn". */
function readMentions(tokens) {
  const catalog = [
    ...Object.values(SENSORS).map((s) => ({ kind: 'sensor', id: s.id, words: s.match, implied: s.implied ?? [] })),
    ...Object.values(ACTUATORS).map((a) => ({ kind: 'actuator', id: a.id, words: a.match, implied: [] })),
    ...NOT_AVAILABLE.map((n) => ({ kind: 'blocked', id: n.name, words: n.match, implied: [] })),
  ];
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    if (!tokens[i].word) continue;
    // "den" không dấu trước số hoặc trước "lớp" là "đến".
    if (tokens[i].word === 'den' && tokens[i].plain && (/^\d/.test(tokens[i + 1]?.word ?? '') || at(tokens, i + 1, ['lớp', 'khối', 'bài']))) continue;
    const hits = catalog.map((c) => ({ ...c, n: longest(tokens, i, c.words), weak: longest(tokens, i, c.implied) })).filter((c) => c.n || c.weak);
    const n = Math.max(0, ...hits.map((c) => Math.max(c.n, c.weak)));
    if (!n) continue;
    for (const c of hits) if (Math.max(c.n, c.weak) === n) out.push({ kind: c.kind, id: c.id, start: i, end: i + n, weak: !c.n });
    i += n - 1;
  }
  return out;
}

// "cảm biến" + tên không có trong danh mục, ví dụ "cảm biến vân tay".
const AFTER_SENSOR = ['để', 'và', 'hoặc', 'cho', 'là', 'trong', 'của', 'này', 'đó', 'điều khiển', 'có', 'khi', 'nếu', 'thì', 'tự', 'bật', 'tắt', 'với', 'vào', 'ở', 'trên', 'được', 'đo', 'nào', 'tương tự', 'analog', 'số', 'lớp', 'môn', 'sách', 'mà', 'không', 'nhằm', 'sang', 'rồi', 'thật', 'đơn giản', 'bằng', 'nối', 'đọc', 'hoạt động', 'loại', 'giúp', 'thay', 'từ'];
function readUnknownSensors(tokens, mentions, text) {
  const out = [];
  tokens.forEach((_, i) => {
    if (!matchAt(tokens, i, 'cảm biến')) return;
    const j = i + 2;
    if (!tokens[j]?.word || at(tokens, j, AFTER_SENSOR) || mentions.some((m) => m.start <= j && m.end > i)) return;
    if (/^\d/.test(tokens[j].word)) return;
    const end = tokens[j + 1]?.word && !at(tokens, j + 1, AFTER_SENSOR) ? j + 1 : j;
    out.push({ name: `Cảm biến ${text.slice(tokens[j].at, tokens[end].end)}`, status: 'unsupported', reason: 'Không có trong danh mục của Mạch Lab.' });
  });
  return out;
}

// --------------------------------------------------------------- phủ định

const NEGATIONS = ['không', 'chẳng', '=chả', '=đừng', 'đừng dùng', '=khỏi', 'ko'];
const NOT_NEGATION = ['không khí', 'không gian', 'không chỉ', 'không những', 'không thể thiếu', 'không thiếu', 'không biết', 'không ngừng'];
// Chỉ phủ định khi đứng sát thiết bị: "bỏ đèn", "thay quạt bằng".
const DIRECT_NEGATIONS = ['bỏ', 'bỏ qua', 'trừ', 'ngoại trừ', 'thay', 'thay cho'];
const USE = ['dùng', 'sử dụng', 'cần', 'có', 'muốn', 'lấy', 'phải', 'điều khiển', 'làm', 'gồm', 'kèm', 'lắp', 'thêm', 'chọn', 'dạy', 'nối', 'nên', 'gắn'];
const ON = ['bật', 'mở', 'chạy', 'hoạt động', 'quay', 'phát sáng', 'sáng lên', 'bơm', 'tưới', 'kích hoạt'];
const OFF = ['tắt', 'ngắt', '=dừng', 'ngừng', 'đóng']; // "dung" không dấu hầu như luôn là "dùng"
const BOTH = ['bật tắt', 'tắt bật', 'đóng ngắt', 'bật và tắt', 'bật hoặc tắt', 'bật hay tắt', 'đóng mở'];
const WHEN = ['khi', 'nếu', 'lúc', 'hễ', 'mỗi khi'];
const TURN = ['mà', 'nhưng', 'chỉ', 'bằng', 'hãy', 'thay vào đó', 'cho', 'còn'];
const FILLER = ['cảm biến', 'cái', 'chiếc', 'các', 'những', 'loại', 'cả', 'cũng', 'thiết bị', 'bóng'];
const hardStop = (t) => t?.punct && !['-', '/', ':', '(', ')'].includes(t.punct) && t.punct !== ',';
const isNegation = (tokens, i) => at(tokens, i, NEGATIONS) && !at(tokens, i, NOT_NEGATION);

/** Vế chứa vị trí i, hoặc vế ngay trước nó, có nêu điều kiện hoạt động không. */
function conditional(tokens, i) {
  const stop = (k) => !tokens[k] || hardStop(tokens[k]);
  let start = i;
  for (let commas = 0; start > 0 && !stop(start - 1); start--) if (tokens[start - 1].punct === ',' && ++commas === 2) break;
  let end = i;
  while (!stop(end) && tokens[end].punct !== ',') end += 1;
  return tokens.slice(start, end).some((_, k) => at(tokens, start + k, [...WHEN, 'thì']));
}

/** Gắn cho mỗi lần nhắc: 'yes', 'no' (bị loại) hoặc 'unsure'. */
function readPolarity(tokens, mentions) {
  const startOf = new Map(mentions.filter((m) => m.kind !== 'blocked').map((m) => [m.start, m]));
  for (const m of startOf.values()) m.polarity = 'yes';
  const deny = (m, polarity) => { if (m.polarity === 'yes') m.polarity = polarity; };

  for (let i = 0; i < tokens.length; i++) {
    const direct = longest(tokens, i, ['thay vì']) || longest(tokens, i, DIRECT_NEGATIONS);
    if (!isNegation(tokens, i) && !direct) continue;
    let seen = null; // lần nhắc vừa bị loại
    let odd = 0; // số từ không rõ vai trò trước thiết bị đầu tiên
    for (let j = i + (direct || 1); j < tokens.length;) {
      if (hardStop(tokens[j])) break;
      const m = startOf.get(j);
      // "không bơm khi đất ẩm": bơm ở đây là động từ.
      if (m && j === i + 1 && !direct && at(tokens, j, ['bơm', 'tưới', 'sưởi']) && conditional(tokens, i)) break;
      if (m) {
        // "không dùng đèn, quạt" nối tiếp; "không dùng đèn, quạt chạy khi" là ý mới.
        const next = tokens[m.end];
        if (seen?.comma && (m.kind !== seen.m.kind || (next?.word && !at(tokens, m.end, ['và', 'hay', 'hoặc', ...TURN])))) break;
        deny(m, odd ? 'unsure' : 'no');
        seen = { m, comma: false };
        j = m.end;
        continue;
      }
      const filler = longest(tokens, j, FILLER);
      if (tokens[j].punct) { if (!seen && tokens[j].punct === ',') break; if (seen) seen.comma = true; j += 1; continue; }
      if (filler) { j += filler; continue; }
      if (seen) {
        if (at(tokens, j, ['và', 'hay', 'hoặc', 'lẫn'])) { j += 1; continue; }
        break; // động từ mới, "mà", "bằng": hết phạm vi phủ định
      }
      if (direct || at(tokens, j, TURN)) break;
      const verb = longest(tokens, j, [...ON, ...OFF, ...BOTH]);
      if (verb) {
        // "không bật đèn khi trời sáng" phủ định hoạt động. Không kèm điều kiện
        // nào, như "không phải bật đèn mà là...", thì chưa rõ có muốn dùng đèn.
        if (conditional(tokens, i) || odd) break;
        odd += 1;
        j += verb;
        continue;
      }
      const use = longest(tokens, j, USE);
      if (!use && !at(tokens, j, ['học sinh', 'em', 'phải', 'đến', 'tới', 'học', 'sinh'])) odd += 1;
      if (odd > 3) break;
      j += use || 1;
    }
  }
  // "quạt thì không cần", "đèn không dùng": động từ dùng rồi hết ý.
  for (const m of startOf.values()) {
    let j = m.end + (at(tokens, m.end, ['thì']) ? 1 : 0);
    if (!isNegation(tokens, j)) continue;
    j += 1;
    const use = longest(tokens, j, USE);
    if (!use) continue;
    j += use + longest(tokens, j + use, ['dùng', 'sử dụng', 'đến', 'tới', 'nữa']);
    if (!tokens[j] || tokens[j].punct || at(tokens, j, [...TURN, 'và', 'nữa'])) m.polarity = 'no';
  }
}

// ------------------------------------------------- gom thành thí nghiệm

const compatible = (sensorId, actuatorId) => PAIRINGS.some((p) => p.sensorId === sensorId && p.actuatorId === actuatorId);

/**
 * Một nhóm là một ý "đo X, điều khiển Y". Nhắc tới mục mới khi nhóm đã đủ hai vế
 * thì mở nhóm khác, nhờ vậy "đo nhiệt độ bật đèn, đo ánh sáng bật quạt" không bị
 * ghép lại thành hai cặp có sẵn.
 */
function readExperiments(mentions) {
  const groups = [];
  for (const m of mentions) {
    const key = m.kind === 'sensor' ? 'sensors' : 'actuators';
    let g = groups.at(-1);
    if (g?.[key].includes(m.id)) continue;
    if (!g || (g.sensors.length && g.actuators.length)) groups.push(g = { sensors: [], actuators: [] });
    g[key].push(m.id);
  }
  const options = [];
  const crossed = [];
  const used = new Set();
  const take = (sensorId, actuatorId) => {
    used.add(sensorId).add(actuatorId);
    if (!options.some((o) => o.sensorId === sensorId && o.actuatorId === actuatorId)) options.push({ sensorId, actuatorId });
  };
  groups.forEach((g, i) => {
    for (const a of g.actuators) {
      const own = g.sensors.find((s) => compatible(s, a));
      if (own) take(own, a);
      else if (g.sensors.length === 1 && g.actuators.length === 1) {
        crossed.push({ sensorId: g.sensors[0], actuatorId: a });
        used.add(g.sensors[0]).add(a);
      } else {
        const near = [groups[i - 1], groups[i + 1]].flatMap((x) => x?.sensors ?? []).find((s) => compatible(s, a));
        if (near) take(near, a);
      }
    }
  });
  const ids = (kind) => [...new Set(mentions.filter((m) => m.kind === kind).map((m) => m.id))];
  return {
    options,
    crossed,
    sensors: ids('sensor'),
    actuators: ids('actuator'),
    loose: { sensors: ids('sensor').filter((s) => !used.has(s)), actuators: ids('actuator').filter((a) => !used.has(a)) },
  };
}

// --------------------------------------------------------------- điều kiện

const LOW_STATES = { 'anh-sang': ['trời tối', '=khi tối', 'tối', 'thiếu sáng', 'ban đêm', 'đêm'], 'do-am-dat': ['đất khô', 'khô'], 'nhiet-do': ['trời lạnh', 'lạnh', 'trời rét'] };
const HIGH_STATES = { 'anh-sang': ['trời sáng', 'ban ngày', 'đủ sáng'], 'do-am-dat': ['đất ẩm', 'đất ướt', 'đủ ẩm', 'ướt'], 'nhiet-do': ['trời nóng', 'nóng'] };
const LOWER = ['thấp', 'yếu', 'giảm', 'dưới', 'nhỏ hơn', 'xuống', 'kém', 'ít'];
const HIGHER = ['cao', 'mạnh', 'tăng', 'trên', 'lớn hơn', 'vượt', 'quá', 'lên', 'nhiều'];

function stateAt(tokens, i, mentionAt) {
  for (const [value, table] of [[0, LOW_STATES], [1, HIGH_STATES]]) {
    for (const [sensorId, words] of Object.entries(table)) {
      // Từ một âm tiết không dấu ("toi", "kho") dễ nhầm, nên cần gõ đúng dấu.
      const n = longest(tokens, i, words.map((w) => (w.includes(' ') || w.startsWith('=') ? w : `=${w}`)));
      if (n) return { sensorId, value, n };
    }
  }
  if (at(tokens, i, ['sáng']) && i && at(tokens, i - 1, WHEN)) return { sensorId: 'anh-sang', value: 1, n: 1 };
  const m = mentionAt.get(i);
  if (m?.kind !== 'sensor') return null;
  for (let j = m.end; j < Math.min(tokens.length, m.end + 4) && !tokens[j].punct; j++) {
    const value = at(tokens, j, LOWER) ? 0 : at(tokens, j, HIGHER) ? 1 : null;
    if (value !== null) return { sensorId: m.id, value, n: j - i + 1 };
  }
  return null;
}

function readConditions(tokens, mentions, text, goal) {
  const mentionAt = new Map(mentions.map((m) => [m.start, m]));
  const devices = mentions.filter((m) => m.kind === 'actuator');
  const inGoal = (t) => Boolean(goal && t.at >= goal.start && t.at < goal.end);
  /** Thiết bị mà một động từ nói tới: ngay sau nó, nếu không thì gần nhất phía trước trong câu. */
  const deviceOf = (i, end) => {
    const after = devices.find((d) => d.start >= i && d.start <= end + 2 && !tokens.slice(end, d.start).some((t) => t.punct));
    if (after) return after.id;
    const stop = tokens.findLastIndex((t, k) => k < i && hardStop(t));
    return devices.findLast((d) => d.start < i && d.start > stop)?.id ?? null;
  };
  const rules = [];
  const unclear = [];
  let act = null;
  let state = null;
  const flush = () => {
    if (act && state) rules.push({ sensorId: state.sensorId, actuatorId: act.device, sense: act.on === state.value ? 1 : 0, text: text.slice(Math.min(act.at, state.at), Math.max(act.end, state.end)).trim() });
    if (act && state) { act = null; state = null; }
  };
  for (let i = 0; i < tokens.length;) {
    if (hardStop(tokens[i])) { act = null; state = null; i += 1; continue; }
    if (at(tokens, i, WHEN)) {
      const end = tokens.findIndex((t, k) => k > i && t.punct);
      const stop = end < 0 ? tokens.length : end;
      const known = tokens.slice(i, stop).some((_, k) => stateAt(tokens, i + k, mentionAt) || mentionAt.get(i + k)?.kind === 'sensor' || (at(tokens, i + k, [...LOWER, ...HIGHER]) && /^\d/.test(tokens[i + k + 1]?.word ?? '')));
      if (!known && !inGoal(tokens[i]) && stop > i + 1) unclear.push(text.slice(tokens[i].at, tokens[Math.min(stop, i + 8) - 1].end));
    }
    const s = stateAt(tokens, i, mentionAt);
    if (s) {
      state = { ...s, at: tokens[i].at, end: tokens[i + s.n - 1].end };
      flush();
      i += s.n;
      continue;
    }
    const both = longest(tokens, i, BOTH);
    if (both) { i += both; continue; }
    const lit = at(tokens, i, ['sáng']) && devices.some((d) => d.end === i && d.id === 'den') ? 1 : 0;
    const on = longest(tokens, i, ON) || lit;
    const off = longest(tokens, i, OFF);
    // "máy bơm" là tên thiết bị, không phải động từ.
    const naming = devices.some((d) => d.start <= i && d.end > i) && !at(tokens, i, ['tưới']);
    if ((on || off) && !naming) {
      const n = on || off;
      let start = i;
      let value = on ? 1 : 0;
      // "không bật", "không cần bật", "không nên để đèn bật".
      const from = tokens.findLastIndex((t, k) => k < i && k >= i - 4 && (t.punct || isNegation(tokens, k)));
      if (from >= 0 && !tokens[from].punct && !tokens.slice(from, i).some((_, k) => stateAt(tokens, from + k, mentionAt) || at(tokens, from + k, [...ON, ...OFF, ...TURN]))) { value = 1 - value; start = from; }
      act = { on: value, device: deviceOf(i, i + n), at: tokens[start].at, end: tokens[i + n - 1].end };
      flush();
      i += n;
      continue;
    }
    i += mentionAt.get(i) && mentionAt.get(i).kind !== 'actuator' ? Math.max(1, mentionAt.get(i).end - i) : 1;
  }
  return { rules, unclear: [...new Set(unclear)] };
}

/** "dưới 30 độ", "ngưỡng 40%": bài không dùng những mức này. */
function readLevels(tokens, text) {
  const out = [];
  tokens.forEach((t, i) => {
    const n = longest(tokens, i, ['ngưỡng', 'mốc', 'mức', 'dưới', 'trên', 'quá', 'hơn', 'vượt', 'bằng', 'xuống', 'lên']);
    if (!n || !/^\d+$/.test(tokens[i + n]?.word ?? '')) return;
    if (at(tokens, i + n + 1, ['tiết', 'phút', 'giờ', 'nhóm', 'em', 'học sinh', 'máy', 'lần'])) return;
    const unit = /^\s*(%|°\s*C?|độ(\s*C\b)?|do\b|lux|V\b|mV\b)/iu.exec(text.slice(tokens[i + n].end));
    out.push(text.slice(t.at, tokens[i + n].end + (unit?.[0].length ?? 0)));
  });
  return out;
}

// ------------------------------------------------------------------ gộp lại

export function readText(request) {
  const text = request.normalize('NFC');
  const tokens = tokenize(text);
  const goal = goalSpan(text);

  const subjects = [...readLabels(tokens, SUBJECT_WORDS)];
  const short = readLabels(tokens, SUBJECT_SHORT).filter((m) => !subjects.some((s) => s.start <= m.start && s.end > m.start));
  const grades = readGrades(tokens, [...subjects, ...short]);

  const mentions = readMentions(tokens);
  readPolarity(tokens, mentions);
  const parts = mentions.filter((m) => m.kind !== 'blocked');
  const with_ = (id, polarity) => parts.some((m) => m.id === id && m.polarity === polarity);
  const denied = new Set(parts.filter((m) => m.polarity === 'no' || (m.polarity === 'unsure' && !with_(m.id, 'yes'))).map((m) => m.id));
  // "tưới cây" chỉ ngụ ý độ ẩm đất khi câu không nêu đại lượng nào khác.
  const named = parts.some((m) => m.kind === 'sensor' && !m.weak && !denied.has(m.id));
  const wanted = parts.filter((m) => !denied.has(m.id) && !(m.weak && named));

  const blockedNames = new Set(mentions.filter((m) => m.kind === 'blocked').map((m) => m.id));
  return {
    grades,
    subjects: labelsOf([...subjects, ...short.filter((m) => m.graded)], SUBJECTS),
    series: labelsOf(readLabels(tokens, SERIES_WORDS), SERIES),
    ...readExperiments(wanted),
    excluded: [...denied].map((id) => ({ id, name: (SENSORS[id] ?? ACTUATORS[id]).name, sure: with_(id, 'no'), both: with_(id, 'no') && with_(id, 'yes') })),
    blocked: [
      ...NOT_AVAILABLE.filter((n) => blockedNames.has(n.name)).map(({ name, status, reason }) => ({ name, status, reason })),
      ...readUnknownSensors(tokens, mentions, text),
    ],
    ...readConditions(tokens, mentions, text, goal),
    levels: readLevels(tokens, text),
  };
}
