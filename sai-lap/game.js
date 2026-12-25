{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const KEY = 'sai-lap-v1', MINE = 'sai-lap-me-v1';
const HOME = 'https://proji2536-hub.github.io/nakama-games/sai-lap/';
const MAX = 8, MIN = 3, SET = 3, SHOWN = 16, SPY = SHOWN, AHEAD = 8;
const COLORS = ['#e8452c', '#2d6cdf', '#fff7f4', '#ffc928', '#1f9d6b', '#8a4fe0', '#7fd6f5', '#ff9a3d'];

const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const load = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const drop = k => { try { localStorage.removeItem(k); } catch {} };
const rand = n => Math.floor(crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296 * n);
const pick = a => a[rand(a.length)];

/* ---------- บัตรลับ ----------
   ไม่มีเซิร์ฟเวอร์ จึงแลกกุญแจกันผ่านเลขที่พูดออกเสียงได้ (Diffie–Hellman ตัวเล็ก)
   ลิงก์มีเลขเปิดของโต๊ะ มือถือแต่ละเครื่องสุ่มกุญแจลับของตัวเองแล้วโชว์ "เลขเช็กอิน"
   เลขบัตรบนจอจึงอ่านออกเฉพาะเครื่องที่เช็กอินด้วยเลขนั้น เพื่อนกดเลขของเราจะขึ้นว่าเลขไม่ตรง
   กันการแอบดูระหว่างเล่น ไม่ได้กันคนที่ตั้งใจเขียนโปรแกรมแกะ */
const P = 997, G = 7;
const pow = (b, e) => { let r = 1; for (b %= P; e; e >>= 1, b = b * b % P) if (e & 1) r = r * b % P; return r; };
const newSecret = () => { let x; do x = 5 + rand(P - 7); while (x % 2 === 0 || x % 3 === 0 || x % 83 === 0); return x; };
function hash(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ h >>> 16, 0x85ebca6b);
  h = Math.imul(h ^ h >>> 13, 0xc2b2ae35);
  return (h ^ h >>> 16) >>> 0;
}
const checkDigit = v => (Math.floor(v / 100) * 3 + Math.floor(v / 10) % 10 * 7 + v % 10) % 10;
const toCode = pub => String(pub).padStart(3, '0') + checkDigit(pub);
function fromCode(code) {
  if (!/^\d{4}$/.test(code)) return 0;
  const v = Math.floor(code / 10);
  return v > 1 && v < P && checkDigit(v) === code % 10 ? v : 0;
}
const mask = (seed, key, n) => hash(`${seed}/${key}/${n}`) % 10000;
const seal = (value, seed, key, n) => String((value + mask(seed, key, n)) % 10000).padStart(4, '0');
const unseal = (code, seed, key, n) => (+code - mask(seed, key, n) + 10000) % 10000;
// สถานที่ 16 แห่งของบัตรชุดที่ n ทุกเครื่องคำนวณได้เหมือนกัน
const placesOf = (seed, n) => PLACES.map((p, i) => [hash(`${seed}:${n}:${i}`), p]).sort((a, b) => a[0] - b[0]).slice(0, SHOWN).map(x => x[1]);

/* ---------- ภาพ ---------- */
const bag = (c, eyes) => `<path d="M42 26V10q0-6 6-6h24q6 0 6 6v16" fill="none" stroke="#3b0d2f" stroke-width="6"/>
  <rect x="8" y="24" width="104" height="82" rx="14" fill="${COLORS[c]}" stroke="#3b0d2f" stroke-width="4"/>
  <path d="M90 26h8q12 0 12 12v54q0 12-12 12h-8z" fill="#3b0d2f" opacity=".16"/>
  <path d="M30 26v78M90 26v78" stroke="#3b0d2f" stroke-width="4"/>
  ${eyes ? '<rect x="35" y="46" width="50" height="26" rx="8" fill="#3b0d2f"/><g class="peek"><circle cx="49" cy="59" r="8" fill="#d9f45a"/><circle cx="71" cy="59" r="8" fill="#d9f45a"/><circle cx="50" cy="59" r="3.5" fill="#3b0d2f"/><circle cx="72" cy="59" r="3.5" fill="#3b0d2f"/></g>'
    : '<path d="M44 58h32" stroke="#3b0d2f" stroke-width="5" stroke-linecap="round"/>'}
  <circle cx="28" cy="110" r="6" fill="#3b0d2f"/><circle cx="92" cy="110" r="6" fill="#3b0d2f"/>`;
