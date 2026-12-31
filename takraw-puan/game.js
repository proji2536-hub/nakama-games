{
const { P, ARENAS } = Sim, $ = id => document.getElementById(id);
const CAST = [
  { name: 'ช้างบึ้ม', c: '#ff7d9c' }, { name: 'ไก่โต้ง', c: '#ffb52e' },
  { name: 'เต่าต้วม', c: '#5fd08a' }, { name: 'แมวส้ม', c: '#6fb7ff' }];
// dir -, dir +, กระแทก, เร่ง
const KEYS = [
  { k: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'], t: 'ลูกศร ← → , ↑ กระแทก, ↓ เร่ง' },
  { k: ['KeyA', 'KeyD', 'KeyW', 'KeyS'], t: 'A D , W กระแทก, S เร่ง' },
  { k: ['KeyT', 'KeyG', 'KeyH', 'KeyF'], t: 'T G , H กระแทก, F เร่ง' },
  { k: ['KeyI', 'KeyK', 'KeyJ', 'KeyL'], t: 'I K , J กระแทก, L เร่ง' }];
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const cfg = { humans: [true, false, false, false], arena: 'raft', level: 'mid', score: 15 }, wins = [0, 0, 0, 0];
try { Object.assign(cfg, JSON.parse(localStorage.takraw || '{}')); if (!ARENAS[cfg.arena]) cfg.arena = 'raft'; } catch (e) {}
let g = Sim.create({ humans: [false, false, false, false], arena: cfg.arena }), mode = 'menu', count = 0, paused = false, view = 0, seat = -1, gid = 0;
const mirrorIn = [{}, {}, {}, {}], online = () => Net.role, esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

/* ---------- เสียง ---------- */
let ac, muted = false;
function tone(f, f2, len, vol, type = 'triangle') {
  if (muted || !ac || mode === 'menu') return;
  const o = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime;
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + len);
  a.gain.setValueAtTime(vol, t); a.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(a).connect(ac.destination); o.start(t); o.stop(t + len);
}
const SFX = {
  hit: e => tone(300 + e.sp * 22, 170, 0.1, 0.22), wall: () => tone(210, 130, 0.07, 0.1),
  kick: () => tone(120, 60, 0.16, 0.18, 'sine'), power: () => { tone(160, 900, 0.18, 0.22, 'square'); tone(90, 45, 0.25, 0.4, 'sine'); },
  goal: () => { tone(500, 110, 0.4, 0.25, 'sawtooth'); }, launch: () => { tone(110, 70, 0.25, 0.45, 'sine'); tone(700, 500, 0.05, 0.1); },
  out: () => [0, 130, 260].forEach((d, i) => setTimeout(() => tone(400 - i * 90, 300 - i * 90, 0.2, 0.25, 'square'), d)),
  win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, f, 0.28, 0.25), i * 130)), bump: () => tone(90, 60, 0.08, 0.2)
};

/* ---------- ฉาก ---------- */
const T = THREE, R = new T.WebGLRenderer({ canvas: $('c'), antialias: true });
R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.outputEncoding = T.sRGBEncoding; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
const S = new T.Scene(), cam = new T.PerspectiveCamera(42, 1, 0.1, 120); S.fog = new T.Fog('#c4527a', 24, 60);
const mat = (c, o) => new T.MeshStandardMaterial(Object.assign({ color: new T.Color(c).convertSRGBToLinear(), roughness: 0.75 }, o));
const glow = c => new T.MeshBasicMaterial({ color: new T.Color(c).convertSRGBToLinear() });
function mesh(geo, m, x = 0, y = 0, z = 0, parent = S) { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = !m.isMeshBasicMaterial; parent.add(o); return o; }
const sph = (r, a = 18) => new T.SphereGeometry(r, a, 14), cyl = (a, b, h, n = 20) => new T.CylinderGeometry(a, b, h, n), box = (a, b, c) => new T.BoxGeometry(a, b, c);
function tex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; }
S.background = tex(16, 512, x => { const q = x.createLinearGradient(0, 0, 0, 512); q.addColorStop(0, '#3b1850'); q.addColorStop(0.3, '#c4527a'); q.addColorStop(0.5, '#ffa35c'); q.addColorStop(1, '#5b2348'); x.fillStyle = q; x.fillRect(0, 0, 16, 512); });
S.add(new T.HemisphereLight('#ffd9b8', '#6a3a6a', 0.75));
const sun = new T.DirectionalLight('#fff0d0', 0.95); sun.position.set(-6, 13, 5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9 }); S.add(sun);
const water = mesh(new T.PlaneGeometry(140, 140), mat('#7b3563', { roughness: 0.95 }), 0, -0.95, 0); water.rotation.x = -Math.PI / 2; water.castShadow = false;

