{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const KEY = 'ruea-nakama-v1';
const LAST = 24;
const MAX = 6;
// ชนิดของช่อง 1–23 ส่วนช่อง 24 คือเกาะสมบัติ
const TILES = ['start', 'crew', 'story', 'mission', 'story', 'duo', 'wind', 'story', 'mission', 'crew', 'duo', 'story',
  'mission', 'wind', 'story', 'duo', 'crew', 'mission', 'story', 'duo', 'wind', 'story', 'mission', 'crew', 'final'];
const KIND = {
  story: { name: 'เล่าเรื่อง', rule: n => `${n} เล่าให้เพื่อนฟัง`, stars: 1, done: 'เล่าแล้ว รับ 1 ดาว' },
  duo: { name: 'จับคู่', rule: n => `${n} เล่นกับเพื่อนหนึ่งคน`, stars: 1, done: 'เรียบร้อย รับ 1 ดาว' },
  crew: { name: 'ทั้งลำ', rule: () => 'ทุกคนบนเรือเล่นด้วยกัน', stars: 2, done: 'ครบทุกคนแล้ว รับ 2 ดาว' },
  mission: { name: 'ภารกิจ', rule: n => `${n} ทำภารกิจ เพื่อนช่วยเชียร์`, stars: 1, done: 'ทำแล้ว รับ 1 ดาว' },
  wind: { name: 'ลมทะเล', rule: () => 'ไม่ต้องตอบอะไร', stars: 0, done: 'ไปต่อ' },
  final: { name: 'เกาะสมบัติ', rule: () => 'การ์ดใบสุดท้าย ทั้งลำเล่นด้วยกัน', stars: 0, done: 'เปิดหีบสมบัติ' }
};
const still = matchMedia('(prefers-reduced-motion:reduce)');
const narrow = matchMedia('(max-width:820px)');

let s = null;       // สถานะเกม เก็บลงเครื่องทุกครั้งที่เปลี่ยน
let busy = false;   // เรือกำลังเดิน
let tick = 0;       // ตัวจับเวลา

const store = {
  save() { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} },
  load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }
};
const wait = ms => new Promise(r => setTimeout(r, still.matches ? 0 : ms));
const shuffle = a => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/* ---------- ภาพ ---------- */
const GLYPH = {
  story: '<path d="M-14-10h28v17H1l-8 8V7h-7z"/>',
  duo: '<circle cx="-8" cy="-6" r="6"/><circle cx="8" cy="-6" r="6"/><path d="M-18 13q0-11 10-11 8 0 8 9 0-9 8-9 10 0 10 11z"/>',
  crew: '<circle cy="-9" r="6"/><circle cx="-13" cy="-3" r="5"/><circle cx="13" cy="-3" r="5"/><path d="M-20 14q0-10 8-10 3 0 4 2 2-6 8-6t8 6q1-2 4-2 8 0 8 10z"/>',
  mission: '<path d="M0-17 5-6 17-5 8 3 11 15 0 8-11 15-8 3-17-5-5-6z"/>',
  wind: '<g fill="none" stroke="#0d3239" stroke-width="4" stroke-linecap="round"><path d="M-16-5H5q8 0 8-6t-6-5"/><path d="M-16 4h26q7 0 7 6t-7 5"/><path d="M-12 12H0"/></g>'
};
const token = (kind, r = 24) =>
  `<circle r="${r}" cy="4" fill="#075965"/><circle r="${r}" fill="var(--${kind})" stroke="#fffaf0" stroke-width="3"/><g fill="#0d3239" transform="scale(${r / 27})">${GLYPH[kind]}</g>`;