const bagSvg = (c, eyes) => `<svg class="bag${eyes ? ' pop' : ''}" viewBox="0 0 120 118" aria-hidden="true">${bag(c, eyes)}</svg>`;
$('scene').innerHTML = `<path d="M0 0h1200v330H0z" fill="#ff86b4"/>
  <path d="M0 0h1200v70H0z" fill="#ff9dc3"/>
  <g fill="#ffd3e3"><path d="M90 0h170l-60 230H30zM470 0h170l-60 230H410zM850 0h170l-60 230H790z"/></g>
  <path d="M0 230h1200v100H0z" fill="#f2609a"/><path d="M0 262h1200v68H0z" fill="#3b0d2f"/>
  <path d="M0 262h1200" stroke="#d9f45a" stroke-width="8" stroke-dasharray="60 26"/>
  ${[[0, 60, 1.15], [3, 215, 1.4], [1, 400, 1.05], [5, 545, 1.75], [6, 780, 1.15], [7, 935, 1.4], [4, 1115, 1.05]]
    .map(([c, x, k]) => `<g transform="translate(${x} ${262 - 116 * k}) scale(${k})">${bag(c, c === 5)}</g>`).join('')}`;

/* ---------- สถานะโต๊ะ ----------
   people: ช่องคนเล่น 8 ช่อง {name, code, score} ช่องที่ชื่อว่างคือไม่มีคน
   phase: start, pass, cards, talk, accuse, guess, result, end */
