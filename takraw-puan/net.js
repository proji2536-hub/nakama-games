// โหมดออนไลน์: เครื่องหัวห้องคำนวณเกม เพื่อนส่งตำแหน่งเรือของตัวเองมา แล้วเดาลูกล่วงหน้าเท่าความหน่วงของเน็ต
// ทุกอย่างส่งผ่าน presence (สถานะล่าสุดเสมอ ข้อความหล่นได้ไม่เป็นไร)
(function () {
  const { P } = Sim, r3 = v => Math.round(v * 1000) / 1000, num = (v, a, b) => typeof v === 'number' && v === v ? Math.max(a, Math.min(b, v)) : 0;
  const now = () => performance.now();
  const N = window.Net = { room: null, state: 'wait', role: '', code: '', nick: '', seats: ['', '', '', ''], names: {}, want: -1, rtt: 0, onchange() {} };
  let api, evs = [], evId = 0, lastEv = 0, sendT = 0, seen = {}, stamp = {}, snapN = 0, gotN = -1, lostAt = 0, seatsAt = '';

  N.init = async a => {
    api = a;
    try { N.room = window.claude && claude.use ? await claude.use('room') : window.WebRoom || null; } catch (e) { N.room = null; }
    N.state = N.room ? 'ready' : 'none'; N.web = !!(N.room && N.room.web);
    if (N.room) N.room.onPeers(() => { if (!N.role) N.onchange(); }, () => { N.state = 'none'; if (N.role) N.leave('ต่อห้องไม่ได้แล้ว'); N.onchange(); });
    N.onchange();
  };
  const peers = () => N.room ? N.room.peers() : [], put = o => { if (N.room) N.room.presence(o).catch(() => {}); };
  const me = () => { const p = peers().find(p => p.sameTab); return p ? p.peer : ''; };
  const name = v => typeof v === 'string' && v.trim() ? v.trim().slice(0, 12) : 'เพื่อน';
  N.me = me;
  N.rooms = () => peers().filter(p => !p.sameTab && p.presence.host === 1 && typeof p.presence.room === 'string').map(p => ({ code: p.presence.room.slice(0, 6), nick: name(p.presence.nick) }));
  const reset = () => { evs = []; evId = lastEv = 0; seen = {}; stamp = {}; gotN = -1; lostAt = 0; N.seats = ['', '', '', '']; N.names = {}; N.want = -1; N.rtt = 0; seatsAt = ''; };
  N.host = nick => { reset(); N.role = 'host'; N.nick = nick; N.code = Array.from({ length: N.web ? 5 : 4 }, () => 'ACDEFHJKLMNPRTUVWXY'[Math.floor(Math.random() * 19)]).join(''); N.up = !N.web; if (N.web) { const c = N.code; N.room.host(c, fail(c), () => { if (N.code === c) { N.up = true; N.onchange(); } }); }
    put({ host: 1, room: N.code, nick }); N.onchange(); };
  const WHY = { noroom: 'ไม่เจอห้องนี้ เช็กรหัสอีกที หรือให้หัวห้องเปิดหน้าเกมค้างไว้', blocked: 'ต่อกับหัวห้องไม่ติด ลองสลับ Wi-Fi กับเน็ตมือถือแล้วเข้าใหม่', server: 'ต่อระบบห้องไม่ได้ เช็กเน็ตแล้วลองใหม่', taken: 'รหัสห้องชนกัน กดสร้างใหม่อีกครั้ง', browser: 'เบราว์เซอร์นี้เล่นออนไลน์ไม่ได้ ลองเปิดด้วย Safari หรือ Chrome' };
  const fail = code => k => { if (N.role && N.code === code) N.leave(WHY[k]); };
  N.join = (code, nick) => { reset(); N.role = 'guest'; N.nick = nick; N.code = code; if (N.web) N.room.enter(code, fail(code)); put({ host: 0, room: code, nick, want: -1 }); N.onchange(); };
  N.leave = why => { if (!N.role) return; N.role = ''; N.code = ''; put({ host: null, room: null, want: null, i: null, s: null }); if (N.web) N.room.close(); reset(); api.left(why || ''); };
  N.setWant = s => { N.want = s; put({ want: s }); };
  N.label = s => { const p = N.seats[s]; return p ? N.names[p] || 'เพื่อน' : ''; };
  N.newGame = () => { evs = []; evId = 0; stamp = {}; };
  N.event = e => { evs.push([++evId, e.type, e.side === undefined ? -1 : e.side, r3(e.x || 0), r3(e.z || 0), r3(e.sp || 0), e.corner || 0]); if (evs.length > 16) evs.shift(); };

  /* ---- หัวห้อง ---- */
  N.hostSync = (g, stage, cfg) => {
    const here = peers().filter(p => !p.sameTab && p.presence.room === N.code && !p.presence.host), t = now();
    for (const p of here) { seen[p.peer] = t; N.names[p.peer] = name(p.presence.nick); }
    N.seats = N.seats.map((p, s) => p && t - (seen[p] || 0) < 3000 && !cfg.humans[s] ? p : '');
    if (stage !== 'play') for (const p of here) {
      const cur = N.seats.indexOf(p.peer), w = p.presence.want, free = s => s >= 0 && s < 4 && !cfg.humans[s] && !N.seats[s];
      if (Number.isInteger(w) && w !== cur && free(w)) { if (cur >= 0) N.seats[cur] = ''; N.seats[w] = p.peer; }
      else if (cur < 0) { const f = [1, 2, 3, 0].find(free); if (f !== undefined) N.seats[f] = p.peer; }
    }
    const k = N.seats.join() + JSON.stringify(N.names); if (k !== seatsAt) { seatsAt = k; N.onchange(); }
    // ใครหลุดกลางเกม บอทเล่นแทน
    if (stage === 'play') for (const sh of g.ships) if (sh.remote && !N.seats.includes(sh.remote)) { sh.remote = ''; sh.human = false; }
  };
  N.remoteInput = (g, out) => {
    for (const sh of g.ships) if (sh.remote) {
      const p = peers().find(p => p.peer === sh.remote), i = p && p.presence.i;
      if (!Array.isArray(i) || i[6] !== g.gid) continue;
      const st = stamp[sh.remote] || (stamp[sh.remote] = { c: -1, k: 0 });
      out[sh.s] = { dir: Math.sign(num(i[0], -1, 1)), boost: !!i[1], kick: false };
      if (i[5] !== st.c) {
        st.c = i[5]; st.at = now(); sh.pos = num(i[3], -P.shipMax, P.shipMax); sh.v = num(i[4], -P.boostSpeed, P.boostSpeed);
        if (typeof i[2] === 'number' && i[2] > st.k) { st.k = i[2]; sh.cool = 0; out[sh.s].kick = true; }
      }
    }
  };
  N.hostSend = (dt, g, stage, count, cfg, wins, force) => {
    sendT += dt; if (sendT < 1 / 30 && !force) return; sendT = 0;
    const echo = {}; for (const k in stamp) if (stamp[k].at) echo[k] = [stamp[k].c, Math.round(now() - stamp[k].at)];
    put({ host: 1, room: N.code, nick: N.nick, s: {
      n: ++snapN, st: stage, c: r3(Math.max(0, count)), gid: g.gid || 0, cfg: [cfg.arena, cfg.level, cfg.score], loc: cfg.humans.map(h => h ? 1 : 0), seats: N.seats, names: N.names, wins, echo,
      t: r3(g.t), spin: r3(g.spin), win: g.winner,
      b: g.balls.map(b => [b.id, r3(b.x), r3(b.z), r3(b.vx), r3(b.vz), b.hits, b.last, b.kickedBy || '', b.out]),
      w: g.warns.map(w => [w.c, r3(w.t)]),
      p: g.ships.map(s => [r3(s.pos), r3(s.v), s.score, s.alive ? 1 : 0, r3(s.kick), s.kicks, s.dir || 0, s.boost ? 1 : 0, s.remote || (s.human ? 'L' : ''), r3(Math.max(0, s.cool))]),
      e: evs } });
  };

  /* ---- เพื่อนที่เข้าห้อง ---- */
  const bad = s => !s || !Array.isArray(s.b) || !Array.isArray(s.p) || s.p.length !== 4 || !Array.isArray(s.cfg) || !Array.isArray(s.e) || !Array.isArray(s.w) || !Array.isArray(s.seats) || !Sim.ARENAS[s.cfg[0]] || s.b.length > 8;
  N.guestSync = () => {
    const h = peers().find(p => p.presence.host === 1 && p.presence.room === N.code);
    if (!h) { lostAt = lostAt || now(); if (now() - lostAt > (N.web ? (N.snap ? 12000 : 25000) : 5000)) N.leave('หัวห้องออกไปแล้ว'); return; }
    lostAt = 0; const s = h.presence.s; if (bad(s) || s.n === gotN) return; gotN = s.n;
    N.seats = s.seats.slice(0, 4).map(String); N.names = {}; for (const k in s.names || {}) N.names[k] = name(s.names[k]);
    N.snap = s; const ec = s.echo && s.echo[me()]; if (Array.isArray(ec)) { const r = num(now() - ec[0] - ec[1], 0, 600); N.rtt = N.rtt ? N.rtt * 0.9 + r * 0.1 : r; }
    const k = JSON.stringify([s.seats, s.names, s.cfg, s.st, s.loc]); if (k !== seatsAt) { seatsAt = k; api.lobby(s); }
    api.snap(s);
  };
  // เอาสถานะจากหัวห้องมาทับ แล้วเดินเวลาไปข้างหน้าเท่ากับ rtt
  N.apply = (g, s, seat, inputs, dt) => {
    g.t = num(s.t, 0, 1e5); g.spin = num(s.spin, 0, 1e6); g.warns = s.w.slice(0, 4).map(w => ({ c: num(w[0], 0, 3) | 0, t: num(w[1], 0, 2) }));
    g.balls = s.b.map(b => ({ id: num(b[0], 0, 1e9), x: num(b[1], -8, 8), z: num(b[2], -8, 8), vx: num(b[3], -14, 14), vz: num(b[4], -14, 14), hits: num(b[5], 0, 1e6), last: num(b[6], -1, 3), kickedBy: String(b[7]), out: num(b[8] === undefined ? -1 : b[8], -1, 3) | 0, idle: 0 }));
    const own = seat >= 0 ? g.ships[seat] : null, keep = own && { pos: own.pos, v: own.v, kick: own.kick, cool: own.cool, kicks: own.kicks };
    s.p.forEach((q, i) => { const sh = g.ships[i]; sh.score = num(q[2], 0, 99); sh.alive = !!q[3]; if (i !== seat) { sh.pos = num(q[0], -P.shipMax, P.shipMax); sh.v = num(q[1], -13, 13); sh.kick = num(q[4], -9, 1); sh.kicks = num(q[5], 0, 1e6); sh.cool = num(q[9], 0, 3); inputs[i] = { dir: Math.sign(num(q[6], -1, 1)), boost: !!q[7] }; } });
    const n = Math.round(Math.min(N.rtt, 260) / 1000 / dt), idle = inputs.map((v, i) => i === seat ? {} : { dir: v.dir, boost: v.boost });
    for (let i = 0; i < n; i++) { Sim.step(g, idle, dt); if (own) { own.pos = keep.pos; own.v = keep.v; } }
    if (own) Object.assign(own, keep); g.events = [];
  };
  N.freshEvents = s => { const out = []; for (const e of s.e) if (Array.isArray(e) && e[0] > lastEv) { lastEv = e[0]; out.push({ type: String(e[1]), side: num(e[2], -1, 3) | 0, x: num(e[3], -8, 8), z: num(e[4], -8, 8), sp: num(e[5], 0, 14), corner: num(e[6], 0, 3) | 0 }); } return out; };
  N.guestGame = () => { lastEv = 0; };
  N.guestSend = (dt, sh, inp, gid) => { sendT += dt; if (sendT < 1 / 30 && !inp.kick) return; sendT = 0; if (sh) put({ i: [inp.dir || 0, inp.boost ? 1 : 0, sh.kicks, r3(sh.pos), r3(sh.v), Math.round(now()), gid] }); };
})();