const boat = `
  <path d="M-3-74h5v66h-5z" fill="#5f2f16"/>
  <path d="M4-70q38 18 34 52L4-14z" fill="#fffaf0"/><path d="M4-34q20 4 34 16L4-14z" fill="#f1dcc0"/>
  <path d="M-5-64q-26 18-27 46l27 4z" fill="#ff5b3a"/>
  <path d="M-3-74v-14l20 6-17 8z" fill="#ffd23f"/>
  <path d="M-44-10h90q-6 30-26 30h-40q-18 0-24-30z" fill="#8a4a26"/>
  <path d="M-38 6h78q-8 14-20 14h-40q-12 0-18-14z" fill="#6b3518"/>
  <path d="M-46-14h94v7h-94z" fill="#c67a43"/>
  <g fill="#ffe3a6"><circle cx="-18" cy="2" r="4"/><circle cx="1" cy="2" r="4"/><circle cx="20" cy="2" r="4"/></g>`;
const palm = `
  <ellipse cy="8" rx="46" ry="13" fill="#46b8ba"/><path d="M-36 7q8-19 36-19t36 19q-36 9-72 0z" fill="#ffe3a6"/><path d="M4-11q28 2 32 18-18 5-40 4 18-8 8-22z" fill="#eec47c"/>
  <path d="M-3-9q8-18 2-38l6-1q7 22 1 40z" fill="#8a4a26"/>
  <g fill="#2f9e5a"><path d="M2-47q-20-14-32 4 18-6 32-4z"/><path d="M2-47q22-12 32 6-16-8-32-6z"/><path d="M2-47q-16 0-20 20 8-14 20-20z"/></g>
  <g fill="#1f7d45"><path d="M2-47q16 2 18 20-6-14-18-20z"/><path d="M2-47q-6-18 10-24-6 12-10 24z"/></g>`;
const chest = `
  <path d="M-34-4h68v30h-68z" fill="#8a4a26"/><path d="M-34 14h68v12h-68z" fill="#6b3518"/>
  <path d="M-36-6q0-26 36-26t36 26z" fill="#c67a43"/><path d="M-36-8h72v6h-72z" fill="#ffd23f"/>
  <path d="M-7-10H7V8H-7z" fill="#ffd23f"/><circle cy="-2" r="3" fill="#5f2f16"/>`;

$('scene').innerHTML = `
  <circle cx="455" cy="105" r="52" fill="#fff0c2"/>
  <path d="M0 150h600v180H0z" fill="#0c8a99"/>
  <path d="M400 150h110l-14 9h-82z" fill="#ffe08f" opacity=".7"/>
  <g transform="translate(505 172) scale(1.15)">${palm}</g>
  <path d="M0 205q50-16 100 0t100 0 100 0 100 0 100 0 100 0v125H0z" fill="#0a7b89"/>
  <g transform="translate(230 218) scale(1.75)">${boat}</g>
  <path d="M0 252q50-16 100 0t100 0 100 0 100 0 100 0 100 0v78H0z" fill="#075965"/>
  <path d="M60 285q20-8 40 0t40 0M360 292q20-8 40 0t40 0" fill="none" stroke="#5fc6c8" stroke-width="4" stroke-linecap="round"/>`;
$('chest').innerHTML = `<ellipse cx="100" cy="112" rx="88" ry="15" fill="#ffe3a6"/><g transform="translate(100 72) scale(1.6)">${chest}</g>`;
$('key').innerHTML = Object.keys(GLYPH).map(k => `<span><svg viewBox="-29 -28 58 60">${token(k)}</svg>${KIND[k].name}</span>`).join('');