const oct = new T.Shape(), H = P.half, C = P.corner;
[[-H + C, -H], [H - C, -H], [H, -H + C], [H, H - C], [H - C, H], [-H + C, H], [-H, H - C], [-H, -H + C]].forEach((p, i) => i ? oct.lineTo(...p) : oct.moveTo(...p));
const floors = {
  raft: tex(1024, 1024, x => {
    for (let i = 0; i < 16; i++) { x.fillStyle = ['#c98d55', '#bd7f49', '#d49a61', '#c58750'][i * 7 % 4]; x.fillRect(0, i * 64, 1024, 64); x.fillStyle = '#8a5632'; x.fillRect(0, i * 64, 1024, 3); x.fillRect((i * 397) % 1000, i * 64, 4, 64); }
    lotus(x, '#f7e3bd55');
  }),
  wheel: tex(1024, 1024, x => { for (let i = 0; i < 16; i++) { x.beginPath(); x.moveTo(512, 512); x.arc(512, 512, 760, i * Math.PI / 8, (i + 1) * Math.PI / 8); x.fillStyle = i % 2 ? '#e9b76a' : '#d9785f'; x.fill(); } }),
  ice: tex(1024, 1024, x => { x.fillStyle = '#f6dfe9'; x.fillRect(0, 0, 1024, 1024); [['#ff9db5', 200, 260], ['#ffd28a', 800, 300], ['#b6e3a8', 520, 800]].forEach(([c, a, b]) => { const q = x.createRadialGradient(a, b, 20, a, b, 420); q.addColorStop(0, c); q.addColorStop(1, c + '00'); x.fillStyle = q; x.fillRect(0, 0, 1024, 1024); }); lotus(x, '#ffffff88'); })
};
function lotus(x, c) { x.strokeStyle = c; x.lineWidth = 9; for (let i = 0; i < 12; i++) { x.save(); x.translate(512, 512); x.rotate(i * Math.PI / 6); x.beginPath(); x.moveTo(0, -60); x.quadraticCurveTo(75, -150, 0, -240); x.quadraticCurveTo(-75, -150, 0, -60); x.stroke(); x.restore(); } }
const fg = new T.ShapeGeometry(oct), uv = fg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 10 + 0.5, uv.getY(i) / 10 + 0.5);
const floor = mesh(fg, new T.MeshStandardMaterial({ roughness: 0.7 })); floor.rotation.x = -Math.PI / 2; floor.castShadow = false;
const hull = mesh(new T.ExtrudeGeometry(oct, { depth: 0.55, bevelEnabled: false }), mat('#7a4630'), 0, -0.02, 0); hull.rotation.x = Math.PI / 2;

// เส้นประตู + ราวธงตอนตกรอบ
const flagCols = ['#ff5f7e', '#ffc247', '#6fb7ff', '#5fd08a', '#fff3dc'];
const sides = CAST.map((c, s) => {
  const G = new T.Group(), [x, z] = Sim.toWorld(s, 0, 0); G.position.set(x, 0, z); if (s > 1) G.rotation.y = Math.PI / 2; S.add(G);
  const line = mesh(box(2 * (H - C), 0.05, 0.16), glow(c.c), 0, 0.02, 0, G), w = new T.Group(); G.add(w);
  mesh(box(2 * (H - C), 0.3, 0.14), mat('#a8603a'), 0, 0.15, 0, w);
  mesh(box(2 * (H - C), 0.05, 0.05), mat('#fff3dc'), 0, 0.85, 0, w);
  for (let i = 0; i < 12; i++) { const f = mesh(new T.ConeGeometry(0.22, 0.42, 3), mat(flagCols[i % 5]), -3.3 + i * 0.6, 0.62, 0, w); f.rotation.x = Math.PI; f.scale.z = 0.15; }
  w.visible = false; return { line, w };
});
// มุม: กลองปล่อยลูก
const drums = [0, 1, 2, 3].map(c => {
  const sx = c & 1 ? 1 : -1, sz = c & 2 ? 1 : -1, G = new T.Group(); G.position.set(sx * 4.85, 0.42, sz * 4.85); G.rotation.y = Math.atan2(-sx, -sz); S.add(G);
  const B = new T.Group(); B.rotation.x = Math.PI / 2; G.add(B);
  mesh(cyl(0.62, 0.45, 1.1), mat('#b03a3a'), 0, 0, 0, B); mesh(cyl(0.66, 0.66, 0.12), mat('#ffc247'), 0, 0.5, 0, B); mesh(cyl(0.66, 0.6, 0.1), mat('#ffc247'), 0, -0.1, 0, B);
  const skin = mesh(cyl(0.55, 0.55, 0.05), mat('#fff0d2'), 0, 0.57, 0, B); mesh(cyl(0.2, 0.2, 0.02), mat('#4a2230'), 0, 0.61, 0, B);
  const bank = mesh(box(2.05, 0.28, 0.2), mat('#8d4a34'), sx * 4.33, 0.12, sz * 4.33); bank.rotation.y = sx * sz * Math.PI / 4;
  const pole = mesh(cyl(0.05, 0.05, 2.6, 8), mat('#6b3c2c'), sx * 5.7, 0.6, sz * 5.7), lamp = mesh(sph(0.34), glow('#ffcf6b'), sx * 5.7, 2, sz * 5.7); lamp.scale.y = 1.2; 
  const dots = [0, 1, 2].map(i => mesh(cyl(0.13, 0.13, 0.02), new T.MeshBasicMaterial({ color: '#6b3c2c' }), sx * (3.75 - i * 0.28), 0.015, sz * (3.75 - i * 0.28)));
  return { G, skin, dots, hit: 0, sx, sz, lampSet: [pole, lamp] };
});
// งานวัดริมน้ำ
const fair = new T.Group(); S.add(fair);
for (let i = 0; i < 9; i++) {
  const x = -20 + i * 5, G = new T.Group(); G.position.set(x, -0.9, -15 - (i % 3)); fair.add(G);
  mesh(box(3, 1.7, 2), mat('#8d4a5a'), 0, 0.85, 0, G); const r = mesh(new T.ConeGeometry(2.5, 1.3, 4), mat(flagCols[i % 5]), 0, 2.4, 0, G); r.rotation.y = Math.PI / 4; mesh(box(2.3, 0.7, 0.05), glow('#ffd98a'), 0, 1, 1.02, G);
}
const ferris = new T.Group(); ferris.position.set(8, 5.2, -22); fair.add(ferris); mesh(new T.TorusGeometry(4.6, 0.1, 8, 48), glow('#ffd98a'), 0, 0, 0, ferris);
for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, sp = mesh(box(0.07, 9.2, 0.07), mat('#ffe9c4'), 0, 0, 0, ferris); sp.rotation.z = a; mesh(sph(0.5), glow(flagCols[i % 5]), Math.cos(a) * 4.6, Math.sin(a) * 4.6, 0, ferris); }
const lilies = []; for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 8.6 + (i * 1.7) % 7, o = mesh(cyl(0.55, 0.55, 0.05, 16), mat('#4f9a62'), Math.cos(a) * r, -0.88, Math.sin(a) * r); if (i % 3 === 0) { const f = mesh(new T.ConeGeometry(0.28, 0.4, 7), mat('#ffa3c0'), 0, 0.25, 0, o); f.rotation.x = Math.PI; } lilies.push(o); }
const bumper = new T.Group(); S.add(bumper); mesh(cyl(0.85, 0.85, 0.4, 28), mat('#8d3a5a'), 0, 0.2, 0, bumper); mesh(cyl(0.12, 0.12, 1.1), mat('#ffc247'), 0, 0.6, 0, bumper);
for (let i = 0; i < 6; i++) { const h = new T.Group(); h.rotation.y = i * Math.PI / 3; bumper.add(h); const b = mesh(new T.ConeGeometry(0.26, 0.75, 3), mat(flagCols[i % 5]), 0.42, 0.95, 0, h); b.rotation.z = -Math.PI / 2; b.scale.z = 0.3; }

