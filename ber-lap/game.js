{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const KEY = 'ber-lap-v1', MINE = 'ber-lap-me-v1';
const HOME = 'https://proji2536-hub.github.io/nakama-games/ber-lap/';
const MAX = 8, MIN = 3, SET = 5, BONUS = 2, GAP = 3;
// สีเสื้อ, สีตัวเลข
const COLORS = [['#e3342f', '#fff'], ['#2456e6', '#fff'], ['#ffffff', '#1c1a4a'], ['#ff8fc6', '#1c1a4a'],
  ['#0f8f55', '#fff'], ['#7a3fe0', '#fff'], ['#6fd3ff', '#1c1a4a'], ['#ff7a1f', '#1c1a4a']];

const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const load = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const drop = k => { try { localStorage.removeItem(k); } catch {} };
const shuffle = a => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/* ---------- เบอร์ลับ ----------
   ไม่มีเซิร์ฟเวอร์ ทุกเครื่องคำนวณเบอร์ชุดเดียวกันจากรหัสโต๊ะในลิงก์กับเลขรอบ
   ในรอบเดียวกันเบอร์ห่างกันอย่างน้อย GAP จึงไม่มีทางซ้ำ */
function deal(seed, round) {
  let h = 2166136261;
  for (const c of `${seed}/${round}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const rnd = () => {
    h = h + 0x6D2B79F5 | 0;
    let t = Math.imul(h ^ h >>> 15, 1 | h);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const out = [];
  while (out.length < MAX) {
    const n = Math.floor(rnd() * 101);
    if (out.every(x => Math.abs(x - n) >= GAP)) out.push(n);
  }
  return out;
}
const pack = (seed, names) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify([seed, ...names])))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
function unpack(hash) {
  try {
    const raw = atob(hash.replace(/^#/, '').replace(/-/g, '+').replace(/_/g, '/'));
    const [seed, ...names] = JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, c => c.charCodeAt(0))));
    return typeof seed === 'string' && names.length >= MIN && names.length <= MAX && names.every(n => typeof n === 'string') ? { seed, names } : null;
  } catch { return null; }
}

/* ---------- ภาพ ---------- */
const shirt = (seat, label) => {
  const [fill, ink] = COLORS[seat];
  return `<path d="M42 14 14 27 3 56l21 9 5-9v55h62V56l5 9 21-9-11-29-28-13q-18 14-36 0z" fill="${fill}" stroke="#1c1a4a" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M42 14q18 16 36 0" fill="none" stroke="#1c1a4a" stroke-width="3.5"/>
    <g fill="#fffdf3" stroke="#1c1a4a" stroke-width="2.5"><path d="M39 3h7v18h-7zM74 3h7v18h-7z"/></g>
    <text x="60" y="87" fill="${ink}">${label}</text>`;
};
const shirtSvg = (seat, label, name) =>
  `<svg class="shirt" viewBox="0 0 120 114" role="img" aria-label="เสื้อของ ${esc(name)} ${label === '?' ? 'ยังไม่เปิดเบอร์' : 'เบอร์ ' + label}">${shirt(seat, label)}</svg>`;
$('scene').innerHTML = `
  <path d="M0 0h1200v300H0z" fill="#ffd63d"/>
  <g fill="#f2b705"><path d="M0 214h150v-46h120v70h190v-90h90v74h210v-50h140v60h130v-84h170v152H0z"/></g>
  <g fill="#1c1a4a"><path d="M0 268h1200v32H0z"/><path d="M96 40h10v240H96zM1094 40h10v240h-10z"/></g>
  <path d="M-20 34Q48 60 101 48 600 104 1099 48q60 12 120-14" fill="none" stroke="#1c1a4a" stroke-width="4"/>
  ${[[3, 7, 200, 52], [0, 24, 345, 63], [6, '?', 490, 69], [4, 58, 635, 69], [5, 83, 780, 63], [2, 99, 925, 52]]
    .map(([c, n, x, y]) => `<g class="shirt" transform="translate(${x - 20} ${y - 8}) scale(1.35)">${shirt(c, n)}</g>`).join('')}`;

/* ---------- สถานะโต๊ะ ---------- */
let s = null;
const active = () => s.names.map((_, i) => i).filter(i => !s.off.includes(i));
const maxOf = n => n - 1 + BONUS;
function drawTopic() {
  if (!s.deck.length) s.deck = shuffle(TOPICS.map((_, i) => i));
  s.topic = s.deck.pop();
}
function newRound() {
  s.round++;
  s.order = shuffle(active());
  s.words = {};
  s.open = 0;
  s.phase = 'line';
  drawTopic();
}
const link = () => {
  const here = /(^|\.)github\.io$|^localhost$/.test(location.hostname) ? location.href.split('#')[0] : HOME;
  return `${here}#${pack(s.seed, s.names)}`;
};

// หน้าดูเบอร์เปิดได้สองทาง: จากลิงก์ที่ส่งให้เพื่อน หรือจากปุ่มบนเครื่องที่เปิดกระดาน
let peeking = false;
const guestNow = () => peeking && s ? { seed: s.seed, names: s.names } : unpack(location.hash);

function show() {
  const guest = guestNow();
  const phase = guest ? 'phone' : s ? s.phase : 'start';
  for (const id of ['start', 'invite', 'end', 'phone']) $(id).hidden = phase !== id;
  $('game').hidden = phase !== 'line';
  if (guest) return showPhone(guest);
  if (phase === 'invite') {
    $('link').value = link();
    $('linkMsg').textContent = '';
    $('play').textContent = s.round ? 'กลับไปเล่นต่อ' : 'ทุกคนเห็นเบอร์แล้ว เริ่มเลย';
  }
  if (phase === 'line') showLine();
  if (phase === 'end') showEnd();
}
const commit = () => { save(KEY, s); show(); };

/* ---------- ราวเสื้อ ---------- */
const arrow = d => `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${d < 0 ? 'M13 3 6 10l7 7' : 'M7 3l7 7-7 7'}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
function result() {
  const nums = deal(s.seed, s.round), got = s.order.map(i => nums[i]);
  const pairs = got.filter((n, i) => i && n > got[i - 1]).length;
  const perfect = pairs === got.length - 1;
  return { nums, pairs, perfect, points: pairs + (perfect ? BONUS : 0) };
}
function sag() {
  const items = [...$('line').querySelectorAll('.item')], n = items.length;
  items.forEach((el, i) => {
    const t = (i + .5) / n;
    el.style.marginTop = `${Math.round(8 + 38 * 4 * t * (1 - t))}px`;
    const [a, b] = el.querySelectorAll('.move button');
    if (a) { a.disabled = i === 0; b.disabled = i === n - 1; }
  });
}
function showLine(flipped = -1) {
  const [t, low, high] = TOPICS[s.topic] || TOPICS[0];
  const n = s.order.length, done = s.open === n, locked = s.open > 0;
  const r = result();
  $('rno').textContent = `รอบ ${s.round}`;
  $('pts').textContent = `แต้มทีม ${s.score} · จบเซตที่รอบ ${s.last}`;
  $('topic').textContent = t;
  $('low').textContent = $('lowM').textContent = low;
  $('high').textContent = $('highM').textContent = high;
  $('line').className = locked ? 'locked' : '';
  $('line').innerHTML = `<svg id="rope" viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 12Q50 100 100 12" fill="none" stroke="#1c1a4a" stroke-width="4" vector-effect="non-scaling-stroke"/></svg>` +
    s.order.map((seat, i) => {
      const seen = i < s.open, bad = seen && i > 0 && r.nums[seat] < r.nums[s.order[i - 1]];
      const name = s.names[seat], word = s.words[seat] || '';
      return `<li class="item${bad ? ' bad' : ''}${i === flipped ? ' flip' : ''}" data-seat="${seat}">
        ${shirtSvg(seat, seen ? r.nums[seat] : '?', name)}
        <p class="who">${esc(name)}</p>
        ${locked ? `<p class="word">${esc(word) || '(ใบ้ปากเปล่า)'}</p><p class="tag">${bad ? 'แซงคิว!' : seen && i ? 'ถูก +1' : ''}</p>`
          : `<textarea rows="2" maxlength="40" placeholder="คำใบ้" aria-label="คำใบ้ของ ${esc(name)}">${esc(word)}</textarea>
        <div class="move"><button data-d="-1" aria-label="เลื่อน ${esc(name)} ไปทางน้อย">${arrow(-1)}</button><button data-d="1" aria-label="เลื่อน ${esc(name)} ไปทางมาก">${arrow(1)}</button></div>`}
      </li>`;
    }).join('');
  sag();
  $('say').textContent = !locked ? `${s.round > 1 ? 'กด “รอบถัดไป” ในมือถือเพื่อดูเบอร์ใหม่ แล้วพูดคำใบ้คนละคำ' : 'พูดคำใบ้คนละคำ ห้ามบอกตัวเลข'} แล้วลากเสื้อเรียงจากน้อยไปมาก`
    : !done ? 'ลุ้นตัวต่อไป'
    : r.perfect ? `เรียงถูกทั้งราว! ได้ ${r.points} แต้ม รวมโบนัส ${BONUS}`
    : `ถูก ${r.pairs} จาก ${n - 1} จุด ได้ ${r.points} แต้ม ลำดับจริงคือ ${[...s.order].sort((a, b) => r.nums[a] - r.nums[b]).map(i => s.names[i]).join(', ')}`;
  $('next').textContent = !locked ? 'ล็อกลำดับ แล้วเปิดเบอร์แรก' : !done ? 'เปิดเบอร์ต่อไป' : s.round >= s.last ? 'ดูผลทั้งเซต' : 'รอบต่อไป';
  $('swap').hidden = $('crew').hidden = $('crewTip').hidden = locked;
  $('crew').innerHTML = s.names.map((x, i) => `<button data-i="${i}" aria-pressed="${s.off.includes(i)}" class="${s.off.includes(i) ? 'off' : ''}">${esc(x)}</button>`).join('');
}
$('next').onclick = () => {
  const n = s.order.length;
  if (s.open < n) {
    s.open++;
    if (s.open === n) {
      const r = result();
      s.score += r.points;
      s.max += maxOf(n);
      s.perfect += r.perfect ? 1 : 0;
      s.log.push({ topic: TOPICS[s.topic][0], perfect: r.perfect, list: s.order.map(i => [s.names[i], s.words[i] || '', r.nums[i]]) });
    }
    save(KEY, s);
    showLine(s.open - 1);
    return;
  }
  if (s.round >= s.last) s.phase = 'end'; else newRound();
  commit();
  scrollTo(0, 0);
};
$('swap').onclick = () => { drawTopic(); s.words = {}; commit(); };
$('line').addEventListener('input', e => {
  const seat = e.target.closest('.item').dataset.seat;
  e.target.value = e.target.value.replace(/\n/g, ' ');
  s.words[seat] = e.target.value.trim();
  save(KEY, s);
});
$('line').addEventListener('click', e => {
  const b = e.target.closest('.move button');
  if (!b) return;
  const seat = +b.closest('.item').dataset.seat, i = s.order.indexOf(seat), j = i + +b.dataset.d;
  if (j < 0 || j >= s.order.length) return;
  [s.order[i], s.order[j]] = [s.order[j], s.order[i]];
  commit();
  const again = $('line').querySelector(`[data-seat="${seat}"]`).querySelectorAll('.move button');
  (again[b.dataset.d < 0 ? 0 : 1].disabled ? again[b.dataset.d < 0 ? 1 : 0] : again[b.dataset.d < 0 ? 0 : 1]).focus();
});
$('crew').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  const i = +b.dataset.i;
  if (s.off.includes(i)) { s.off = s.off.filter(x => x !== i); s.order.push(i); }
  else {
    if (active().length <= 2) { $('say').textContent = 'ต้องเหลืออย่างน้อย 2 คนถึงจะเรียงได้'; return; }
    s.off.push(i);
    s.order = s.order.filter(x => x !== i);
  }
  commit();
};