const blank = () => ({
  seed: Array.from({ length: 5 }, () => rand(36).toString(36)).join(''), secret: newSecret(), solo: false, mins: 6,
  people: Array.from({ length: MAX }, () => ({ name: '', code: '', score: 0 })),
  phase: 'start', n: 0, played: 0, last: SET, used: [], log: []
});
let s = null;
const playing = () => s.people.map((p, i) => i).filter(i => s.people[i].name && (s.solo || s.people[i].code));
const nameOf = i => s.people[i].name;
const guest = () => { const m = /^#([a-z0-9]{5})-(\d{1,3})$/.exec(location.hash); return m && +m[2] > 1 && +m[2] < P ? { seed: m[1], pub: +m[2] } : null; };
const link = () => {
  const here = /(^|\.)github\.io$|^localhost$/.test(location.hostname) ? location.href.split('#')[0] : HOME;
  return `${here}#${s.seed}-${pow(G, s.secret)}`;
};
const inGame = ['cards', 'talk', 'accuse', 'guess', 'result'];

function show() {
  const g = guest(), phase = g ? 'phone' : s.phase;
  for (const id of ['start', 'pass', 'end', 'phone']) $(id).hidden = phase !== id;
  $('game').hidden = !inGame.includes(phase);
  if (phase === 'phone') showPhone(g);
  if (phase === 'start') showStart();
  if (phase === 'pass') showPass();
  if (phase === 'end') showEnd();
  if (inGame.includes(phase)) showGame();
}
const commit = () => { save(KEY, s); show(); };
const go = phase => { s.phase = phase; commit(); scrollTo(0, 0); };

/* ---------- เริ่ม ---------- */
$('people').innerHTML = Array.from({ length: MAX }, (_, i) => `<div class="person">${bagSvg(i)}
  <input data-f="name" data-i="${i}" id="name${i}" maxlength="14" autocomplete="off" aria-label="ชื่อคนที่ ${i + 1}" placeholder="คนที่ ${i + 1}${i < MIN ? '' : ' (ถ้ามี)'}">
  <input class="code" data-f="code" data-i="${i}" id="code${i}" maxlength="4" inputmode="numeric" autocomplete="off" aria-label="เลขเช็กอินคนที่ ${i + 1}" placeholder="เช็กอิน"></div>`).join('');
function showStart() {
  $('form').className = s.solo ? 'solo' : '';
  $('linkBox').hidden = s.solo;
  $('mNet').setAttribute('aria-pressed', !s.solo);
  $('mOne').setAttribute('aria-pressed', s.solo);
  $('whoHead').textContent = s.solo ? 'ใครเล่นบ้าง' : 'ใครเล่นบ้าง พร้อมเลขเช็กอิน';
  $('link').value = link();
  $('mins').value = s.mins;
  for (const x of $('people').querySelectorAll('input')) if (x !== document.activeElement) x.value = s.people[x.dataset.i][x.dataset.f];
}
$('people').oninput = e => {
  const { i, f } = e.target.dataset, p = s.people[i];
  if (f === 'code') e.target.value = e.target.value.replace(/\D/g, '');
  p[f] = e.target.value.trim();
  if (f === 'name' && !p.name) p.score = 0;
  $('msg').textContent = '';
  save(KEY, s);
};
$('mins').onchange = () => { s.mins = +$('mins').value; save(KEY, s); };
$('mNet').onclick = () => { s.solo = false; $('msg').textContent = ''; commit(); };
$('mOne').onclick = () => { s.solo = true; $('msg').textContent = ''; commit(); };
$('copyLink').onclick = async () => {
  try { await navigator.clipboard.writeText($('link').value); $('linkMsg').textContent = 'คัดลอกแล้ว วางในแชตห้องเสียงได้เลย'; }
  catch { $('link').select(); $('linkMsg').textContent = 'กดคัดลอกจากช่องลิงก์ได้เลย'; }
};
function problem() {
  const named = s.people.filter(p => p.name);
  if (named.length < MIN) return `ใส่ชื่ออย่างน้อย ${MIN} คนก่อนนะ`;
  if (new Set(named.map(p => p.name)).size < named.length) return 'มีชื่อซ้ำกัน เติมอะไรให้แยกออกหน่อยนะ';
  if (s.solo) return '';
  if (s.people.some(p => !p.name && p.code)) return 'มีเลขเช็กอินที่ยังไม่มีชื่อ';
  for (const p of named) {
    if (!p.code) return `ยังขาดเลขเช็กอินของ ${p.name}`;
    if (!fromCode(p.code)) return `เลขเช็กอินของ ${p.name} ไม่ถูกต้อง ลองให้อ่านอีกที`;
  }
  const twin = named.find((p, i) => named.findIndex(q => q.code === p.code) < i);
  return twin ? `เลขเช็กอินของ ${twin.name} ซ้ำกับเพื่อน ให้กดขอเลขใหม่ในมือถือ` : '';
}
$('form').onsubmit = e => {
  e.preventDefault();
  $('msg').textContent = problem();
  if (!$('msg').textContent) deal();
};

/* ---------- แจกบัตร ---------- */
function deal() {
  s.n++;
  const seats = playing(), list = placesOf(s.seed, s.n);
  const fresh = list.map((p, i) => i).filter(i => !s.used.includes(list[i]));
  s.place = pick(fresh.length ? fresh : list.map((p, i) => i));
  s.used.push(list[s.place]);
  if (s.used.length > PLACES.length / 2) s.used.shift();
  s.seats = seats;
  s.spy = pick(seats);
  s.first = pick(seats);
  s.ask = rand(ASKS.length);
  s.left = s.mins * 60000;
  s.ends = 0;
  s.turn = 0;
  s.accused = s.guess = s.won = null;
  passOpen = false;
  go(s.solo ? 'pass' : 'cards');
}
const face = (value, list) => value === SPY
  ? '<p>คุณคือ</p><p class="big">สายลับ</p><p>ยังไม่รู้ว่าเพื่อนอยู่ที่ไหน ฟังให้ดีแล้วทำเนียนไว้</p>'
  : `<p>คุณอยู่ที่</p><p class="big">${esc(list[value])}</p><p>มีคนหนึ่งไม่ได้อยู่ที่นี่ ตอบให้เนียน อย่าให้เขาเดาออก</p>`;
const closed = '<p class="big">บัตรลับ</p><p>เช็กก่อนว่าไม่มีใครเห็นจอ</p>';

let passOpen = false;
function showPass() {
  const seat = s.seats[s.turn];
  $('passHead').textContent = passOpen ? `บัตรของ ${nameOf(seat)}` : `ส่งเครื่องให้ ${nameOf(seat)}`;
  $('passBag').innerHTML = bagSvg(seat);
  $('passCard').innerHTML = passOpen ? face(seat === s.spy ? SPY : s.place, placesOf(s.seed, s.n)) : closed;
  $('passBtn').textContent = passOpen ? 'จำได้แล้ว ซ่อนบัตร' : `ฉันคือ ${nameOf(seat)} ดูบัตร`;
}
$('passBtn').onclick = () => {
  if (!passOpen) { passOpen = true; showPass(); return; }
  passOpen = false;
  s.turn++;
  if (s.turn < s.seats.length) commit(); else { startClock(); go('talk'); }
};

/* ---------- เล่นหนึ่งรอบ ---------- */
const startClock = () => { s.ends = Date.now() + s.left; };
const stopClock = () => { if (s.ends) { s.left = Math.max(0, s.ends - Date.now()); s.ends = 0; } };
const remain = () => s.ends ? Math.max(0, s.ends - Date.now()) : s.left;
function tick() {
  if (!s || s.phase !== 'talk') return;
  const t = Math.ceil(remain() / 1000), up = t === 0;
  $('clock').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  if (up !== $('stage').classList.contains('up')) {
    $('stage').classList.toggle('up', up);
    $('head').textContent = up ? 'หมดเวลา ชี้ตัวได้เลย' : `${nameOf(s.first)} เริ่มถามก่อน`;
  }
}
setInterval(tick, 250);

const TEXT = {
  cards: () => ['รับบัตรลับในมือถือ', 'ใส่เลขใต้ชื่อตัวเองในมือถือ เห็นครบทุกคนแล้วค่อยเริ่ม ถ้าขึ้นว่าเลขไม่ตรง กดแก้คนเล่นเพื่อเช็กเลขเช็กอิน'],
  talk: () => [`${nameOf(s.first)} เริ่มถามก่อน`, 'ถามใครก็ได้หนึ่งข้อ คนตอบได้ถามคนต่อไป'],
  accuse: () => ['ใครคือสายลับ', 'นับ 1 2 3 แล้วพูดชื่อพร้อมกัน กดชื่อที่เสียงเยอะที่สุด'],
  guess: () => s.accused === null
    ? ['สายลับขอทาย', `${nameOf(s.spy)} เผยตัวแล้ว ทายมาหนึ่งที่ เพื่อนๆ อยู่ที่ไหน`]
    : [`จับได้แล้ว ${nameOf(s.spy)} คือสายลับ`, 'แก้ตัวได้หนึ่งครั้ง เพื่อนๆ อยู่ที่ไหน'],
  result: () => {
    const at = placesOf(s.seed, s.n), spy = nameOf(s.spy);
    const why = s.guess === null ? `ชี้ผิดคน ${nameOf(s.accused)} บริสุทธิ์ สายลับตัวจริงคือ ${spy}`
      : s.won ? `${spy} ทายถูกเป๊ะ` : `${spy} ทายว่า ${at[s.guess]} ไม่ใช่นะ`;
    return [`ทุกคนอยู่ที่ ${at[s.place]}`, `${why} ${s.won ? `${spy} ได้ 2 แต้ม` : 'เพื่อนๆ ได้คนละ 1 แต้ม'}`];
  }
};
const btn = (id, text, main) => `<button data-a="${id}"${main ? ' class="main"' : ''}>${text}</button>`;
function showGame() {
  const p = s.phase, done = p === 'result', [head, say] = TEXT[p]();
  const list = placesOf(s.seed, s.n);
  $('rno').textContent = `รอบ ${s.played + (done ? 0 : 1)} จาก ${s.last}`;
  $('pts').textContent = s.solo ? '' : `บัตรชุดที่ ${s.n}`;
  $('edit').hidden = p !== 'cards' && !done;
  $('stage').classList.remove('up');
  $('clock').hidden = $('ask').hidden = p !== 'talk';
  $('head').textContent = head;
  $('say').textContent = say;
  $('q').textContent = `ลองถามว่า “${ASKS[s.ask]}”`;
  $('act').innerHTML = {
    cards: () => btn('begin', 'ทุกคนเห็นบัตรแล้ว เริ่มเลย', 1),
    talk: () => btn('accuse', 'ชี้ตัวสายลับ', 1) + btn('guess', 'ฉันคือสายลับ ขอทาย') + btn('pause', s.ends ? 'พักเวลา' : 'เดินเวลาต่อ') + btn('redeal', 'บัตรหลุด แจกใหม่'),
    accuse: () => btn('back', 'ยังไม่แน่ใจ คุยต่อ'),
    guess: () => s.accused === null ? btn('back', 'กดพลาด คุยต่อ') : '',
    result: () => btn('next', s.played >= s.last ? 'ดูผลทั้งเซต' : 'รอบต่อไป', 1)
  }[p]();
  $('belt').innerHTML = s.seats.map(i => {
    const n = esc(nameOf(i)), seen = i === s.spy && (done || p === 'guess');
    return `<li>${bagSvg(i, seen)}${p === 'accuse' ? `<button data-i="${i}">${n}</button>` : n}${
      p === 'cards' ? `<b>${seal(i === s.spy ? SPY : s.place, s.seed, pow(fromCode(s.people[i].code), s.secret), s.n)}</b>` : ''}${
      done ? `<br>${s.people[i].score} แต้ม` : ''}</li>`;
  }).join('');
  $('placeWrap').hidden = p === 'cards' || p === 'accuse';
  $('placeTip').textContent = p === 'guess' ? 'แตะสถานที่ที่สายลับทาย' : done ? '' : 'รอบนี้เป็นที่ใดที่หนึ่งใน 16 แห่งนี้';
  $('places').innerHTML = list.map((x, i) => `<li><button data-i="${i}"${p === 'guess' ? '' : ' disabled'}${done && i === s.place ? ' class="hit"' : ''}>${esc(x)}</button></li>`).join('');
  tick();
}
function finish(spyWins) {
  s.won = spyWins;
  for (const i of s.seats) if (spyWins ? i === s.spy : i !== s.spy) s.people[i].score += spyWins ? 2 : 1;
  s.played++;
  s.log.push([placesOf(s.seed, s.n)[s.place], nameOf(s.spy), spyWins]);
  go('result');
}
const ACT = {
  begin() { startClock(); go('talk'); },
  accuse() { stopClock(); go('accuse'); },
  guess() { stopClock(); s.accused = null; go('guess'); },
  back() { startClock(); go('talk'); },
  pause() { if (s.ends) stopClock(); else startClock(); commit(); },
  redeal: () => deal(),
  next() { if (s.played >= s.last) go('end'); else deal(); }
};
// ปุ่มที่ย้อนไม่ได้ต้องแตะสองครั้ง
const armed = new WeakMap();
function sure(b, act) {
  if (armed.has(b)) { clearTimeout(armed.get(b)[0]); b.textContent = armed.get(b)[1]; armed.delete(b); act(); return; }
  const old = b.textContent;
  b.textContent = 'แตะอีกครั้งเพื่อยืนยัน';
  armed.set(b, [setTimeout(() => { b.textContent = old; armed.delete(b); }, 3000), old]);
}
$('act').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  // "ขอทาย" เผยตัวสายลับบนจอทันที กดพลาดแล้วรอบเสีย
  if (b.dataset.a === 'guess' || b.dataset.a === 'redeal') sure(b, ACT[b.dataset.a]); else ACT[b.dataset.a]();
};
$('belt').onclick = e => {
  const b = e.target.closest('button');
  if (!b || s.phase !== 'accuse') return;
  sure(b, () => {
    s.accused = +b.dataset.i;
    if (s.accused === s.spy) go('guess'); else finish(true);
  });
};
$('places').onclick = e => {
  const b = e.target.closest('button');
  if (!b || s.phase !== 'guess') return;
  sure(b, () => { s.guess = +b.dataset.i; finish(s.guess === s.place); });
};
$('another').onclick = () => { s.ask = (s.ask + 1 + rand(ASKS.length - 1)) % ASKS.length; commit(); };
$('edit').onclick = () => go('start');
function fresh() {
  const old = s;
  s = blank();
  s.solo = old.solo;
  s.mins = old.mins;
  s.people.forEach((p, i) => { p.name = old.people[i].name; });
  $('msg').textContent = $('linkMsg').textContent = '';
  go('start');
}
$('restart').onclick = e => sure(e.currentTarget, fresh);
$('fresh').onclick = fresh;