/* ---------- กระทงกับตัวละคร ---------- */
function eye(p, x, y, z) { mesh(sph(0.075), mat('#ffffff'), x, y, z, p); mesh(sph(0.042), mat('#2a1430'), x, y, z + 0.05, p); }
const HEAD = [
  G => { // ช้าง
    const m = mat('#b9a7d6'), n = mat('#ff9db5'); mesh(sph(0.36), m, 0, 0.85, 0, G);
    for (const k of [-1, 1]) { const e = mesh(sph(0.27), m, k * 0.42, 0.9, -0.05, G); e.scale.set(1, 1.1, 0.3); const i = mesh(sph(0.18), n, k * 0.42, 0.9, 0.02, G); i.scale.set(1, 1.1, 0.25); eye(G, k * 0.14, 0.93, 0.31); }
    for (let i = 0; i < 5; i++) mesh(sph(0.12 - i * 0.012), m, 0, 0.78 - i * 0.07, 0.36 + i * 0.07, G);
  }, G => { // ไก่
    const m = mat('#fff3dc'), r = mat('#e8384f'); mesh(sph(0.32), m, 0, 0.88, 0, G); [-0.1, 0.05, 0.2].forEach((z, i) => mesh(sph(0.1 + (i === 1 ? 0.03 : 0)), r, 0, 1.23, z - 0.05, G));
    const b = mesh(new T.ConeGeometry(0.1, 0.28, 8), mat('#ffb52e'), 0, 0.84, 0.42, G); b.rotation.x = Math.PI / 2; mesh(sph(0.08), r, 0, 0.68, 0.32, G); for (const k of [-1, 1]) eye(G, k * 0.14, 0.95, 0.27);
  }, G => { // เต่า
    const m = mat('#8fd48f'), sh = mesh(sph(0.46), mat('#8a6a34'), 0, 0.6, -0.2, G); sh.scale.set(1, 0.95, 0.8); mesh(sph(0.29), m, 0, 0.95, 0.12, G); for (const k of [-1, 1]) { eye(G, k * 0.13, 1.03, 0.36); mesh(sph(0.12), m, k * 0.42, 0.55, 0.1, G); }
  }, G => { // แมว
    const m = mat('#f08a35'); mesh(sph(0.35), m, 0, 0.87, 0, G); const u = mesh(sph(0.15), mat('#fff3dc'), 0, 0.78, 0.26, G); u.scale.x = 1.3; mesh(sph(0.045), mat('#ff5f7e'), 0, 0.84, 0.41, G);
    for (const k of [-1, 1]) { mesh(new T.ConeGeometry(0.14, 0.28, 4), m, k * 0.2, 1.22, 0, G); eye(G, k * 0.15, 0.95, 0.29); }
  }];
const ringGeo = new T.RingGeometry(0.9, 1, 48);
const ships = CAST.map((c, s) => {
  const G = new T.Group(), I = new T.Group(); S.add(G); G.add(I); G.rotation.y = [Math.PI, 0, Math.PI / 2, -Math.PI / 2][s];
  const leaf = mat('#3f9b57'), tip = mat(c.c), base = mesh(cyl(0.9, 0.7, 0.3, 28), leaf, 0, 0.2, 0, I); base.scale.z = 0.62;
  for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, p = mesh(new T.ConeGeometry(0.17, 0.5, 4), i % 2 ? leaf : tip, Math.sin(a) * 0.86, 0.36, Math.cos(a) * 0.54, I); p.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5); }
  const who = new T.Group(); who.scale.setScalar(1.12); who.position.y = 0.02; I.add(who); mesh(sph(0.34), mat(c.c), 0, 0.42, -0.05, who); HEAD[s](who);
  const candle = mesh(cyl(0.035, 0.035, 0.35, 8), mat('#fff3dc'), 0.62, 0.55, -0.1, I), fl = mesh(sph(0.07), glow('#ffd14a'), 0.62, 0.78, -0.1, I); fl.scale.y = 1.6;
  const ring = new T.Mesh(ringGeo, new T.MeshBasicMaterial({ color: '#fff3dc', transparent: true, side: T.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.07; ring.visible = false; G.add(ring);
  const back = mesh(box(1.5, 0.05, 0.17), glow('#3a1740'), 0, 0.12, -0.85, G), bar = mesh(box(1.42, 0.06, 0.11), glow('#fff3dc'), 0, 0.14, -0.85, G);
  return { G, I, who, ring, back, bar, fl, rt: 9, sink: 0, bob: 0 };
});
const rattan = tex(256, 128, x => { x.fillStyle = '#f4b942'; x.fillRect(0, 0, 256, 128); x.lineWidth = 9; for (let i = -4; i < 12; i++) { x.strokeStyle = i % 2 ? '#a85a1c' : '#fff0c0'; x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32 + 128, 128); x.moveTo(i * 32 + 128, 0); x.lineTo(i * 32, 128); x.stroke(); } });
const ballMat = new T.MeshStandardMaterial({ map: rattan, roughness: 0.6, emissive: '#5a3200' }), balls = new Map();
const trailMat = [0, 1, 2].map(i => [new T.MeshBasicMaterial({ color: ['#fff3dc', '#ffc247', '#ff4a5e'][i], transparent: true, opacity: 0.45, depthWrite: false })][0]), trailGeo = sph(0.13, 8);
const bits = []; const bitGeo = box(0.12, 0.12, 0.04), bitMats = flagCols.map(c => glow(c));
function burst(x, y, z, n, pow = 4) { if (calm) n = Math.ceil(n / 4); for (let i = 0; i < n && bits.length < 160; i++) { const m = new T.Mesh(bitGeo, bitMats[i % 5]); m.position.set(x, y, z); S.add(m); const a = Math.random() * 6.3; bits.push({ m, v: [Math.cos(a) * pow * Math.random(), 2 + Math.random() * pow, Math.sin(a) * pow * Math.random()], t: 0.9 }); } }
let shake = 0;