// ลากเสื้อ: ย้ายเพื่อนบ้านข้ามตัวที่ลาก ตัวที่ลากจึงไม่หลุดจาก DOM และนิ้วไม่หลุดกลางทาง
let held = null;
$('line').addEventListener('pointerdown', e => {
  const el = e.target.closest('.shirt')?.closest('.item');
  if (!el || s.open || held || e.button) return;
  e.preventDefault();
  document.activeElement?.blur();
  const box = el.getBoundingClientRect();
  held = { el, id: e.pointerId, dx: e.clientX - box.left, dy: e.clientY - box.top };
  el.classList.add('drag');
});
addEventListener('pointermove', e => {
  if (!held || e.pointerId !== held.id) return;
  const { el } = held, tall = matchMedia('(max-width:820px)').matches;
  const mid = x => { const b = x.getBoundingClientRect(); return tall ? b.top + b.height / 2 : b.left + b.width / 2; };
  el.style.transform = '';
  const box = el.getBoundingClientRect();
  const at = tall ? e.clientY - held.dy + box.height / 2 : e.clientX - held.dx + box.width / 2;
  let near;
  while ((near = el.previousElementSibling) && near.classList.contains('item') && at < mid(near)) el.after(near);
  while ((near = el.nextElementSibling) && at > mid(near)) el.before(near);
  sag();
  const now = el.getBoundingClientRect();
  el.style.transform = `translate(${e.clientX - held.dx - now.left}px,${e.clientY - held.dy - now.top}px)`;
});
function letGo(e) {
  if (!held || e.pointerId !== held.id) return;
  held = null;
  s.order = [...$('line').querySelectorAll('.item')].map(x => +x.dataset.seat);
  commit();
}
addEventListener('pointerup', letGo);
addEventListener('pointercancel', letGo);

