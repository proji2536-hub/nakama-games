// ห้องออนไลน์แบบไม่ต้องมีบัญชี: ต่อตรงระหว่างเครื่องด้วย WebRTC ผ่าน PeerJS
// ทุกเครื่องต่อกับหัวห้อง แล้วส่ง "สถานะล่าสุดของตัวเอง" หากัน (รูปแบบเดียวกับที่ net.js ใช้)
(function () {
  if (!window.Peer) return;
  const PREFIX = 'takraw-puan-', QUIET = 4000, MAX = 12;
  const opt = Object.assign({ debug: 0 }, window.PEER_OPTIONS || {});
  let peer = null, role = '', gen = 0, mine = {}, seq = 0, timer = 0, beat = 0, tries = 0;
  const conns = new Map(), others = new Map(), subs = [];
  let list = [];
  const me = () => peer && peer.id || 'me';
  function rebuild() {
    list = [{ peer: me(), sameTab: true, presence: mine }, ...[...others].map(([id, o]) => ({ peer: id, sameTab: false, presence: o.data }))];
    subs.forEach(f => f({ peers: list }));
  }
  function flush() {
    timer = 0; const m = { n: ++seq, p: mine };
    conns.forEach(c => { try { if (c.open && !(c.dataChannel && c.dataChannel.bufferedAmount > 16000)) c.send(m); } catch (e) {} });
  }
  function wire(c, g) {
    const id = c.peer;
    c.on('open', () => { if (g !== gen) return c.close(); const old = conns.get(id); conns.set(id, c); if (old && old !== c) old.close(); others.delete(id); flush(); });
    c.on('data', m => {
      if (g !== gen || conns.get(id) !== c || !m || typeof m.n !== 'number' || !m.p || typeof m.p !== 'object') return;
      const o = others.get(id); if (o && m.n <= o.n) return; // ของเก่าที่มาช้า
      const p = Object.assign({}, m.p); if (role === 'host') delete p.host; // เพื่อนอ้างเป็นหัวห้องไม่ได้
      others.set(id, { n: m.n, data: p, at: performance.now() }); rebuild();
    });
    const drop = () => { if (g !== gen || conns.get(id) !== c) return; conns.delete(id); others.delete(id); rebuild(); };
    c.on('close', drop); c.on('error', drop);
  }
  function close() {
    gen++; role = ''; clearInterval(beat); clearTimeout(timer); timer = 0; const old = peer; peer = null;
    conns.clear(); others.clear(); mine = {}; if (old) old.destroy(); rebuild();
  }
  function open(id, fail, ready) {
    const g = ++gen; peer = id ? new Peer(id, opt) : new Peer(opt); let up = false;
    const wait = setTimeout(() => { if (g === gen && !up) fail('server'); }, 12000);
    peer.on('open', () => { if (g !== gen) return; clearTimeout(wait); if (up) return; up = true; rebuild(); ready(g); });
    peer.on('disconnected', () => setTimeout(() => { if (g === gen && peer && peer.disconnected && !peer.destroyed) peer.reconnect(); }, 2000));
    peer.on('error', e => {
      if (g !== gen) return;
      if (e.type === 'peer-unavailable') { if (role === 'guest' && !others.size && tries < 2) fail('noroom'); return; }
      if (!up) { clearTimeout(wait); fail(e.type === 'unavailable-id' ? 'taken' : e.type === 'browser-incompatible' ? 'browser' : 'server'); }
    });
    beat = setInterval(() => {
      const t = performance.now(); let ch = false; others.forEach((o, k) => { if (t - o.at > QUIET) { others.delete(k); ch = true; } });
      if (ch) rebuild(); flush();
    }, 1000);
  }
  window.WebRoom = {
    web: true, peers: () => list, onPeers(f) { subs.push(f); },
    async presence(patch) { for (const k in patch) if (patch[k] === null) delete mine[k]; else mine[k] = patch[k]; mine = Object.assign({}, mine); rebuild(); if (role && !timer) timer = setTimeout(flush, 15); },
    host(code, fail, ok) {
      close(); role = 'host';
      open(PREFIX + code.toLowerCase(), fail, g => { peer.on('connection', c => { if (conns.size >= MAX) return c.on('open', () => c.close()); wire(c, g); }); ok(); });
    },
    enter(code, fail) {
      close(); role = 'guest'; tries = 0;
      open('', fail, g => {
        const target = PREFIX + code.toLowerCase();
        const dial = () => { if (g !== gen || !peer) return; tries++; if (!peer.disconnected) wire(peer.connect(target, { reliable: false, serialization: 'json' }), g); };
        dial();
        const again = setInterval(() => { if (g !== gen) return clearInterval(again); if (!others.size && tries < 40) dial(); }, 6000);
        setTimeout(() => { if (g === gen && !others.size && tries < 4) fail('blocked'); }, 20000);
      });
    },
    close
  };
  rebuild();
})();
