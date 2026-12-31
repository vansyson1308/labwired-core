// SPDX-License-Identifier: MIT
// Vẽ các khối mà kernel CAD đã dựng, bằng WebGL 2, từ lưới GLB trong bản ghi. Không có khối nào nặn tay ở đây.
// Độ sáng của phòng và quầng đèn chỉ là cách tô để dễ thấy; bật hay tắt lấy từ bản ghi, không tính ở đây.

const FACE_VS = `#version 300 es
in vec3 at; in vec3 normal; uniform mat4 view; uniform vec3 shift; out vec3 n; out vec3 w;
void main() { w = at + shift; n = normal; gl_Position = view * vec4(w, 1.0); }`;
const FACE_FS = `#version 300 es
precision highp float; in vec3 n; in vec3 w; out vec4 color;
uniform vec3 body; uniform float alpha; uniform float room; uniform float glow; uniform vec3 lamp; uniform vec3 eye; uniform float self;
void main() {
  vec3 m = normalize(n); if (dot(m, eye - w) < 0.0) m = -m;
  float key = max(dot(m, normalize(vec3(-0.35, -0.6, 0.9))), 0.0); float fill = 0.5 + 0.5 * m.z;
  vec3 c = body * (0.30 + 0.50 * key + 0.28 * fill) * mix(0.30, 1.0, room);
  vec3 to = lamp - w; float d = length(to);
  c += glow * vec3(1.0, 0.72, 0.22) * (body * 0.75 + 0.18) * (0.25 + 0.75 * max(dot(m, to / d), 0.0)) * 1.5 / (1.0 + d * d / 160.0);
  color = vec4(mix(c, vec3(1.0, 0.88, 0.55), self * glow), alpha);
}`;
const EDGE_VS = `#version 300 es
in vec3 a; in vec3 b; in vec2 side; uniform mat4 view; uniform vec3 shift; uniform vec2 px; uniform float wide;
void main() {
  vec4 p = view * vec4(a + shift, 1.0); vec4 q = view * vec4(b + shift, 1.0);
  vec2 d = (q.xy / q.w - p.xy / p.w) / px; float l = length(d); d = l > 1e-6 ? d / l : vec2(1.0, 0.0);
  vec4 o = side.x < 0.5 ? p : q; gl_Position = vec4(o.xy + vec2(-d.y, d.x) * side.y * wide * px * o.w, o.z - 0.0006 * o.w, o.w);
}`;
const EDGE_FS = `#version 300 es
precision highp float; uniform vec4 ink; out vec4 color; void main() { color = ink; }`;
const FLOOR_VS = `#version 300 es
in vec2 at; uniform mat4 view; uniform vec2 half_size; out vec2 g; void main() { g = at * (half_size + 60.0); gl_Position = view * vec4(g, -0.4, 1.0); }`;
const FLOOR_FS = `#version 300 es
precision highp float; in vec2 g; uniform vec2 half_size; uniform float room; uniform float glow; uniform vec3 lamp; out vec4 color;
void main() {
  vec2 q = abs(g - vec2(5.0, 4.0)) - half_size + 6.0; float d = length(max(q, 0.0)) - 6.0;
  float s = 0.42 * exp(-max(d, 0.0) / 9.0); float r = length(g - lamp.xy); float l = glow * 0.16 * exp(-r * r / 900.0);
  color = vec4(vec3(1.0, 0.70, 0.25) * l, s * mix(0.8, 0.55, room) * (1.0 - l) + l * 0.4);
}`;
const HALO_VS = `#version 300 es
in vec2 at; uniform mat4 view; uniform vec3 lamp; uniform vec2 px; uniform float size; out vec2 u;
void main() { u = at; vec4 c = view * vec4(lamp, 1.0); gl_Position = vec4(c.xy + at * size * px * c.w, c.z, c.w); }`;
const HALO_FS = `#version 300 es
precision highp float; in vec2 u; uniform float glow; out vec4 color;
void main() { float r = length(u); float f = pow(max(1.0 - r, 0.0), 2.6); float core = smoothstep(0.10, 0.03, r); color = vec4(vec3(1.0, 0.74, 0.28) * f * 0.85 + vec3(1.0, 0.95, 0.8) * core * 0.8, 0.0) * glow; }`;