const ANG = [0, Math.PI, -Math.PI / 2, Math.PI / 2];
function setView(v) { view = v; const a = ANG[v]; fair.rotation.y = a; drums.forEach(d => { const far = d.sx * Math.sin(a) + d.sz * Math.cos(a) < 0; d.lampSet.forEach(o => o.visible = far); }); }
function setArena(k) { floor.material.map = floors[k]; floor.material.needsUpdate = true; bumper.visible = !!ARENAS[k].bumper; }
function size() {
  const w = innerWidth, h = innerHeight; R.setSize(w, h, false); cam.aspect = w / h;
  const touch = !$('touch').hidden, narrow = w / h < 1.25;
  // ขยับกล้องถอยจนสนามพอดีจอ
  const el = narrow ? 1.02 : 0.88, need = narrow ? 13.4 / (2 * Math.tan(cam.fov * Math.PI / 360) * cam.aspect) + 2.2 : 15.6;
  cam.userData = { y: Math.sin(el) * need, z: Math.cos(el) * need + 0.6, look: narrow ? (touch ? 1.6 : 0.4) : 0.35 };
  cam.updateProjectionMatrix();
}

/* ---------- ปุ่มควบคุม ---------- */
const down = new Set(), tap = new Set(), tk = {};
const typing = e => e.target.closest && e.target.closest('button') && mode !== 'play';
addEventListener('keydown', e => {
  if (typing(e)) return; if (mode === 'play') { if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) pause(); return; } if (e.code === 'KeyM') { if (!e.repeat) exit(); return; } }
  if (!e.repeat) { tap.add(e.code); down.add(e.code); }
});
addEventListener('keyup', e => down.delete(e.code)); addEventListener('blur', () => { down.clear(); for (const k in tk) tk[k] = 0; });
document.querySelectorAll('#touch button').forEach(b => {
  const k = b.dataset.k, on = v => e => { e.preventDefault(); tk[k] = v; if (v) { tk[k + 't'] = 1; try { b.setPointerCapture(e.pointerId); } catch (x) {} } b.classList.toggle('on', !!v); };
  b.addEventListener('pointerdown', on(1)); ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => b.addEventListener(n, on(0))); b.addEventListener('contextmenu', e => e.preventDefault());
});
addEventListener('touchstart', () => { if ($('touch').dataset.on) return; $('touch').dataset.on = 1; if (mode === 'play') { $('touch').hidden = !canTouch(); size(); } }, { passive: true });
// จอย: ตัวที่ 1 คุมคนแรก ตัวที่ 2 คุมคนถัดไป
const padWas = [], padKick = []; let pads = [], padCount = 0;
const held = (p, ...i) => i.some(k => p.buttons[k] && p.buttons[k].pressed);
function rumble(s, ms, v) { const p = pads[locals().indexOf(s)], m = p && p.vibrationActuator; if (m && m.playEffect && !calm) try { const r = m.playEffect('dual-rumble', { duration: ms, strongMagnitude: v, weakMagnitude: v }); if (r && r.catch) r.catch(() => {}); } catch (e) {} }
function pollPads() {
  try { pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(p => p && p.connected !== false) : []; } catch (e) { pads = []; }
  if (pads.length !== padCount) { padCount = pads.length; padWas.length = 0; if (mode === 'menu') drawMenu(); }
  pads.forEach((p, n) => {
    const w = padWas[n], x = p.axes[0] || 0, y = p.axes[1] || 0;
    const q = { hit: held(p, 0, 2), start: held(p, 9), sel: held(p, 8), prev: held(p, 12, 14) || x < -0.6 || y < -0.6, next: held(p, 13, 15) || x > 0.6 || y > 0.6 };
    padWas[n] = q; if (!w) return;
    const on = k => q[k] && !w[k], panel = [$('menu'), $('end')].find(e => !e.hidden);
    if (mode === 'play') { if (on('hit')) padKick[n] = true; if (on('sel')) { exit(); return; } if (on('start') && online() !== 'guest') { wake(); pause(); } return; }
    if (!panel) return;
    const list = [...panel.querySelectorAll('button')].filter(b => !b.disabled && b.offsetParent), i = list.indexOf(document.activeElement), main = list.find(b => b.classList.contains('go'));
    if (on('next') || on('prev')) { const t = i < 0 ? main || list[0] : list[(i + (on('next') ? 1 : -1) + list.length) % list.length]; if (t) { t.focus({ focusVisible: true }); t.scrollIntoView({ block: 'nearest' }); } }
    else if (on('start') && main) main.click(); else if (on('hit')) { const t = i < 0 ? main : list[i]; if (t) t.click(); }
  });
}
const SIGN = [1, -1, 1, -1], locals = () => online() === 'guest' ? (seat >= 0 ? [seat] : []) : g.ships.filter(s => s.human && !s.remote).map(s => s.s);
function readInputs() {
  const hs = locals(), out = [{}, {}, {}, {}], solo = hs.length === 1, any = (set, ...k) => k.some(c => set.has(c));
  hs.forEach((s, n) => {
    const K = KEYS[s].k; let d = 0, k, b;
    if (solo) { d = any(down, 'ArrowRight', 'KeyD') - any(down, 'ArrowLeft', 'KeyA'); k = any(tap, 'Space', 'ArrowUp', 'KeyW'); b = any(down, 'ShiftLeft', 'ShiftRight', 'ArrowDown', 'KeyS'); }
    else { d = down.has(K[1]) - down.has(K[0]); k = tap.has(K[2]); b = down.has(K[3]); }
    if (solo || s === 0) { d += (tk.r || 0) - (tk.l || 0); k = k || !!tk.kt; b = b || !!tk.b; }
    const p = pads[n], up = !solo && s > 1; if (p) {
      const ax = p.axes[up ? 1 : 0] || 0; if (Math.abs(ax) > 0.35) d += Math.sign(ax);
      d += held(p, up ? 13 : 15) - held(p, up ? 12 : 14); k = k || !!padKick[n]; b = b || held(p, 4, 5, 6, 7);
    }
    out[s] = { dir: Math.max(-1, Math.min(1, d)) * (solo ? SIGN[s] : 1), kick: k, boost: b };
  });
  return out;
}

