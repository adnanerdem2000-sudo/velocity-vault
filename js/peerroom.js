/* Velocity Vault — claude.ai dışında (ör. GitHub Pages) çok oyunculu odalar: PeerJS (WebRTC) ile tarayıcıdan tarayıcıya.
   mp.js'in kullandığı "room" arayüzünü taklit eder: lobi (yalnız sen) + join(ad) ile adlandırılmış oda.
   Odayı ilk açan "sunucu" olur (oda kimliği sabit); katılanlar ona bağlanır, sunucu herkesin durumunu herkese dağıtır. */
(function (root) {
  "use strict";
  var PREFIX = "velocityvault-v1-";
  function label() { return "p" + Math.random().toString(36).slice(2, 10); }
  function Snapshot(self) {
    var list = [self.mePeer()];
    Object.keys(self.others).forEach(function (k) { list.push(self.others[k]); });
    return Object.freeze(list.sort(function (a, b) { return a.peer < b.peer ? -1 : 1; }));
  }
  function Base(me) {
    this.me = me; this.mine = {}; this.others = {}; this.handlers = []; this.errHandlers = []; this.snap = Object.freeze([]); this.pending = { joined: [], left: [], updated: [] }; this.scheduled = false; this.ok = true;
    this.snap = Snapshot(this);
  }
  Base.prototype.mePeer = function () { return { peer: this.me, by: null, isMe: true, sameTab: true, kind: "viewer", guest: false, presence: Object.freeze(Object.assign({}, this.mine)), updatedAt: Date.now() }; };
  Base.prototype.notify = function () {
    var self = this; if (self.scheduled) return; self.scheduled = true;
    setTimeout(function () { self.scheduled = false; self.snap = Snapshot(self); var ch = { peers: self.snap, joined: self.pending.joined, left: self.pending.left, updated: self.pending.updated }; self.pending = { joined: [], left: [], updated: [] }; self.handlers.forEach(function (h) { try { h(ch); } catch (e) { console.error(e); } }); }, 16);
  };
  Base.prototype.setOther = function (peer, data) {
    var existed = !!this.others[peer];
    var p = Object.freeze({ peer: peer, by: null, isMe: false, sameTab: false, kind: "viewer", guest: false, presence: Object.freeze(data || {}), updatedAt: Date.now() });
    this.others[peer] = p; (existed ? this.pending.updated : this.pending.joined).push(p); this.notify();
  };
  Base.prototype.dropOther = function (peer) { var p = this.others[peer]; if (!p) return; delete this.others[peer]; this.pending.left.push(p); this.notify(); };
  Base.prototype.peers = function () { return this.snap; };
  Base.prototype.onPeers = function (h, onErr) { var self = this; this.handlers.push(h); if (onErr) this.errHandlers.push(onErr); this.pending.joined = this.snap.slice(); this.notify(); return function () { self.handlers = self.handlers.filter(function (x) { return x !== h; }); }; };
  Base.prototype.applyPatch = function (patch) { var m = this.mine; Object.keys(patch).forEach(function (k) { if (patch[k] === null) delete m[k]; else m[k] = JSON.parse(JSON.stringify(patch[k])); }); this.snap = Snapshot(this); this.notify(); };
  Base.prototype.fail = function (code) { if (!this.ok) return; this.ok = false; var e = { code: code || "upstream_error", message: "bağlantı koptu" }; this.errHandlers.forEach(function (f) { try { f(e); } catch (er) {} }); };
  Base.prototype.emit = function () { return Promise.resolve(); };
  Base.prototype.on = function () { return function () {}; };
  Base.prototype.connected = function () { return this.ok; };
  Base.prototype.onConnection = function (h) { var self = this; setTimeout(function () { h(self.ok); }, 0); return function () {}; };

  // Lobi: PeerJS'te oda listesi yoktur; yalnız kendin
  function Lobby() { Base.call(this, label()); }
  Lobby.prototype = Object.create(Base.prototype);
  Lobby.prototype.presence = function (patch) { this.applyPatch(patch); return Promise.resolve(); };
  Lobby.prototype.join = function (name) { return NamedRoom.open(name, this.me); };
  Lobby.prototype.canSendToClaudeSession = function () { return Promise.resolve("off"); };
  Lobby.prototype.sendToClaudeSession = function () { return Promise.reject({ code: "claude_unavailable" }); };
  Lobby.prototype.p2p = true;

  function NamedRoom(name, me) { Base.call(this, me); this.name = name; this.conns = {}; this.host = false; this.peerObj = null; this.hostConn = null; }
  NamedRoom.prototype = Object.create(Base.prototype);
  NamedRoom.open = function (name, me) {
    var Peer = root.Peer; if (!Peer) return Promise.reject({ code: "not_permitted", message: "PeerJS yüklenemedi" });
    var r = new NamedRoom(name, me), id = PREFIX + name;
    return new Promise(function (resolve, reject) {
      var done = false, timer = setTimeout(function () { if (!done) { done = true; reject({ code: "upstream_error", message: "zaman aşımı" }); } }, 12000);
      function asHost() {
        var p = new Peer(id, { debug: 0 }); r.peerObj = p;
        p.on("open", function () { r.host = true; if (!done) { done = true; clearTimeout(timer); resolve(r); } });
        p.on("connection", function (c) { r.acceptClient(c); });
        p.on("error", function (e) {
          if (e && e.type === "unavailable-id" && !done) { try { p.destroy(); } catch (er) {} asClient(); return; }
          if (!done) { done = true; clearTimeout(timer); reject({ code: "upstream_error", message: String(e && e.type) }); } else if (e && (e.type === "network" || e.type === "server-error")) {}
        });
        p.on("disconnected", function () { try { p.reconnect(); } catch (er) {} });
      }
      function asClient() {
        var p = new Peer(undefined, { debug: 0 }); r.peerObj = p;
        p.on("open", function () {
          var c = p.connect(id, { reliable: true, serialization: "json", metadata: { label: r.me } }); r.hostConn = c;
          c.on("open", function () { c.send({ k: "hello", p: r.me, d: r.mine }); if (!done) { done = true; clearTimeout(timer); resolve(r); } });
          c.on("data", function (m) { r.onHostData(m); });
          c.on("close", function () { r.fail("upstream_error"); });
          c.on("error", function () { r.fail("upstream_error"); });
        });
        p.on("error", function (e) { if (!done) { done = true; clearTimeout(timer); reject({ code: "upstream_error", message: String(e && e.type) }); } else r.fail("upstream_error"); });
      }
      asHost();
    });
  };
  // ---- sunucu tarafı ----
  NamedRoom.prototype.acceptClient = function (c) {
    var self = this, lbl = (c.metadata && c.metadata.label) || label();
    c.on("open", function () {
      self.conns[lbl] = c;
      // yeni gelene herkesi gönder (kendin dahil)
      c.send({ k: "pres", p: self.me, d: self.mine });
      Object.keys(self.others).forEach(function (k) { if (k !== lbl) c.send({ k: "pres", p: k, d: self.others[k].presence }); });
    });
    var snapshot = function () { try { c.send({ k: "pres", p: self.me, d: self.mine }); Object.keys(self.others).forEach(function (k) { if (k !== lbl) c.send({ k: "pres", p: k, d: self.others[k].presence }); }); } catch (e) {} };
    c.on("data", function (m) { if (!m || typeof m !== "object") return; if (m.k === "hello" || m.k === "pres") { if (m.k === "hello") snapshot(); self.setOther(lbl, m.d); self.broadcast({ k: "pres", p: lbl, d: m.d }, lbl); } });
    var gone = function () { if (!self.conns[lbl]) return; delete self.conns[lbl]; self.dropOther(lbl); self.broadcast({ k: "left", p: lbl }); };
    c.on("close", gone); c.on("error", gone);
  };
  NamedRoom.prototype.broadcast = function (msg, except) { var self = this; Object.keys(this.conns).forEach(function (k) { if (k === except) return; try { self.conns[k].send(msg); } catch (e) {} }); };
  // ---- istemci tarafı ----
  NamedRoom.prototype.onHostData = function (m) {
    if (!m || typeof m !== "object" || m.p === this.me) return;
    if (m.k === "pres") this.setOther(String(m.p).slice(0, 24), m.d);
    else if (m.k === "left") this.dropOther(String(m.p).slice(0, 24));
  };
  NamedRoom.prototype.presence = function (patch) {
    this.applyPatch(patch);
    var msg = { k: "pres", p: this.me, d: this.mine };
    if (this.host) this.broadcast(msg); else if (this.hostConn && this.hostConn.open) { try { this.hostConn.send(msg); } catch (e) {} }
    return Promise.resolve();
  };
  NamedRoom.prototype.leave = function () {
    this.ok = false; try { if (this.hostConn) this.hostConn.close(); } catch (e) {} var self = this; Object.keys(this.conns).forEach(function (k) { try { self.conns[k].close(); } catch (e) {} });
    try { if (this.peerObj) this.peerObj.destroy(); } catch (e) {} return Promise.resolve();
  };
  root.VVPeerRoom = { lobby: function () { return root.Peer ? new Lobby() : null; } };
})(typeof self !== "undefined" ? self : this);
