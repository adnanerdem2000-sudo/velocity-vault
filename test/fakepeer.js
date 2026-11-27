// Test için sahte PeerJS: aynı tarayıcı bağlamındaki sekmeler BroadcastChannel üzerinden "WebRTC" kurar.
(function () {
  var bc = new BroadcastChannel("vv-fake-peerjs"), peers = {};
  function Emitter() { this.h = {}; }
  Emitter.prototype.on = function (ev, f) { (this.h[ev] = this.h[ev] || []).push(f); return this; };
  Emitter.prototype.emit = function (ev, a) { (this.h[ev] || []).forEach(function (f) { try { f(a); } catch (e) { console.error(e); } }); };
  function Conn(peer, other, cid, meta) { Emitter.call(this); this.peer = other; this.cid = cid; this.metadata = meta; this.open = false; this.owner = peer; }
  Conn.prototype = Object.create(Emitter.prototype);
  Conn.prototype.send = function (d) { if (!this.open) return; bc.postMessage({ t: "data", cid: this.cid, to: this.peer, from: this.owner.id, d: JSON.parse(JSON.stringify(d)) }); };
  Conn.prototype.close = function () { if (!this.open) return; this.open = false; bc.postMessage({ t: "close", cid: this.cid, to: this.peer }); this.emit("close"); };
  function Peer(id) {
    Emitter.call(this); var self = this; this.conns = {}; this.destroyed = false;
    var want = id || ("rnd" + Math.random().toString(36).slice(2, 10)); this.id = want;
    if (id) { bc.postMessage({ t: "claim", id: id }); this.claimT = setTimeout(function () { if (self.lost) return; peers[id] = self; self.emit("open", id); }, 150); }
    else setTimeout(function () { peers[want] = self; self.emit("open", want); }, 30);
  }
  Peer.prototype = Object.create(Emitter.prototype);
  Peer.prototype.connect = function (to, opts) { var cid = "c" + Math.random().toString(36).slice(2, 9), c = new Conn(this, to, cid, opts && opts.metadata); this.conns[cid] = c; bc.postMessage({ t: "conn", cid: cid, to: to, from: this.id, meta: opts && opts.metadata }); return c; };
  Peer.prototype.destroy = function () { this.destroyed = true; var self = this; Object.keys(this.conns).forEach(function (k) { self.conns[k].close(); }); if (peers[this.id] === this) delete peers[this.id]; };
  Peer.prototype.reconnect = function () {};
  bc.onmessage = function (ev) {
    var m = ev.data;
    if (m.t === "claim") { if (peers[m.id] && !peers[m.id].destroyed) bc.postMessage({ t: "taken", id: m.id }); return; }
    if (m.t === "taken") { Object.keys(pending()).forEach(function () {}); allPeers().forEach(function (p) { if (p.id === m.id && !peers[m.id]) { p.lost = true; clearTimeout(p.claimT); p.emit("error", { type: "unavailable-id" }); } }); return; }
    var target = peers[m.to]; if (!target || target.destroyed) return;
    if (m.t === "conn") { var c = new Conn(target, m.from, m.cid, m.meta); target.conns[m.cid] = c; target.emit("connection", c); setTimeout(function () { c.open = true; c.emit("open"); bc.postMessage({ t: "ack", cid: m.cid, to: m.from }); }, 20); }
    else if (m.t === "ack") { var c2 = target.conns[m.cid]; if (c2) { c2.open = true; c2.emit("open"); } }
    else if (m.t === "data") { var c3 = target.conns[m.cid]; if (c3 && c3.open) c3.emit("data", m.d); }
    else if (m.t === "close") { var c4 = target.conns[m.cid]; if (c4 && c4.open) { c4.open = false; c4.emit("close"); } }
  };
  var created = []; function allPeers() { return created; } function pending() { return {}; }
  var Orig = Peer; window.Peer = function (id, o) { var p = new Orig(id, o); created.push(p); return p; };
})();
