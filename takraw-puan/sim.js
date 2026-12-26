// กติกาและฟิสิกส์ล้วน ๆ ไม่มีภาพ  หน่วย: สนามกว้าง 10 หน่วย, เวลาเป็นวินาที
// side: 0 ล่าง, 1 บน, 2 ซ้าย, 3 ขวา   x ไปขวา, z เข้าหากล้อง
(function (root) {
  const P = {
    half: 5, corner: 1.4, ballR: 0.2,
    // ค่าที่วัดจากคลิป
    shipSpeed: 8.1, boostSpeed: 12.5, accel: 62, brake: 36, shipMax: 3.15,
    ballSpeed: 5.4, kickAdd: 4.1, ballMax: 13.3, kickR: 1.5, maxBalls: 4,
    // ค่าที่ตั้งจากความรู้สึก
    hullA: 0.95, hullB: 0.6, carry: 0.3, kickTime: 0.16,
    kickMiss: 1.4, kickHit: 0.45, // คูลดาวน์: กระแทกวืด / กระแทกโดนลูก
    spawnWarn: 0.9, goalDepth: 6.3
  };
  const ARENAS = {
    raft: { name: 'แพกลางบึง', grip: 1, bumper: 0 },
    wheel: { name: 'กังหันลม', grip: 1, bumper: 0.85 },
    ice: { name: 'ลานน้ำแข็งไส', grip: 0.2, bumper: 0 }
  };
  // top = ความเร็วเทียบกับคน, delay = เวลากว่าจะรู้ตัวว่าลูกเปลี่ยนทาง, err = กะระยะพลาด, kick = โอกาสกระแทก
  const BOT = {
    easy: { top: 0.5, delay: 0.5, err: 2.0, react: 0.3, kick: 0.06, boost: false },
    mid: { top: 0.65, delay: 0.36, err: 1.6, react: 0.22, kick: 0.18, boost: false },
    hard: { top: 0.85, delay: 0.22, err: 1.15, react: 0.14, kick: 0.4, boost: false }
  };
  const hyp = Math.hypot, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // พิกัดของฝั่ง: a = ตามแนวเส้นประตู, d = ลึกเข้าสนาม (0 ที่เส้นประตู)
  const toLocal = (s, x, z) => s === 0 ? [x, P.half - z] : s === 1 ? [x, z + P.half] : s === 2 ? [z, x + P.half] : [z, P.half - x];
  const dirLocal = (s, x, z) => s === 0 ? [x, -z] : s === 1 ? [x, z] : s === 2 ? [z, x] : [z, -x];
  const dirWorld = (s, a, d) => s === 0 ? [a, -d] : s === 1 ? [a, d] : s === 2 ? [d, a] : [-d, a];
  const toWorld = (s, a, d) => s === 0 ? [a, P.half - d] : s === 1 ? [a, d - P.half] : s === 2 ? [d - P.half, a] : [P.half - d, a];

  function create(o) {
    o = Object.assign({ score: 15, arena: 'raft', level: 'mid', humans: [true, false, false, false], rnd: Math.random }, o);
    return {
      o, arena: ARENAS[o.arena], t: 0, balls: [], warns: [], events: [], nextId: 1, spawnIn: 0.4, lastCorner: -1, winner: -1, spin: 0,
      ships: [0, 1, 2, 3].map(s => ({
        s, pos: 0, v: 0, score: o.score, alive: true, human: !!o.humans[s], kick: 0, cool: 0, kicks: 0,
        ai: { think: 0, wait: 0, target: 0, off: 0, wantKick: false, seen: -1 }
      }))
    };
  }

  function setSpeed(b, dx, dz, sp) { const l = hyp(dx, dz) || 1; b.vx = dx / l * sp; b.vz = dz / l * sp; }
  const speed = b => hyp(b.vx, b.vz);

  function bot(g, sh, dt) {
    const k = sh.skill || BOT[g.o.level], ai = sh.ai, inp = { dir: 0, boost: false, kick: false, top: k.top };
    ai.think -= dt; ai.wait -= dt;
    let best = null, bt = 9;
    for (const b of g.balls) {
      const [a, d] = toLocal(sh.s, b.x, b.z), [va, vd] = dirLocal(sh.s, b.vx, b.vz);
      if (b.out < 0 && vd < -0.3 && d > 0) { const t = Math.max(0, (d - P.hullB) / -vd); if (t < bt) { bt = t; best = { b, a: a + va * t }; } }
    }
    if (ai.think <= 0) {
      ai.think = k.react * (0.7 + g.o.rnd() * 0.6);
      if (best) {
        if (ai.seen !== best.b.id + ':' + best.b.hits) {
          ai.seen = best.b.id + ':' + best.b.hits;
          ai.wait = k.delay * (0.7 + g.o.rnd() * 0.6);
          ai.off = (g.o.rnd() + g.o.rnd() - 1) * k.err * (0.8 + speed(best.b) / 9);
          ai.wantKick = g.o.rnd() < k.kick;
        }
        if (ai.wait <= 0) ai.target = clamp(best.a + ai.off, -P.shipMax, P.shipMax);
      } else ai.target = sh.pos * 0.3;
    }
    const e = ai.target - sh.pos, stop = sh.v * Math.abs(sh.v) / (2 * P.brake * g.arena.grip);
    if (Math.abs(e - stop) > 0.16) inp.dir = Math.sign(e - stop);
    inp.boost = k.boost && Math.abs(e) > 1.6 && bt < 0.6;
    if (ai.wantKick && best && bt < 0.09) { inp.kick = true; ai.wantKick = false; }
    return inp;
  }

  function launch(g, c) {
    const sx = c & 1 ? 1 : -1, sz = c & 2 ? 1 : -1, ang = Math.atan2(-sz, -sx) + (g.o.rnd() - 0.5) * 1.0;
    g.balls.push({ id: g.nextId++, x: sx * 3.95, z: sz * 3.95, vx: Math.cos(ang) * P.ballSpeed, vz: Math.sin(ang) * P.ballSpeed, hits: 0, idle: 0, last: -1, out: -1 });
    g.events.push({ type: 'launch', corner: c });
  }

  function step(g, inputs, dt) {
    if (g.winner >= 0) return;
    g.t += dt; g.spin += dt * 1.6;
    // ปล่อยลูก: เริ่ม 1 ลูก แล้วเพิ่มเรื่อย ๆ จนครบ 4
    const want = Math.min(P.maxBalls, 1 + Math.floor(g.t / 11));
    g.spawnIn -= dt;
    if (!g.mirror && g.balls.length + g.warns.length < want && g.spawnIn <= 0) {
      let c; do c = Math.floor(g.o.rnd() * 4) & 3; while (c === g.lastCorner && g.o.rnd() < 0.8);
      g.lastCorner = c; g.warns.push({ c, t: P.spawnWarn }); g.spawnIn = 0.7;
    }
    for (const w of g.warns) w.t -= dt;
    if (!g.mirror) { for (const w of g.warns.filter(w => w.t <= 0)) launch(g, w.c); g.warns = g.warns.filter(w => w.t > 0); }

    for (const sh of g.ships) {
      if (!sh.alive) continue;
      const i = sh.human || g.mirror ? (inputs[sh.s] || {}) : bot(g, sh, dt), top = (i.boost ? P.boostSpeed : P.shipSpeed) * (i.top || 1), dir = i.dir || 0; sh.dir = dir; sh.boost = !!i.boost;
      const goal = dir * top, grip = g.arena.grip;
      const rate = (dir && sh.v * dir >= 0 && Math.abs(sh.v) <= Math.abs(goal) ? P.accel : dir && sh.v * dir < 0 ? P.accel : P.brake) * grip;
      sh.v += clamp(goal - sh.v, -rate * dt, rate * dt);
      sh.pos += sh.v * dt;
      if (Math.abs(sh.pos) > P.shipMax) { if (Math.abs(sh.v) > 5) g.events.push({ type: 'bump', side: sh.s }); sh.pos = clamp(sh.pos, -P.shipMax, P.shipMax); sh.v *= -0.2; }
      sh.cool -= dt; sh.kick -= dt;
      if (i.kick && sh.cool <= 0) { sh.kick = P.kickTime; sh.cool = P.kickMiss; sh.kicks++; g.events.push({ type: 'kick', side: sh.s }); }
    }

    const gone = new Set();
    for (const b of g.balls) {
      b.x += b.vx * dt; b.z += b.vz * dt; b.idle += dt;
      // ผ่านเส้นประตูแล้วคือเสียแต้มแน่นอน ไม่ชนอะไรอีก
      if (b.out >= 0) {
        const sh = g.ships[b.out], [a, d] = toLocal(b.out, b.x, b.z);
        if ((d < P.half - P.goalDepth || Math.abs(a) > 6) && !g.mirror) {
          gone.add(b);
          if (sh.alive && g.ships.filter(k => k.alive).length > 1) {
            sh.score--; g.events.push({ type: 'goal', side: sh.s, by: b.last, x: b.x, z: b.z });
            if (sh.score <= 0) { sh.alive = false; sh.v = 0; g.events.push({ type: 'out', side: sh.s }); }
          }
        }
        continue;
      }
      for (const sh of g.ships) {
        if (!sh.alive) {
          const [a, d] = toLocal(sh.s, b.x, b.z), [va, vd] = dirLocal(sh.s, b.vx, b.vz);
          if (d < P.ballR && vd < 0) { [b.vx, b.vz] = dirWorld(sh.s, va, -vd);[b.x, b.z] = toWorld(sh.s, a, P.ballR); g.events.push({ type: 'wall', x: b.x, z: b.z }); }
          continue;
        }
        const [a, d] = toLocal(sh.s, b.x, b.z), pa = a - sh.pos, [va, vd] = dirLocal(sh.s, b.vx, b.vz), sp = speed(b);
        // แรงผลัก: ดันลูกออกจากเรือ เร็วขึ้นทีละขั้น
        if (sh.kick > 0 && b.kickedBy !== sh.s + ':' + sh.kicks && hyp(pa, d) < P.kickR && d > 0) {
          const [wx, wz] = dirWorld(sh.s, pa * 0.8 + sh.v * 0.04, Math.max(d, 0.55));
          setSpeed(b, wx, wz, Math.min(P.ballMax, sp + P.kickAdd));
          b.kickedBy = sh.s + ':' + sh.kicks; b.hits++; b.idle = 0; b.last = sh.s; sh.cool = Math.min(sh.cool, P.kickHit);
          g.events.push({ type: 'power', side: sh.s, x: b.x, z: b.z });
          continue;
        }
        const A = P.hullA + P.ballR, B = P.hullB + P.ballR, q = (pa / A) ** 2 + (d / B) ** 2;
        if (q < 1 && d > 0) {
          let na = pa / A ** 2, nd = d / B ** 2; const nl = hyp(na, nd) || 1; na /= nl; nd /= nl;
          const f = 1 / Math.sqrt(q || 1e-6);[b.x, b.z] = toWorld(sh.s, sh.pos + pa * f, d * f);
          const rel = (va - sh.v) * na + vd * nd;
          if (rel < 0) {
            const vn = va * na + vd * nd, push = vn < 0 ? -2 * vn : -rel;
            let ra = va + push * na + sh.v * P.carry, rd = vd + push * nd;
            rd = Math.max(rd, sp * 0.3);
            const [wx, wz] = dirWorld(sh.s, ra, rd); setSpeed(b, wx, wz, sp);
            b.hits++; b.idle = 0; b.last = sh.s;
            g.events.push({ type: 'hit', side: sh.s, x: b.x, z: b.z, sp });
          }
        }
        if (toLocal(sh.s, b.x, b.z)[1] < 0) { b.out = sh.s; break; }
      }
      if (b.out >= 0) continue;
      // มุมสนามตัดเฉียง
      const lim = 2 * P.half - P.corner - P.ballR * Math.SQRT2, over = Math.abs(b.x) + Math.abs(b.z) - lim;
      if (over > 0) {
        const nx = -Math.sign(b.x) * Math.SQRT1_2, nz = -Math.sign(b.z) * Math.SQRT1_2, vn = b.vx * nx + b.vz * nz;
        b.x += nx * over * Math.SQRT1_2; b.z += nz * over * Math.SQRT1_2;
        if (vn < 0) { b.vx -= 2 * vn * nx; b.vz -= 2 * vn * nz; g.events.push({ type: 'wall', x: b.x, z: b.z }); }
      }
      if (g.arena.bumper) {
        const l = hyp(b.x, b.z), R = g.arena.bumper + P.ballR;
        if (l < R && l > 0) {
          const nx = b.x / l, nz = b.z / l, vn = b.vx * nx + b.vz * nz, sp = speed(b);
          b.x = nx * R; b.z = nz * R;
          if (vn < 0) { setSpeed(b, b.vx - 2 * vn * nx - nz * 2.2, b.vz - 2 * vn * nz + nx * 2.2, sp); g.events.push({ type: 'wall', x: b.x, z: b.z }); }
        }
      }
      // กันลูกเด้งวนไม่มีใครแตะ
      if (b.idle > 5 && !g.mirror) { b.idle = 2; const r = (g.o.rnd() - 0.5) * 1.4, c = Math.cos(r), s = Math.sin(r), x = b.vx; b.vx = x * c - b.vz * s; b.vz = x * s + b.vz * c; }
    }
    if (gone.size) g.balls = g.balls.filter(b => !gone.has(b));
    const alive = g.ships.filter(s => s.alive);
    if (alive.length <= 1 && !g.mirror) { g.winner = alive.length ? alive[0].s : 0; g.events.push({ type: 'win', side: g.winner }); }
  }
  root.Sim = { P, ARENAS, BOT, create, step, toLocal, toWorld, dirWorld, speed };
})(typeof window === 'undefined' ? globalThis : window);