let spots = [];
function drawMap() {
  const small = narrow.matches;
  const cols = small ? 5 : 7;
  spots = TILES.map((_, i) => {
    const r = Math.floor(i / cols);
    const c = r % 2 ? cols - 1 - i % cols : i % cols;
    const sway = Math.sin(i * 1.7);
    return small ? [46 + c * 77, 74 + r * 88 + sway * 6] : [95 + c * 135, 104 + r * 148 + sway * 16];
  });
  if (!small) spots[LAST] = [250, 555];
  const path = spots.slice(1).reduce((d, p, i) => {
    const a = spots[Math.max(0, i - 1)], b = spots[i], q = spots[Math.min(LAST, i + 2)];
    return `${d}C${b[0] + (p[0] - a[0]) / 6} ${b[1] + (p[1] - a[1]) / 6} ${p[0] - (q[0] - b[0]) / 6} ${p[1] - (q[1] - b[1]) / 6} ${p[0]} ${p[1]}`;
  }, `M${spots[0]}`);
  const [w, h] = small ? [400, 482] : [1000, 630];
  const isles = small ? [] : [[170, 185], [570, 190], [840, 335], [300, 338], [705, 482], [80, 480]];
  const waves = small ? [[150, 118], [290, 206], [100, 294], [250, 382]] : [[420, 190], [720, 45], [480, 335], [930, 190], [560, 610], [860, 605], [250, 30]];
  $('map').setAttribute('viewBox', `0 0 ${w} ${h}`);
  $('map').innerHTML = `
    <g fill="none" stroke="#46b8ba" stroke-width="4" stroke-linecap="round">${waves.map(p => `<path d="M${p[0] - 24} ${p[1]}q12-9 24 0t24 0"/>`).join('')}</g>
    ${isles.map(p => `<g transform="translate(${p}) scale(.72)">${palm}</g>`).join('')}
    <path d="${path}" fill="none" stroke="#d8f5f0" stroke-width="5" stroke-dasharray="2 13" stroke-linecap="round"/>
    ${spots.map((p, i) => {
      if (i === 0) return `<g transform="translate(${p})"><circle r="${small ? 22 : 30}" fill="#075965" stroke="#d8f5f0" stroke-width="3"/></g>`;
      if (i === LAST) return `<g transform="translate(${p}) scale(${small ? .8 : 1.5})"><ellipse cy="24" rx="62" ry="17" fill="#ffe3a6"/>${chest}</g>`;
      return `<g transform="translate(${p})">${token(TILES[i], small ? 23 : 33)}</g>`;
    }).join('')}
    <g id="ship"><g id="bob"><g transform="scale(${small ? .62 : .95})">${boat}</g></g></g>`;
  placeShip();
}
function placeShip() {
  const [x, y] = spots[s ? s.pos : 0];
  $('ship').style.transform = `translate(${x}px,${y - (narrow.matches ? 14 : 20)}px)`;
}
function drawDie(n) {
  const dots = { 1: [[40, 40]], 2: [[25, 25], [55, 55]], 3: [[22, 22], [40, 40], [58, 58]] }[n] || [];
  $('die').innerHTML = `<rect x="6" y="9" width="68" height="68" rx="16" fill="#d9c7a4"/><rect x="6" y="4" width="68" height="68" rx="16" fill="#fff" stroke="#0d3239" stroke-width="3"/>${dots.map(d => `<circle cx="${d[0]}" cy="${d[1] - 2}" r="7.5" fill="#ff5b3a"/>`).join('')}`;
  $('die').setAttribute('aria-label', n ? `ทอยได้ ${n}` : 'ลูกเต๋า');
}