/* ---------- จบเซต ---------- */
const summary = () => `ได้ ${s.score} จาก ${s.max} แต้ม เรียงถูกทั้งราว ${s.perfect} จาก ${s.log.length} รอบ`;
function showEnd() {
  const p = s.score / s.max;
  $('verdict').textContent = p === 1 ? 'อ่านใจกันได้แล้ว!' : p >= .7 ? 'คลื่นตรงกันสุดๆ' : p >= .45 ? 'เริ่มรู้ใจกันแล้ว' : 'คนละคลื่น แต่ฮาไปด้วยกัน';
  $('sum').textContent = summary();
  $('copied').textContent = '';
  $('log').innerHTML = s.log.map(l => `<li><b>${esc(l.topic)}</b>${l.perfect ? ' (ถูกทั้งราว)' : ''}<br>${l.list.map(([n, w, x]) => `${esc(n)} ${x}${w ? ` “${esc(w)}”` : ''}`).join(' · ')}</li>`).join('');
}
$('more').onclick = () => { s.last += SET; newRound(); commit(); scrollTo(0, 0); };
$('copy').onclick = async () => {
  const text = `เบอร์ลับนากามะ จบเซตแล้ว!\nทีม ${s.names.join(', ')}\n${summary()}\nรอบหน้าใครมาใบ้เบอร์ด้วยกันบ้าง`;
  try { await navigator.clipboard.writeText(text); $('copied').textContent = 'คัดลอกแล้ว วางใน Discord ได้เลย'; }
  catch { $('copied').textContent = text; }
};

