// 비공개 페이지 저장소: 앱 데이터를 이 페이지의 저장소(money/state)에 두어
// 폰·컴퓨터가 같은 숫자를 보고, Claude도 대화에서 바로 고칠 수 있게 함.
// 12/14 사고: 오래 안 연 기기가 '예전에 받아 둔 사본(fromCache)'을 먼저 받고 그걸 저장해서
// 저장소를 12/11 상태로 덮어씀 → 확인된 사본을 받기 전엔 안 쓰고, 쓰기 직전에 저장소가 그사이 바뀌었는지 확인.
(function () {
  let ref = null, timer = null, pending = null, lastJson = '', serverJson = null, onRemote = null, ready = false, busy = false;
  function apply(json) { lastJson = json; try { onRemote(JSON.parse(json)); } catch (e) { /* 읽을 수 없는 내용은 건너뜀 */ } }
  function write() {
    if (!ref || !ready || !pending || busy) return;
    busy = true; const base = serverJson; const mine = pending;
    ref.get().then(function (s) {
      if (s.metadata && s.metadata.fromCache) { busy = false; clearTimeout(timer); timer = setTimeout(write, 3000); return; }
      const v = s.exists ? s.data() : null; const cur = v && typeof v.json === 'string' ? v.json : null;
      // 마지막으로 맞춘 뒤 다른 기기나 Claude가 바꿨으면 덮어쓰지 않고 새 내용을 받음
      if (cur !== null && base !== null && cur !== base) {
        if (pending === mine) pending = null; serverJson = cur; busy = false; apply(cur);
        try { window.dispatchEvent(new Event('money-conflict')); } catch (e) { /* 안내만 */ }
        return;
      }
      if (pending !== mine) { busy = false; write(); return; }
      const json = JSON.stringify(mine); pending = null; lastJson = json; serverJson = json;
      return ref.set({ json: json, rev: Date.now(), by: 'app' }).then(function () { busy = false; if (pending) write(); });
    }).catch(function () { busy = false; });
  }
  window.MoneyStore = {
    init: function (cb) {
      onRemote = cb;
      if (!window.claude || !window.claude.use) return;
      window.claude.use('db').then(function (db) {
        if (!db) return;
        ref = db.doc('money/state');
        ref.onSnapshot(function (s) {
          const v = s.exists ? s.data() : null; const json = v && typeof v.json === 'string' ? v.json : null;
          // 예전 방문 때 받아 둔 사본: 화면에만 보여 주고, 저장은 확인된 사본이 올 때까지 막음
          if (s.metadata.fromCache) { if (!ready && json !== null && json !== lastJson) apply(json); return; }
          // 처음 확인된 사본: 저장소에 데이터가 있으면 이 기기의 예전 내용(그 전에 고친 것 포함)으로 덮어쓰지 않음
          if (!ready) { ready = true; if (s.exists) pending = null; else if (pending) write(); }
          if (!s.exists || s.metadata.hasPendingWrites) return;
          if (json === null) return;
          serverJson = json;
          // 이 기기가 막 쓴 내용과 글자까지 같을 때만 건너뜀
          if (json === lastJson) return;
          apply(json);
        }, function () {});
      });
    },
    push: function (S) { pending = S; clearTimeout(timer); timer = setTimeout(write, 700); }
  };
})();