const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const minus = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** GLB của kernel: tam giác kèm pháp tuyến, và các cạnh giữa hai mặt. */
export function readGlb(data) {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('GLB');
  const size = dv.getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(data.subarray(20, 20 + size)));
  const bin = data.slice(20 + size + 8).buffer;
  const read = (i) => {
    const a = doc.accessors[i];
    const v = doc.bufferViews[a.bufferView];
    const parts = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type];
    return new { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType](bin, (v.byteOffset ?? 0) + (a.byteOffset ?? 0), a.count * parts);
  };
  const out = { lines: [] };
  for (const p of doc.meshes.flatMap((m) => m.primitives)) {
    if ((p.mode ?? 4) === 4) Object.assign(out, { at: read(p.attributes.POSITION), normal: read(p.attributes.NORMAL), index: Uint32Array.from(read(p.indices)) });
    else if (p.mode === 1 && p.extras?.lines !== 'seams') out.lines.push({ at: read(p.attributes.POSITION), index: read(p.indices) });
  }
  return out;
}

const HOME = { yaw: -0.62, pitch: 0.92, zoom: 1 };
const calm = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Một khung nhìn. `data` là bản ghi; `show` nhận một trạng thái trong đó. `state` đổi khi WebGL mất hoặc trở lại. */
export class Khung extends EventTarget {
  constructor(host, data, { label, home = {} }) {
    super();
    Object.assign(this, { host, data, home: { ...HOME, ...home }, state: 'off', scene: null, now: { room: 1, glow: 0 } });
    this.cam = { ...this.home };
    this.canvas = Object.assign(document.createElement('canvas'), { tabIndex: 0 });
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', label);
    this.tags = Object.assign(document.createElement('div'), { className: 'tags' });
    this.tags.setAttribute('aria-hidden', 'true');
    host.append(this.canvas, this.tags);
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.turn('lost'); });
    this.canvas.addEventListener('webglcontextrestored', () => this.start());
    new ResizeObserver(() => this.draw()).observe(host);
    this.listen();
    this.start();
  }

  turn(state) { this.state = state; this.host.dataset.gl = state; this.dispatchEvent(new Event('state')); }

  start() {
    const gl = this.canvas.getContext('webgl2', { antialias: true, premultipliedAlpha: true });
    if (!gl) { this.turn('none'); return; }
    try {
      this.gl = gl;
      this.held = new Map();
      this.faces = this.program(FACE_VS, FACE_FS);
      this.edges = this.program(EDGE_VS, EDGE_FS);
      this.floor = this.program(FLOOR_VS, FLOOR_FS);
      this.halo = this.program(HALO_VS, HALO_FS);
      this.square = gl.createVertexArray();
      gl.bindVertexArray(this.square);
      this.feed(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 0, 2);
      this.turn('on');
      this.draw();
    } catch { this.turn('none'); }
  }

  program(vs, fs) {
    const { gl } = this;
    const p = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); }
    // Thứ tự khai báo quyết định chỗ của từng đầu vào.
    [...vs.matchAll(/\bin \w+ (\w+);/g)].forEach(([, name], i) => gl.bindAttribLocation(p, i, name));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('shader');
    return { p, at: (name) => gl.getUniformLocation(p, name) };
  }

  feed(data, slot, parts) {
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot, parts, gl.FLOAT, false, 0, 0);
  }

  mesh(code) {
    const { gl } = this;
    if (this.held.has(code)) return this.held.get(code);
    const m = readGlb(bytes(this.data.meshes[code]));
    const faces = gl.createVertexArray();
    gl.bindVertexArray(faces);
    this.feed(m.at, 0, 3);
    this.feed(m.normal, 1, 3);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.index, gl.STATIC_DRAW);
    const [a, b, side, quads] = [[], [], [], []];
    for (const l of m.lines) for (let i = 0; i < l.index.length; i += 2) {
      const [p, q] = [l.index[i], l.index[i + 1]].map((k) => l.at.subarray(3 * k, 3 * k + 3));
      const n = side.length / 2;
      for (const [u, v] of [[0, -1], [0, 1], [1, -1], [1, 1]]) { a.push(...p); b.push(...q); side.push(u, v); }
      quads.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
    }
    const edges = gl.createVertexArray();
    gl.bindVertexArray(edges);
    [[a, 3], [b, 3], [side, 2]].forEach(([d, k], i) => this.feed(new Float32Array(d), i, k));
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(quads), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    const kept = { faces, count: m.index.length, edges, quads: quads.length };
    this.held.set(code, kept);
    return kept;
  }

  /** `state` là một trạng thái trong bản ghi; `lamp` là 0 hoặc 1 theo khung; `room` từ 0 đến 1; `ghost` tên các khối nhìn xuyên; `marks` là chữ đặt tại một điểm. */
  show(scene) {
    this.scene = { ghost: [], hide: [], marks: [], room: 1, lamp: 0, ...scene };
    const want = { room: this.scene.room, glow: this.scene.lamp };
    cancelAnimationFrame(this.frame);
    if (calm()) { this.now = want; this.draw(); return; }
    const from = { ...this.now };
    const began = performance.now();
    const step = (t) => {
      const k = Math.min(1, Math.max(0, (t - began) / 420));
      const e = k * k * (3 - 2 * k);
      for (const f of ['room', 'glow']) this.now[f] = from[f] + (want[f] - from[f]) * e;
      this.draw();
      if (k < 1) this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  /** Mắt nhìn: phối cảnh nhẹ, quanh tâm của vật. */
  eye() {
    const { parts } = this.scene.state;
    const [min, max] = [0, 1].map((k) => [0, 1, 2].map((i) => (k ? Math.max : Math.min)(...parts.map((p) => (k ? p.max : p.min)[i]))));
    const mid = min.map((v, i) => (v + max[i]) / 2);
    const { yaw, pitch, zoom } = this.cam;
    const out = [Math.sin(yaw) * Math.sin(pitch), -Math.cos(yaw) * Math.sin(pitch), Math.cos(pitch)];
    const right = [Math.cos(yaw), Math.sin(yaw), 0];
    const up = cross(out, right);
    // Khoảng cách theo vật rộng nhất trong bản ghi, để 80 và 70 mm nhìn đúng tỷ lệ với nhau.
    const f = 1 / Math.tan(0.23);
    const aspect = this.w / this.h;
    const span = Math.max(66 / Math.min(aspect, 1.9), 40);
    const away = (span * f * 1.18) / zoom;
    const from = mid.map((v, i) => v + out[i] * away);
    const [near, far] = [away * 0.2, away * 3];
    const m = [];
    const [r, u, o] = [right, up, out];
    const k = [-dot(r, from), -dot(u, from), -dot(o, from)];
    for (let i = 0; i < 4; i += 1) {
      const [x, y, z] = i < 3 ? [r[i], u[i], o[i]] : k;
      m.push((x * f) / aspect, y * f, (z * (far + near)) / (near - far) + (i === 3 ? (2 * far * near) / (near - far) : 0), -z);
    }
    return { m: new Float32Array(m), from };
  }

  project(m, [x, y, z]) {
    const c = [0, 1, 3].map((i) => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i]);
    return [(c[0] / c[2] / 2 + 0.5) * this.w, (0.5 - c[1] / c[2] / 2) * this.h];
  }

  draw() {
    const { gl, host, canvas, scene } = this;
    if (this.state !== 'on' || !scene || !host.clientWidth) return;
    this.w = host.clientWidth;
    this.h = host.clientHeight;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const [pw, ph] = [Math.round(this.w * dpr), Math.round(this.h * dpr)];
    if (canvas.width !== pw || canvas.height !== ph) Object.assign(canvas, { width: pw, height: ph });
    const { m, from } = this.eye();
    const { room, glow } = this.now;
    const { parts, shared } = scene.state;
    const led = parts.find((p) => p.id === 'status_led');
    const lid = parts.find((p) => p.id === 'lid');
    const lamp = [(led.min[0] + led.max[0]) / 2, (led.min[1] + led.max[1]) / 2, lid.max[2] + 1.5];
    const px = [2 / this.w, 2 / this.h];
    gl.viewport(0, 0, pw, ph);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const base = parts.find((p) => p.id === 'base');
    const set = (g, all) => { gl.useProgram(g.p); gl.uniformMatrix4fv(g.at('view'), false, m); for (const [k, v] of Object.entries(all)) { const at = g.at(k); if (Array.isArray(v)) gl[`uniform${v.length}fv`](at, v); else gl.uniform1f(at, v); } };
    gl.disable(gl.DEPTH_TEST);
    set(this.floor, { half_size: [base.max[0], base.max[1]], room, glow, lamp });
    gl.bindVertexArray(this.square);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1, 1);
    const ink = room > 0.5 ? [0.10, 0.13, 0.20] : [0.52, 0.58, 0.72];
    const one = (code, colour, alpha, self = 0, line = ink) => {
      const g = this.mesh(code);
      set(this.faces, { body: colour, alpha, room, glow, lamp, eye: from, self, shift: [0, 0, 0] });
      gl.bindVertexArray(g.faces);
      if (alpha < 1) gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawElements(gl.TRIANGLES, g.count, gl.UNSIGNED_INT, 0);
      const a = alpha < 1 ? 0.45 : 0.75;
      set(this.edges, { ink: [...line.map((c) => c * a), a], px, wide: 0.6, shift: [0, 0, 0] });
      gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(g.edges);
      gl.drawElements(gl.TRIANGLES, g.quads, gl.UNSIGNED_INT, 0);
    };
    const colour = (id) => this.data.colours.parts[id].map((c) => c / 255);
    const seen = parts.filter((p) => !scene.hide.includes(p.id));
    for (const p of seen.filter((x) => !scene.ghost.includes(x.id))) one(p.mesh, colour(p.id), 1, Number(p.id === 'status_led'));
    gl.depthMask(false);
    for (const p of seen.filter((x) => scene.ghost.includes(x.id))) one(p.mesh, colour(p.id), 0.24);
    // Phần hai khối cùng chiếm nằm trong thành vỏ, nên vẽ đè lên để không bị che.
    gl.disable(gl.DEPTH_TEST);
    for (const c of shared) one(c.mesh, [0.95, 0.10, 0.08], 0.92, 0, [0.35, 0, 0]);
    if (glow > 0.01) {
      gl.blendFunc(gl.ONE, gl.ONE);
      set(this.halo, { lamp, px, size: Math.min(this.w, this.h) * 0.32, glow });
      gl.bindVertexArray(this.square);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.depthMask(true);
    gl.bindVertexArray(null);
    this.tags.replaceChildren(...scene.marks.map(({ at, text, kind = '', up = 40 }) => {
      const [x, y] = this.project(m, at);
      const tag = Object.assign(document.createElement('span'), { className: `tag ${kind}`, textContent: text });
      const half = Math.min(text.length * 4.4 + 16, this.w / 2 - 4);
      tag.style.left = `${Math.min(this.w - half, Math.max(half, x))}px`;
      tag.style.top = `${Math.max(22, y - up)}px`;
      return tag;
    }));
  }

  orbit(dx, dy) { this.cam.yaw -= dx; this.cam.pitch = Math.min(1.5, Math.max(0.05, this.cam.pitch - dy)); this.draw(); }
  zoom(by) { this.cam.zoom = Math.min(3, Math.max(0.6, this.cam.zoom * by)); this.draw(); }
  reset() { this.cam = { ...this.home }; this.draw(); }

  listen() {
    const c = this.canvas;
    let was = null;
    c.addEventListener('pointerdown', (e) => { was = [e.clientX, e.clientY]; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', (e) => { if (!was) return; this.orbit((e.clientX - was[0]) * 0.009, e.pointerType === 'touch' ? 0 : (e.clientY - was[1]) * 0.008); was = [e.clientX, e.clientY]; });
    for (const end of ['pointerup', 'pointercancel']) c.addEventListener(end, () => { was = null; });
    c.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const act = { ArrowLeft: () => this.orbit(-0.14, 0), ArrowRight: () => this.orbit(0.14, 0), ArrowUp: () => this.orbit(0, -0.12), ArrowDown: () => this.orbit(0, 0.12), '+': () => this.zoom(1.2), '=': () => this.zoom(1.2), '-': () => this.zoom(1 / 1.2), 0: () => this.reset() }[e.key];
      if (act) { e.preventDefault(); act(); }
    });
  }
}