/* ---------- เกม ---------- */
const now = () => s.players[s.turn];
function draw(kind) {
  if (!s.decks[kind]?.length) s.decks[kind] = shuffle(CARDS[kind].map((_, i) => i));
  return s.decks[kind].pop();
}
function nextTurn() {
  for (let i = 1; i <= s.players.length; i++) {
    const t = (s.turn + i) % s.players.length;
    if (!s.players[t].off) { s.turn = t; return; }
  }
}
function show() {
  const phase = s ? s.phase : 'start';
  $('start').hidden = phase !== 'start';
  $('game').hidden = phase !== 'roll' && phase !== 'card';
  $('end').hidden = phase !== 'end';
  if (!s) return;
  if (phase === 'end') return showEnd();
  $('who').textContent = now().name;
  $('stars').textContent = `ดาวบนเรือ ${s.stars} ดวง`;
  $('left').textContent = `อีก ${LAST - s.pos} ช่องถึงเกาะ`;
  $('crew').innerHTML = s.players.map((p, i) =>
    `<button data-i="${i}" aria-pressed="${!!p.off}" class="${p.off ? 'off' : i === s.turn ? 'now' : ''}">${esc(p.name)}</button>`).join('');
  $('roll').disabled = busy;
  if (phase === 'card') showCard();
}
function begin(names) {
  s = { players: names.map(name => ({ name })), turn: 0, pos: 0, stars: 0, log: [], decks: {}, phase: 'roll', card: null };
  busy = false;
  store.save();
  drawMap();
  drawDie(0);
  show();
  scrollTo(0, 0);
}
async function sail(step) {
  const to = Math.max(0, Math.min(LAST, s.pos + step));
  const game = s;
  while (s === game && s.pos !== to) {
    s.pos += Math.sign(to - s.pos);
    placeShip();
    await wait(430);
  }
  return s === game;
}
function deal() {
  const kind = TILES[s.pos];
  const others = s.players.filter(p => p !== now() && !p.off);
  s.card = { kind, i: draw(kind), mate: others.length ? others[Math.floor(Math.random() * others.length)].name : 'ใครก็ได้' };
  s.phase = 'card';
  store.save();
}
async function roll() {
  if (busy || s.phase !== 'roll') return;
  busy = true;
  $('roll').disabled = true;
  const n = 1 + Math.floor(Math.random() * 3);
  const game = s;
  $('die').classList.add('rolling');
  await wait(500);
  $('die').classList.remove('rolling');
  if (s !== game) return;
  drawDie(n);
  await wait(250);
  if (s !== game || !await sail(n)) return;
  busy = false;
  deal();
  show();
}
const cardText = c => {
  const raw = CARDS[c.kind][c.i];
  return (raw.text || raw).replaceAll('{เพื่อน}', c.mate);
};
function showCard() {
  const c = s.card, k = KIND[c.kind];
  const color = c.kind === 'final' ? 'story' : c.kind;
  $('top').style.background = `var(--${color})`;
  $('icon').innerHTML = c.kind === 'final'
    ? `<svg viewBox="-40 -36 80 66">${chest}</svg>` : `<svg viewBox="-29 -28 58 60">${token(c.kind)}</svg>`;
  $('kind').textContent = k.name;
  $('rule').textContent = k.rule(now().name);
  $('ask').textContent = cardText(c);
  $('done').textContent = k.done;
  $('extra').hidden = c.kind === 'wind' || c.kind === 'final';
  stopTimer();
  if (!$('card').open) $('card').showModal();
}
function stopTimer() {
  clearInterval(tick);
  tick = 0;
  $('timer').textContent = 'จับเวลา 60 วิ';
}
async function finishCard(took) {
  if (busy || s.phase !== 'card') return;
  const c = s.card, k = KIND[c.kind], game = s;
  stopTimer();
  $('card').close();
  if (c.kind === 'final') {
    s.phase = 'end';
    store.save();
    show();
    scrollTo(0, 0);
    return;
  }
  if (c.kind === 'wind') {
    const e = CARDS.wind[c.i];
    s.stars += e.stars || 0;
    if (e.move) {
      busy = true;
      $('roll').disabled = true;
      if (!await sail(e.move)) return;
      busy = false;
      if (s !== game) return;
    }
  } else if (took) {
    s.stars += k.stars;
    s.log.push({ who: c.kind === 'crew' ? 'ทั้งลำ' : now().name, text: cardText(c) });
  }
  s.card = null;
  s.phase = 'roll';
  nextTurn();
  store.save();
  show();
  $('roll').focus({ preventScroll: true });
}
const summary = () => `ลูกเรือ ${s.players.map(p => p.name).join(', ')} เก็บดาวได้ ${s.stars} ดวง และแลกเรื่องกัน ${s.log.length} เรื่อง`;
function showEnd() {
  $('sum').textContent = summary();
  $('log').innerHTML = s.log.map(l => `<li><b>${esc(l.who)}</b> ${esc(l.text)}</li>`).join('') || '<li>รอบนี้ข้ามทุกการ์ด ก็ยังถึงเกาะเหมือนกัน</li>';
  $('copied').textContent = '';
}