/* ---------- เริ่มและส่งลิงก์ ---------- */
$('names').innerHTML = Array.from({ length: MAX }, (_, i) =>
  `<input maxlength="14" autocomplete="off" aria-label="ชื่อคนที่ ${i + 1}" placeholder="คนที่ ${i + 1}${i < MIN ? '' : ' (ถ้ามี)'}">`).join('');
$('form').onsubmit = e => {
  e.preventDefault();
  const names = [...$('names').children].map(x => x.value.trim()).filter(Boolean);
  if (names.length < MIN) { $('msg').textContent = `ใส่ชื่ออย่างน้อย ${MIN} คนก่อนนะ`; return; }
  if (new Set(names).size < names.length) { $('msg').textContent = 'มีชื่อซ้ำกัน เติมอะไรให้แยกออกหน่อยนะ'; return; }
  const seed = Array.from(crypto.getRandomValues(new Uint8Array(5)), x => (x % 36).toString(36)).join('');
  s = { seed, names, off: [], round: 0, last: SET, score: 0, max: 0, perfect: 0, log: [], deck: [], phase: 'invite' };
  commit();
  scrollTo(0, 0);
};
$('names').oninput = () => { $('msg').textContent = ''; };
$('copyLink').onclick = async () => {
  try { await navigator.clipboard.writeText($('link').value); $('linkMsg').textContent = 'คัดลอกแล้ว วางในแชตห้องเสียงได้เลย'; }
  catch { $('link').select(); $('linkMsg').textContent = 'กดคัดลอกจากช่องลิงก์ด้านบนได้เลย'; }
};
$('peek').onclick = () => { peeking = true; open = false; show(); scrollTo(0, 0); };
$('play').onclick = () => {
  if (s.round) s.phase = 'line'; else newRound();
  commit();
  scrollTo(0, 0);
};
$('linkAgain').onclick = () => { s.phase = 'invite'; commit(); };
function toStart() {
  const names = s ? s.names : [];
  s = null;
  drop(KEY);
  [...$('names').children].forEach((x, i) => { x.value = names[i] || ''; });
  show();
  scrollTo(0, 0);
}
$('fresh').onclick = toStart;
let sure = 0;
$('restart').onclick = () => {
  const reset = () => { clearTimeout(sure); sure = 0; $('restart').textContent = 'เริ่มเกมใหม่'; };
  if (sure) { reset(); toStart(); return; }
  $('restart').textContent = 'แตะอีกครั้งเพื่อยืนยัน';
  sure = setTimeout(reset, 3000);
};