/* ---------- เมนู ---------- */
const canTouch = () => { const l = locals(); return l.length === 1 || l.includes(0); };
const locals0 = () => online() === 'guest' ? [Net.seats.indexOf(Net.me())].filter(s => s >= 0) : [0, 1, 2, 3].filter(s => cfg.humans[s]);
const SOLO_T = 'ลูกศร ← → , Space กระแทก, Shift เร่ง';
function drawMenu() {
  const guest = online() === 'guest', host = online() === 'host', loc = guest ? (Net.snap && Net.snap.loc) || [] : cfg.humans, mine = guest ? Net.seats.indexOf(Net.me()) : -1, one = cfg.humans.filter(Boolean).length === 1;
  $('seats').innerHTML = CAST.map((c, s) => { const who = Net.role && Net.label(s), me = guest ? s === mine : cfg.humans[s];
    const t = guest ? (me ? 'คุณ' : who || (loc[s] ? 'หัวห้อง' : 'บอท')) : me ? (host ? 'เครื่องนี้' : 'คนเล่น') : who || 'บอท';
    const k = guest ? (me ? SOLO_T : who || loc[s] ? '' : 'กดเพื่อย้ายมาตัวนี้') : me ? (one ? SOLO_T : KEYS[s].t) : who ? 'เล่นออนไลน์' : host ? 'ว่างให้เพื่อน' : 'กดเพื่อให้คนเล่น';
    return `<button class="seat" id="s${s}" style="--c:${c.c}" aria-pressed="${!!me}"><b>${c.name}</b><em>${esc(t)}</em><small>${k}</small></button>`; }).join('');
  CAST.forEach((_, s) => $('s' + s).onclick = () => { if (guest) { Net.setWant(s); return; } if (host && Net.seats[s]) return; cfg.humans[s] = !cfg.humans[s]; drawMenu(); $('s' + s).focus(); });
  const opts = (id, list, key) => { const el = $(id); el.querySelectorAll('button').forEach(b => b.remove()); list.forEach(([v, t]) => { const b = document.createElement('button'); b.textContent = t; b.setAttribute('aria-pressed', cfg[key] === v); b.disabled = guest; b.onclick = () => { cfg[key] = v; if (key === 'arena') { demo(); } drawMenu(); }; el.append(b); }); };
  opts('arena', Object.entries(ARENAS).map(([k, a]) => [k, a.name]), 'arena'); opts('level', [['easy', 'ใจดี'], ['mid', 'กลาง'], ['hard', 'โหด']], 'level'); opts('score', [[5, '5'], [10, '10'], [15, '15']], 'score');
  if (!guest) try { localStorage.takraw = JSON.stringify(cfg); } catch (e) {}
  const L = locals0(); $('pads').textContent = pads.length ? `ต่อจอยแล้ว ${pads.length} ตัว: ` + (pads.length > L.length && !guest ? `${L.map(s => CAST[s].name).join(', ')} ใช้จอยได้ กดตัวละครเพิ่มเพื่อใช้จอยที่เหลือ` : L.slice(0, pads.length).map((s, i) => `จอย ${i + 1} คุม${CAST[s].name}`).join(', ')) : 'ใช้จอยได้: เสียบหรือต่อบลูทูธ แล้วกดปุ่มบนจอยหนึ่งครั้ง';
  // ส่วนออนไลน์
  const st = guest && Net.snap ? Net.snap.st : ''; $('go').hidden = guest; $('nlobby').hidden = !!Net.role; $('nroom').hidden = !Net.role;
  $('ncode').textContent = Net.role ? 'ห้อง ' + Net.code : '';
  $('web').hidden = $('ninv').hidden = !Net.web; $('inv').disabled = !Net.up;
  $('nstat').textContent = host && Net.web ? (Net.up ? 'ส่งลิงก์ชวนให้เพื่อน เปิดแล้วเข้าห้องได้เลย ไม่ต้องสมัครอะไร ใครไม่มาบอทเล่นแทน' : 'กำลังเปิดห้อง...') : host ? 'ให้เพื่อนเปิดลิงก์เกมนี้แล้วกดเข้าห้อง ใครไม่มาบอทเล่นแทน' : guest ? (!Net.snap ? 'กำลังเข้าห้อง...' : st === 'play' || st === 'pause' ? 'กำลังแข่งอยู่ ตาหน้าได้เล่น' : mine < 0 ? 'ห้องเต็ม ดูเพื่อนเล่นไปก่อน' : 'รอหัวห้องกดเริ่ม') : '';
  $('nmsg').textContent = netMsg || (Net.state === 'wait' ? 'กำลังเชื่อมต่อ...' : Net.state === 'none' ? 'ออนไลน์ยังใช้ไม่ได้ในหน้านี้ ต้องล็อกอิน Claude และได้รับเชิญเข้าเกมนี้ก่อน' : '');
  $('mk').disabled = Net.state !== 'ready'; const rl = $('rooms'); rl.textContent = '';
  if (Net.state === 'ready' && !Net.role) Net.rooms().slice(0, 8).forEach(r => { const b = document.createElement('button'); b.textContent = `เข้าห้อง ${r.code} ของ ${r.nick}`; b.onclick = () => { netMsg = ''; Net.join(r.code, nick()); }; rl.append(b); });
}
let netMsg = '';
const nick = () => { const v = $('nick').value.trim().slice(0, 12); try { localStorage.takrawNick = v; } catch (e) {} return v || 'เพื่อน'; };
const hudName = s => (Net.role && ((g.ships[s].remote || online() === 'guest') && Net.label(s))) || CAST[s].name;
function hud() { $('hud').innerHTML = CAST.map((c, s) => `<div class="p" id="p${s}" style="--c:${c.c}"><i></i><span>${esc(hudName(s))}</span><b></b></div>`).join(''); score(); }
function score() { g.ships.forEach(s => { const e = $('p' + s.s); e.querySelector('b').textContent = Math.max(0, s.score); e.classList.toggle('dead', !s.alive); }); }
function fresh() { balls.forEach(b => { S.remove(b.m); b.tr.forEach(t => S.remove(t)); }); balls.clear(); ships.forEach(s => { s.sink = 0; s.rt = 9; }); setArena(g.o.arena); hud(); }
function demo() { mode = 'menu'; seat = -1; g = Sim.create({ humans: [false, false, false, false], arena: cfg.arena }); fresh(); setView(0); $('menu').hidden = false; $('end').hidden = true; $('hud').hidden = true; $('pause').hidden = true; $('exit').hidden = true; paused = false; msgT = 0; $('touch').hidden = true; $('msg').textContent = ''; size(); drawMenu(); }
function begin(o) {
  if (document.activeElement) document.activeElement.blur();
  mode = 'play'; paused = false; count = 3; g = Sim.create(o); g.gid = gid;
  if (online() === 'host') g.ships.forEach(s => { if (!s.human && Net.seats[s.s]) { s.remote = Net.seats[s.s]; s.human = true; } });
  if (online() === 'guest') g.mirror = true;
  const l = locals(); setView(l.length === 1 ? l[0] : 0); fresh(); tap.clear(); padKick.length = 0; $('pause').textContent = 'พัก'; exitLabel(false); $('exit').hidden = false; $('msg').textContent = '';
  $('menu').hidden = $('end').hidden = true; $('hud').hidden = false; $('pause').hidden = online() === 'guest'; $('touch').hidden = !($('touch').dataset.on && canTouch()); size();
}
function wake() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) {} }
addEventListener('pointerdown', wake); addEventListener('keydown', wake);
function start() { wake(); gid = Math.floor(Math.random() * 1e9) + 1; Net.newGame(); begin({ humans: cfg.humans, arena: cfg.arena, level: cfg.level, score: cfg.score }); }
// ออกกลางเกม: กดครั้งแรกถามย้ำ กดซ้ำภายใน 3 วินาทีคือออก (หัวห้องพาทุกคนกลับหน้าห้อง เพื่อนออกจากห้อง)
let sureT = 0;
function exitLabel(sure) { clearTimeout(sureT); sureT = 0; $('exit').classList.toggle('sure', sure); $('exit').textContent = sure ? 'กดอีกครั้งเพื่อออก' : online() === 'guest' ? 'ออกจากห้อง' : 'เมนูหลัก'; }
function exit() {
  if (mode !== 'play') return;
  if (!sureT) { exitLabel(true); sureT = setTimeout(() => exitLabel(false), 3000); return; }
  exitLabel(false); if (online() === 'guest') Net.leave(); else demo();
}
$('exit').onclick = () => { exit(); $('exit').blur(); };
function pause() { if (mode !== 'play') return; if (online() === 'guest') { exit(); return; } paused = !paused; showPause(); }
function showPause() { if (online() !== 'guest') $('pause').textContent = paused ? 'เล่นต่อ' : 'พัก'; $('msg').textContent = paused ? 'พักก่อน' : ''; }
const stage = () => mode === 'play' ? (paused ? 'pause' : 'play') : mode === 'end' ? 'end' : 'lobby';
// ภาพไม่กระตุกตอนรับสถานะใหม่: จำส่วนต่างไว้แล้วค่อย ๆ คืน
const slip = new Map();
function note(fn) {
  const was = new Map(); g.balls.forEach(b => was.set('b' + b.id, [b.x, b.z])); g.ships.forEach(s => was.set('s' + s.s, [s.pos, 0])); fn();
  const mark = (k, x, z) => { const w = was.get(k); if (!w) return; const o = slip.get(k) || [0, 0], a = w[0] - x + o[0], b = w[1] - z + o[1]; slip.set(k, Math.hypot(a, b) > 2.5 ? [0, 0] : [a, b]); };
  g.balls.forEach(b => mark('b' + b.id, b.x, b.z)); g.ships.forEach(s => mark('s' + s.s, s.pos, 0));
}
const off = k => slip.get(k) || [0, 0];
const netApi = {
  left(why) { netMsg = why; Net.snap = null; demo(); },
  lobby(s) { cfg.arena = s.cfg[0]; if (['easy', 'mid', 'hard'].includes(s.cfg[1])) cfg.level = s.cfg[1]; if ([5, 10, 15].includes(s.cfg[2])) cfg.score = s.cfg[2]; if (mode === 'menu') { if (g.o.arena !== cfg.arena) demo(); else drawMenu(); } },
  snap(s) {
    if (Array.isArray(s.wins)) s.wins.slice(0, 4).forEach((w, i) => wins[i] = +w || 0);
    if (s.st === 'lobby') { if (mode !== 'menu') demo(); return; }
    if (s.gid !== gid || mode === 'menu') { if (s.st === 'end') return; gid = s.gid; seat = s.p.findIndex(q => q[8] === Net.me()); Net.guestGame(); begin({ humans: [false, false, false, false], arena: cfg.arena, level: cfg.level, score: cfg.score }); Net.freshEvents(s); }
    if (mode !== 'play') return;
    const p = s.st === 'pause'; if (p !== paused) { paused = p; showPause(); } if (Math.abs(count - s.c) > 0.3 || s.c <= 0) { if (count > 0 && s.c <= 0) say('ลุย!', 0.6); count = s.c; }
    note(() => Net.apply(g, s, seat, mirrorIn, DT)); score();
    for (const e of Net.freshEvents(s)) if (e.type === 'power' && e.side === seat) g.ships[seat].cool = Math.min(g.ships[seat].cool, P.kickHit); else if (['goal', 'launch', 'out', 'win'].includes(e.type) || (e.type === 'kick' && e.side !== seat)) handle(e);
  }
};
$('go').onclick = $('again').onclick = start; $('back').onclick = () => online() === 'guest' ? Net.leave() : demo();
const inviteUrl = () => location.origin + location.pathname + '?room=' + Net.code;
$('inv').onclick = async () => {
  const url = inviteUrl(), done = t => { $('inv').textContent = t; setTimeout(() => $('inv').textContent = 'ส่งลิงก์ชวน', 1800); };
  if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ title: 'ตะกร้อป่วน', text: 'มาเล่นตะกร้อป่วนกัน ห้อง ' + Net.code, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); done('คัดลอกลิงก์แล้ว'); } catch (e) { $('ilink').hidden = false; $('ilink').value = url; $('ilink').select(); }
};
const enter = () => { const c = $('code').value.toUpperCase().replace(/[^A-Z]/g, ''); if (c.length < 5) { netMsg = 'รหัสห้องมี 5 ตัวอักษร'; drawMenu(); $('code').focus(); return; } netMsg = ''; Net.join(c, nick()); };
$('jn').onclick = enter; $('code').onkeydown = e => { if (e.key === 'Enter') enter(); };
{ const q = (new URLSearchParams(location.search).get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5); if (q) { $('code').value = q; netMsg = 'เพื่อนชวนเข้าห้อง ' + q + ' ใส่ชื่อเล่นแล้วกดเข้าห้องได้เลย'; $('nlobby').classList.add('call'); $('seats').before($('nlobby')); } }
$('mk').onclick = () => { netMsg = ''; Net.host(nick()); }; $('lv').onclick = () => Net.leave(); try { $('nick').value = localStorage.takrawNick || ''; } catch (e) {} $('pause').onclick = () => { pause(); $('pause').blur(); };
$('mute').onclick = () => { muted = !muted; $('mute').textContent = muted ? 'เปิดเสียง' : 'ปิดเสียง'; $('mute').blur(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play' && !paused && online() !== 'guest') { pause(); if (online()) Net.hostSend(1, g, stage(), count, cfg, wins, true); } });

/* ---------- เหตุการณ์จากฟิสิกส์ ---------- */
let msgT = 0; function say(t, d = 1.1) { if (mode === 'menu') return; $('msg').textContent = t; msgT = d; }
function handle(e) {
  if (online() === 'host' && mode === 'play') Net.event(e);
  if (SFX[e.type]) SFX[e.type](e);
  if (e.type === 'hit') { ships[e.side].bob = 1; burst(e.x, 0.3, e.z, 3, 2); }
  if (e.type === 'kick') ships[e.side].rt = 0;
  if (e.type === 'power') { rumble(e.side, 90, 0.6); burst(e.x, 0.3, e.z, 12, 5); shake = Math.max(shake, 0.16); }
  if (e.type === 'launch') drums[e.corner].hit = 1;
  if (e.type === 'goal') { rumble(e.side, 260, 1); burst(e.x, 0.2, e.z, 22, 5); shake = 0.3; score(); const p = $('p' + e.side); p.classList.remove('hurt'); void p.offsetWidth; p.classList.add('hurt'); }
  if (e.type === 'out') { say(hudName(e.side) + ' ตกรอบ!'); score(); }
  if (e.type === 'win') { mode === 'play' ? finish(e.side) : mode === 'menu' && demo(); }
}
function finish(s) {
  mode = 'end'; g.winner = s; if (online() !== 'guest') wins[s]++; for (let i = 0; i < 5; i++) burst((i - 2) * 1.8, 1, 0, 26, 7);
  setTimeout(() => { if (mode !== 'end') return; $('who').textContent = hudName(s) + ' ชนะ!'; $('again').hidden = online() === 'guest'; $('back').textContent = online() === 'guest' ? 'ออกจากห้อง' : 'กลับเมนู'; $('tally').textContent = 'ชนะสะสม  ' + CAST.map((c, i) => c.name + ' ' + wins[i]).join('  ·  ') + (online() === 'guest' ? '  รอหัวห้องเริ่มตาใหม่' : ''); $('msg').textContent = ''; $('end').hidden = false; $('pause').hidden = $('exit').hidden = $('touch').hidden = true; $('again').focus(); }, 1300);
}

/* ---------- ลูปหลัก ---------- */
const DT = 1 / 120; let acc = 0, last = 0, clock = 0;
function tick(dt) {
  pollPads(); clock += dt; const role = online(); if (role === 'host') Net.hostSync(g, stage(), cfg); if (role === 'guest') Net.guestSync();
  slip.forEach((o, k) => { const f = Math.exp(-dt * 14); o[0] *= f; o[1] *= f; if (Math.abs(o[0]) + Math.abs(o[1]) < 0.002) slip.delete(k); });
  if (mode === 'play' && !paused && count > 0) { const b = Math.ceil(count); count -= dt; $('msg').textContent = count > 0 ? Math.ceil(count) : 'ลุย!'; if (Math.ceil(count) !== b) tone(count > 0 ? 440 : 880, count > 0 ? 440 : 880, 0.15, 0.2); if (count <= 0) msgT = 0.6; }
  else if (!paused && mode !== 'end') {
    if (msgT > 0 && (msgT -= dt) <= 0) $('msg').textContent = '';
    acc += dt; const inp = readInputs(); if (role === 'host') Net.remoteInput(g, inp);
    if (g.mirror) for (let i = 0; i < 4; i++) if (i !== seat) inp[i] = Object.assign({}, mirrorIn[i]);
    while (acc >= DT) { acc -= DT; Sim.step(g, inp, DT); for (const i of inp) i.kick = false; tap.clear(); padKick.length = 0; tk.kt = 0; const ev = g.events; g.events = []; for (const e of ev) if (!g.mirror || e.type === 'hit' || e.type === 'power' || e.type === 'wall' || ((e.type === 'kick' || e.type === 'bump') && e.side === seat)) handle(e); if (mode === 'end' || g.events !== ev && mode === 'menu') break; }
    if (g.mirror && mode === 'play' && seat >= 0) Net.guestSend(dt, g.ships[seat], inp[seat], gid);
  }
  if (Net.role === 'host') Net.hostSend(dt, g, stage(), count, cfg, wins);
  draw(dt);
}
function draw(dt) {
  g.ships.forEach((s, i) => {
    const v = ships[i], [x, z] = Sim.toWorld(i, s.pos + off('s' + i)[0], 0); v.sink += ((s.alive ? 0 : 1) - v.sink) * Math.min(1, dt * 4);
    v.G.position.set(x, -v.sink * 3, z); v.G.visible = v.sink < 0.97; v.bob = Math.max(0, v.bob - dt * 5);
    const loc = s.v * ([-1, 1, -1, 1][i]); v.I.rotation.z += (-loc * 0.022 - v.I.rotation.z) * Math.min(1, dt * 14); v.who.rotation.z = -v.I.rotation.z * 1.6;
    v.I.position.z = -v.bob * 0.14; v.I.scale.set(1 + v.bob * 0.06, 1 - v.bob * 0.08, 1);
    const cd = mode === 'menu' ? 0 : Math.max(0, Math.min(1, s.cool / P.kickMiss)); v.back.visible = v.bar.visible = cd > 0; v.bar.scale.x = Math.max(0.01, 1 - cd); v.fl.visible = cd <= 0;
    v.rt += dt; const k = v.rt / 0.24; v.ring.visible = k < 1; if (k < 1) { v.ring.scale.setScalar(0.5 + k * 1.1); v.ring.material.opacity = 1 - k * 0.8; }
    sides[i].line.visible = s.alive; sides[i].w.visible = !s.alive;
  });
  const seen = new Set();
  for (const b of g.balls) {
    seen.add(b.id); let o = balls.get(b.id);
    if (!o) { o = { m: mesh(sph(0.24), ballMat), tr: [0, 1, 2, 3, 4, 5].map(i => { const t = new T.Mesh(trailGeo, trailMat[0]); t.scale.setScalar(0.95 - i * 0.13); S.add(t); return t; }), h: [] }; balls.set(b.id, o); }
    const sl = off('b' + b.id), bx = b.x + sl[0], bz = b.z + sl[1], out = Math.max(Math.abs(bx), Math.abs(bz)) - H; o.m.position.set(bx, 0.24 - Math.max(0, out) * 0.7, bz);
    o.m.rotateOnWorldAxis(new T.Vector3(b.vz, 0, -b.vx).normalize(), Sim.speed(b) * dt / 0.24);
    const sp = Sim.speed(b), tier = sp > 12 ? 2 : sp > 8 ? 1 : 0; o.h.unshift([clock, bx, bz]); if (o.h.length > 60) o.h.pop();
    o.tr.forEach((t, i) => { const q = o.h.find(p => clock - p[0] >= (i + 1) * 0.032) || o.h[o.h.length - 1]; t.position.set(q[1], 0.2, q[2]); t.material = trailMat[tier]; });
  }
  balls.forEach((o, id) => { if (!seen.has(id)) { S.remove(o.m); o.tr.forEach(t => S.remove(t)); balls.delete(id); } });
  drums.forEach((d, i) => { d.hit = Math.max(0, d.hit - dt * 4); d.G.scale.setScalar(1 + d.hit * 0.15); const w = g.warns.find(w => w.c === i), n = w ? Math.ceil((1 - w.t / P.spawnWarn) * 3) : 0; d.dots.forEach((o, j) => o.material.color.set(j < n ? '#ffe04a' : '#6b3c2c')); });
  for (let i = bits.length; i--;) { const b = bits[i]; b.t -= dt; b.v[1] -= 13 * dt; b.m.position.x += b.v[0] * dt; b.m.position.y += b.v[1] * dt; b.m.position.z += b.v[2] * dt; b.m.rotation.x += dt * 9; b.m.rotation.y += dt * 7; if (b.t <= 0) { S.remove(b.m); bits.splice(i, 1); } }
  bumper.rotation.y = -g.spin; if (!calm) { ferris.rotation.z = clock * 0.12; lilies.forEach((p, i) => p.position.y = -0.88 + Math.sin(clock + i) * 0.03); }
  if (!$('touch').hidden) { const l = locals(), o = g.ships[l.length === 1 ? l[0] : 0]; $('kb').classList.toggle('wait', !!o && o.cool > 0); }
  shake = Math.max(0, shake - dt); const q = calm ? 0 : shake * 0.5, u = cam.userData; const sa = Math.sin(ANG[view]), ca = Math.cos(ANG[view]); cam.position.set(u.z * sa + (Math.random() - 0.5) * q, u.y + (Math.random() - 0.5) * q, u.z * ca); cam.lookAt(u.look * sa, 0, u.look * ca);
  if (!window.noDraw) R.render(S, cam);
}
addEventListener('resize', size); Net.onchange = () => { if (mode === 'menu') { const a = document.activeElement && document.activeElement.id; drawMenu(); if (a && $(a) && document.activeElement !== $(a)) $(a).focus(); } }; demo(); Net.init(netApi);
window.__t = { tick, get g() { return g; }, start, cfg, get mode() { return mode; }, get seat() { return seat; }, get view() { return view; } };
if (!/stop/.test(location.hash)) requestAnimationFrame(function loop(t) { const d = Math.min(0.05, (t - last) / 1000 || 0); last = t; tick(d); requestAnimationFrame(loop); });
}