/* ---------- จบเซต ---------- */
const ranked = () => s.people.filter(p => p.name).sort((a, b) => b.score - a.score);
const winners = () => ranked().filter((p, i, a) => p.score === a[0].score).map(p => p.name);
function showEnd() {
  const w = winners();
  $('verdict').textContent = w.length === s.people.filter(p => p.name).length ? 'เสมอกันหมด เนียนเท่ากันทุกคน' : `${w.join(' กับ ')} เนียนที่สุดในกลุ่ม`;
  $('rank').innerHTML = ranked().map(p => `<li><span>${esc(p.name)}</span><span>${p.score} แต้ม</span></li>`).join('');
  $('log').innerHTML = s.log.map(([at, spy, won]) => `<li>${esc(at)} สายลับคือ ${esc(spy)} ${won ? 'รอดไปได้' : 'โดนจับ'}</li>`).join('');
  $('copied').textContent = '';
}
$('more').onclick = () => { s.last += SET; deal(); };
$('copy').onclick = async () => {
  const text = `สายลับนากามะ จบเซตแล้ว!\n${ranked().map(p => `${p.name} ${p.score} แต้ม`).join('\n')}\nรอบหน้าใครอยากลองเป็นสายลับบ้าง`;
  try { await navigator.clipboard.writeText(text); $('copied').textContent = 'คัดลอกแล้ว วางใน Discord ได้เลย'; }
  catch { $('copied').textContent = text; }
};