/* ---------- มือถือลูกทีม ---------- */
let open = false;
function me(guest) {
  const m = load(MINE);
  return m && m.seed === guest.seed && guest.names[m.seat] !== undefined ? m : null;
}
function showPhone(guest) {
  const m = me(guest) || (memo && memo.seed === guest.seed ? memo : null);
  $('pick').hidden = !!m;
  $('secret').hidden = !m;
  $('back').hidden = !s;
  if (!m) {
    $('seats').innerHTML = guest.names.map((n, i) => `<button data-i="${i}">${esc(n)}</button>`).join('');
    return;
  }
  const name = guest.names[m.seat], n = deal(guest.seed, m.round)[m.seat];
  $('round').textContent = `รอบ ${m.round}`;
  $('jersey').innerHTML = shirtSvg(m.seat, open ? n : '?', name);
  $('look').textContent = open ? 'ซ่อนเบอร์' : 'ดูเบอร์ของฉัน';
  $('hint').textContent = open ? 'คิดคำที่ตรงกับเบอร์นี้ตามหัวข้อบนจอ ห้ามพูดตัวเลข' : `เบอร์ลับของ ${name} อยู่ในเสื้อตัวนี้`;
  $('prev').disabled = m.round === 1;
  $('notme').textContent = `ไม่ใช่ ${name}`;
}
let memo = null;   // สำรองไว้เผื่อเบราว์เซอร์ไม่ให้เก็บข้อมูล
function setMe(change) {
  const guest = guestNow();
  open = !!change.open;
  if (change.seat === null) { memo = null; drop(MINE); }
  else {
    memo = { seed: guest.seed, round: 1, ...(me(guest) || memo), ...change };
    delete memo.open;
    memo.seed = guest.seed;
    save(MINE, memo);
  }
  showPhone(guest);
}
const mine = () => me(guestNow()) || memo;
$('seats').onclick = e => {
  const b = e.target.closest('button');
  if (b) setMe({ seat: +b.dataset.i, round: s && s.seed === guestNow().seed ? Math.max(1, s.round) : 1 });
};
$('look').onclick = () => setMe({ open: !open });
$('prev').onclick = () => setMe({ round: mine().round - 1 });
$('fwd').onclick = () => setMe({ round: mine().round + 1 });
$('notme').onclick = () => setMe({ seat: null });
$('back').onclick = () => { peeking = false; open = false; if (location.hash) location.hash = ''; show(); };
addEventListener('hashchange', () => { open = false; show(); scrollTo(0, 0); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && open) setMe({ open: false });
});

const saved = load(KEY);
if (saved && Array.isArray(saved.names) && saved.phase) s = saved;
show();
}