/* ---------- ปุ่ม ---------- */
$('names').innerHTML = Array.from({ length: MAX }, (_, i) =>
  `<input id="name${i}" maxlength="16" autocomplete="off" aria-label="ชื่อลูกเรือคนที่ ${i + 1}" placeholder="${i < 2 ? `คนที่ ${i + 1}` : `คนที่ ${i + 1} (ถ้ามี)`}">`).join('');
$('form').onsubmit = e => {
  e.preventDefault();
  const names = [...$('names').children].map(x => x.value.trim()).filter(Boolean);
  if (names.length < 2) { $('msg').textContent = 'ใส่ชื่ออย่างน้อย 2 คนก่อนออกเรือนะ'; return; }
  if (new Set(names).size < names.length) { $('msg').textContent = 'มีชื่อซ้ำกัน เติมอะไรให้แยกออกหน่อยนะ'; return; }
  $('msg').textContent = '';
  begin(names);
};
$('names').oninput = () => { $('msg').textContent = ''; };
function toStart() {
  const names = s ? s.players.map(p => p.name) : [];
  s = null;
  busy = false;
  try { localStorage.removeItem(KEY); } catch {}
  [...$('names').children].forEach((x, i) => { x.value = names[i] || ''; });
  show();
  scrollTo(0, 0);
}
let sure = 0;
$('restart').onclick = () => {
  if (sure) { clearTimeout(sure); sure = 0; $('restart').textContent = 'เริ่มเกมใหม่'; toStart(); return; }
  $('restart').textContent = 'แตะอีกครั้งเพื่อยืนยัน';
  sure = setTimeout(() => { sure = 0; $('restart').textContent = 'เริ่มเกมใหม่'; }, 3000);
};
$('roll').onclick = roll;
$('done').onclick = () => finishCard(true);
$('skip').onclick = () => finishCard(false);
$('swap').onclick = () => { deal(); showCard(); };
$('timer').onclick = () => {
  if (tick) { stopTimer(); return; }
  const until = Date.now() + 60000;
  const paint = () => {
    const n = Math.ceil((until - Date.now()) / 1000);
    if (n > 0) { $('timer').textContent = `เหลือ ${n} วิ (แตะเพื่อหยุด)`; return; }
    stopTimer();
    $('timer').textContent = 'หมดเวลา! แตะเพื่อจับใหม่';
  };
  tick = setInterval(paint, 250);
  paint();
};
$('card').addEventListener('cancel', e => e.preventDefault());
$('crew').onclick = e => {
  const b = e.target.closest('button');
  if (!b || busy) return;
  const p = s.players[b.dataset.i];
  if (!p.off && s.players.filter(x => !x.off).length < 2) return;
  p.off = !p.off;
  if (now().off) nextTurn();
  store.save();
  show();
};
$('copy').onclick = async () => {
  const text = `เรือนากามะถึงเกาะสมบัติแล้ว!\n${summary()}\nรอบหน้าใครลงเรือด้วยกันบ้าง`;
  try { await navigator.clipboard.writeText(text); $('copied').textContent = 'คัดลอกแล้ว วางใน Discord ได้เลย'; }
  catch { $('copied').textContent = text; }
};
$('same').onclick = () => begin(s.players.map(p => p.name));
$('fresh').onclick = toStart;
narrow.addEventListener('change', drawMap);

const saved = store.load();
if (saved && Array.isArray(saved.players) && saved.phase) s = saved;
drawMap();
drawDie(0);
show();
}
