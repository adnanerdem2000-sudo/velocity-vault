// Test için sahte "room" yeteneği: aynı tarayıcı bağlamındaki sekmeler BroadcastChannel ile konuşur.
(function () {
  var bc = new BroadcastChannel("vv-fake-room"), me = "p" + Math.random().toString(36).slice(2, 10);
  function Room(name) {
    var self = this; this.name = name; this.mine = {}; this.others = {}; this.handlers = []; this.snap = Object.freeze([]); this.pending = { joined: [], left: [], updated: [] }; this.scheduled = false; this.alive = true;
    this.rebuild = function () {
      var list = [{ peer: me, by: null, isMe: true, sameTab: true, kind: "viewer", guest: false, presence: Object.freeze(Object.assign({}, self.mine)), updatedAt: Date.now() }];
      Object.keys(self.others).forEach(function (k) { list.push(self.others[k]); });
      self.snap = Object.freeze(list.sort(function (a, b) { return a.peer < b.peer ? -1 : 1; }));
    };
    this.notify = function () {
      if (self.scheduled) return; self.scheduled = true;
      setTimeout(function () { self.scheduled = false; self.rebuild(); var ch = { peers: self.snap, joined: self.pending.joined, left: self.pending.left, updated: self.pending.updated }; self.pending = { joined: [], left: [], updated: [] }; self.handlers.forEach(function (h) { try { h(ch); } catch (e) { console.error(e); } }); }, 16);
    };
    this.send = function () { bc.postMessage({ k: "pres", room: name, peer: me, data: self.mine }); };
    this.hb = setInterval(function () { if (self.alive) self.send(); var now = Date.now(); Object.keys(self.others).forEach(function (k) { if (now - self.others[k].seen > 3500) { self.pending.left.push(self.others[k]); delete self.others[k]; self.notify(); } }); }, 800);
    this.rebuild();
  }
  Room.prototype.presence = function (patch) { var m = this.mine; Object.keys(patch).forEach(function (k) { if (patch[k] === null) delete m[k]; else m[k] = JSON.parse(JSON.stringify(patch[k])); }); this.send(); this.rebuild(); this.notify(); return Promise.resolve(); };
  Room.prototype.peers = function () { return this.snap; };
  Room.prototype.onPeers = function (h) { var self = this; this.handlers.push(h); this.pending.joined = this.snap.slice(); this.notify(); return function () { self.handlers = self.handlers.filter(function (x) { return x !== h; }); }; };
  Room.prototype.emit = function () { return Promise.resolve(); };
  Room.prototype.on = function () { return function () {}; };
  Room.prototype.connected = function () { return true; };
  Room.prototype.onConnection = function (h) { setTimeout(function () { h(true); }, 0); return function () {}; };
  Room.prototype.leave = function () { this.alive = false; clearInterval(this.hb); bc.postMessage({ k: "leave", room: this.name, peer: me }); delete rooms[this.name]; return Promise.resolve(); };
  var rooms = {};
  bc.onmessage = function (ev) {
    var d = ev.data, r = rooms[d.room]; if (!r || d.peer === me) return;
    if (d.k === "leave") { if (r.others[d.peer]) { r.pending.left.push(r.others[d.peer]); delete r.others[d.peer]; r.notify(); } return; }
    var existed = !!r.others[d.peer];
    var p = Object.freeze({ peer: d.peer, by: null, isMe: false, sameTab: false, kind: "viewer", guest: false, presence: Object.freeze(d.data || {}), updatedAt: Date.now(), seen: Date.now() });
    r.others[d.peer] = p; (existed ? r.pending.updated : r.pending.joined).push(p); r.notify();
  };
  var lobby = new Room("__lobby"); rooms.__lobby = lobby;
  lobby.join = function (name) { if (!rooms[name]) rooms[name] = new Room(name); var r = rooms[name]; r.send(); return Promise.resolve(r); };
  lobby.sendToClaudeSession = function () { return Promise.reject({ code: "claude_unavailable" }); };
  lobby.canSendToClaudeSession = function () { return Promise.resolve("off"); };
  window.claude = { use: function (n) { return Promise.resolve(n === "room" ? lobby : null); } };
})();