/* ---------- มือถือผู้เล่น ---------- */
let me = null, open = false;
function showPhone(g) {
  if (!me || me.seed !== g.seed) {
    const m = load(MINE);
    me = m && m.seed === g.seed ? m : { seed: g.seed, secret: newSecret(), n: 0, value: null, cut: [] };
    open = false;
    save(MINE, me);
  }
  const has = me.value !== null, list = placesOf(me.seed, me.n);
  $('myCode').textContent = toCode(pow(G, me.secret));
  $('checkin').hidden = has;
  $('reroll').hidden = has;
  $('card').hidden = !has;
  $('card').style.display = has ? 'grid' : 'none';
  if (!has) return;
  $('cardFace').innerHTML = `<p class="small">บัตรชุดที่ ${me.n}</p>${open ? face(me.value, list) : closed}`;
  $('look').textContent = open ? 'ซ่อนบัตร' : 'ดูบัตร';
  $('myPlaces').innerHTML = list.map((x, i) => `<li><button data-i="${i}"${me.cut.includes(i) ? ' class="cut"' : ''}>${esc(x)}</button></li>`).join('');
}
$('entry').onsubmit = e => {
  e.preventDefault();
  const g = guest(), code = $('cardCode').value.trim();
  if (!/^\d{4}$/.test(code)) { $('phoneMsg').textContent = 'เลขบัตรมี 4 ตัว อยู่ใต้ชื่อคุณบนจอที่แชร์'; return; }
  const key = pow(g.pub, me.secret);
  // ลองบัตรชุดถัดไปก่อน แล้วไล่ชุดหลังจากนั้น เผื่อพักไปบางรอบ
  // แล้วค่อยย้อนหลัง เผื่อใส่ซ้ำหรือเคยพิมพ์ผิดแล้วบังเอิญตรงกับชุดที่ยังไม่แจก
  const tries = Array.from({ length: AHEAD }, (_, i) => me.n + 1 + i)
    .concat(Array.from({ length: Math.min(me.n, AHEAD + 1) }, (_, i) => me.n - i));
  const n = tries.find(k => unseal(code, g.seed, key, k) <= SPY);
  if (!n) { $('phoneMsg').textContent = 'เลขไม่ตรงกับเครื่องนี้ เช็กว่าเป็นเลขใต้ชื่อคุณ และคนแชร์จอใส่เลขเช็กอินของคุณถูก'; showCheckin(); return; }
  if (n !== me.n) me.cut = [];
  me.n = n;
  me.value = unseal(code, g.seed, key, n);
  open = false;
  save(MINE, me);
  $('cardCode').value = '';
  $('cardCode').blur();
  $('phoneMsg').textContent = 'ได้บัตรแล้ว รอบหน้าใส่เลขใหม่ที่ช่องนี้';
  showPhone(g);
};
const showCheckin = () => { $('checkin').hidden = false; };
$('cardCode').oninput = e => { e.target.value = e.target.value.replace(/\D/g, ''); };
$('look').onclick = () => { open = !open; showPhone(guest()); };
$('myPlaces').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  const i = +b.dataset.i;
  me.cut = me.cut.includes(i) ? me.cut.filter(x => x !== i) : [...me.cut, i];
  save(MINE, me);
  showPhone(guest());
};
$('reroll').onclick = () => { me.secret = newSecret(); save(MINE, me); showPhone(guest()); };
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  if (open && guest()) { open = false; showPhone(guest()); }
  if (passOpen && s.phase === 'pass') { passOpen = false; showPass(); }
});
addEventListener('hashchange', () => { open = false; show(); scrollTo(0, 0); });

const saved = load(KEY);
s = saved && Array.isArray(saved.people) && saved.phase ? saved : blank();
save(KEY, s);
show();
}
