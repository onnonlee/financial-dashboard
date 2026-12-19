// 머니 v2 화면. 숫자는 모두 Core(core.js)가 기본 정보와 가계부에서 계산하고, 여기서는 보여주고 입력만 받음.
(function () {
  'use strict';
  const C = window.Core;
  const KEY = 'money.v2';
  const OLDKEY = 'money.v1';
  const VERSION = '5.69';
  // Claude 앱 안(아티팩트 = iframe)에서는 바깥이 위 여백을 이미 줘서 화면 안에서는 또 주지 않음(온 12/17).
  // 여백 값이 나중에 들어와서 계산으로 알아보는 방식(5.64)은 아이폰에서 안 먹었음
  try { if (window.self !== window.top || parseFloat(getComputedStyle(document.documentElement).paddingTop) > 0) document.documentElement.classList.add('sk'); } catch (e) { document.documentElement.classList.add('sk'); }

  // ---------- 저장 ----------
  const readJSON = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  let migrated = false;
  let S; // 아래 도우미가 준비된 뒤 load()
  const view = { tab: 'home', P: null, cat: 'all' };
  function load() {
    const s = readJSON(KEY);
    const base = C.emptyState();
    if (s && s.v === 2) { for (const k of Object.keys(base)) if (s[k] == null) s[k] = base[k]; return s; }
    const old = readJSON(OLDKEY);
    if (old && old.version) { try { migrated = true; return fromV1(old); } catch (e) { migrated = false; } }
    return base;
  }
  function save() {
    S.updatedAt = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('저장 공간이 부족해요. 백업을 내보내 주세요'); }
    // 아티팩트(비공개 페이지)에서는 Claude도 읽고 고칠 수 있는 저장소에 같이 저장
    if (window.MoneyStore) window.MoneyStore.push(S);
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // ---------- 도우미 ----------
  const now = () => Date.now();
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const won = (n) => Math.round(Math.abs(n || 0)).toLocaleString('ko-KR');
  const wonS = (n) => (n < 0 ? '−' : '') + won(n);
  const md = (d) => (d ? Number(d.slice(5, 7)) + '/' + Number(d.slice(8, 10)) : '');
  const mName = (m) => Number(m.slice(5, 7)) + '월';
  // 월급이 없으면 '급여주기' 대신 그냥 '달'로 보여줌 (계산은 같음: 정한 날짜부터 다음 달 그 전날까지)
  const noSal = () => !!S.settings.noSalary;
  const PW = () => noSal() ? '' : ' 급여주기';
  // 1일부터 끊으면 10/1~10/31은 '10월'로 (급여주기는 다음 급여 달 이름)
  const pName = (P) => S.settings.payDay === 1 ? mName(C.addMonths(P, -1)) : mName(P);
  const ymName = (m) => m.slice(2, 4) + '년 ' + Number(m.slice(5, 7)) + '월';
  const parseAmt = (s) => { const t = String(s == null ? '' : s); const n = Number(t.replace(/[^0-9]/g, '')); return (/^\s*[-−]/.test(t) ? -1 : 1) * (isFinite(n) ? n : 0); };
  const curP = () => C.periodOf(S, today());
  const acct = (id) => S.accounts.find((a) => a.id === id);
  const card = (id) => S.cards.find((c) => c.id === id);
  // 카드 청구서에서 미매입(가계부 카드 기록 중 카드앱 금액에 아직 없는 것) 합계
  const miOf = (b) => (b.items || []).filter((x) => x.src === 'record' && !x.included).reduce((n, x) => n + (x.amount || 0), 0);
  const refName = (r) => (!r ? '' : r.type === 'card' ? (card(r.id) || {}).name || '카드' : (acct(r.id) || {}).name || '계좌');
  const ago = (t) => {
    if (!t) return '확인 전';
    const d = C.daysBetween(new Date(t).toISOString().slice(0, 10), today());
    return d <= 0 ? '오늘 확인' : d === 1 ? '어제 확인' : d + '일 전 확인';
  };
  const dayText = (x) => x.dayText || (x.day ? x.day + '일' + (x.approx ? ' 전후' : '') : '');
  const amtText = (x, n) => (x.approx ? '약 ' : '') + won(n == null ? x.amount : n) + '원';

  // ---------- 아이콘 ----------
  const sv = (d, w) => '<svg width="' + (w || 20) + '" height="' + (w || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const I = {
    gear: sv('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>', 22),
    plus: sv('<path d="M12 5v14M5 12h14"/>', 26),
    mRepeat: sv('<path d="M17 2.5 20.5 6 17 9.5"/><path d="M4 11V9a3 3 0 0 1 3-3h13"/><path d="m7 21.5L3.5 18 7 14.5"/><path d="M20 13v2a3 3 0 0 1-3 3H4"/>'),
    mCard: sv('<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18"/><path d="M7 14.5h4"/>'),
    mLoan: sv('<path d="M3 10.5 12 4l9 6.5"/><path d="M5 10.5V19M9.5 10.5V19M14.5 10.5V19M19 10.5V19"/><path d="M3 20h18"/>'),
    mWallet: sv('<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><rect x="4" y="8" width="17" height="11.5" rx="2.5"/><path d="M16 13.5h5"/><circle cx="16" cy="13.75" r=".6" fill="currentColor"/>'),
    mCal: sv('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17"/><path d="M8 3v4M16 3v4"/><path d="M8 14h2M14 14h2M8 17h2"/>'),
    mIncome: sv('<circle cx="12" cy="12" r="9"/><path d="M12 7.5v9M8.5 13l3.5 3.5 3.5-3.5"/>'),
    mDebt: sv('<circle cx="14.5" cy="7" r="3.2"/><path d="M3 14h3.5l3.8 1.6a1.6 1.6 0 0 1-.7 3H7"/><path d="M3 20h6.5l8.7-3.4a1.7 1.7 0 0 0-1.3-3.1L12.5 15"/>'),
    mSwap: sv('<path d="M4 8.5h13"/><path d="m13.5 5 3.5 3.5L13.5 12"/><path d="M20 15.5H7"/><path d="m10.5 12-3.5 3.5 3.5 3.5"/>'),
    mLocal: sv('<path d="M12 21s-6.5-5.2-6.5-10.5a6.5 6.5 0 0 1 13 0C18.5 15.8 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.3"/>'),
    mChat: sv('<path d="M5 18.5 3.5 21V6.5A2.5 2.5 0 0 1 6 4h12a2.5 2.5 0 0 1 2.5 2.5v9A2.5 2.5 0 0 1 18 18H5.5"/><path d="M8 9.5h8M8 13h5"/>'),
    mEdit: sv('<path d="M4 20h4.5L19 9.5a2.1 2.1 0 0 0-3-3L5.5 17 4 20z"/><path d="m13.5 9 2.5 2.5"/>'),
    right: sv('<path d="m9 6 6 6-6 6"/>', 16),
    left: sv('<path d="m15 6-6 6 6 6"/>', 20),
    grip: sv('<path d="M5 9h14M5 15h14"/>', 20),
    up: sv('<path d="m6 15 6-6 6 6"/>', 20),
    down: sv('<path d="m6 9 6 6 6-6"/>', 20),
    home: sv('<path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z"/>', 24),
    book: sv('<rect x="5" y="3.5" width="14" height="17" rx="2.5"/><path d="M9 8.5h6M9 12h6M9 15.5h3"/>', 24),
    flow: sv('<path d="M4 17.5 9 12l3.5 3.5L20 8"/><path d="M15 8h5v5"/>', 24),
    grid: sv('<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/>', 24),
    rightL: sv('<path d="m9 6 6 6-6 6"/>', 20),
    close: sv('<path d="M6 6l12 12M18 6 6 18"/>', 22),
    check: sv('<path d="m5 12 5 5 9-10"/>', 16),
    scan: sv('<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 12h8"/>', 18),
  };

  // ---------- 알림·시트 ----------
  let toastT;
  function toast(msg) {
    const el = document.getElementById('toast'); el.textContent = msg; el.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2600);
  }
  // 앱 안 확인 창 (사파리 기본 confirm 대신). ask(제목, 설명, 확인 글자, 위험) → Promise<boolean>
  function ask(title, msg, ok, danger) {
    return new Promise((done) => {
      const w = document.createElement('div'); w.className = 'ask-wrap';
      w.innerHTML = '<div class="ask" role="alertdialog" aria-modal="true"><b>' + esc(title) + '</b>' + (msg ? '<p>' + esc(msg) + '</p>' : '') +
        '<div class="ask-btns"><button type="button" class="btn ghost" data-a="0">취소</button><button type="button" class="btn' + (danger ? ' danger-btn' : '') + '" data-a="1">' + esc(ok || '확인') + '</button></div></div>';
      const end = (v) => { w.classList.remove('on'); setTimeout(() => w.remove(), 160); done(v); };
      w.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) end(b.dataset.a === '1'); else if (e.target === w) end(false); });
      document.body.appendChild(w); requestAnimationFrame(() => w.classList.add('on'));
    });
  }
  let sheet = null;
  function openSheet(def) { sheet = def; const el = document.getElementById('sheet'); el.classList.toggle('pop', !!def.pop); paintSheet(); document.getElementById('scrim').hidden = false; el.hidden = false; requestAnimationFrame(() => el.classList.add('on')); }
  function paintSheet() {
    if (!sheet) return;
    const el = document.getElementById('sheet');
    const sc = el.querySelector('.sheet-body'); const top = sc ? sc.scrollTop : 0;
    el.innerHTML = '<div class="sheet-head"><b>' + esc(sheet.title) + '</b>' + (sheet.headRight ? sheet.headRight() : '') + '<button class="icon-btn" data-act="closeSheet" aria-label="닫기">' + I.close + '</button></div>' +
      '<div class="sheet-body">' + sheet.body() + '</div>' + (sheet.foot ? '<div class="sheet-foot">' + sheet.foot() + '</div>' : '');
    el.querySelector('.sheet-body').scrollTop = top;
    koAll(el); if (sheet.mount) sheet.mount(el);
    if (sheet.focus && !sheet.focused) { sheet.focused = true; const f = el.querySelector(sheet.focus); if (f) setTimeout(() => focusAmt(f), 60); }
  }
  function closeSheet() {
    closePad();
    const el = document.getElementById('sheet'); el.classList.remove('on');
    document.getElementById('scrim').hidden = true; el.hidden = true; sheet = null;
  }
  const val = (name) => { const el = document.querySelector('#sheet [name="' + name + '"]'); return el ? (el.type === 'checkbox' ? el.checked : el.value) : null; };

  // 입력 칸 하나
  const dayOpts = Array.from({ length: 31 }, (_, i) => [i + 1, i + 1 + '일']);
  // 금액 읽어 주기: 3,205,000 → '320만 5,000원' (0을 몇 개 쳤는지 헷갈리지 않게 입력 칸 아래에 보여줌)
  const koWon = (n) => { n = Math.round(Math.abs(n)); if (!n) return ''; const e = Math.floor(n / 1e8), m = Math.floor(n % 1e8 / 1e4), r = n % 1e4;
    return [e ? e + '억' : '', m ? won(m) + '만' : '', r ? won(r) : ''].filter(Boolean).join(' ') + '원'; };
  // 금액 칸 아래: '320만 5,000원' 읽어 주기
  function koFill(el) {
    const box = el.closest('.money'); if (!box || box.closest('.in-row, .dyn-grid, .f-compact')) return;
    let row = box.nextElementSibling;
    if (!row || !row.classList.contains('ko-row')) { row = document.createElement('div'); row.className = 'ko-row'; row.innerHTML = '<span class="ko-amt"></span>'; box.after(row); }
    // 큰 금액 칸은 비어 있으면 0원으로
    row.querySelector('.ko-amt').textContent = koWon(parseAmt(el.value)) || (box.matches('.big, .huge') ? '0원' : '');
  }
  const koAll = (root) => { (root || document).querySelectorAll('[data-live=money]').forEach(koFill); padMark(root); };
  // ===== 앱 전용 숫자 키패드 (큰 금액 칸, 휴대폰만): 1~9, 00, 0, 지우기 + 위에 읽어 주기와 파란 확인 =====
  const PAD_SEL = '.money.big .input, .money.huge .input';
  let padEl = null;
  // 손가락으로 쓰는 기기(휴대폰·태블릿)에서만 키패드, PC는 원래 키보드로
  const PAD_ON = !!(window.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches);
  function padMark(root) { if (!PAD_ON) return; (root || document).querySelectorAll(PAD_SEL).forEach((el) => { el.readOnly = true; el.setAttribute('inputmode', 'none'); el.closest('.money').classList.add('pad'); }); }
  function padOk() { return document.getElementById('obSal') && padEl && padEl.to && padEl.to.id === 'obSal' ? ['obSalOk', '확인'] : ['padClose', '완료']; }
  function openPad(el) {
    if (!el) return;
    let p = document.getElementById('pad');
    if (!p) { p = document.createElement('div'); p.id = 'pad'; document.body.appendChild(p); }
    padEl = { to: el };
    document.querySelectorAll('.money.pad-on').forEach((m) => m.classList.remove('pad-on')); el.closest('.money').classList.add('pad-on');
    const [act, label] = padOk();
    const key = (k, l) => '<button type="button" data-act="padKey" data-k="' + k + '">' + (l || k) + '</button>';
    p.innerHTML = '<div class="pad-units"><button type="button" class="pad-clr" data-act="padKey" data-k="clr">전체 지우기</button><span class="pad-ko"></span></div>' +
      '<button type="button" class="pad-ok" data-act="' + act + '">' + label + '</button>' +
      '<div class="pad-keys">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => key(n)).join('') + key('00') + key('0') + key('del', I.left) + '</div>';
    p.hidden = false; document.body.classList.add('pad-open'); requestAnimationFrame(() => p.classList.add('on')); padKo();
    setTimeout(() => el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 120);
  }
  function closePad() { const p = document.getElementById('pad'); padEl = null; document.body.classList.remove('pad-open'); document.querySelectorAll('.money.pad-on').forEach((m) => m.classList.remove('pad-on')); if (p) { p.classList.remove('on'); p.hidden = true; } }
  function padKo() { const k = document.querySelector('#pad .pad-ko'); if (k && padEl) k.textContent = koWon(parseAmt(padEl.to.value)) || '0원'; }
  const focusAmt = (el) => { if (!el) return; if (PAD_ON && el.matches(PAD_SEL)) openPad(el); else el.focus(); };
  // f.dep: 조건에 따라 숨기는 칸(계좌 정보: 마이너스통장 켤 때만 한도·이율)
  function field(f) { const h = field0(f); return f.dep ? h.replace('<label ', '<label data-dep="' + f.dep + '"' + (f.hide ? ' hidden' : '') + ' ') : h; }
  function field0(f) {
    const lab = '<span class="lab">' + esc(f.label) + (f.sub ? ' <em>' + esc(f.sub) + '</em>' : '') + '</span>';
    if (f.type === 'switch') return '<label class="switch"><span>' + esc(f.label) + (f.hint ? '<small>' + esc(f.hint) + '</small>' : '') + '</span><input type="checkbox" name="' + f.name + '"' + (f.value ? ' checked' : '') + '><i></i></label>';
    if (f.type === 'select') return '<label class="field">' + lab + '<select class="input" name="' + f.name + '">' + f.options.map(([v, l]) => '<option value="' + esc(v) + '"' + (String(f.value) === String(v) ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select></label>';
    if (f.type === 'money') return '<label class="field">' + lab + '<div class="money"><input class="input" name="' + f.name + '" inputmode="numeric" pattern="[0-9]*" data-live="money" value="' + (f.value != null && f.value !== '' ? won(f.value) : '') + '" placeholder="' + esc(f.ph || '0') + '"><span>원</span></div></label>';
    if (f.type === 'html') return f.html;
    return '<label class="field">' + lab + '<input class="input" name="' + f.name + '" type="' + (f.type || 'text') + '" value="' + esc(f.value == null ? '' : f.value) + '" placeholder="' + esc(f.ph || '') + '"' + (f.type === 'number' ? ' inputmode="decimal"' : '') + '></label>';
  }
  function formSheet(title, fields, onSave, onDelete, note, cls) {
    openSheet({
      title,
      // cls 'f-compact' = 이름표 왼쪽·칸 오른쪽 한 줄씩(온 12/16: 계좌 정보는 스크롤 없이 한 화면)
      body: () => (cls ? '<div class="' + cls + '">' : '') + fields.map(field).join('') + (cls ? '</div>' : '') + (note ? '<p class="hint">' + note + '</p>' : ''),
      foot: () => '<button class="btn" data-act="formSave">저장</button>' + (onDelete ? '<button class="btn ghost danger" data-act="formDelete">삭제</button>' : ''),
    });
    sheet.onSave = onSave; sheet.onDelete = onDelete;
  }
  const LINKED = '저장했어요 · 모든 탭에 반영됐어요';

  // ---------- 화면 틀 ----------
  // 아래 메뉴는 자주 보는 4개만. 나머지는 '전체' 안에서 들어감
  // v3: 현황 · 전망 · (기록) · 돈 · 입력. 가계부·급여주기 흐름은 '돈' 안에서
  const MENU_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
  const NAV = [['home', '종합', 'home'], ['cards', '카드', 'mCard'], ['accounts', '통장', 'mWallet'], ['outlook', '흐름', 'mCal']]; // 온 12/15: 종합·카드·통장·흐름 (이름은 흐름)
  const SUB = ['fixed', 'loans', 'income', 'debts', 'settings', 'book', 'flow', 'input'];
  const TABS = NAV.concat(SUB.map((k) => [k]), [['more']]);
  const navOf = (t) => (SUB.includes(t) || t === 'more') ? '' : t;
  let lastTab = '';
  let SOFT = false;
  function morph(a, b) {
    const an = a.childNodes, bn = b.childNodes;
    if (an.length !== bn.length) { a.replaceChildren(...[...bn]); return; }
    for (let i = 0; i < bn.length; i++) {
      const x = an[i], y = bn[i];
      if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName) { a.replaceChild(y.cloneNode(true), x); continue; }
      if (x.nodeType !== 1) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; continue; }
      if (x.outerHTML === y.outerHTML) continue;
      for (const at of [...x.attributes]) if (!y.hasAttribute(at.name) && at.name !== 'open') x.removeAttribute(at.name);
      for (const at of [...y.attributes]) if (at.name !== 'open' && x.getAttribute(at.name) !== at.value) x.setAttribute(at.name, at.value);
      morph(x, y);
    }
  }
  // 분류 이름 바꾸기: '카페' → '카페·간식' (주간 보고서와 같게, 온 2026-12-10). 예전 기록도 같이 옮김
  function renameCats() {
    const map = { '카페': '카페·간식' }; let ch = false;
    S.categories = (S.categories || []).map((c) => { if (map[c]) { ch = true; return map[c]; } return c; }).filter((c, i, a) => a.indexOf(c) === i);
    for (const r of S.records || []) if (map[r.cat]) { r.cat = map[r.cat]; ch = true; }
    for (const f of S.fixed || []) if (map[f.cat]) { f.cat = map[f.cat]; ch = true; }
    // 여행 분류(12/13 온): 숙소·시외버스·기차표. 없으면 기타 앞에 넣음
    if (S.categories && S.categories.length && S.categories.indexOf('여행') < 0) { const k = S.categories.indexOf('기타'); S.categories.splice(k < 0 ? S.categories.length : k, 0, '여행'); ch = true; }
    // 취미·뷰티 분류(12/18 온): 없으면 쇼핑 뒤(쇼핑 없으면 기타 앞)에 넣음
    for (const nc of ['뷰티', '취미']) if (S.categories && S.categories.length && S.categories.indexOf(nc) < 0) { const s = S.categories.indexOf('쇼핑'); const k = S.categories.indexOf('기타'); S.categories.splice(s >= 0 ? s + 1 : (k < 0 ? S.categories.length : k), 0, nc); ch = true; }
    if (ch) save();
  }
  function render() {
    const app = document.getElementById('app');
    renameCats();
    for (const f of S.fixed) if (f.base) f.amount = C.fixedAmount(f, curP());
    // 통장 없이 적어 둔 수입은 통장이 생기면 같은 은행 통장(없으면 첫 입출금 통장)으로
    if (S.onboard == null && S.accounts.length && S.incomes.some((x) => !acct(x.accountId))) { for (const x of S.incomes) if (!acct(x.accountId)) x.accountId = (accOfBank(x.bank) || acct((salaryOf() || {}).accountId) || S.accounts.find((a) => a.type === 'bank') || S.accounts[0]).id; save(); }
    if (padEl) closePad();
    if (onboarding()) { app.innerHTML = onboard(); koAll(app); return; }
    if (!view.P) view.P = curP();
    const fn = { more: moreScreen, input: inputScreen, home: homeScreen, outlook: outlookScreen, book: bookScreen, flow: outlookScreen, fixed: fixedScreen, loans: loansScreen, accounts: accountsScreen, cards: cardsScreen, income: incomeScreen, debts: debtsScreen, settings: settingsScreen }[view.tab] || homeScreen;
    const st = C.status(S, today());
    const t0 = today(); const nc = st.nextCards[0];
    const mast = view.tab === 'home' ? homeMast3() : '';
    const nv = navOf(view.tab);
    const link = ([k, l, ic]) => '<a href="#/' + k + '"' + (nv === k ? ' class="on" aria-current="page"' : '') + '>' + I[ic] + '<span>' + l + '</span></a>';
    // 같은 화면을 다시 그릴 때(청구로/미청구로 등) 펼친 칸과 스크롤 위치를 그대로 둠
    const sameTab = lastTab === view.tab + '|' + location.hash; const keep = sameTab ? [...app.querySelectorAll('details')].map((d) => d.open) : null; const sy = window.scrollY; lastTab = view.tab + '|' + location.hash;
    const html = mast + '<main class="screen' + (mast ? '' : ' top') + '">' + pageHead(st) + fn() + '</main>';
    // 아래 메뉴는 한 번만 만들고 '지금 화면' 표시만 바꿈(온 12/16: 누를 때 깜빡임, 흐림 효과를 다시 그려서였음)
    let nav = document.getElementById('bnav');
    if (!nav) { nav = document.createElement('nav'); nav.id = 'bnav'; nav.className = 'bnav'; nav.setAttribute('aria-label', '메뉴');
      nav.innerHTML = '<div class="bnav-in">' + NAV.slice(0, 2).map(link).join('') + '<button class="bnav-add" data-act="addRecord" aria-label="가계부 기록">' + I.plus + '</button>' + NAV.slice(2).map(link).join('') + '</div>';
      // 누르는 순간 바로 표시가 옮겨 가게(화면은 그다음 바로 그림)
      nav.addEventListener('pointerdown', (e) => { const a = e.target.closest('a'); if (!a) return; nav.querySelectorAll('a').forEach((x) => x.classList.toggle('on', x === a)); });
      app.after(nav);
      // 많이 내려가면 오른쪽 아래 '맨 위로'(온 12/16)
      const top = document.createElement('button'); top.className = 'to-top'; top.setAttribute('aria-label', '맨 위로'); top.hidden = true;
      top.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 14l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      top.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' })); nav.after(top);
      const chk = () => { top.hidden = window.scrollY < 700; }; window.addEventListener('scroll', chk, { passive: true }); }
    { const tb = document.querySelector('.to-top'); if (tb) tb.hidden = window.scrollY < 700; }
    nav.querySelectorAll('a').forEach((a) => { const on = a.getAttribute('href') === '#/' + nv; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    // 같은 화면에서 표시만 바뀔 때(매입/미매입 등)는 바뀐 글자·칸만 고쳐서 깜빡이지 않게
    if (SOFT && sameTab) { SOFT = false; const tmp = document.createElement('div'); tmp.innerHTML = html; morph(app, tmp); return; }
    SOFT = false;
    app.innerHTML = html;
    // 다른 화면으로 옮길 때만 살짝 나타나게(온 12/16: 너무 확 바뀜)
    if (!sameTab) { const m = app.querySelector('main.screen'); if (m) m.classList.add('enter'); }
    if (keep) { const ds = app.querySelectorAll('details'); if (ds.length === keep.length) ds.forEach((d, n) => { d.open = keep[n]; }); window.scrollTo(0, sy); }
    if (view.tab === 'input') inputPreview();
  }
  const head = (title, right, tab) => tab ? '<a class="sec-head" href="#/' + tab + '"><h2>' + title + '</h2><span>' + (right || '') + I.right + '</span></a>' : '<div class="sec-head"><h2>' + title + '</h2><span>' + (right || '') + '</span></div>';
  function periodBar() {
    const P = view.P; const r = C.periodRange(S, P);
    return '<div class="period"><button class="icon-btn" data-act="period" data-d="-1" aria-label="이전 달">' + I.left + '</button><div><b>' + pName(P) + PW() + '</b><span>' + md(r.start) + ' – ' + md(r.end) + (P === curP() ? ' · 지금' : '') + '</span></div><button class="icon-btn" data-act="period" data-d="1" aria-label="다음 달">' + I.rightL + '</button></div>';
  }
  const row = (o) => '<' + (o.act ? 'button' : 'div') + ' class="row' + (o.cls ? ' ' + o.cls : '') + '"' + (o.act ? ' data-act="' + o.act + '"' + Object.entries(o.data || {}).map(([k, v]) => ' data-' + k + '="' + esc(v) + '"').join('') : '') + '>' +
    (o.lead != null ? '<span class="lead">' + o.lead + '</span>' : '') +
    '<span class="grow"><span class="t">' + o.t + '</span>' + (o.s ? '<span class="s">' + o.s + '</span>' : '') + (o.extra || '') + '</span>' +
    '<span class="end"><span class="amt' + (o.amtCls ? ' ' + o.amtCls : '') + '">' + o.amt + '</span>' + (o.end ? '<span class="s">' + o.end + '</span>' : '') + '</span>' + (o.act ? '<span class="chev">' + I.right + '</span>' : '') + '</' + (o.act ? 'button' : 'div') + '>';
  const cleanMemo = (t) => String(t || '').replace(/\s*\([^()]*매입\)/g, '').trim();
  const badge = (t, c) => ' <span class="badge' + (c ? ' ' + c : '') + '">' + esc(t) + '</span>';
  const meter = (r) => '<span class="meter"><i style="width:' + Math.min(100, Math.max(0, r * 100)) + '%"' + (r > 0.9 ? ' class="hot"' : '') + '></i></span>';

  // 탭마다 제목 + 확인 날짜 배지 + 한 줄 설명 (이전 대시보드처럼)
  const shortDate = (ms) => { if (!ms) return ''; const d = new Date(ms); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일'; };
  function checkBadge() {
    const ca = Math.max(0, ...S.cards.map((c) => Math.max(0, ...Object.values(c.app || {}).map((x) => x.at || 0))));
    const aa = Math.max(0, ...S.accounts.map((a) => a.balanceAt || 0));
    return [ca ? shortDate(ca) + ' 카드' : '', aa ? shortDate(aa) + ' 계좌 확인' : ''].filter(Boolean).join(' · ');
  }
  function pageHead() {
    const H = {
      input: ['잔액·카드값 맞추기', '', '은행앱·카드앱에 보이는 숫자를 그대로 적어요.'],
      home: null,
      book: ['가계부', '', '쓴 돈을 적으면 잔액·카드값·월간 흐름에 바로 들어가요.'],
      flow: ['급여주기 흐름', '', '달마다 여유인지 부족인지 미리 볼 수 있어요.'],
      fixed: ['구독·고정비', '', '통장 출금과 카드 청구를 나눠서 보여줘요.'],
      loans: ['대출·예상 이자', checkBadge().split(' · ').pop() || '', '납입일 순서로 정리하고, 같은 은행은 함께 묶었어요.'],
      accounts: ['통장', checkBadge().split(' · ').pop() || '', '통장마다 남는 돈, 대출·이자가 나갔는지, 마통 한도를 봐요.'],
      cards: ['카드', '', '다음 결제일에 나갈 카드값이에요. 청구는 카드앱에 뜬 금액, 미청구는 아직 안 뜬 금액이에요.'],
      income: ['수입 항목', '', '해당 월 흐름에 들어가는 수입을 모아서 보여줘요.'],
      debts: ['갚을·받을 돈', '', '임시출금, 빌린 돈, 받을 돈을 따로 관리해요.'],
      settings: ['설정', '', ''],
      more: ['전체', '', '수입, 고정비, 대출, 가계부, 설정이 다 모여 있어요.'],
      outlook: ['급여주기 흐름', '', '달마다 여유인지 부족인지 미리 볼 수 있어요.'],
    }[view.tab];
    if (!H) return '';
    if (!H) return '';
    // 뒤로: 제목 앞 < 하나만(온 12/14). 앱 안에서 온 길이 있으면 그 전 화면, 없으면 전체(또는 종합)로
    // 아래 메뉴 화면도 전체 메뉴에서 들어왔으면 < 로 전체로(온 12/14)
    const backTo = SUB.includes(view.tab) ? '#/more' : view.tab === 'more' ? '#/home' : cameFrom === 'more' ? '#/more' : '';
    // < 와 제목은 한 버튼(온 12/16: 따로 잡힘)
    const back = '';
    const ttl = backTo ? '<a class="ph-bk" href="' + backTo + '" data-act="goBack" data-to="' + backTo + '" aria-label="뒤로"><span class="ph-back">' + I.left + '</span><h2>' + H[0] + '</h2></a>' : '<h2>' + H[0] + '</h2>';
    // 전체 메뉴에서 들어온 화면은 < 가 이미 메뉴로 가니 오른쪽 위 메뉴 버튼은 안 띄움(온 12/16: 있다 없다 함)
    // 추가(+)가 있는 화면은 메뉴 버튼 대신 + (온 12/16)
    const gear = NAV.some((n) => n[0] === view.tab) && !backTo && view.tab !== 'cards' && view.tab !== 'accounts' ? '<a class="ph-gear" href="#/more" aria-label="전체 메뉴">' + MENU_IC + '</a>' : '';
    // 갚을·받을 돈은 제목 오른쪽 + 로 추가 (온 12/14)
    const ord = '';
    // 카드·통장도 제목 옆 + 하나로 추가(온 12/16, 갚을 돈과 같은 모양)
    const addAct = view.tab === 'debts' ? 'debt' : view.tab === 'cards' || view.tab === 'accounts' ? 'addMenu' : '';
    const add = addAct ? '<button class="ph-gear ph-add" data-act="' + addAct + '" aria-label="추가">' + I.plus + '</button>' : '';
    return '<div class="page-head"><div class="ph-row">' + back + ttl + (H[1] ? '<span class="chk">' + esc(H[1]) + '</span>' : '') + ord + add + gear + '</div>' + (H[2] ? '<p>' + H[2] + '</p>' : '') + '</div>';
  }
  // 은행 이름 [알아보는 글자, 칩 색, 이름]. 앞쪽 은행이 고르기 목록에 나옴 (카드사는 칩 색만)
  const BANK = [[/국민|KB|종합통장/i, 'kb', '국민'], [/신한|쏠편한|쓸편한/, 'sh', '신한'], [/하나/, 'hn', '하나'], [/우리/, 'wr', '우리'], [/농협|NH/i, 'nh', '농협'], [/기업|IBK/i, 'ibk', '기업'],
    [/카카오/, 'kk', '카카오뱅크'], [/토스/, 'ts', '토스뱅크'], [/케이뱅크|K\s?뱅크/i, 'kbank', '케이뱅크'], [/SC|제일/i, 'etc', 'SC제일'], [/씨티/, 'etc', '씨티'], [/부산/, 'etc', '부산'], [/iM|대구/i, 'etc', 'iM뱅크'],
    [/경남/, 'etc', '경남'], [/광주/, 'etc', '광주'], [/전북/, 'etc', '전북'], [/제주/, 'etc', '제주'], [/수협/, 'etc', '수협'], [/우체국/, 'etc', '우체국'], [/새마을|MG/i, 'etc', '새마을금고'], [/신협/, 'etc', '신협'], [/산업|KDB/i, 'etc', '산업'],
    [/삼성/, 'ss', '삼성'], [/현대/, 'hd', '현대'], [/롯데/, 'lt', '롯데'], [/BC|비씨/i, 'etc', 'BC']];
  const BANK_NAMES = BANK.slice(0, 22).map((b) => b[2]);
  const SHORT = { 카카오뱅크: '카카오', 토스뱅크: '토스', 케이뱅크: '케이', 새마을금고: '새마을', SC제일: 'SC', iM뱅크: 'iM' };
  const bankOf = (n) => { if (!n || /카드/.test(n)) return null; const b = BANK.slice(0, 22).find((x) => x[0].test(n)); return b ? b[2] : null; };
  // 은행 아이콘: 은행 로고, 없으면(카드사 등) 색 + 글자
  const LOOK = { 국민: ['#FFBC00', '#4a3500', 'KB'], 신한: ['#0046FF', '#fff', '신한'], 하나: ['#00927C', '#fff', '하나'], 우리: ['#0B6FB8', '#fff', '우리'], 농협: ['#00A54F', '#fff', 'NH'], 기업: ['#0056A6', '#fff', 'IBK'],
    카카오뱅크: ['#FFE500', '#3a2a00', 'kakao'], 토스뱅크: ['#0064FF', '#fff', 'toss'], 케이뱅크: ['#1D1E5F', '#fff', 'K'], SC제일: ['#0A7A3E', '#fff', 'SC'], 씨티: ['#0A3D7A', '#fff', 'citi'], 부산: ['#D7141A', '#fff', 'BNK'],
    iM뱅크: ['#00A3E0', '#fff', 'iM'], 경남: ['#D7141A', '#fff', 'BNK'], 광주: ['#0060AF', '#fff', 'JB'], 전북: ['#0060AF', '#fff', 'JB'], 제주: ['#2A62D9', '#fff', '제주'], 수협: ['#0072BC', '#fff', 'Sh'],
    우체국: ['#E2231A', '#fff', '우체국'], 새마을금고: ['#0A4EA2', '#fff', 'MG'], 신협: ['#0072C6', '#fff', 'CU'], 산업: ['#00479B', '#fff', 'KDB'], 삼성: ['#1428A0', '#fff', '삼성'], 현대: ['#222', '#fff', '현대'], 롯데: ['#E60012', '#fff', '롯데'], BC: ['#F0313B', '#fff', 'BC'] };
  // 은행 로고 (토스 송금 '은행 선택' 화면에서 잘라 banks/ 폴더에 둠)
  const LOGO_FILE = { 국민: 'kb', 신한: 'shinhan', 하나: 'hana', 우리: 'woori', 농협: 'nh', 기업: 'ibk', 카카오뱅크: 'kakao', 토스뱅크: 'toss', 케이뱅크: 'kbank', SC제일: 'sc', 씨티: 'citi', 부산: 'busan',
    iM뱅크: 'im', 경남: 'kyongnam', 광주: 'kwangju', 전북: 'jeonbuk', 제주: 'jeju', 수협: 'suhyup', 우체국: 'post', 새마을금고: 'mg', 신협: 'cu', 산업: 'kdb' };
  function bankIcon(bank, cls) {
    const k = bank && LOOK[bank] ? bank : bankOf(bank || '') || (BANK.find((x) => x[0].test(bank || '')) || [])[2];
    if (k && LOGO_FILE[k]) return '<span class="bico img' + (cls ? ' ' + cls : '') + '"><img src="banks/' + LOGO_FILE[k] + '.png" alt="' + esc(k) + '"></span>';
    const L = LOOK[k] || ['var(--soft)', 'var(--text2)', (bank || '?').slice(0, 2)];
    return '<span class="bico' + (cls ? ' ' + cls : '') + (L[2].length > 3 ? ' long' : '') + '" style="background:' + L[0] + ';color:' + L[1] + '">' + esc(L[2]) + '</span>';
  }
  const bankChip = (name) => bankIcon(name);
  // 은행 고르기: 버튼을 누르면 토스처럼 아래에서 '은행을 선택해주세요' 창이 올라옴 (3칸 타일)
  // kind: 'bank' 은행 · 'card' 카드사 · 'acct' 내 계좌(값은 계좌 id)
  const pickInner = (kind, value) => {
    if (kind === 'acct') { const a = value && acct(value); return (a ? acctChip(a) + '<b>' + esc(a.name) + '</b>' : '<span class="bico q">?</span><b>계좌 고르기</b>') + '<span class="chev">' + I.right + '</span>'; }
    const lab = kind === 'card' ? CARD_LABEL[value] || value : value;
    return (value ? bankIcon(value) + '<b>' + esc(lab) + '</b>' : '<span class="bico q">?</span><b>' + (kind === 'card' ? '카드사 고르기' : '은행 고르기') + '</b>') + '<span class="chev">' + I.right + '</span>';
  };
  const bankField = (name, value, attrs, kind) => '<input type="hidden" name="' + name + '" value="' + esc(value || '') + '"' + (attrs || '') + '>' +
    '<button type="button" class="bank-btn' + (value ? '' : ' empty') + '" data-act="bankOpen" data-f="' + name + '"' + (kind ? ' data-k="' + kind + '"' : '') + '>' + pickInner(kind || 'bank', value) + '</button>';
  const CARD_ORDER = ['신한', '삼성', '현대', '국민', '롯데', '하나', '우리', '농협', 'BC', '기업', '카카오뱅크', '토스뱅크', '케이뱅크', '씨티', '새마을금고', '우체국'];
  const CARD_LABEL = { 국민: 'KB국민', 농협: 'NH농협', 기업: 'IBK기업', 새마을금고: '새마을' };
  const cardCo = (n) => { const b = BANK.find((x) => x[0].test(n || '')); return b && CARD_ORDER.includes(b[2]) ? b[2] : ''; };
  // 토스 송금 화면과 같은 순서·이름표
  const POP_ORDER = ['농협', '카카오뱅크', '국민', '토스뱅크', '신한', '우리', '기업', '하나', '새마을금고', '부산', 'iM뱅크', '케이뱅크', '신협', '우체국', 'SC제일', '경남', '광주', '수협', '전북', '제주', '씨티', '산업'];
  const POP_LABEL = { 농협: 'NH농협', 국민: 'KB국민', 기업: 'IBK기업', 새마을금고: '새마을', 산업: 'KDB산업' };
  const bankScope = () => document.querySelector('#sheet:not([hidden])') || document;
  function bankPop(f, kind) {
    const cur = (bankScope().querySelector('[name="' + f + '"]') || {}).value;
    const tile = (v, icon, lab) => '<button type="button" class="bp-tile' + (v === cur ? ' on' : '') + '" data-act="bankPick" data-f="' + f + '" data-b="' + esc(v) + '"' + (kind ? ' data-k="' + kind + '"' : '') + '>' + icon + '<span>' + esc(lab) + '</span></button>';
    // 내 계좌 목록(로고 · 이름). 잔액은 헷갈려서 빼고, 그 계좌에서 이미 나가는 카드만 오른쪽에(온 12/16)
    const list = kind === 'acct' ? S.accounts.filter((a) => a.type !== 'local').map((a) => { const cs = S.cards.filter((c) => c.accountId === a.id).map((c) => c.name);
      return '<button type="button" class="bp-row' + (a.id === cur ? ' on' : '') + '" data-act="bankPick" data-f="' + f + '" data-b="' + esc(a.id) + '" data-k="acct">' + acctChip(a) + '<span class="bp-nm"><b>' + esc(a.name) + '</b></span>' + (cs.length ? '<span class="bp-amt">' + esc(cs.join(' · ')) + ' 출금</span>' : '') + '</button>'; })
      : kind === 'card' ? CARD_ORDER.map((b) => tile(b, bankIcon(b, 'xl'), CARD_LABEL[b] || b)) : null;
    let el = document.getElementById('bankPop');
    if (!el) { el = document.createElement('div'); el.id = 'bankPop'; document.body.appendChild(el); }
    el.innerHTML = '<div class="bp-scrim" data-act="bankClose"></div><section class="bp" role="dialog" aria-modal="true"><i class="bp-grab"></i><h3>' + (kind === 'acct' ? '내 계좌에서 골라 주세요' : kind === 'card' ? '카드사를 선택해주세요' : '은행을 선택해주세요') + '</h3><div class="' + (kind === 'acct' ? 'bp-list' : 'bp-grid') + '">' +
      (list ? list.join('') : POP_ORDER.map((b) => '<button type="button" class="bp-tile' + (b === cur ? ' on' : '') + '" data-act="bankPick" data-f="' + f + '" data-b="' + b + '">' + bankIcon(b, 'xl') + '<span>' + (POP_LABEL[b] || b) + '</span></button>').join('')) +
      '</div></section>';
    el.hidden = false; requestAnimationFrame(() => el.classList.add('on'));
  }
  function bankClose() { const el = document.getElementById('bankPop'); if (!el) return; el.classList.remove('on'); el.hidden = true; }
  const acctChip = (a) => bankChip(a.bank || a.name);

  // ===== 이번 급여로 버티면 (이전 대시보드의 전체자금예상) =====
  function hero(link) {
    const st = C.status(S, today());
    const ahead = st.daysLeft <= 10;
    const P = ahead ? C.addMonths(st.P, 1) : st.P;
    const f = C.flow(S, P, today());
    const short = f.left < 0; const L = f.lines;
    const lines = [['수입', L.income, 'in'], ['카드값', -L.card], ['통장 고정비', -L.fixed], ['대출·이자', -L.loan], ['가계부 통장 지출', -L.living], ['정산·기타', -L.other]].filter((x, i) => i < 4 || x[1]);
    return '<' + (link ? 'a href="#/flow"' : 'section') + ' class="hero tint ' + (short ? 'red' : 'amber') + '"><span class="hero-label">전체자금예상 <span class="pill-s">' + (short ? '부족' : '여유') + '</span></span>' +
      '<span class="hero-num">' + (short ? '− ' : '+ ') + won(f.left) + '원</span><span class="hero-sub">' + (ahead ? (noSal() ? md(C.addDays(st.end, 1)) + '부터 ' + pName(P) + ' 예상' : md(C.addDays(st.end, 1)) + ' 급여로 ' + pName(P) + ' 버티면') : pName(P) + ' 수입과 전체 지출 기준') + '</span>' +
      '<div class="hero-lines">' + lines.map(([l, n, c]) => '<div><span>' + l + '</span><b' + (c ? ' class="' + c + '"' : '') + '>' + (n > 0 ? '+' : n < 0 ? '−' : '') + won(n) + '</b></div>').join('') + '</div></' + (link ? 'a' : 'section') + '>';
  }

  // ===== 현황: 머리 카드 (지금 쓸 수 있는 돈) =====
  function homeMast(st) {
    const t = today();
    const ahead = st.daysLeft <= 10; const P = ahead ? C.addMonths(st.P, 1) : st.P;
    const f = C.flow(S, P, t); const short = f.left < 0;
    return '<header class="masthead"><div class="mast home"><div class="mast-top"><div><p class="mast-lab">지금 쓸 수 있는 돈</p><b class="mast-num">' + wonS(st.spendable) + '<em>원</em></b></div>' +
      '<a class="mast-btn" href="#/settings" aria-label="설정">' + I.gear + '</a></div>' +
      '<p class="mast-sub">' + pName(st.P) + PW() + ' · ' + md(st.start) + ' – ' + md(st.end) + ' · <b>' + st.daysLeft + '일 남음</b></p>' +
      '<div class="mast-chips"><a href="#/flow" class="' + (short ? 'bad' : 'good') + '"><span>' + (noSal() ? (ahead ? pName(P) : '이번 달') : ahead ? mName(P) + ' 급여로' : '이번 급여로') + '</span><b>' + (short ? '부족 −' : '여유 +') + won(f.left) + '</b></a>' +
      '<a href="#/flow" class="' + (st.forecast < 0 ? 'bad' : '') + '"><span>' + md(st.end) + ' 예상 잔액</span><b>' + wonS(st.forecast) + '</b></a></div></div></header>';
  }

  // ===== 현황 v3: 이번 달 더 써도 되는 돈 하나 + 할 일 + 통장·카드 =====
  const outRows = (n) => C.monthOutlook(S, today(), n || 7);
  const sign = (n) => (n < 0 ? '−' : '') + won(n);
  // 여유 / 부족(비상금 선 아래) / 위험(0 아래). 이번 달 remaining은 비상금을 이미 뺀 값
  const bufAmt = (M) => C.bufOf(S, M || today().slice(0, 7));
  const level = (r, first) => { const B = bufAmt(r.month); const left = first ? r.remaining + B : r.room; return { B, left, k: left < 0 ? 'risk' : left < B ? 'short' : 'ok' }; };
  const VLAB = { ok: '여유', short: '주의', risk: '부족' };
  const vCls = (k) => (k === 'ok' ? '' : k === 'short' ? ' bad' : ' bad risk');
  const shortWon = (n) => { n = Math.round(n); if (n >= 10000) return (n / 10000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '') + '만'; if (n >= 1000) return Math.round(n / 1000) + '천'; return won(n); };
  // 현황 = 흐름과 같은 기간·같은 계산 (지금 통장 + 남은 수입 − 남은 나갈 돈)
  // 현황 = 이번 달(달력) 카드로 쓸 수 있는 돈: 이번 달 쓴 카드값이 나가는 기간(다음 월급 주기)이 끝날 때 남을 돈 − 비상금
  // 지금 기간의 카드값(지난달 쓴 것)을 낼 돈이 모자라면 아래에 따로 한 줄
  // N월에 쓴 카드값이 나가는 통장 기간 (그 달 쓴 카드값 = 다음 달 카드 날)
  const payP = (M) => { const M1 = C.addMonths(M, 1); const d = S.cards.length ? S.cards.map((c) => C.cardPayDate(c, M1)).sort().pop() : M1 + '-15'; return C.periodOf(S, d); };
  // 지금 기간 카드값을 낼 통장 돈이 모자라면 한 줄 (상단 카드·예상 이번 달 같이 씀)
  function cashWarn(t, spend) { const P0 = curP(); if (P0 >= payP(t.slice(0, 7))) return '';
    const F0 = flowBlock(P0, t); const cs = F0.f.schedule.filter((x) => x.src === 'card' && !x.done && x.amount); const when = cs.length ? mName(cs[0].payMonth) + ' 카드값' : '이번 카드값';
    if (F0.left < 0) return '<p class="mast-warn"><b>현금은 쓰면 안 돼요</b> · ' + when + ' ' + shortWon(-F0.left) + '원 부족</p>';
    if (spend > 0 && F0.left < spend) return '<p class="mast-warn soft">현금은 <b>' + shortWon(F0.left) + '원</b>까지만 · 나머지는 카드로</p>';
    return ''; }
  function homeMast3() {
    const t = today(); const M = t.slice(0, 7), M1 = C.addMonths(M, 1);
    const P = payP(M); const F = flowBlock(P, t);
    // 갚을 돈 계획은 흐름(F.left)에 이미 들어 있음 (예상 화면과 같은 계산)
    const left = F.left, spend = left - F.B;
    const k = left < 0 ? 'risk' : left < F.B ? 'short' : 'ok', short = k !== 'ok';
    const end = C.addDays(M1 + '-01', -1), days = Math.max(1, C.daysBetween(t, end) + 1);
    const warn = cashWarn(t, spend);
    const sub = spend >= 0 ? '<b>하루 약 ' + shortWon(Math.floor(spend / days)) + '원</b><span class="mast-buf"> · 남은 ' + days + '일</span>' : '쓰면 <b>' + shortWon(-spend) + '원</b> 모자라요';
    return '<header class="masthead"><div class="mast home v3 v4' + (short ? ' short' : '') + (k === 'risk' ? ' risk' : '') + '"><div class="mast-top"><div class="mast-main"><p class="mast-lab">' + mName(M) + ' 자금 현황<span class="verdict' + vCls(k) + '">' + VLAB[k] + '</span></p><b class="mast-num' + vCls(k) + '">' + (spend < 0 ? '−' : '') + won(Math.abs(spend)) + '<em>원</em></b></div>' +
      '<a class="mast-btn" href="#/more" aria-label="전체 메뉴">' + MENU_IC + '</a></div>' +
      '<p class="mast-sub">' + sub + '<span class="mast-buf"> · 비상금 <button class="buf-link" data-act="setBufMonth" data-m="' + C.addMonths(P, -1) + '">' + shortWon(F.B) + '원<svg class="buf-pen" viewBox="0 0 16 16" aria-hidden="true"><path d="M10.5 2.5l3 3L5 14H2v-3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg></button> 기준</span>' + '</p>' + warn +
      '</div></header>';
  }
  function todoList() {
    const t = today(); const st = C.status(S, t); const out = [];
    for (const x of C.todos(S, t)) {
      // 월급 같은 돈이 들어와야 옮길 수 있는 건 그날이 되기 전엔 '지금 할 일'에 안 띄움(온). 통장 계획에는 그대로 보임
      if (x.kind === 'move' && x.after && t < x.due) continue;
      if (x.kind === 'move') out.push({ key: x.key, due: x.due, act: 'todoMove', dl: true, data: { key: x.key }, t: esc(x.from.name) + ' → ' + esc(x.to.name) + ' ' + won(x.amount) + '원 옮기기', s: moveWhy(x) + (x.enough ? '' : ' · 옮겨도 ' + won(x.need - x.amount) + '원 모자라요'), warn: !x.enough || x.excluded });
      else if (x.kind === 'check') out.push({ key: x.key, due: x.due, act: 'sched', data: { k: x.item.key, p: x.P }, t: esc(x.item.name) + ' 실제 금액 대조하기', s: md(x.item.date) + ' ' + (x.item.dir === 'in' ? '입금' : '출금') + ' · 예상 ' + won(x.item.amount) + '원' });
      else out.push({ key: x.key, due: x.due, dl: true, act: 'cardApp', data: { id: x.card.id, m: x.m }, t: esc(x.card.name) + ' ' + mName(x.m) + ' 결제 예정 금액 적기', s: md(x.payDate) + ' 출금 · 카드앱 숫자를 적으면 계산이 정확해져요' });
    }
    const cp = C.cashPlan(S, t);
    cp.rows.filter((r) => r.low < 0 && !cp.moves.some((m) => m.from && m.to.id === r.account.id) && !sosOf(cp, t).some((x) => x.acct.id === r.account.id)).forEach((r) => out.push({ key: 'low:' + r.account.id, due: t, act: 'planAcct', data: { id: r.account.id }, t: esc(r.account.name) + ' 채우기', s: '카드값·이자 나가기 전에 ' + won(-r.low) + '원 모자라요', warn: true }));
    const aa = Math.max(0, ...S.accounts.map((a) => a.balanceAt || 0));
    const stale = aa ? C.daysBetween(new Date(aa).toISOString().slice(0, 10), t) : 99;
    if (S.accounts.length && stale >= 3) out.push({ key: 'bal', due: t, act: 'href', href: '#/input', t: '통장 잔액 다시 적기', s: '확인한 지 ' + (aa ? stale + '일' : '오래') + ' 됐어요' });
    soonList().forEach((x) => { const n = daysTo(x.info.contractEnd); out.push({ key: 'ct:' + x.id, due: n >= 0 ? x.info.contractEnd : t, dl: n >= 0, act: 'fixedInfo', data: { id: x.id }, t: esc(x.name) + ' 약정이 ' + (n < 0 ? '끝났어요' : n + '일 뒤 끝나요'), s: n < 0 ? '요금이 올랐는지 확인해요' : '바꿀지, 이어갈지 정해요' }); });
    const bk = S.lastBackup ? C.daysBetween(S.lastBackup, t) : null;
    if (S.started && S.accounts.length && (bk == null || bk >= 7)) out.push({ key: 'bk', due: t, act: 'exportJSON', t: bk == null ? '백업하기' : '백업하기 · ' + bk + '일 지남', s: '파일로 저장해서 원하는 곳에 두세요' });
    // 급한 것(모자람 경고) 먼저, 그다음 날짜순, 같으면 원래 순서(온)
    return out.map((x, i) => Object.assign(x, { i })).sort((a, b) => (!!b.warn - !!a.warn) || (!!b.dl - !!a.dl) || (a.due < b.due ? -1 : a.due > b.due ? 1 : 0) || a.i - b.i);
  }
  // ===== 비상 알림: 곧 나갈 돈이 모자랄 때 채울 방법을 순서대로 =====
  const sosOf = (cp, t) => cp.shorts.filter((x) => C.daysBetween(t, x.date) <= 3);
  const whenTxt = (t, d) => { const n = C.daysBetween(t, d); return n <= 0 ? '오늘' : n === 1 ? '내일' : n === 2 ? '모레' : md(d); };
  const jong = (w) => { const c = String(w).charCodeAt(String(w).length - 1) - 0xac00; return c >= 0 && c <= 11171 ? c % 28 : 0; };
  function sosCard(t) {
    const x = sosOf(C.cashPlan(S, t), t)[0]; if (!x) return '';
    const nm = (w) => (w.src === 'card' ? w.name.replace(/ ?\d+월 결제$/, '') + '값' : w.name);
    const what = x.why.length ? esc(nm(x.why[0])) + (x.why.length > 1 ? ' 외 ' + (x.why.length - 1) + '건' : '') : '나갈 돈';
    let left = x.need; const accs = [];
    for (const c of x.cands) { if (left <= 0) break; const a = Math.min(c.cap, left); left -= a; accs.push(esc(c.account.name) + ' ' + won(a)); }
    const moved = x.need - left; const rs = S.settings.reserves || [];
    const line = (t1, s1, amt, act) => '<' + (act ? 'button data-act="editReserve"' + (act.id ? ' data-id="' + esc(act.id) + '"' : '') : 'div') + ' class="sos-step"><span class="grow"><span class="t">' + t1 + '</span>' + (s1 ? '<span class="s">' + s1 + '</span>' : '') + '</span><b>' + amt + '</b></' + (act ? 'button' : 'div') + '>';
    let steps = moved ? line('통장끼리 옮기기', accs.join(' · '), won(moved) + '원') : '';
    if (left > 0) {
      steps += rs.length ? rs.map((r) => line(esc(r.name), esc(r.note || ''), r.amount ? '약 ' + won(r.amount) + '원' : '', { id: r.id })).join('') : line('페이머니·포인트', '있으면 눌러서 적어 두세요', '', {});
      steps += line('카드 현금서비스', '수수료가 커서 마지막에', '');
    }
    // 나가는 날 아침에 빠질 수 있으니 전 영업일까지 채우기 (통장 옮기기와 같은 기준)
    const sosDue = (() => { const d = C.bizBefore(C.addDays(x.date, -1)); return d < t ? t : d; })();
    const sub = left <= 0 ? '통장끼리 옮기면 채워져요' : moved ? '옮겨도 ' + won(left) + '원 모자라요' : '통장엔 옮길 돈이 없어요';
    return '<details class="sos"><summary><span class="grow"><span class="sos-t">' + what + ' ' + won(x.need) + '원 채우기</span><span class="sos-s">' + md(x.date) + ' 출금 · ' + sub + '</span></span><span class="due">' + whenTxt(t, sosDue) + '까지</span></summary>' +
      '<div class="sos-body">' + steps + (rs.length ? '<button class="link-btn" data-act="editReserve">+ 급할 때 쓸 돈 적기</button>' : '') + '</div></details>';
  }
  function editReserve(id) {
    S.settings.reserves = S.settings.reserves || [];
    const x = id ? S.settings.reserves.find((y) => y.id === id) : null;
    formSheet(x ? '급할 때 쓸 돈 고치기' : '급할 때 쓸 돈 적어 두기', [
      { name: 'name', label: '이름', value: x ? x.name : '', ph: '예: 토스 포인트, 네이버페이 포인트, 카카오페이머니' },
      { name: 'amount', label: '지금 있는 돈 (대략)', type: 'money', value: x ? x.amount || '' : '' },
      { name: 'note', label: '쓰는 방법 (안 적어도 돼요)', value: x ? x.note || '' : '', ph: '예: 토스 앱에서 출금하면 바로 들어와요' },
    ], () => {
      const name = val('name').trim(); if (!name) return toast('이름을 적어 주세요');
      const y = x || { id: uid() }; Object.assign(y, { name, amount: Math.abs(parseAmt(val('amount'))) || 0, note: val('note').trim() });
      if (!x) S.settings.reserves.push(y);
      return true;
    }, x ? () => { S.settings.reserves = S.settings.reserves.filter((y) => y !== x); return true; } : null);
  }
  // 옮기는 이유: "신한 이자 12/5 출금 · 한도 4천 원 남음"
  function moveWhy(x) {
    const names = x.why.map((w) => w.name.replace(/ ?\d+월 결제$/, ''));
    return esc(names.slice(0, 2).join(', ') + (names.length > 2 ? ' 외 ' + (names.length - 2) + '건' : '')) + ' ' + md(x.payDate) + ' 출금' + (x.after ? ' · ' + esc(x.after) + ' 들어온 뒤 옮기기' : '') + (x.excluded ? ' · 합계 제외 통장' : '');
  }
  // ===== 현황: 통장별 돈 계획 (월급 들어오면 어디에 얼마 두고 어디로 옮길지) =====
  const fin = (r) => r.now + r.inSum - r.outSum + r.mvIn - r.mvOut;
  function planCard() {
    const t = today(); const p = C.cashPlan(S, t); if (!p.rows.length) return '';
    const sal = p.rows.some((r) => r.items.some((it) => it.cat === '급여'));
    const mv = p.moves.filter((m) => m.from);
    const lows = p.rows.filter((r) => r.low < 0); const lack = lows.reduce((n, r) => n - r.low, 0);
    // 모자라는 통장이 있으면 그 금액을, 다 되면 '옮기지 않아도 돼요'
    const sub = mv.length ? mv.length + '번 옮기면 돼요' + (lack ? ' · 그래도 ' + won(lack) + '원 모자라요' : '') : lack ? (lows.length === 1 ? esc(lows[0].account.name) + ' ' : '') + won(lack) + '원 모자라요 · 옮겨서 채울 돈이 없어요' : '옮기지 않아도 다 나가요';
    return '<section class="card">' + head('통장별 잔액', md(p.end) + ' 카드값까지') +
      '<p class="hint plan-hint"><b>' + sub + '</b></p>' +
      (mv.length ? '<div class="plan-moves">' + mv.map((m) => '<button class="plan-move' + (m.enough ? '' : ' warn') + '" data-act="todoMove" data-key="' + esc(m.key) + '"><span class="pm-when">' + md(m.due) + '까지</span><span class="pm-what">' + esc(m.from.name) + ' → ' + esc(m.to.name) + ' <b>' + won(m.amount) + '원</b></span><span class="pm-why">' + moveWhy(m) + '</span></button>').join('') + '</div>' : '') +
      // 한 줄씩 촘촘하게: 통장 · 남는 돈 (모자랄 때만 설명)
      (() => { const prow = (r) => row({ act: 'planAcct', data: { id: r.account.id }, cls: 'plan-row', lead: bankChip(r.account.bank || r.account.name), t: esc(r.account.name) + (r.included ? '' : '<small class="plan-x">합계 제외</small>'),
        amt: (fin(r) < 0 ? '−' : '') + won(fin(r)) + '원', amtCls: r.low < 0 ? 'warn' : '', end: r.low < 0 ? '중간에 모자라요' : '' });
        return p.rows.map(prow).join(''); })() + '</section>';
  }
  function planAcct(id) {
    const t = today(); const p = C.cashPlan(S, t); const r = p.rows.find((x) => x.account.id === id); if (!r) return;
    const ev = r.items.map((it) => ({ date: it.date, name: it.name, d: it.dir === 'in' ? it.amount : -it.amount }));
    for (const m of p.moves) { if (m.to.id === id) ev.push({ date: m.due, name: (m.from ? m.from.name : '') + '에서 받기', d: m.amount, mv: true }); if (m.from && m.from.id === id) ev.push({ date: m.due, name: m.to.name + '로 보내기', d: -m.amount, mv: true }); }
    ev.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : b.d - a.d));
    let cur = r.now;
    const lines = ev.map((e) => { cur += e.d; return '<div class="plan-line' + (e.mv ? ' mv' : '') + (cur < 0 ? ' neg' : '') + '"><span class="d">' + md(e.date) + '</span><span class="n">' + esc(e.name) + '</span><span class="a ' + (e.d > 0 ? 'in' : '') + '">' + (e.d > 0 ? '+' : '−') + won(e.d) + '</span><span class="r">' + (cur < 0 ? '−' : '') + won(cur) + '</span></div>'; }).join('');
    const a = r.account;
    openSheet({ title: a.name + ' 통장 날짜별 잔액', body: () => '<p class="hint">' + (a.type === 'overdraft' ? '마이너스통장은 <b>남은 한도</b>로 계산해요. 0 아래로 내려가면 출금이 안 돼요.' : '통장 잔액으로 계산해요.') + (r.included ? '' : ' 합계에서는 빠진 통장이지만 이자가 나가서 같이 계산해요.') + '</p>' +
      '<div class="plan-line th"><span class="d">날짜</span><span class="n">지금 쓸 수 있는 돈</span><span class="a"></span><span class="r">' + (r.now < 0 ? '−' : '') + won(r.now) + '</span></div>' + lines +
      '<p class="hint">오른쪽 숫자는 그날 돈이 나간 뒤 남는 돈이에요. 파란 줄은 미리 옮겨 두면 좋은 돈이에요.</p>' });
  }
  // 월간 흐름(B): 수입·카드값·고정비·대출 합계 줄, 누르면 날짜별 목록+합계. 종합(이번 달)과 예상(고른 달)이 같이 씀
  const mfBuf = () => { const B = bufAmt(); return B ? '<small class="mf-buf">비상금 ' + shortWon(B) + '원 기준</small>' : ''; };
  // 홈 통장 흐름: 지금 기간, 그 기간 카드값이 다 나가면 다음 기간
  function flowDefault(t) { const cur = curP(); const f0 = C.flow(S, cur, t); const cs = f0.schedule.filter((x) => x.src === 'card' && x.amount);
    return (cs.length && cs.every((x) => x.done)) || C.daysBetween(t, f0.end) <= 1 ? C.addMonths(cur, 1) : cur; }
  // 흐름 맨 위 잔액: 지금 기간이면 지금 쓸 수 있는 돈, 다음 기간부터는 앞 기간이 끝날 때 남을 돈
  const flowInc = () => new Set(S.accounts.filter((a) => a.include !== false && a.type !== 'local').map((a) => a.id));
  const flowNet = (P, t) => { const cnt = C.countsIn(S); const xs = C.flow(S, P, t).schedule.filter((x) => x.amount && !x.done && cnt(x)); return sum(xs, (x) => (x.dir === 'in' ? x.amount : -x.amount)) + C.extCovered(S, xs, t); };
  // 지금 기간 시작 통장(월급 전 잔액, 온 12/15): 한 번 정하면 고정. 없으면 지금 잔액에서 이 기간에 지난 일정·기록을 거꾸로 빼서 어림
  const recEff = (r, inc) => { let e = 0; if (r.from && r.from.type === 'account' && inc.has(r.from.id)) e -= r.amount; if (r.to && r.to.type === 'account' && inc.has(r.to.id)) e += r.amount; return e; };
  function periodRecs(P, t) { const f = C.flow(S, P, t); const inc = flowInc(); return S.records.filter((r) => r.date >= f.start && r.date <= t && recEff(r, inc)).map((r) => ({ r, e: recEff(r, inc) })); }
  function guessStart(P, t) { const inc = flowInc(); const f = C.flow(S, P, t);
    const done = f.schedule.filter((x) => x.amount && x.done && inc.has(x.acct));
    return C.status(S, t).spendable - sum(done, (x) => (x.dir === 'in' ? x.amount : -x.amount)) - sum(periodRecs(P, t), (x) => x.e); }
  const FS_FROM = '2027-01'; // 12/24~ 기간부터 (온 12/15: 11월 흐름은 안 함)
  function fixedStart(P, t) { if (P !== curP() || P < FS_FROM) return null; S.flowStarts = S.flowStarts || {};
    if (S.flowStarts[P] == null) { S.flowStarts[P] = { amount: Math.round(guessStart(P, t)), auto: true }; for (const k of Object.keys(S.flowStarts)) if (k < C.addMonths(P, -6)) delete S.flowStarts[k]; save(); }
    return S.flowStarts[P].amount; }
  function flowStart(P, t) {
    const cur = curP(); if (P < cur) return null;
    if (P === cur) return C.status(S, t).spendable;
    let v = C.status(S, t).spendable, Q = cur; let n = 0;
    while (Q < P && n++ < 24) { v += flowNet(Q, t); Q = C.addMonths(Q, 1); }
    return v;
  }
  function flowBlock(P, t) {
    const cur = curP(); const f = C.flow(S, P, t);
    const items = f.schedule.filter((x) => x.amount).slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.dir === 'in' ? -1 : 1)));
    const kind = (x) => (x.dir === 'in' ? 'in' : x.src === 'card' ? 'card' : (x.src === 'loan' || x.cat === '대출') ? 'loan' : 'fix');
    const by = (k) => items.filter((x) => kind(x) === k);
    const tot = (xs) => sum(xs, (x) => x.amount);
    // 잔액이 있으면 아직 안 지난 것만 셈 (지난 것은 이미 잔액에 들어 있음)
    const start = flowStart(P, t); const inc = flowInc(); const cIn = C.countsIn(S);
    const counted = (xs) => (start == null ? xs : xs.filter((x) => !x.done && cIn(x)));
    const ctot = (xs) => tot(counted(xs));
    // 연하게 = 계산에 안 들어감 (지난 것, 머니에 안 넣는 통장)
    const isPast = (x) => x.date < t || x.done || (start != null && !cIn(x));
    // 갚을 돈 계획: 이 기간에 카드값이 나가는 달(예상 화면의 그 달)의 몫
    const orow = start != null ? outRows(7).find((x) => payP(x.month) === P) : null; const debts = orow ? orow.debtLines.filter((l) => l.debt.dir === 'pay' && l.amount) : []; const debtPay = sum(debts, (l) => l.amount);
    const left = (start || 0) + ctot(by('in')) - ctot(items.filter((x) => x.dir === 'out')) + (start == null ? 0 : C.extCovered(S, counted(items), t)) - debtPay;
    // 부호는 작고 가볍게(.sg)
    const MN = '<span class="sg">−</span>', PL = '<span class="sg">+</span>';
    // 펼친 목록은 표처럼: 날짜 · 항목 · 금액 줄 맞춤
    // 합계 제외 통장 출금: 오른쪽은 우리 통장에서 실제로 나가는(옮기는) 돈, 원래 금액은 이름 옆에 '예상'(온 12/14)
    const netOut = (x) => (start != null && !x.done && x.dir === 'out' && x.src !== 'card' && (acct(x.acct) || {}).include === false && counted([x]).length ? x.amount - C.extCovered(S, [x], t) : x.amount);
    const r = (x) => { const v = netOut(x); const nt = v > 0 && v !== x.amount;
      // 누르면 이번 달만 금액·날짜 바꾸기·건너뛰기(옛 급여주기 흐름 화면에서 옮김, 온 12/14). 카드값은 카드 화면에서
      const tap = x.key && x.src !== 'card' && x.src !== 'debt' && !String(x.key).startsWith('debt');
      return '<div class="mf-tr' + (isPast(x) ? ' off' : '') + (tap ? ' tap" data-act="sched" data-k="' + esc(x.key) + '" data-p="' + esc(P) : '') + '"><span class="d">' + md(x.date) + '</span>' + (nt ? '<span class="n two"><span class="nm">' + esc(x.name) + '</span><small>예상 ' + won(x.amount) + '</small></span>' : '<span class="n">' + esc(x.name) + '</span>') + '<b class="amt' + (x.dir === 'in' ? ' in' : '') + '">' + (x.dir === 'in' ? PL : MN) + won(nt ? v : x.amount) + '</b></div>'; };
    // 카드값은 카드 아래에 청구(카드앱 확인액)와 미청구(그 뒤 쓴 것·카드로 나갈 고정비)를 나눠 보여줌
    const sub = (x, lab, amt, note) => '<div class="mf-tr sub' + (isPast(x) ? ' off' : '') + '"><span class="d"></span><span class="n">' + lab + (note ? '<small>' + note + '</small>' : '') + '</span><b class="amt">' + won(amt) + '</b></div>';
    // 카드값은 카드 아래에 고정비 · 할부 · 이번 달 쓴 것으로 나눠 보여줌 (항목은 카드 화면에서)
    const cardRows = (x) => { if (x.src !== 'card') return ''; const b = C.cardBill(S, x.id, x.payMonth); if (b.paidAmount != null) return '';
      const fx = sum(b.items.filter((i) => i.src === 'fixed'), (i) => i.amount), inst = sum(b.items.filter((i) => i.inst), (i) => i.amount), used = Math.max(0, b.total - fx - inst);
      const fxs = b.items.filter((i) => i.src === 'fixed').map((i) => '<div class="mf-tr sub it' + (isPast(x) ? ' off' : '') + '"><span class="d"></span><span class="n">' + esc(i.name) + '</span><b class="amt">' + won(i.amount) + '</b></div>').join('');
      return (fx ? sub(x, '고정비', fx, '') + fxs : '') + (inst ? sub(x, '할부', inst, '') : '') + sub(x, '사용', used, ''); };
    // 합계 제외 통장에서 나가는 것(지난 것 포함)은 칸 합계에서 뺌(온)
    const extOut = (x) => { if (x.dir !== 'out' || x.src === 'card') return false; const a = acct(x.acct); return !!a && a.include === false && a.type !== 'local'; };
    // 합계 제외 통장 잔액으로 내는 것: 그 항목 바로 밑에 어느 통장 돈인지 적고, 칸 합계에서는 뺌(온)
    const covRow = (x) => { if (start == null || !extOut(x)) return '';
      const u = x.done ? x.amount : counted([x]).length ? C.extCovered(S, [x], t) : 0; if (u <= 0 || (!x.done && u < x.amount)) return ''; // 일부만 그 통장 돈이면 오른쪽 금액이 이미 우리 통장 몫 // 지난 것도 어느 통장에서 나갔는지 표시(온)
      return '<div class="mf-tr sub mf-cov' + (isPast(x) ? ' off' : '') + '"><span class="d"></span><span class="n">' + (u < x.amount ? won(u) + '원은 ' : '') + esc(((acct(x.acct) || {}).bank || (acct(x.acct) || {}).name || '그').replace(/^([가-힣A-Za-z]+?)(은행|뱅크)?$/, (m, a, b) => a + (b || '은행')) + ' 계좌에서 출금') + '</span></div>'; };
    const list = (xs) => xs.map((x) => r(x) + cardRows(x) + covRow(x)).join('');
    const cnt = (xs) => (counted(xs).length || xs.length) + '건';
    const grp = (k, lab) => { const xs = by(k); if (!xs.length) return '';
      return '<details class="mf-fold"><summary>' + row({ t: lab, s: cnt(xs, '나감'), amt: MN + won(tot(xs)) }) + '</summary>' + list(xs) + '<div class="kv tot"><div><span>' + lab + ' 합계</span><b>' + won(tot(xs)) + '원</b></div></div></details>'; };
    // 한 줄짜리 칸: 누르면 날짜별 목록이 펼쳐짐
    // 칸에는 계산에 들어가는 것만 (합계 제외 통장 수입·지역화폐는 뺌) → 칸 합계 = 계산에 쓰는 값
    const boxT = (xs0) => { const xs = start == null ? xs0 : xs0.filter((x) => cIn(x)); const cov = start == null ? 0 : C.extCovered(S, counted(xs), t) + sum(xs.filter((x) => x.done && extOut(x)), (x) => x.amount); return tot(xs) - cov; };
    const box = (cls, lab, xs0, verb, sign) => { const xs = start == null ? xs0 : xs0.filter((x) => cIn(x)); if (!xs.length) return ''; const n = counted(xs).length; const T = boxT(xs0);
      return '<details class="mf-sec ' + cls + ' mf-infold"><summary class="mf-cap"><span>' + lab + '<small>' + xs.length + '건' + (xs.length && !n ? ' · 다 ' + verb : '') + '</small></span><span class="mf-capr"><b>' + sign + won(T) + '</b><em class="mf-chev"></em></span></summary>' + list(xs) + '<div class="kv tot"><div><span>' + lab + ' 합계</span><b>' + won(T) + '원</b></div></div></details>'; };
    const ins = by('in'), cards = by('card'), fixed = by('loan').concat(by('fix'));
    let h = '';
    if (start != null) { const od = S.accounts.some((a) => inc.has(a.id) && a.type === 'overdraft');
      const fs = fixedStart(P, t);
      const cap = '<span>' + (P === curP() ? '지금 통장' + (od ? '<small>마통 한도 포함</small>' : '') : '시작 통장<small>' + md(C.addDays(f.start, -1)) + ' 월급 전 · 예상</small>') + '</span>';
      const amt = (chev) => '<span class="mf-capr"><b>' + (start < 0 ? MN : '') + won(Math.abs(start)) + '</b><em class="mf-chev' + chev + '"></em></span>';
      // 지금 통장: 누르면 통장마다 쓸 수 있는 돈 (합계에 넣는 통장만)
      const accs = P === curP() ? S.accounts.filter((a) => inc.has(a.id) && a.balanceDate) : [];
      h += accs.length > 1 ? '<details class="mf-sec mf-bal mf-infold"><summary class="mf-cap">' + cap + amt('') + '</summary>' + accs.map((a) => '<div class="mf-tr"><span class="d"></span><span class="n">' + esc(a.name) + '</span><b class="amt">' + won(C.available(a, C.accountBalance(S, a.id, t))) + '</b></div>').join('') + '</details>'
        : '<div class="mf-sec mf-bal"><div class="mf-cap">' + cap + amt(' mf-sp') + '</div></div>';
      // 지금 기간: 지금 통장은 위에 작게, 계산 줄은 고정한 시작 통장(월급 전)부터
      if (fs != null) { h = '';
        h += '<button class="mf-sec mf-bal mf-start" data-act="flowStartEdit" data-p="' + esc(P) + '"><div class="mf-cap"><span>시작 통장<small>' + md(C.addDays(C.flow(S, P, t).start, -1)) + ' 월급 전</small></span><span class="mf-capr"><b>' + (fs < 0 ? MN : '') + won(Math.abs(fs)) + '</b><em class="mf-chev mf-sp"></em></span></div></button>'; } }
    if (ins.length) h += box('in', '수입', ins, '받음', PL);
    if (cards.length) h += box('out k-card', '카드값', cards, '나감', MN);
    if (by('loan').length) h += box('out k-loan', '대출·이자', by('loan'), '나감', MN);
    if (debtPay) h += '<details class="mf-sec out k-debt mf-infold"><summary class="mf-cap"><span>갚을 돈<small>' + debts.length + '건</small></span><span class="mf-capr"><b>' + MN + won(debtPay) + '</b><em class="mf-chev"></em></span></summary>' + debts.map((l) => '<button class="mf-tr" data-act="debt" data-id="' + esc(l.debt.id) + '"><span class="d">' + (l.date ? md(l.date) : '매달') + '</span><span class="n">' + esc(l.debt.who) + '</span><b class="amt">' + MN + won(l.amount) + '</b></button>').join('') + '</details>';
    if (by('fix').length) h += box('out k-fix', '고정비', by('fix'), '나감', MN);
    if (!ins.length && !cards.length && !fixed.length) h += '<p class="hint">이 달에 들어오고 나갈 돈이 아직 없어요.</p>';
    // 시작 통장을 고정한 기간: 일정 밖에서 들어오고 나간 돈(이체·현금 등)으로 여유까지 맞춤
    const fs2 = start != null && P === cur && P >= FS_FROM ? (S.flowStarts || {})[P] : null;
    if (fs2) { const exp = fs2.amount + boxT(ins) - boxT(cards) - boxT(by('loan')) - boxT(by('fix')) - debtPay; const gap = Math.round(left - exp);
      if (gap) { const rs = periodRecs(P, t).sort((a, b) => (a.r.date < b.r.date ? -1 : 1)); const rest = gap - sum(rs, (x) => x.e);
        h += '<details class="mf-sec out k-etc mf-infold"><summary class="mf-cap"><span>그 밖에<small>이체·현금 등</small></span><span class="mf-capr"><b>' + (gap < 0 ? MN : PL) + won(Math.abs(gap)) + '</b><em class="mf-chev"></em></span></summary>' +
          rs.map((x) => '<div class="mf-tr"><span class="d">' + md(x.r.date) + '</span><span class="n">' + esc(cleanMemo(x.r.memo || x.r.name || '')) + '</span><b class="amt' + (x.e > 0 ? ' in' : '') + '">' + (x.e > 0 ? PL : MN) + won(Math.abs(x.e)) + '</b></div>').join('') +
          (rest ? '<div class="mf-tr"><span class="d"></span><span class="n">잔액 맞추며 생긴 차이</span><b class="amt' + (rest > 0 ? ' in' : '') + '">' + (rest > 0 ? PL : MN) + won(Math.abs(rest)) + '</b></div>' : '') + '</details>'; } }
    // 맨 아래: 수입 − 카드값 − 고정비를 비상금 기준으로 여유/부족/위험
    const B = bufAmt(C.addMonths(P, -1)); const lk = left < 0 ? 'risk' : left < B ? 'short' : 'ok';
    if (P < cur) { const net = tot(ins) - tot(items.filter((x) => x.dir === 'out'));
      h += '<div class="mf-sec mf-left"><div class="mf-cap"><span>남은 돈<small>수입 − 나간 돈</small></span><span class="mf-capr"><b>' + (net < 0 ? MN : PL) + won(Math.abs(net)) + '</b><em class="mf-chev mf-sp"></em></span></div></div>';
      return { h, f, left: net, lk: 'ok', B, cin: tot(ins), ccard: tot(cards), cfix: tot(fixed) }; }
    const shown = left >= 0 && B ? left - B : left; // 비상금 빼고 남는 돈 = 상단 카드 숫자
    h += '<div class="mf-sec mf-left k-' + lk + '"><div class="mf-cap"><span><span class="verdict' + vCls(lk) + '">' + VLAB[lk] + '</span>' + (left < 0 ? '<small>비상금 0원 기준</small>' : B ? '<small>비상금 ' + shortWon(B) + '원 기준</small>' : '') + '</span><span class="mf-capr"><b>' + (shown < 0 ? MN : PL) + won(Math.abs(shown)) + '</b><em class="mf-chev mf-sp"></em></span></div>' + '</div>';
    return { h, f, left, lk, B, cin: ctot(ins), ccard: ctot(cards), cfix: ctot(fixed) };
  }
  // 종합: 이번 달만. 다른 달은 예상 탭에서 같은 모양으로
  // 지금 통장: 흐름과 따로 한 장(온 12/15). 합계에 넣는 통장만, 마통은 남은 한도 포함
  function nowCard(t) { const inc = flowInc(); const as = S.accounts.filter((a) => inc.has(a.id) && a.balanceDate); if (!as.length) return '';
    const sp = C.status(S, t).spendable;
    // 기본은 접어 둠(온 12/16), 누르면 통장마다
    return '<section class="card nowcard"><details class="mf-infold nc-fold"><summary class="sec-head"><h2>통장 잔액</h2><span class="nc-r"><b class="nc-tot">' + (sp < 0 ? '−' : '') + won(Math.abs(sp)) + '원</b><em class="mf-chev"></em></span></summary>' +
      as.map((a) => '<div class="nc-row"><span>' + bankIcon(a.bank || a.name) + '<em>' + esc(a.name) + '</em>' + (a.type === 'overdraft' ? '<small>마통 한도 포함</small>' : '') + '</span><b>' + won(C.available(a, C.accountBalance(S, a.id, t))) + '원</b></div>').join('') + '</details></section>'; }
  function monthFlowCard(t) {
    const P = flowDefault(t); const { h, f } = flowBlock(P, t);
    return '<section class="card mflow"><button class="sec-head mf-head" data-act="mfOpen" data-m="' + P + '"><h2>통장 흐름<small class="mf-range">' + md(f.start) + '~' + md(f.end) + '</small></h2><span>' + I.right + '</span></button>' + h + '</section>';
  }
  function homeScreen() {
    const t = today(); const st = C.status(S, t);
    let h = '';
    // 1. 지금 할 일
    const todo = todoList();
    // 비상: 3일 안에 나갈 돈이 모자라는데 통장끼리 옮겨도 못 채울 때(온) → 할 일 맨 위 줄, 누르면 채울 방법
    const sos = sosCard(t); const nTodo = todo.length + (sos ? 1 : 0);
    h += '<section class="card">' + head('지금 할 일', nTodo ? nTodo + '개' : '') + sos + (todo.length ? todo.map((x) => '<div class="todo-row' + (x.warn ? ' warn' : '') + '">' +
      (x.act === 'href' ? '<a class="grow" href="' + x.href + '">' : '<button class="grow" data-act="' + x.act + '"' + Object.entries(x.data || {}).map(([k, v]) => ' data-' + k + '="' + esc(v) + '"').join('') + '>') +
      '<span class="t">' + x.t + '</span><span class="s">' + x.s + '</span>' + (x.act === 'href' ? '</a>' : '</button>') +
      (x.dl ? '<span class="due">' + whenTxt(t, x.due || t) + '까지</span>' : '') +
      '</div>').join('') : sos ? '' : '<p class="hint">지금 할 일이 없어요.</p>') + '</section>';
    // 2. 이번 달 흐름: 급여주기 안에서 들어오고 나가는 돈, 오늘 기준으로 지난 것과 남은 것
    h += nowCard(t) + monthFlowCard(t);
    // 3. 최근 가계부
    const recent = S.records.slice().sort(newer).slice(0, 3);
    h += '<section class="card">' + head('최근 기록', '', 'book') + (recent.length ? recent.map((r) => recRow(r)).join('') : '<button class="empty-cta" data-act="addRecord">오늘 쓴 돈을 기록해 보세요 ' + I.right + '</button>') + '</section>';
    return h;
  }

  // ===== 전망: 달마다 써도 되는 돈 =====
  let olSel = null;
  function outlookScreen() {
    const rows = outRows(7); const vals = rows.map((r, i) => (i === 0 ? r.remaining : r.room));
    // 막대 = 그달 남는 돈(이번 달은 비상금 빼기 전). 비상금 선 아래면 부족, 0 아래로 내려가면 마이너스
    const Bs = rows.map((x) => bufAmt(x.month)); const lefts = vals.map((v, i) => (i === 0 ? v + Bs[0] : v)); const shorts = lefts.map((x, i) => x < Bs[i]); const ks = lefts.map((x, i) => (x < 0 ? 'risk' : x < Bs[i] ? 'short' : 'ok'));
    const prevM = rows[0] ? C.addMonths(rows[0].month, -1) : null;
    // 지난달 막대 = 그 달 수입 − 나간 돈 (지난달 흐름 맨 아래와 같은 값)
    const pv = prevM ? flowBlock(payP(prevM), today()).left : 0;
    const pmx = Math.max(1, Math.max(0, ...Bs) * 1.4, ...lefts, pv); const nmx = Math.max(0, ...lefts.map((x) => -x), -pv);
    const negH = nmx ? Math.round(120 * nmx / (pmx + nmx)) : 0; const posH = 120 - negH;
    const isPrev = olSel === prevM && !!prevM;
    if (!isPrev && !rows.some((r) => r.month === olSel)) olSel = rows[0] && rows[0].month;
    const si = isPrev ? -1 : Math.max(0, rows.findIndex((r) => r.month === olSel)); const r = isPrev ? null : rows[si]; const B = Bs[Math.max(0, si)]; const v = lefts[si]; const lo = shorts[si]; const k = ks[si]; const over = v - B; const perDay = r ? Math.floor(Math.max(0, over) / Math.max(1, r.daysLeft) / 100) * 100 : 0;
    const shortN = (n) => (n < 0 ? '−' : '') + shortWon(Math.abs(n));
    // 여유 숫자는 막대 꼭대기에 붙어 따라다님, 비상금은 달 이름 바로 아래(누르면 바꾸기)
    const VH = 16; const vLab = (t, barH) => '<span class="ocol-v" style="bottom:' + (barH + 3) + 'px">' + t + '</span>';
    // 비상금: 고른 달만 연필 달고 눌러서 바꿈(온), 나머지 달은 숫자만
    const bufLab = (m, b, on) => on ? '<span class="ocol-buf edit" data-act="setBufMonth" data-m="' + m + '">' + (b ? shortWon(b) : '0') + '<svg class="buf-pen" viewBox="0 0 16 16" aria-hidden="true"><path d="M10.5 2.5l3 3L5 14H2v-3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg></span>' : '<span class="ocol-buf">' + (b ? shortWon(b) : '0') + '</span>';
    let h = '<section class="card">' + head('달마다 여유', '7개월') +
      (Bs.some((b) => b) ? '<div class="olegend"><span><i class="ok"></i>여유</span><span><i class="bad"></i>부족</span><span><i class="risk"></i>위험</span><span><i class="buf"></i>비상금</span></div>' : '') +
      '<div class="ochart">' + (prevM ? '<button class="ocol prev' + (isPrev ? ' on' : '') + '" data-act="olPick" data-m="' + prevM + '"><span class="ocol-pos" style="height:' + (posH + VH) + 'px">' + vLab(shortN(pv), pv > 0 ? Math.max(3, Math.round(posH * pv / pmx)) : 0) + (pv > 0 ? '<i style="height:' + Math.max(3, Math.round(posH * pv / pmx)) + 'px"></i>' : '') + '</span>' + (negH ? '<span class="ocol-neg" style="height:' + negH + 'px">' + (pv < 0 ? '<i style="height:' + Math.max(3, Math.round(negH * -pv / nmx)) + 'px"></i>' : '') + '</span>' : '') + '<span class="ocol-m">' + mName(prevM) + '</span>' + bufLab(prevM, pv < 0 ? 0 : bufAmt(prevM), isPrev) + '</button>' : '') + rows.map((x, i) => {
        const w = lefts[i]; const neg = shorts[i];
        return '<button class="ocol' + (i === si ? ' on' : '') + (neg ? ' neg' : '') + (ks[i] === 'risk' ? ' risk' : '') + '" data-act="olPick" data-m="' + x.month + '">' +
          '<span class="ocol-pos" style="height:' + (posH + VH) + 'px">' + (() => { const bh = (n) => Math.max(3, Math.round(posH * n / pmx)); const b = Math.min(w, Bs[i]); return vLab(shortN(w - Bs[i]), w > 0 ? (w > b ? bh(w - b) : 0) + (b ? bh(b) : 0) : 0); })() + (w > 0 ? (() => { const bh = (n) => Math.max(3, Math.round(posH * n / pmx)); const b = Math.min(w, Bs[i]);
            // 아래 회색 = 그 달 비상금, 위 = 비상금 빼고 남는 돈
            return '<span class="ostack">' + (w > b ? '<i style="height:' + bh(w - b) + 'px"></i>' : '') + (b ? '<em style="height:' + bh(b) + 'px"></em>' : '') + '</span>'; })() : '') + '</span>' +
          (negH ? '<span class="ocol-neg" style="height:' + negH + 'px">' + (lefts[i] < 0 ? '<i style="height:' + Math.max(3, Math.round(negH * -lefts[i] / nmx)) + 'px"></i>' : '') + '</span>' : '') +
          '<span class="ocol-m">' + (i === 0 ? '이번 달' : mName(x.month)) + '</span>' + bufLab(x.month, Bs[i], i === si && !isPrev) + '</button>';
      }).join('') + '</div>';
    if (r) {
      // 이 달에 끝나는 할부·다 갚는 돈·들어올 돈: 칩 대신 한 줄 글로
      const nm = (x) => esc(x.replace(/\s*\d+개월/, '').replace(/\s*\d+건/, '').replace(/\s*다 갚음$/, ''));
      const endI = r.ends.filter((x) => !/다 갚음$/.test(x)).map(nm), endD = r.ends.filter((x) => /다 갚음$/.test(x)).map(nm);
      const notes = [endI.length ? '<b>마지막 할부</b> ' + endI.join(', ') : '', endD.length ? '<b>다 갚음</b> ' + endD.join(', ') : '', r.extras.length ? '<b>비정기 수입</b> ' + r.extras.map((x) => esc(x.name)).join(', ') : ''].filter(Boolean);
      const tags = notes.join('<br>');
      h += '<button class="opick' + vCls(k) + '" data-act="outlookDetail" data-m="' + r.month + '">' +
        '<span class="opick-top"><span class="opick-m">' + mName(r.month) + '<small class="opick-rg">' + (si === 0 ? md(today()) : md(r.month + '-01')) + '~' + md(C.addDays(C.addMonths(r.month, 1) + '-01', -1)) + '</small></span><span class="verdict' + vCls(k) + '">' + VLAB[k] + '</span><span class="opick-more">흐름 보기' + I.right + '</span></span>' +
        '<span class="opick-lab">카드로 쓸 수 있는 돈' + (si === 0 ? ' (이번 달 쓴 것 뺌)' : '') + '</span><b class="opick-v">' + (over < 0 ? '−' : '') + won(Math.abs(over)) + '<em>원</em></b>' +
        '<span class="opick-s">' + (k === 'risk' ? '비상금 없이도 <b>' + won(-v) + '원</b> 모자라요' : lo ? '비상금까지 <b>' + won(-over) + '원</b> 모자라요' : '하루 약 ' + shortWon(perDay) + '원 · 남은 ' + r.daysLeft + '일') + (B ? ' · 비상금 ' + shortWon(B) + '원 기준' : '') + '</span>' +
        (si === 0 ? cashWarn(today(), over).replace('mast-warn', 'opick-warn').replace(/<(\/?)p/g, '<$1span') : '') +
        (tags ? '<span class="opick-note">' + tags + '</span>' : '') + '</button>';
    }
    if (isPrev) { const pB = bufAmt(prevM); const pk = pv < 0 ? 'risk' : pv < pB ? 'short' : 'ok';
      h += '<button class="opick' + vCls(pk) + '" data-act="outlookDetail" data-m="' + prevM + '"><span class="opick-top"><span class="opick-m">' + mName(prevM) + '</span><span class="verdict' + vCls(pk) + '">' + VLAB[pk] + '</span><span class="opick-more">흐름 보기' + I.right + '</span></span>' +
        '<span class="opick-lab">' + mName(prevM) + ' 카드값까지 내고 남는 돈</span><b class="opick-v">' + (pv < 0 ? '−' : '') + won(Math.abs(pv)) + '<em>원</em></b>' +
        '<span class="opick-s">비상금 ' + (pv < 0 ? '0' : shortWon(pB)) + '원 기준</span></button>'; }
    h += '<p class="hint">' + (Bs.some((b) => b) ? '막대 위는 카드로 쓸 수 있는 돈, 달 아래는 비상금이에요. ' : '') + '막대를 누르면 그 달이 아래에 나와요.</p></section>';
    if (r || isPrev) { const fM = isPrev ? prevM : r.month; const fP = payP(fM); const fb = flowBlock(fP, today()); h += nowCard(today()) + '<section class="card mflow" id="olflow">' + '<div class="sec-head"><h2>통장 흐름<small class="mf-range">' + md(fb.f.start) + '~' + md(fb.f.end) + '</small></h2></div>' + '<p class="hint mf-why">' + mName(fM) + '에 쓴 카드값이 나가는 기간이에요. 지금 통장으로 다 낼 수 있는지 봐요.</p>' + fb.h + '</section>'; }
    // 한 번씩 받는 돈
    const ex = (S.extras || []).slice().sort((a, b) => (a.date < b.date ? -1 : 1));
    h += '<section class="card">' + head('비정기 수입', ex.length ? ex.length + '개' : '') + (ex.map((x) => row({ act: 'editExtra', data: { id: x.id }, cls: x.off ? 'off' : '', lead: '<span class="date">' + md(x.date) + '</span>', t: esc(x.name), s: x.date.slice(0, 4) + '년 · ' + esc((acct(x.accountId) || {}).name || '') + (x.off ? ' · 계산 안 함' : ''), amt: '+' + won(x.amount), amtCls: 'in' })).join('') || '<p class="hint">정근수당, 명절휴가비, 연말정산 환급처럼 가끔 들어오는 돈을 적어 두면 그달 예상에 들어가요.</p>') +
      '<button class="link-btn" data-act="editExtra">+ 비정기 수입 추가</button></section>';
    // 갚을 돈 계획
    const st = C.status(S, today()); const plans = st.debts.filter((x) => x.left > 0);
    if (plans.length) h += '<section class="card">' + head('갚을·받을 돈 계획', '', 'debts') + plans.map((x) => { const d = x.debt; const p = d.plan; const fin = planEnd(d); return row({ act: 'debt', data: { id: d.id }, t: esc(d.who) + (d.dir === 'recv' ? badge('받을 돈', 'blue') : ''), s: p && p.monthly ? '매달 ' + won(p.monthly) + '원' + (fin ? ' · ' + ymName(fin) + '에 끝나요' : '') : '매달 얼마씩 갚을지 정하면 전망에 들어가요', amt: won(x.left), amtCls: d.dir === 'recv' ? 'in' : '' }); }).join('') + '</section>';
    h += '<section class="card">' + head('계산 설정', '') + row({ act: 'setBuffer', t: '비상금', s: '이번 달 여유를 계산할 때 이만큼은 남겨 둬요', amt: won(S.settings.buffer == null ? 80000 : S.settings.buffer) + '원' }) +
      row({ act: 'setCash', t: '먼저 꺼내 쓸 통장', s: '다른 통장에 출금할 돈이 모자라면 이 통장에서 옮기라고 알려 줘요', amt: esc((acct(S.settings.cashAccountId) || {}).name || '자동') }) + '</section>';
    return h;
  }
  // 계획대로 갚으면 끝나는 달
  function planEnd(d) {
    const p = d.plan; if (!p || !p.monthly) return null;
    let left = C.debtStatus(S, d).left; let m = p.from && p.from > today().slice(0, 7) ? p.from : today().slice(0, 7);
    for (let i = 0; i < 120 && left > 0; i++) { left -= p.monthly; if (left <= 0) return m; m = C.addMonths(m, 1); }
    return null;
  }
  function outlookDetail(m) {
    const rows = outRows(7); const r = rows.find((x) => x.month === m); if (!r) return;
    const first = rows[0] === r;
    const line = (t, d, v) => '<div class="og-row"><span>' + t + (d ? ' <small>' + d + '</small>' : '') + '</span><b>' + v + '</b></div>';
    const items = (xs, plus) => xs.slice().sort((a, b) => (a.date < b.date ? -1 : 1)).map((x) => line(esc(x.name), md(x.date), (plus ? '+' : '−') + won(x.amount))).join('');
    const grp = (cls, t, n, amt, body) => '<details class="og ' + cls + '"><summary><i></i><span class="og-t">' + t + (n ? '<small>' + n + '건</small>' : '') + '</span><b>' + amt + '</b>' + (body ? '<em class="og-chev">' + I.right + '</em>' : '<em class="og-chev"></em>') + '</summary>' + (body ? '<div class="og-body">' + body + '</div>' : '') + '</details>';
    const gets = r.debtLines.filter((x) => x.debt.dir !== 'pay'); const pays = r.debtLines.filter((x) => x.debt.dir === 'pay');
    const cIn = r.carryItems.filter((x) => x.dir === 'in'); const cOut = r.carryItems.filter((x) => x.dir === 'out');
    const res = first ? r.remaining : r.room;
    openSheet({
      title: mName(r.month) + ' 돈 계산',
      body: () => '<div class="og-res' + vCls(level(r, first).k) + '"><span>' + mName(r.month) + ' ' + VLAB[level(r, first).k] + '</span><b>' + sign(res) + '<em>원</em></b><small>' + (r.daily >= 0 ? '하루 약 ' + shortWon(r.daily) + '원 · ' : '') + '남은 ' + r.daysLeft + '일</small></div>' +
        '<p class="og-cap">눌러서 자세히 볼 수 있어요</p><div class="og-list">' +
        grp('in', '수입', r.ins.length + gets.length, '+' + won(r.inflow + r.debtIn), items(r.ins, true) + gets.map((x) => line('받을 돈 · ' + esc(x.debt.who), '', '+' + won(x.amount))).join('')) +
        grp('out', '통장 고정비', r.outs.length, '−' + won(r.outflow), items(r.outs)) +
        grp('cv', '정해진 카드값', r.byCard.length, '−' + won(r.fixedCard), r.byCard.map((c) => line(esc(c.card.name), md(c.payDate), '−' + won(c.inst + c.fixed)) + '<div class="og-sub">할부 ' + won(c.inst) + ' · 고정비 ' + won(c.fixed) + (c.ends.length ? ' · ' + esc(c.ends.join(', ')) + ' 끝' : '') + '</div>').join('')) +
        (r.debtPay ? grp('debt', '갚을 돈', pays.length, '−' + won(r.debtPay), pays.map((x) => line(esc(x.debt.who), x.done ? '다 갚음' : '남은 ' + won(x.left), '−' + won(x.amount))).join('')) : '') +
        (first ? grp('carry', md(r.winStart) + ' 카드값 내고 남는 돈', 0, sign(r.carry), line('지금 쓸 수 있는 돈', '', won(r.carry + r.buffer - sum(cIn, (x) => x.amount) + sum(cOut, (x) => x.amount))) + items(cIn, true) + items(cOut) + line('비상금', '', '−' + won(r.buffer))) : '') +
        (first ? grp('spent', '이번 달 카드 지출', 0, '−' + won(r.spent), '') : '') +
        '</div><p class="hint">' + mName(r.month) + '에 카드로 쓴 돈은 ' + md(r.winEnd) + '에 빠져나가요. 그날까지 들어올 돈에서 나갈 돈을 빼서 계산했어요.</p>',
    });
  }
  const sum = (xs, f) => xs.reduce((a, x) => a + (f ? f(x) : x), 0);
  function editExtra(id) {
    const x = id ? (S.extras || []).find((y) => y.id === id) : null;
    formSheet(x ? '비정기 수입 고치기' : '비정기 수입 추가', [
      { name: 'name', label: '이름', value: x ? x.name : '', ph: '예: 정근수당, 명절휴가비, 연말정산 환급' },
      { name: 'amount', label: '금액 (대략이어도 돼요)', type: 'money', value: x ? x.amount : '' },
      { name: 'date', label: '들어오는 날', type: 'date', value: x ? x.date : '' },
      { name: 'acc', label: '들어오는 통장', type: 'select', value: x ? x.accountId : salAcc(), options: acctOpts() },
      { name: 'on', label: '예상에 넣기', type: 'switch', value: x ? !x.off : true, hint: '들어올지 확실하지 않으면 꺼 두고, 들어오면 켜고 금액을 고쳐요' },
    ], () => {
      const name = val('name').trim(); const amount = Math.abs(parseAmt(val('amount'))); const date = val('date');
      if (!name || !amount || !date) return toast('이름·금액·날짜를 적어 주세요');
      const y = x || { id: uid() }; Object.assign(y, { name, amount, date, accountId: val('acc'), off: !val('on') }); if (!y.off) delete y.off;
      if (!x) { S.extras = S.extras || []; S.extras.push(y); }
      return x ? LINKED : true;
    }, x ? () => { S.extras = S.extras.filter((y) => y !== x); return true; } : null);
  }

  // (v2 현황은 아래에 남겨 둠: 급여주기 흐름 화면에서 씀)
  function homeScreenV2() {
    const t = today(); const st = C.status(S, t);
    let h = '';

    // 1. 지금 확인할 것: 놓치면 손해 보는 것만
    const todo = [];
    const aa = Math.max(0, ...S.accounts.map((a) => a.balanceAt || 0));
    const stale = aa ? C.daysBetween(new Date(aa).toISOString().slice(0, 10), t) : 99;
    if (S.accounts.length && stale >= 3) todo.push({ act: 'href', href: '#/input', ic: 'blue', t: '계좌 잔액 확인한 지 ' + (aa ? stale + '일' : '오래') + ' 됐어요', s: '은행앱 숫자를 다시 적으면 예상이 정확해져요' });
    st.nextCards.forEach((b) => { if (!b.app) todo.push({ act: 'cardApp', data: { id: b.cardId, m: b.payMonth }, ic: 'indigo', t: esc(b.card.name) + ' 결제 예정액을 아직 안 봤어요', s: md(b.payDate) + ' 출금 · 카드앱 숫자를 적어 주세요' }); else if (b.pending.length) todo.push({ act: 'cardApp', data: { id: b.cardId, m: b.payMonth }, ic: 'indigo', t: esc(b.card.name) + '에 아직 안 보이는 것 ' + b.pending.length + '건', s: '카드앱에 떴으면 반영됨으로 표시해요' }); });
    soonList().forEach((x) => { const n = daysTo(x.info.contractEnd); todo.push({ act: 'fixedInfo', data: { id: x.id }, ic: 'amber', t: esc(x.name) + ' 약정이 ' + (n < 0 ? '끝났어요' : n + '일 뒤 끝나요'), s: n < 0 ? '요금이 올랐는지 확인해요' : '바꿀지, 이어갈지 정해요' }); });
    const soon3 = st.upcoming.filter((x) => !x.skip && !x.done && x.dir === 'out' && C.daysBetween(t, x.date) <= 3);
    if (soon3.length) todo.push({ act: 'href', href: '#/flow', ic: 'red', t: '3일 안에 나갈 돈 ' + soon3.length + '건, ' + won(soon3.reduce((a, x) => a + x.amount, 0)) + '원', s: soon3.map((x) => esc(x.name)).slice(0, 3).join(', ') + (soon3.length > 3 ? ' 외' : '') });
    const bk = S.lastBackup ? C.daysBetween(S.lastBackup, today()) : null;
    if (S.started && S.accounts.length && (bk == null || bk >= 7)) todo.push({ act: 'exportJSON', ic: 'teal', t: bk == null ? '아직 백업한 적이 없어요' : '백업한 지 ' + bk + '일 됐어요', s: '눌러서 원하는 곳에 보관해 두세요' });
    if (todo.length) h += '<section class="card todo">' + head('지금 확인할 것', todo.length + '건') + todo.map((x) => '<' + (x.act === 'href' ? 'a href="' + x.href + '"' : 'button data-act="' + x.act + '"' + Object.entries(x.data || {}).map(([k, v]) => ' data-' + k + '="' + esc(v) + '"').join('')) + ' class="row"><span class="lead"><span class="dot ' + x.ic + '"></span></span><span class="grow"><span class="t">' + x.t + '</span><span class="s">' + x.s + '</span></span><span class="chev">' + I.right + '</span></' + (x.act === 'href' ? 'a' : 'button') + '>').join('') + '</section>';

    // 2. 이번 주기 한눈에: 수입 / 나갈 돈 / 남는 돈 + 진행 막대
    const f = C.flow(S, st.P, t); const L = f.lines;
    const out = L.card + L.fixed + L.loan + L.living + L.other;
    const elapsed = Math.min(1, Math.max(0, C.daysBetween(st.start, t) / Math.max(1, C.daysBetween(st.start, st.end))));
    const done = f.schedule.filter((x) => !x.skip && x.dir === 'out' && x.date <= t).reduce((a, x) => a + x.amount, 0) + L.living;
    h += '<a class="card period-card" href="#/flow">' + head(pName(st.P) + PW(), st.daysLeft + '일 남음' + I.right) +
      '<div class="trio"><div><span>수입</span><b class="in">' + won(L.income) + '</b></div><div><span>나갈 돈</span><b>' + won(out) + '</b></div><div><span>남는 돈</span><b class="' + (f.left < 0 ? 'warn' : '') + '">' + wonS(f.left) + '</b></div></div>' +
      '<div class="prog"><i style="width:' + Math.round(100 * Math.min(1, out ? done / out : 0)) + '%"></i><u style="left:' + Math.round(elapsed * 100) + '%"></u></div><div class="prog-lab"><span>나간 돈 ' + won(done) + '</span><span>오늘 · ' + Math.round(elapsed * 100) + '% 지남</span></div></a>';

    // 3. 다가오는 입출금 3건
    const up = st.upcoming.filter((x) => !x.skip && !x.done);
    if (up.length) h += '<section class="card">' + head('다가오는 입출금', up.length + '건 · −' + won(st.outflow), 'flow') + up.slice(0, 3).map((x) => schedRow(x, st.P)).join('') + '</section>';

    // 4. 내 돈: 계좌·카드값·대출 한 줄씩
    const nc = st.nextCards[0]; const Ls = C.loanSummary(S, t);
    const mine = (href, ic, lab, t1, amt, cls) => '<a class="row" href="' + href + '"><span class="lead"><span class="m-ic ' + ic + '">' + lab + '</span></span><span class="grow"><span class="t">' + t1[0] + '</span><span class="s">' + t1[1] + '</span></span><span class="end"><span class="amt' + (cls ? ' ' + cls : '') + '">' + amt + '</span></span><span class="chev">' + I.right + '</span></a>';
    h += '<section class="card">' + head('내 돈', '') +
      mine('#/accounts', 'navy', I.mWallet, ['계좌 ' + S.accounts.length + '개', aa ? shortDate(aa) + ' 확인 · 마통 남은 한도 포함' : '잔액을 아직 안 적었어요'], wonS(st.spendable)) +
      (nc ? mine('#/cards', 'indigo', I.mCard, [mName(nc.payMonth) + ' 카드값', md(nc.payDate) + ' 출금 · ' + st.nextCards.map((b) => esc(b.card.name)).join(' + ')], '−' + won(st.nextCardTotal)) : '') +
      (Ls.total ? mine('#/loans', 'red', I.mLoan, ['대출 남은 돈', '매달 내 부담 ' + won(Ls.monthlySelf) + '원' + (Ls.order[0] ? ' · 먼저 갚을 것 ' + esc(Ls.order[0].name) : '')], won(Ls.total)) : '') +
      (st.local ? mine('#/accounts', 'green', I.mLocal, ['지역화폐', '쓸 수 있는 돈과 따로 세요'], won(st.local)) : '') + '</section>';

    // 5. 이번 달 가계부
    const cats = Object.entries(f.byCat).sort((a, b) => b[1] - a[1]);
    const recent = S.records.slice().sort(newer).slice(0, 3);
    h += '<section class="card">' + head('이번 달 가계부', won(f.spent) + '원', 'book');
    if (cats.length) { const mx = cats[0][1]; h += '<div class="catbars">' + cats.slice(0, 3).map(([c, v]) => '<div><span>' + esc(c) + '</span><span class="bar"><i style="width:' + (v / mx) * 100 + '%"></i></span><b>' + won(v) + '</b></div>').join('') + '</div>'; }
    h += recent.length ? recent.map((r) => recRow(r)).join('') : '<button class="empty-cta" data-act="addRecord">오늘 쓴 돈을 기록해 보세요 ' + I.right + '</button>';
    h += '</section>';

    // 6. 갚을·받을 돈
    const open = st.debts.filter((x) => x.left > 0);
    if (open.length) h += '<section class="card">' + head('갚을·받을 돈', won(st.payable) + '원', 'debts') + open.map(debtRow).join('') + '</section>';
    return h;
  }
  function acctRow(x) {
    const a = x.account; const od = a.type === 'overdraft';
    const used = od ? Math.max(0, -x.balance) : 0;
    return row({ act: 'balance', data: { id: a.id }, lead: acctChip(a), t: esc(a.name) + (a.include === false ? badge('합계 제외', 'gray') : ''), s: od ? won(used) + ' / ' + won(a.limit) + ' 사용' : ago(a.balanceAt), extra: od && a.limit ? meter(used / a.limit) : '', amt: wonS(x.available), end: od ? '남은 한도' : '' });
  }
  // 기록 최신순: 날짜 → 캡처에서 읽은 시각 → 적은 순서 (캡처로 한 번에 넣으면 적은 시각이 같아서 순서가 뒤섞였음, 온)
  // 시각이 없는 기록(직접 적은 것)은 적은 시각을 씀
  const hm = (x) => { if (x.time) return x.time; if (!x.at) return ''; const d = new Date(x.at); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const newer = (a, b) => { if (a.date !== b.date) return a.date < b.date ? 1 : -1; const ta = hm(a), tb = hm(b); return ta !== tb ? (ta < tb ? 1 : -1) : (b.at || 0) - (a.at || 0); };
  function recRow(r) {
    const plus = r.type === 'income' || (r.type === 'settle' && r.to);
    const isT = r.type === 'transfer';
    // 카드로 쓴 것: 이름 옆 뱃지로 매입/미매입(지금 카드값 기준). 메모에 적힌 '(…미매입)' 글자는 보여줄 때 뺌(온)
    let mb = '';
    if (r.type === 'expense' && r.from && r.from.type === 'card' && r.payMonth) {
      const it = C.cardBill(S, r.from.id, r.payMonth).items.find((x) => x.src === 'record' && x.id === r.id);
      if (it) mb = it.included ? badge('매입', 'gray') : badge('미매입', 'warn');
    }
    const memo = cleanMemo(r.memo);
    return row({ act: 'editRecord', data: { id: r.id }, lead: catIcon(isT ? '이체' : r.type === 'income' ? '수입' : r.cat || '기타'), t: esc(isT ? refName(r.from) + ' → ' + refName(r.to) : memo || r.cat || '기록') + mb, s: md(r.date) + (r.cat && r.memo ? ' · ' + esc(r.cat) : '') + ' · ' + esc(isT ? '이체' : refName(r.from || r.to) || (r.type === 'expense' ? '현금' : '')), amt: isT ? won(r.amount) : (plus ? '+' : '') + won(r.amount), amtCls: plus ? 'in' : isT ? 'muted' : '' });
  }
  function schedRow(x, P) {
    const st = x.skip ? badge('건너뜀', 'gray') : x.edited ? badge('이번 달만', 'blue') : '';
    return row({ act: 'sched', data: { k: x.key, p: P }, cls: x.skip ? 'off' : '', lead: '<span class="date">' + md(x.date) + '</span>', t: esc(x.name) + st, s: esc((acct(x.acct) || {}).name || '') + (x.done ? ' · 완료' : ''), amt: (x.dir === 'in' ? '+' : '') + (x.approx && !x.edited ? '약 ' : '') + won(x.amount), amtCls: x.dir === 'in' ? 'in' : '' });
  }
  function debtRow(x) {
    const d = x.debt;
    return row({ act: 'debt', data: { id: d.id }, t: esc(d.who) + (x.done ? badge('완료', 'gray') : x.settled ? badge('일부 정산', 'blue') : ''), s: esc(d.reason || '') + (d.due ? ' · ' + md(d.due) + (d.dueAmt ? ' ' + shortWon(d.dueAmt) + '원' : '') + ' 예정' : ''), amt: (d.dir === 'recv' ? '+' : '') + won(x.left), amtCls: d.dir === 'recv' ? 'in' : '' });
  }

  // ===== 입력 (이전 대시보드의 데이터 입력: 여기만 고치면 모든 탭에 반영) =====
  // 잔액·카드값 맞추기: 은행앱·카드앱에 보이는 숫자만 옮겨 적는 곳 (온 12/14: 수입·미매입 목록·일회성은 각 화면에 있어서 뺌)
  function inputScreen() {
    const t = today(); const st = C.status(S, t);
    let h = '';
    h += '<section class="card">' + head('은행앱 잔액', '보이는 숫자 그대로') + st.accts.map((x) => {
      const a = x.account; const od = a.type === 'overdraft';
      return inRow('bal:' + a.id, a.name + (od ? ' · 사용 중인 금액' : ''), od ? Math.max(0, -x.balance) : x.balance, od ? '한도 ' + won(a.limit) + ' · 남은 한도 ' + wonS(x.available) + ' · ' + ago(a.balanceAt) : ago(a.balanceAt));
    }).join('') + '</section>';
    h += '<section class="card">' + head('카드앱 결제 예정 금액', '보이는 숫자 그대로') + (st.nextCards.length ? st.nextCards.map((b) => inRow('card:' + b.cardId + ':' + b.payMonth, b.card.name + ' · ' + mName(b.payMonth) + ' 결제', b.app ? b.app.amount : '', b.app ? ago(b.app.at) : '아직 안 적었어요')).join('') : '<p class="hint">카드가 없어요.</p>') + '</section>';
    h += '<div class="input-bar"><div id="inPreview"></div><div class="grid2"><button class="btn ghost" data-act="inputReset">변경 취소</button><button class="btn" data-act="inputSave">저장하고 반영</button></div></div>';
    return h;
  }
  const inRow = (k, label, v, sub) => '<label class="in-row"><span class="grow"><span class="t">' + esc(label) + '</span><span class="s">' + esc(sub || '') + '</span></span><span class="money"><input class="input" inputmode="numeric" pattern="[0-9]*" data-live="money" data-k="' + esc(k) + '" data-orig="' + (v === '' ? '' : Math.round(v)) + '" value="' + (v === '' ? '' : won(v)) + '" placeholder="0"><span>원</span></span></label>';
  // 고친 칸을 상태에 적용 (미리보기는 복사본에, 저장은 진짜에)
  function applyInputs(s, root) {
    const t = today(); const P = C.periodOf(s, t); let n = 0;
    root.querySelectorAll('[data-k]').forEach((el) => {
      const k = el.dataset.k;
      if (k.indexOf('refl:') === 0) {
        const key = k.slice(5);
        if (!el.checked) return; // 체크한 것만 반영됨으로
        const b = C.status(s, t).nextCards.find((x) => x.items.some((i) => i.key === key)); if (!b) return;
        const it = b.items.find((i) => i.key === key);
        if (it.src === 'record') { const r = s.records.find((y) => y.id === it.id); if (r) r.reflected = true; } else { s.over[key] = Object.assign({}, s.over[key], { reflected: true }); }
        n++; return;
      }
      if (el.value.trim() === '' && el.dataset.orig === '') return;
      const v = Math.abs(parseAmt(el.value));
      if (String(v) === el.dataset.orig) return;
      n++;
      if (k.indexOf('in:') === 0) {
        const key = k.slice(3); const it = C.schedule(s, P, t).find((x) => x.key === key);
        const o = Object.assign({}, s.over[key]); if (it && v === it.planned) delete o.amount; else o.amount = v; s.over[key] = o;
      } else if (k.indexOf('card:') === 0) {
        const [, id, m] = k.split(':'); const c = s.cards.find((x) => x.id === id); c.app = Object.assign({}, c.app, { [m]: { amount: v, at: now(), date: t } });
      } else if (k.indexOf('amt:') === 0) {
        const key = k.slice(4); s.over[key] = Object.assign({}, s.over[key], { amount: v });
      } else if (k.indexOf('bal:') === 0) {
        const a = s.accounts.find((x) => x.id === k.slice(4)); a.balance = a.type === 'overdraft' ? -v : v; a.balanceAt = now(); a.balanceDate = t;
      }
    });
    return n;
  }
  function inputPreview() {
    const el = document.getElementById('inPreview'); if (!el) return;
    const tmp = JSON.parse(JSON.stringify(S)); const n = applyInputs(tmp, document.querySelector('.screen'));
    const st = C.status(tmp, today()); const ahead = st.daysLeft <= 10;
    const f = C.flow(tmp, ahead ? C.addMonths(st.P, 1) : st.P, today());
    const r = C.monthOutlook(tmp, today(), 1)[0];
    el.innerHTML = '<div class="pv"><span>' + (n ? '고친 칸 ' + n + '개 · 저장하면' : '지금') + '</span><b>쓸 수 있는 돈 ' + wonS(st.spendable) + '</b><b class="' + (r.remaining < 0 ? 'warn' : '') + '">' + mName(r.month) + '에 더 써도 되는 돈 ' + sign(r.remaining) + '</b></div>';
  }

  // ===== 가계부 =====
  // 분류 색·아이콘 (주간 보고서와 같은 색)
  const CATC = { '식비': '#f0782f', '카페·간식': '#eab308', '쇼핑': '#e0618f', '교통': '#3182f6', '생활': '#2fb07a', '의료': '#38bdf8', '경조사': '#9b7be0', '주거': '#84a83a', '통신': '#1e3a8a', '구독': '#d94b4b', '보험': '#8b5e34', '여행': '#00a3c4', '취미': '#5b5bd6', '뷰티': '#c03fd0', '기타': '#a3a3a3', '수입': '#3d8bfd' };
  const CATI = {
    '이체': '<path d="M5 8h13M14 4l4 4-4 4"/><path d="M19 16H6M10 12l-4 4 4 4"/>',
    '식비': '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/>',
    '카페·간식': '<path d="M10 2v2M14 2v2M6 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/>',
    '쇼핑': '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
    '교통': '<rect x="4" y="3" width="16" height="15" rx="3"/><path d="M4 11h16M8 21l1-3M16 21l-1-3"/><path d="M8 14.5h.01M16 14.5h.01"/>',
    '생활': '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><path d="m3.3 7 8.7 5 8.7-5"/>',
    '주거': '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .7-1.5l7-6a2 2 0 0 1 2.6 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    '의료': '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7z"/><path d="m8.5 8.5 7 7"/>',
    '경조사': '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
    '통신': '<rect width="14" height="20" x="5" y="2" rx="2"/><path d="M12 18h.01"/>',
    '구독': '<path d="M8 2v4M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m9 16 2 2 4-4"/>',
    '보험': '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
    '여행': '<path d="M6 20a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2"/><path d="M8 18V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v14"/><path d="M10 20h4"/><circle cx="16" cy="20" r="2"/><circle cx="8" cy="20" r="2"/>',
    '취미': '<path d="M12 2.5C6.75 2.5 2.5 6.6 2.5 11.8c0 5 4 9.7 9 9.7 1.1 0 1.8-.8 1.8-1.8 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-1 .8-1.8 1.8-1.8h2.1c3.1 0 5.3-2.4 5.3-5.4 0-4.4-4.2-7.6-9.5-7.6z"/><circle cx="7.5" cy="10.5" r="1.4" fill="currentColor" stroke="none"/><circle cx="10.5" cy="6.8" r="1.4" fill="currentColor" stroke="none"/><circle cx="15" cy="7.2" r="1.4" fill="currentColor" stroke="none"/><circle cx="17.6" cy="10.8" r="1.4" fill="currentColor" stroke="none"/>',
    '뷰티': '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4M22 5h-4"/>',
    '기타': '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M8 13h8M8 17h6"/>',
    '수입': '<rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
  };
  const catColor = (c) => (c === '이체' ? '#6b7684' : CATC[c] || CATC['기타']);
  // 기록 창 분류 칩 안 작은 아이콘(12/19 온)
  const catSvg = (c) => '<svg class="cat-ic" viewBox="0 0 24 24">' + (CATI[c] || '<circle cx="12" cy="12" r="1"/><circle cx="7" cy="12" r="1"/><circle cx="17" cy="12" r="1"/>') + '</svg>';
  const catIcon = (c) => '<span class="bk-ic' + (c === '수입' ? ' in' : '') + '" style="--c:' + catColor(c) + '"><svg viewBox="0 0 24 24">' + (CATI[c] || '<circle cx="12" cy="12" r="1"/><circle cx="7" cy="12" r="1"/><circle cx="17" cy="12" r="1"/>') + '</svg></span>';
  const catPill = (c) => '<span class="bk-pill" style="--c:' + catColor(c) + '">' + esc(c) + '</span>';
  function bookScreen() {
    const P = view.P; const f = C.flow(S, P, today()); const t = today();
    const spend = f.records.filter((r) => r.type === 'expense');
    const inc = f.records.filter((r) => r.type === 'income').reduce((a, r) => a + r.amount, 0);
    let h = periodBar();
    // 요약: 숫자 세 칸 + 카드/현금 한 줄 막대 + 한 줄 요약
    const cash = f.spent - f.spentCard;
    const cats = Object.entries(f.byCat).sort((a, b) => b[1] - a[1]);
    let sum = '';
    if (cats.length) {
      const [tc, tv] = cats[0]; const n = spend.filter((r) => (r.cat || '기타') === tc).length;
      const big = spend.slice().sort((a, b) => b.amount - a.amount)[0];
      const bc = catColor(big.cat || '기타');
      const jo = ((tc.charCodeAt(tc.length - 1) - 0xac00) % 28) ? '이' : '가';
      sum = '<p class="bk-sum">' + catPill(tc) + jo + ' <b style="color:' + catColor(tc) + '">' + n + '건(' + won(tv) + '원)</b>으로 가장 많았고,<br>제일 큰 지출은 <b style="color:' + bc + '">' + esc(cleanMemo(big.memo) || big.cat || '기록') + ' ' + won(big.amount) + '원</b>이었어요.</p>';
    }
    h += '<section class="card"><span class="bk-lbl">쓴 돈</span><b class="bk-big">' + won(f.spent) + '원</b>' +
      (f.spent ? '<div class="bk-split"><i style="flex:' + f.spentCard + '"></i><i style="flex:' + cash + '"></i></div><div class="bk-leg"><span><i></i>카드 <b>' + won(f.spentCard) + '원</b></span><span><i></i>통장·현금 <b>' + won(cash) + '원</b></span></div>' : '') + sum + '</section>';
    h += '<div class="grid2"><button class="btn ghost" data-act="capture">' + I.scan + ' 캡처로 가져오기</button><button class="btn ghost" data-act="addRecord">기록하기</button></div>';
    // 날짜별 달력 (그 달 기간, 일~토)
    const byDay = {}; spend.forEach((r) => { byDay[r.date] = (byDay[r.date] || 0) + r.amount; });
    const maxD = Object.keys(byDay).sort((a, b) => byDay[b] - byDay[a])[0];
    const start = new Date(f.start + 'T00:00:00'); const endD = new Date(f.end + 'T00:00:00');
    const cells = []; for (let i = 0; i < start.getDay(); i++) cells.push('<span></span>');
    for (const d = new Date(start); d <= endD; d.setDate(d.getDate() + 1)) {
      const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      const v = byDay[k] || 0;
      const cls = (k === view.bookDay ? ' on' : '') + (k === t ? ' today' : '') + (k > t ? ' later' : '') + (k === maxD ? ' top' : '');
      cells.push('<button class="bk-d' + cls + '" data-act="bookDay" data-k="' + k + '"><span>' + (d.getDate() === 1 || k === f.start ? (d.getMonth() + 1) + '/' : '') + d.getDate() + '</span><b>' + (v ? won(v) : '') + '</b></button>');
    }
    h += '<section class="card">' + head('날짜별', maxD ? '가장 많이 쓴 날 ' + md(maxD) : '') + '<div class="bk-cal">' + '일월화수목금토'.split('').map((w) => '<em>' + w + '</em>').join('') + cells.join('') + '</div></section>';
    // 분류별 도넛 + 범례
    if (cats.length) {
      const R = 15.9155; let off = 25;
      const segs = cats.map(([c, v]) => { const p = (v / f.spent) * 100; const s = '<circle class="bk-seg' + (view.cat === c ? ' on' : view.cat !== 'all' ? ' dim' : '') + '" cx="21" cy="21" r="' + R + '" stroke="' + catColor(c) + '" stroke-dasharray="' + Math.max(0, p - 0.6).toFixed(2) + ' ' + (100 - Math.max(0, p - 0.6)).toFixed(2) + '" stroke-dashoffset="' + off.toFixed(2) + '" data-act="bookCat" data-k="' + esc(c) + '" data-v="' + won(v) + '"/>'; off -= p; return s; }).join('');
      const sel = view.cat !== 'all' && f.byCat[view.cat] != null;
      const center = sel ? '<span>' + esc(view.cat) + '</span><b>' + won(f.byCat[view.cat]) + '원</b>' : '<span>쓴 돈</span><b>' + won(f.spent) + '원</b>';
      h += '<section class="card"><div class="bk-cat" data-tot="' + won(f.spent) + '"><div class="bk-donut"><svg viewBox="0 0 42 42">' + segs + '</svg><div class="bk-ctr" data-def="' + esc(center) + '">' + center + '</div></div><div class="bk-lg">' +
        cats.map(([c, v]) => '<button class="' + (view.cat === c ? 'on' : view.cat !== 'all' ? 'dim' : '') + '" data-act="bookCat" data-k="' + esc(c) + '" data-v="' + won(v) + '"><i style="background:' + catColor(c) + '"></i><span>' + esc(c) + '</span><b>' + won(v) + '원</b><em>' + Math.round((v / f.spent) * 100) + '%</em></button>').join('') + '</div></div></section>';
    }
    // 목록: 고른 날짜·분류만
    const recs = f.records.filter((r) => (view.cat === 'all' || (r.cat || '기타') === view.cat || (view.cat === '수입' && r.type === 'income')) && (!view.bookDay || r.date === view.bookDay));
    const fl = [view.bookDay ? md(view.bookDay) : '', view.cat !== 'all' ? view.cat : ''].filter(Boolean).join(' · ');
    if (fl) h += '<div class="bk-flt"><span>' + esc(fl) + ' 모아 보기</span><button data-act="bookAll">전체 보기</button></div>';
    const days = {};
    recs.slice().sort(newer).forEach((r) => { (days[r.date] = days[r.date] || []).push(r); });
    const keys = Object.keys(days);
    h += keys.length ? keys.map((d) => {
      const out = days[d].filter((r) => r.type === 'expense').reduce((a, r) => a + r.amount, 0);
      const wd = '일월화수목금토'[new Date(d + 'T00:00:00').getDay()];
      return '<section class="card tight"><div class="day-head"><span>' + md(d) + ' (' + wd + ')</span><span>' + (out ? '−' + won(out) : '') + '</span></div>' + days[d].map((r) => recRow(r)).join('') + '</section>';
    }).join('') : fl ? '<section class="card"><p class="hint center">이 날은 기록이 없어요</p></section>' : '<section class="card"><button class="empty-cta" data-act="addRecord">이 달 기록이 없어요. + 버튼으로 기록해 보세요 ' + I.right + '</button></section>';
    return h;
  }

  // ===== 월간 흐름 =====
  function flowScreen() {
    const P = view.P; const t = today(); const f = C.flow(S, P, t);
    const L = f.lines; const short = f.left < 0;
    let h = periodBar();
    h += '<section class="hero tint ' + (short ? 'red' : 'amber') + '"><span class="hero-label">전체자금예상 <span class="pill-s">' + (short ? '부족' : '여유') + '</span></span><span class="hero-num">' + (short ? '− ' : '+ ') + won(f.left) + '원</span><span class="hero-sub">' + mName(P) + ' 월 수입과 전체 지출 기준</span>' +
      '<div class="hero-lines">' + [['월 유입', L.income, 'in'], ['해당 월 카드값', -L.card], ['통장 고정비', -L.fixed], ['대출·이자·상환', -L.loan], ['가계부 통장 지출', -L.living], ['정산·기타', -L.other]].filter((x, i) => i < 4 || x[1]).map(([l, n, c]) => '<div><span>' + l + '</span><b' + (c ? ' class="' + c + '"' : '') + '>' + (n > 0 ? '+' : n < 0 ? '−' : '') + won(n) + '</b></div>').join('') + '</div></section>';
    const ins = f.schedule.filter((x) => x.dir === 'in'); const outs = f.schedule.filter((x) => x.dir === 'out');
    const all = C.schedule(S, P, t).filter((x) => x.skip);
    h += '<section class="card">' + head('들어오는 돈', '+' + won(L.income)) + (ins.map((x) => schedRow(x, P)).join('') || '<p class="hint">이 달 정기 수입이 없어요</p>') + f.records.filter((r) => r.type === 'income').map((r) => recRow(r)).join('') + '</section>';
    h += '<section class="card">' + head('나가는 돈', '날짜순') + (outs.map((x) => schedRow(x, P)).join('') || '<p class="hint">이 달 정기 출금이 없어요</p>') +
      (L.living ? row({ act: 'goBook', t: '가계부 통장·체크 지출', s: f.records.filter((r) => r.type === 'expense' && r.from && r.from.type === 'account').length + '건', amt: won(L.living) }) : '') +
      all.map((x) => schedRow(x, P)).join('') + '</section>';
    h += '<p class="hint center">항목을 누르면 이번 달만 금액·날짜를 바꾸거나 건너뛸 수 있어요.</p>';
    return h;
  }

  // ===== 고정비 =====
  function fixedScreen() {
    const P = curP();
    const on = (x) => x.active !== false && !(x.until && P > x.until);
    const g = (type) => S.fixed.filter((x) => x.pay && x.pay.type === type && x.cat !== '대출').sort((a, b) => a.day - b.day);
    const total = (xs) => xs.filter(on).reduce((a, x) => a + x.amount, 0);
    const fr = (x) => row({ act: 'fixedInfo', data: { id: x.id }, cls: on(x) ? '' : 'off', lead: '<span class="date">' + esc(dayText(x)) + '</span>', t: esc(x.name) + (x.active === false ? badge('해지', 'gray') : x.until ? badge(ymName(x.until) + '까지', 'gray') : '') + (x.from && x.from > P ? badge(mName(x.from) + '부터', 'blue') : '') + endBadge(x), s: esc([x.info && x.info.provider, x.info && x.info.plan, refName(x.pay)].filter(Boolean).join(' · ')) + (x.note ? ' · ' + esc(x.note) : ''), amt: on(x) ? amtText(x) : '0원', end: on(x) ? '' : amtText(x) });
    const acc = g('account'), cd = g('card');
    let h = '<section class="hero plain"><span class="hero-label">구독·고정비 전체</span><span class="hero-num">' + (S.fixed.some((x) => x.approx) ? '약 ' : '') + won(total(acc) + total(cd)) + '원</span><div class="mini"><div><span>통장 출금</span><b>' + won(total(acc)) + '</b></div><div><span>카드 청구</span><b>' + won(total(cd)) + '</b></div></div></section>';
    h += soonCard();
    h += '<section class="card">' + head('통장 출금', won(total(acc)) + '원') + (acc.map(fr).join('') || '<p class="hint">없어요</p>') + '</section>';
    h += '<section class="card">' + head('카드 청구', won(total(cd)) + '원') + (cd.map(fr).join('') || '<p class="hint">없어요</p>') + '</section>';
    const li = S.fixed.filter((x) => x.cat === '대출');
    if (li.length) h += '<p class="hint center">대출 이자 ' + li.length + '건은 대출 탭에서 보여요 (분류 \'대출\').</p>';
    h += '<button class="btn ghost" data-act="editFixed">고정비 추가</button><p class="hint center">항목을 누르면 가입한 곳·약정·해지 방법 같은 정보를 볼 수 있어요.</p>';
    return h;
  }

  // ----- 고정비의 잊기 쉬운 정보 -----
  const INFO_KEYS = ['provider', 'plan', 'holder', 'contractEnd', 'howTo', 'contact'];
  const INFO_LAB = { provider: '가입한 곳', plan: '요금제·상품', holder: '명의·가입 번호', contractEnd: '약정·할인 끝', howTo: '해지·변경 방법', contact: '사이트·고객센터' };
  const daysTo = (d) => C.daysBetween(today(), d);
  function endBadge(x) {
    const e = x.info && x.info.contractEnd; if (!e || x.active === false) return '';
    const n = daysTo(e);
    return n < 0 ? badge('약정 끝남', 'gray') : n <= 60 ? badge('약정 D-' + n, 'warn') : '';
  }
  // 약정이 60일 안에 끝나거나 이미 끝난 것 (해지 안 한 것만)
  const soonList = () => S.fixed.filter((x) => x.active !== false && x.info && x.info.contractEnd && daysTo(x.info.contractEnd) <= 60).sort((a, b) => a.info.contractEnd < b.info.contractEnd ? -1 : 1);
  function soonCard() {
    const xs = soonList(); if (!xs.length) return '';
    return '<section class="card notice">' + head('약정·할인 확인할 것', xs.length + '건') + xs.map((x) => { const n = daysTo(x.info.contractEnd); return row({ act: 'fixedInfo', data: { id: x.id }, t: esc(x.name), s: esc(x.info.contractEnd.replace(/-/g, '.')) + (n < 0 ? ' 끝남 · 요금이 올랐는지 확인해요' : ' 끝나요 · 바꿀지 정해요'), amt: n < 0 ? '끝남' : 'D-' + n, amtCls: 'warn' }); }).join('') + '</section>';
  }
  function fixedInfo(id) {
    const x = S.fixed.find((y) => y.id === id); if (!x) return;
    const inf = x.info || {};
    const has = INFO_KEYS.some((k) => inf[k]) || !!inf.extra || !!x.base || !!(x.perks || []).length;
    openSheet({ pop: true,
      title: x.name,
      body: () => '<div class="info-top"><b>' + amtText(x) + '</b><span>매월 ' + esc(dayText(x)) + ' · ' + esc(refName(x.pay)) + (x.cat ? ' · ' + esc(x.cat) : '') + '</span></div>' +
        billHtml(x) +
        (inf.extra ? '<div class="info-extra"><span>특이사항</span><p>' + esc(inf.extra) + '</p></div>' : '') +
        (INFO_KEYS.some((k) => inf[k]) ? '<div class="info-list">' + INFO_KEYS.filter((k) => inf[k]).map((k) => '<div><span>' + INFO_LAB[k] + '</span><b>' + esc(k === 'contractEnd' ? inf[k].replace(/-/g, '.') + (daysTo(inf[k]) >= 0 ? ' (D-' + daysTo(inf[k]) + ')' : ' (끝남)') : inf[k]) + '</b></div>').join('') + '</div>'
          : has ? '' : '<p class="hint">가입한 곳, 요금제, 약정 끝나는 날, 해지 방법, 특이사항을 적어 두면 나중에 찾을 필요가 없어요.</p>') +
        (x.note ? '<p class="hint">메모 · ' + esc(x.note) + '</p>' : ''),
      foot: () => '<button class="btn" data-act="editFixed" data-id="' + x.id + '">' + (has ? '고치기' : '정보 적기') + '</button>',
    });
  }

  // ===== 전체: 아래 메뉴에 없는 화면 모음 =====
  function moreScreen() {
    const t = today(); const P = curP(); const st = C.status(S, t);
    const on = (x) => x.active !== false && !(x.until && P > x.until) && !(x.from && x.from > P);
    const fx = S.fixed.filter((x) => on(x) && x.cat !== '대출');
    const L = C.loanSummary(S, t);
    const inc = S.incomes.filter(on);
    const pay = S.debts.filter((d) => d.dir === 'pay').reduce((a, d) => a + C.debtStatus(S, d).left, 0);
    const get = S.debts.filter((d) => d.dir !== 'pay').reduce((a, d) => a + C.debtStatus(S, d).left, 0);
    const item = (tab, name, sub, amt, ic, icn) => '<a class="row" href="#/' + tab + '"><span class="lead"><span class="m-ic ' + ic + '">' + I[icn] + '</span></span><span class="grow"><span class="t">' + name + '</span><span class="s">' + sub + '</span></span><span class="end"><span class="amt">' + amt + '</span></span><span class="chev">' + I.right + '</span></a>';
    const grp = (title, rows) => '<section class="card menu"><h3 class="grp">' + title + '</h3>' + rows.join('') + '</section>';
    let h = soonCard();
    // 급여주기 흐름은 자주 보니 맨 위 (온 12/14)
    h += '<section class="card menu">' + item('outlook', '급여주기 흐름', '통장에 들어오고 나가는 돈, 달마다 여유·부족', '', 'blue', 'flow') + '</section>';
    h += grp('자산', [
      item('income', '수입', inc.length + '개 · 급여·정기 수입', '월 ' + won(inc.reduce((a, x) => a + x.amount, 0)), 'green', 'mIncome'),
      item('accounts', '계좌', S.accounts.length + '개 · 쓸 수 있는 돈', wonS(st.spendable), 'navy', 'mWallet'),
      item('debts', '갚을·받을 돈', '받을 돈 ' + won(get) + '원', won(pay), 'amber', 'mDebt'),
    ]);
    const bf = C.flow(S, P, t);
    h += grp('지출', [
      item('book', '가계부', '이번 달 쓴 돈 · 날짜별·분류별', won(bf.spent), 'orange', 'book'),
      item('fixed', '구독·고정비', fx.length + '개 · 통신비·보험·구독', '월 ' + won(fx.reduce((a, x) => a + x.amount, 0)), 'blue', 'mRepeat'),
      item('cards', '카드·할부', S.cards.length + '개 카드 · 할부 ' + S.installments.length + '건', won(st.nextCardTotal || 0), 'indigo', 'mCard'),
      item('loans', '대출', '매달 내 부담 ' + won(L.monthlySelf) + '원', won(L.total), 'red', 'mLoan'),
    ]);
    h += grp('관리', [
      '<a class="row" href="#" data-act="patchPasteOpen"><span class="lead"><span class="m-ic purple">' + I.mChat + '</span></span><span class="grow"><span class="t">Claude가 보낸 변경</span><span class="s">대화에서 받은 링크를 붙여넣어요</span></span><span class="end"><span class="amt"></span></span><span class="chev">' + I.right + '</span></a>',
      item('input', '잔액·카드값 맞추기', '은행앱·카드앱에 보이는 숫자를 그대로', '', 'gray', 'mEdit'),
      item('settings', '설정·백업', '급여일, 분류, 백업 내보내기', '', 'gray', 'gear'),
    ]);
    return h;
  }

  // ===== 대출 =====
  function loansScreen() {
    const t = today(); const L = C.loanSummary(S, t);
    let h = '<section class="hero plain"><span class="hero-label">대출 총액</span><span class="hero-num">' + won(L.total) + '원</span><div class="mini"><div><span>마이너스통장</span><b>' + won(L.odTotal) + '</b></div><div><span>일반대출</span><b>' + won(L.loanTotal) + '</b></div><div><span>매달 내 부담</span><b>' + won(L.monthlySelf) + '</b></div><div><span>가족 대납</span><b>' + won(L.monthlyFamily) + '</b></div></div></section>';
    const loans = L.loans.slice().sort((a, b) => (a.loan.payDay || 0) - (b.loan.payDay || 0));
    h += '<section class="card">' + head('납입일 순 대출 일정', '월 ' + won(L.monthlySelf + L.monthlyFamily)) + (loans.map((x) => {
      const l = x.loan;
      return row({ act: 'editLoan', data: { id: l.id }, lead: bankChip(l.bank || refName({ type: 'account', id: l.accountId })), t: esc(l.name) + (l.familyPayer ? badge(l.familyPayer + ' 대납', 'blue') : '') + (l.active === false ? badge('끝남', 'gray') : ''),
        cls: 'wrap' + (l.active === false ? ' off' : ''), s: esc(dayText({ day: l.payDay, approx: l.approx, dayText: l.dayText })) + ' · 잔액 ' + won(x.amount) + (l.rate ? ' · ' + l.rate + '%' : '') + (x.paid ? ' · 납입 ' + x.paid + '회 반영' : ''), end: '이자 약 ' + won(x.interest), amt: amtText({ approx: l.approx && !x.edited }, x.monthly) });
    }).join('') + L.interestFixed.slice().sort((a, b) => a.day - b.day).map((f) => row({ act: 'editFixed', data: { id: f.id }, lead: f.pay && f.pay.type === 'account' && acct(f.pay.id) ? acctChip(acct(f.pay.id)) : bankChip(refName(f.pay)), cls: 'wrap', t: esc(f.name), s: esc(dayText(f)) + ' · 이자' + (f.edited && f.amount !== f.base ? ' · 이번 달 실제 (예상 ' + won(f.base) + ')' : f.note ? ' · ' + esc(f.note) : ''), amt: amtText(f) })).join('') || '<p class="hint">대출이 없어요</p>') + '</section>';
    // 은행별 월 납입
    const by = {};
    L.loans.filter((x) => x.loan.active !== false).forEach((x) => { const k = (x.loan.bank || '기타') + (x.loan.familyPayer ? ' · ' + x.loan.familyPayer + ' 대납' : ''); by[k] = (by[k] || 0) + (x.monthly || 0); });
    L.interestFixed.forEach((f) => { const k = refName(f.pay); by[k] = (by[k] || 0) + f.amount; });
    if (Object.keys(by).length) h += '<section class="card">' + head('은행별 월 납입', '') + Object.entries(by).map(([k, v]) => row({ t: esc(k), amt: '약 ' + won(v) + '원' })).join('') + row({ t: '<b>본인 부담 합계</b>', amt: '<b>약 ' + won(L.monthlySelf) + '원</b>', s: '대출 납입 + 이자' }) + '</section>';
    if (L.overdrafts.length) h += '<section class="card">' + head('마이너스통장', won(L.odTotal) + '원') + L.overdrafts.map((o) => row({ act: 'editAccount', data: { id: o.account.id }, t: esc(o.account.name), s: '한도 ' + won(o.account.limit) + ' · 남은 한도 ' + wonS(o.left) + (o.account.rate ? ' · ' + o.account.rate + '%' : ''), extra: o.account.limit ? meter(o.used / o.account.limit) : '', amt: won(o.used), end: o.account.rate ? '이자 약 ' + won(o.used * o.account.rate / 1200) : '' })).join('') + '</section>';
    if (L.order.length) h += '<section class="card">' + head('상환 우선순위', '금리 높은 순') + L.order.map((x, i) => row({ lead: '<span class="rank' + (i < 2 ? ' hot' : '') + '">' + (i + 1) + '</span>', t: esc(x.name), s: won(x.amount) + '원', amt: x.rate + '%', amtCls: i < 2 ? 'warn' : '' })).join('') + '</section>';
    h += '<button class="btn ghost" data-act="editLoan">대출 추가</button><p class="hint center">납입일이 지나면 원금 부분(납입액 − 이자)만큼 잔액이 자동으로 줄어요.</p>';
    return h;
  }

  // 이번 급여주기에 통장에서 나가는 대출·이자: 나갔는지 ✓
  function dueCheck() {
    const t = today(); const f = C.flow(S, curP(), t);
    const xs = f.schedule.filter((it) => it.dir === 'out' && !it.skip && (it.src === 'loan' || it.cat === '대출'));
    if (!xs.length) return '';
    const done = xs.filter((x) => x.done).length;
    const lrow = (x) => row({ cls: x.done ? 'paid' : '', t: esc(x.name) + (x.done ? '<span class="paid-chip">납부</span>' : ''), s: md(x.date) + (x.done ? '' : ' 출금 예정') + ' · ' + esc((acct(x.acct) || {}).name || '') + (x.family ? ' · ' + esc(x.family) + ' 대납' : ''), amt: won(x.amount), amtCls: x.done ? 'muted' : '' });
    const dn = xs.filter((x) => x.done), left = xs.filter((x) => !x.done);
    return '<section class="card">' + head('대출·이자', xs.length + '건 중 ' + done + '건 납부', 'loans') + left.map(lrow).join('') +
      (dn.length ? '<details class="refl-more"><summary>납부 ' + dn.length + '건 · ' + won(sum(dn, (x) => x.amount)) + '원</summary>' + dn.map(lrow).join('') + '</details>' : '') + '<p class="hint">날짜가 지나면 나간 걸로 표시해요. 실제로 안 나갔으면 그 통장 잔액을 고쳐 주세요.</p></section>';
  }

  // ===== 계좌 =====
  function accountsScreen() {
    const st = C.status(S, today());
    const odUsed = st.accts.filter((x) => x.account.type === 'overdraft').reduce((a, x) => a + Math.max(0, -x.balance), 0);
    let h0 = planCard() + dueCheck();
    let h = h0 + '<section class="hero plain"><div class="hero-top hero-tc"><div class="hero-l"><span class="hero-label">총 사용 가능 금액</span><span class="hero-num">' + wonS(st.spendable) + '원</span></div>' + (S.accounts.length ? '<button class="hero-ord" data-act="acctOrder" aria-label="통장 수정"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10.5 2.5l3 3L5 14H2v-3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg></button>' : '') + '</div><div class="kv"><div><span>마통 사용 합계</span><b>' + won(odUsed) + '원</b></div></div></section>'; // 지역화폐는 지역화폐 앱으로 따로(온 12/16)
    // 계좌 추가·캡처로 추가는 총 사용 가능 금액 바로 밑(온 12/16)
    h += st.accts.map((x) => {
      const a = x.account; const od = a.type === 'overdraft'; const used = od ? Math.max(0, -x.balance) : 0;
      const kv = (k, v) => '<div><span>' + k + '</span><b>' + v + '</b></div>';
      // 통장 순서는 위 '총 사용 가능 금액' 카드 오른쪽 위 버튼으로(온 12/16)
      return '<section class="card acct-card" data-id="' + a.id + '"><div class="acct-head"><div><h2>' + acctChip(a) + ' ' + esc(a.name) + '</h2><span class="s">' + (od ? '마이너스통장' : a.type === 'local' ? '지역화폐' : '입출금') + ' · ' + ago(a.balanceAt) + '</span></div><div class="acct-act"><button class="btn sm soft" data-act="balance" data-id="' + a.id + '">잔액 고치기</button>' + '</div></div>' +
        '<div class="big-num">' + wonS(x.available) + '원<span>' + (od ? '남은 한도' : '현재 잔액') + '</span></div>' + (od && a.limit ? meter(used / a.limit) : '') +
        '<div class="kv">' + (od ? kv('현재 사용액', won(used)) + kv('총 한도', won(a.limit)) : '') + (a.rate ? kv('이율', '연 ' + a.rate + '%') + (od ? kv('매월 예상 이자', '약 ' + won(used * a.rate / 1200)) : '') : '') + (a.purpose ? kv('주요 용도', esc(a.purpose)) : '') +
'</div>' +
        '<button class="link-btn" data-act="editAccount" data-id="' + a.id + '">계좌 정보 고치기</button></section>';
    }).join('');
    { const L = C.loanSummary(S, today()); const pay = S.debts.filter((d) => d.dir === 'pay').reduce((a, d) => a + C.debtStatus(S, d).left, 0);
      if (L.total || pay) h += '<section class="card menu"><a class="row glance" href="#/loans"><span class="lead"><span class="m-ic red">' + I.mLoan + '</span></span><span class="grow"><span class="t">빚 전체</span><span class="s">마통 ' + shortWon(L.odTotal) + ' · 대출 ' + shortWon(L.loanTotal) + (pay ? ' · 갚을 돈 ' + shortWon(pay) : '') + '</span></span><span class="end"><span class="amt">' + won(L.total + pay) + '</span></span><span class="chev">' + I.right + '</span></a></section>'; }
    h += '<p class="hint center">잔액은 마지막에 적은 은행앱 숫자에 그 뒤 가계부 기록과 지난 고정비·대출·카드대금을 더하고 뺀 값이에요.</p>';
    return h;
  }

  // ===== 카드·할부 =====
  let cardShift = 0, cardBase = null, pickYear = 0; // 카드 탭: 다음 결제월(cardBase)에서 몇 달 앞/뒤
  function cardsScreen() {
    const st = C.status(S, today());
    // 카드마다 다른 달이 섞이지 않게 한 달로 맞춤(온: 1월 화면에 국민 12/14 것이 들었음).
    // 기본 달 = 아직 안 나간 카드값 중 가장 빠른 달 (일찍 낸 달·실제 출금일이 지난 달은 지나감)
    if (st.nextCards.length) {
      const t = today();
      const nextOf = (c) => { let m = t.slice(0, 7); for (let k = 0; k < 3; k++) { const b = C.cardBill(S, c.id, m); if (b.paidAmount == null && C.bizAfter(b.payDate) >= t) break; m = C.addMonths(m, 1); } return m; };
      const M = S.cards.map(nextOf).sort()[0]; const Mx = C.addMonths(M, cardShift);
      st.nextCards = S.cards.map((c) => ({ card: c, ...C.cardBill(S, c.id, Mx) })); st.nextCardTotal = sum(st.nextCards, (b) => b.total);
    }
    let h = '';
    if (st.nextCards.length) {
      const pm = st.nextCards[0].payMonth;
      cardBase = C.addMonths(pm, -cardShift);
      const tot = st.nextCardTotal || 0; const pend = sum(st.nextCards, (b) => b.pendingTotal); const billed = tot - pend;
      // 큰 숫자에서는 미매입(가계부에 카드로 쓴 것 중 카드앱에 아직 없는 것)만 뺌. 고정비 미청구는 그대로
      const mi = sum(st.nextCards, miOf); // 한도 = 이 카드값을 쓴 달의 '쓸 수 있는 돈'(홈 맨 위와 같은 계산) + 이미 쓴 카드값
      const Fs = flowBlock(payP(C.addMonths(pm, -1)), today()); const room = Fs.left - Fs.B; const Ms = C.addMonths(pm, -1); const closed = Ms < today().slice(0, 7);
      const mEnd = C.addDays(C.addMonths(Ms, 1) + '-01', -1); const daysLeft = Math.max(1, C.daysBetween(Ms === today().slice(0, 7) ? today() : Ms + '-01', mEnd) + 1); const lim = closed ? 0 : Math.max(tot, tot + room);
      h += '<section class="card"><div class="sec-head"><div class="mnav"><button class="icon-btn" data-act="cardMonth" data-d="-1" aria-label="이전 달">' + I.left + '</button><button class="mpill" data-act="cardMonthPick">' + (Math.abs(cardShift) <= 6 ? mName(pm) : ymName(pm)) + '</button><h2>카드값</h2><button class="icon-btn" data-act="cardMonth" data-d="1" aria-label="다음 달">' + I.rightL + '</button></div></div>' +
        '<div class="big-num">' + won(tot) + '원<span>' + st.nextCards.map((b) => md(C.bizAfter(b.payDate))).join(' · ') + ' 출금</span></div>' +
        // 막대 = 쓸 수 있는 한도 중 이 카드값이 찬 만큼 (미매입은 주황). 넘으면 꽉 차고 '넘음'
        (lim ? '<div class="segbar' + (room < 0 ? ' over' : '') + '"><i class="s1" style="width:' + Math.min(100, Math.round(100 * (tot - mi) / lim)) + '%"></i><i class="s2" style="width:' + Math.min(100, Math.round(100 * mi / lim)) + '%"></i></div>' +
          '<div class="seg-lg"><span><i class="s1"></i>카드값 ' + won(tot - mi) + '</span>' + (mi ? '<span><i class="s2"></i>미매입 ' + won(mi) + '</span>' : '') + '<span class="lim' + (room < 0 ? ' over' : '') + '">' + (room >= 0 ? '사용 가능 ' + won(room) + '원 / 하루 약 ' + shortWon(Math.floor(room / daysLeft)) + '원' : won(-room) + '원 넘음') + '</span></div>' : closed ? '<p class="hint">' + mName(C.addMonths(pm, -1)) + '에 쓴 카드값 · 마감</p>' : '') + '</section>';
    }
    // 카드 추가·할부 추가는 맨 위 카드값 바로 밑(온 12/16)
    for (const b of st.nextCards) {
      const c = b.card;
      h += '<section class="card"><div class="acct-head"><div class="acct-id">' + bankChip(c.bank || c.name) + '<div><h2>' + esc(c.name) + '</h2><span class="s">' + md(b.payDate) + ' ' + esc((acct(c.accountId) || {}).name || '') + ' 출금</span></div></div><button class="icon-btn" data-act="editCard" data-id="' + c.id + '" aria-label="카드 정보">' + I.gear + '</button></div>' +
        '<div class="big-num">' + won(b.total) + '원<span>' + mName(b.payMonth) + ' 결제' + (b.payDate < today() ? '' : ' 예상') + '</span></div>' +
        '<div class="kv kv1 cbill"><div class="cbg"><span class="cbp"><i>청구 · ' + (b.app ? ago(b.app.at) : '확인 전') + '</i><b>' + (b.app ? won(b.app.amount) : '–') + '</b></span><span class="cbp add' + (b.pendingTotal - miOf(b) ? '' : ' zero') + '"><i>미청구</i><b>+' + won(b.pendingTotal - miOf(b)) + '</b></span><span class="cbp add' + (miOf(b) ? '' : ' zero') + '"><i>미매입</i><b>+' + won(miOf(b)) + '</b></span></div></div>' +
        reflList(b) +
        '<button class="btn soft" data-act="cardApp" data-id="' + c.id + '" data-m="' + b.payMonth + '">카드앱 금액 입력</button></section>';
    }
    if (!S.cards.length) h += '<section class="card"><p class="hint">카드가 없어요.</p></section>';
    // 할부
    const P = curP();
    // 이미 낸 달은 빼고 아직 안 나간 카드값 달부터(온 12/16: 지난 달 할부 숫자는 나중에 넣은 어림이라 실제와 다름)
    const t0 = st.nextCards.length ? st.nextCards.map((b) => b.payMonth).sort()[0] : P;
    const trend = C.installmentTrend(S, t0, 30);
    if (trend.length) {
      const mx = trend.reduce((a, r) => (r.total > a.total ? r : a), trend[0]);
      // 표에서 칠하는 줄 = 위에서 고른 카드 결제월(온). 최대 청구월은 위 요약에만
      const selM = st.nextCards.length ? st.nextCards[0].payMonth : P;
      const cardsIn = S.cards.filter((c) => trend.some((r) => r.byCard[c.id]));
      h += '<section class="hero plain"><span class="hero-label">할부 남은 청구</span><span class="hero-num">' + won(trend.reduce((a, r) => a + r.total, 0)) + '원</span><div class="mini"><div><span>최대 청구월</span><b>' + ymName(mx.month) + '</b></div><div><span>최대 월 할부액</span><b>' + won(mx.total) + '</b></div><div><span>할부 종료 예상</span><b>' + ymName(trend[trend.length - 1].month) + '</b></div></div></section>';
      const cols = ' style="grid-template-columns:1.25fr repeat(' + (cardsIn.length + 1) + ',minmax(0,1fr))"';
      h += '<section class="card"><div class="sec-head"><h2>월별 할부 청구 추이</h2></div><div class="table"><div class="tr th"' + cols + '><span>청구월</span>' + cardsIn.map((c) => '<span>' + esc(c.name) + '</span>').join('') + '<span>합계</span></div>' +
        trend.map((r) => '<div class="tr' + (r.month === selM ? ' sel' : '') + '"' + cols + '><span>' + ymName(r.month) + '</span>' + cardsIn.map((c) => '<span>' + won(r.byCard[c.id] || 0) + '</span>').join('') + '<b>' + won(r.total) + '</b></div>').join('') + '</div></section>';
    }
    h += '<section class="card">' + head('할부 목록', S.installments.length + '건') + (S.installments.map((i) => {
      const end = C.addMonths(i.startMonth, i.months - 1);
      return row({ act: 'editInst', data: { id: i.id }, cls: end < C.addMonths(P, -1) ? 'off' : '', t: esc(i.name), s: esc((card(i.cardId) || {}).name || '') + ' · ' + ymName(i.startMonth) + '~' + ymName(end) + ' · ' + i.months + '개월' + (i.note ? ' · ' + esc(i.note) : ''), amt: won(Array.isArray(i.amounts) ? i.amounts[0] : i.amount) + '/월' });
    }).join('') || '<p class="hint">할부가 없어요</p>') + '</section>';
    return h;
  }

  // ===== 수입 =====
  function incomeScreen() {
    const P = view.P; const t = today(); const f = C.flow(S, P, t);
    let h = periodBar();
    const sch = f.schedule.filter((x) => x.dir === 'in'); const recs = f.records.filter((r) => r.type === 'income');
    h += '<section class="hero plain"><span class="hero-label">' + mName(P) + ' 흐름 반영 총 수입</span><span class="hero-num in">' + won(f.lines.income) + '원</span><div class="mini">' + sch.map((x) => '<div><span>' + esc(x.name) + '</span><b>' + won(x.amount) + '</b></div>').join('') + (recs.length ? '<div><span>가계부 수입</span><b>' + won(recs.reduce((a, r) => a + r.amount, 0)) + '</b></div>' : '') + '</div></section>';
    h += '<section class="card">' + head('이 달 들어오는 돈', '누르면 실제 금액') + (sch.map((x) => schedRow(x, P)).join('') + recs.map((r) => recRow(r)).join('') || '<p class="hint">없어요</p>') + '</section>';
    const fam = S.loans.filter((l) => l.familyPayer && l.active !== false);
    h += '<section class="card">' + head('매달 들어오는 돈', '') + S.incomes.map((x) => row({ act: 'editIncome', data: { id: x.id }, cls: x.active === false || (x.until && P > x.until) ? 'off' : '', lead: '<span class="date">' + esc(dayText(x)) + '</span>', t: esc(x.name) + (x.until ? badge(ymName(x.until) + '까지', 'gray') : '') + (x.active === false ? badge('끝남', 'gray') : ''), s: esc((acct(x.accountId) || {}).name || '') + (x.note ? ' · ' + esc(x.note) : ''), amt: amtText(x), amtCls: 'in' })).join('') +
      fam.map((l) => row({ act: 'editLoan', data: { id: l.id }, lead: '<span class="date">' + l.payDay + '일</span>', t: esc(l.familyPayer) + ' 대납금', s: esc(l.name) + ' 납입용 · 대출에서 고쳐요', amt: won(l.familyAmount || l.monthly) + '원', amtCls: 'in' })).join('') +
      (!S.incomes.length && !fam.length ? '<p class="hint">정기 수입이 없어요</p>' : '') + '</section>';
    h += '<button class="btn ghost" data-act="editIncome">정기 수입 추가</button><p class="hint center">급여는 급여일이 들어 있는 다음 달 흐름의 수입이에요. 상여가 들어간 달은 이 달 항목을 눌러 실제 금액으로 바꿔 주세요.</p>';
    return h;
  }

  // ===== 갚을·받을 돈 =====
  function debtsScreen() {
    const st = C.status(S, today());
    const pay = st.debts.filter((x) => x.debt.dir === 'pay'), recv = st.debts.filter((x) => x.debt.dir === 'recv');
    // 갚을 돈·받을 돈을 같은 크기로 나란히
    let h = '<section class="card dtop"><div><span>갚을 돈</span><b>' + won(st.payable) + '원</b></div><div><span>받을 돈</span><b class="in">' + won(st.receivable) + '원</b></div></section>';
    h += '<section class="card">' + head('갚을 돈', won(st.payable) + '원') + (pay.map(debtRow).join('') || '<p class="hint">없어요</p>') + '</section>';
    h += '<section class="card">' + head('받을 돈', won(st.receivable) + '원') + (recv.map(debtRow).join('') || '<p class="hint">없어요</p>') + '</section>';
    h += '<p class="hint center">사업계좌에서 잠깐 가져온 돈(임시출금)도 갚을 돈으로 적어요. 정산하면 계좌 잔액이 같이 바뀌어요.</p>';
    return h;
  }

  // ===== Claude가 보낸 변경 (반영 링크·코드) =====
  // 형식: { kind: 'money-patch', id, note, ops: [{ t: '설명', c: 'fixed'|'incomes'|..., find?: {name}, set?: {...}, add?: {...}, del?: true }] }
  // 값에 '$acc:이름' '$card:이름' '$today' '$now'를 쓰면 이 기기의 데이터로 바꿔 넣어요.
  const PCOLS = ['accounts', 'cards', 'fixed', 'incomes', 'loans', 'installments', 'debts', 'records', 'extras'];
  function b64dec(t) { t = t.replace(/-/g, '+').replace(/_/g, '/'); while (t.length % 4) t += '='; const bin = atob(t); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new TextDecoder().decode(u); }
  function readPatch(txt) {
    txt = String(txt || '').trim(); const m = txt.match(/(?:[?&]d=|MONEY:)([A-Za-z0-9_-]+)/);
    try { const d = m ? JSON.parse(b64dec(m[1])) : JSON.parse(txt); return d && d.kind === 'money-patch' && Array.isArray(d.ops) ? d : null; } catch (e) { return null; }
  }
  function pVal(v) {
    if (typeof v === 'string') {
      if (v === '$today') return today(); if (v === '$now') return now();
      if (v.indexOf('$acc:') === 0) { const a = S.accounts.find((x) => x.name === v.slice(5)); if (!a) throw new Error(v.slice(5) + ' 계좌'); return a.id; }
      if (v.indexOf('$card:') === 0) { const c = S.cards.find((x) => x.name === v.slice(6)); if (!c) throw new Error(v.slice(6) + ' 카드'); return c.id; }
      return v;
    }
    if (Array.isArray(v)) return v.map(pVal);
    if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = pVal(v[k]); return o; }
    return v;
  }
  function pFind(op) { const xs = S[op.c] || []; const f = pVal(op.find || {}); return xs.find((x) => Object.keys(f).every((k) => x[k] === f[k])); }
  function pCheck(op) {
    try {
      if (op.c === 'settings') { pVal(op.set || {}); return ''; }
      if (PCOLS.indexOf(op.c) < 0) return '알 수 없는 항목';
      if (op.add) { pVal(op.add); return ''; }
      if (!pFind(op)) return '이 기기에서 찾을 수 없어요';
      if (op.set) pVal(op.set); return '';
    } catch (e) { return e.message + '을(를) 찾을 수 없어요'; }
  }
  function pApply(op) {
    if (op.c === 'settings') { Object.assign(S.settings, pVal(op.set)); return; }
    if (op.add) {
      const x = Object.assign({ id: uid() }, pVal(op.add));
      if (op.c === 'records') { x.at = x.at || now(); x.date = x.date || today(); if (x.from && x.from.type === 'card') { const c = card(x.from.id); if (c) x.payMonth = C.payMonthOf(c, x.date); } }
      (S[op.c] = S[op.c] || []).push(x); return;
    }
    const x = pFind(op); if (!x) return;
    if (op.del) { S[op.c] = S[op.c].filter((y) => y !== x); return; }
    Object.assign(x, pVal(op.set || {}));
  }
  function patchSheet(p) {
    const done = (S.applied || []).indexOf(p.id) >= 0;
    const rows = p.ops.map((op) => ({ t: op.t || op.c, err: pCheck(op) }));
    const ok = rows.filter((r) => !r.err).length;
    sheet = null;
    openSheet({
      title: 'Claude가 보낸 변경',
      body: () => (p.note ? '<p class="hint">' + esc(p.note) + '</p>' : '') + (done ? '<p class="hint"><b>이미 반영한 변경이에요.</b> 다시 누르면 한 번 더 들어가요.</p>' : '') +
        '<div class="plist">' + rows.map((r) => '<div class="prow' + (r.err ? ' bad' : '') + '"><span class="pdot"></span><div><b>' + esc(r.t) + '</b>' + (r.err ? '<span>' + esc(r.err) + ' · 건너뛰어요</span>' : '') + '</div></div>').join('') + '</div>',
      foot: () => ok ? '<button class="btn" data-act="patchGo">' + ok + '개 반영하기</button>' : '<button class="btn ghost" data-act="closeSheet">닫기</button>',
    });
    sheet.patch = p;
  }
  function patchGo() {
    const p = sheet && sheet.patch; if (!p) return; let n = 0;
    for (const op of p.ops) { if (pCheck(op)) continue; pApply(op); n++; }
    S.applied = (S.applied || []).concat(p.id || uid()).slice(-40);
    save(); closeSheet(); render(); toast(n + '개 반영했어요');
  }
  function patchNoData(h) {
    openSheet({ title: '여기에는 아직 데이터가 없어요', body: () => '<p class="hint">홈 화면에 추가한 앱과 Safari는 데이터를 따로 저장해요. 홈 화면 앱을 열고 <b>전체 → 설정·백업 → Claude가 보낸 변경 넣기</b>에 아래 코드를 붙여넣어 주세요.</p><textarea class="input" readonly style="min-height:120px">' + esc(location.origin + location.pathname + h) + '</textarea>', foot: () => '<button class="btn" data-act="copyLink">코드 복사</button>' });
    sheet.link = location.origin + location.pathname + h;
  }
  function patchPasteSheet() {
    openSheet({
      title: 'Claude가 보낸 변경 넣기',
      body: () => '<p class="hint">대화에서 받은 링크를 길게 눌러 복사한 뒤 아래 버튼을 눌러 주세요. 안 되면 칸에 직접 붙여넣어도 돼요.</p><textarea class="input" name="patch" placeholder="https://… 또는 MONEY:…"></textarea>',
      foot: () => '<button class="btn" data-act="patchClip">복사한 링크 붙여넣기</button><button class="btn ghost" data-act="patchPaste">칸에 넣은 내용으로 확인</button>',
    });
  }
  function stateText() {
    const P = curP(); const L = [];
    L.push('[머니 지금 상태 ' + today() + ' · 급여일 ' + S.settings.payDay + '일]');
    L.push('계좌: ' + S.accounts.map((a) => a.name + (a.type === 'overdraft' ? '(마통 한도 ' + won(a.limit || 0) + ')' : '') + ' ' + won(a.balance || 0) + (a.balanceDate ? '@' + a.balanceDate : '')).join(' / '));
    L.push('카드: ' + S.cards.map((c) => c.name + ' ' + c.payDay + '일').join(' / '));
    L.push('수입: ' + S.incomes.map((x) => x.name + ' ' + won(x.amount) + ' ' + x.day + '일').join(' / '));
    L.push('고정비: ' + S.fixed.map((x) => x.name + ' ' + won(C.fixedAmount ? C.fixedAmount(x, P) : x.amount) + ' ' + (x.day || '') + '일' + (x.active === false ? '(꺼짐)' : '')).join(' / '));
    L.push('할부: ' + S.installments.map((x) => x.name + ' ' + won(x.amount || 0) + ' ' + x.months + '개월').join(' / '));
    L.push('대출: ' + S.loans.map((x) => x.name + ' ' + won(x.balance || 0)).join(' / '));
    L.push('갚을·받을 돈: ' + S.debts.map((x) => (x.dir === 'pay' ? '갚을 ' : '받을 ') + x.who + ' ' + won(x.amount)).join(' / '));
    return L.join('\n');
  }
  function copyState() {
    const t = stateText();
    const fallback = () => openSheet({ title: '지금 상태', body: () => '<p class="hint">아래 글을 길게 눌러 전체 선택 → 복사해서 Claude에게 보내 주세요.</p><textarea class="input" readonly style="min-height:240px">' + esc(t) + '</textarea>' });
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(() => toast('복사했어요. Claude 대화에 붙여넣어 주세요'), fallback); else fallback();
  }

  // ===== 설정 =====
  function settingsScreen() {
    return '<section class="card">' + head('설정', '') + row({ act: 'setPayDay', t: '급여일 (급여주기 시작일)', s: S.settings.payShift ? '급여일이 주말·공휴일이면 그 전 평일에 받아요' : '', amt: '매월 ' + S.settings.payDay + '일' }) + '</section>' +
      '<section class="card">' + head('데이터', '') + row({ act: 'patchPasteOpen', t: 'Claude가 보낸 변경 넣기', s: '링크가 안 열릴 때 코드를 붙여넣어요', amt: '' }) + row({ act: 'copyState', t: '지금 상태 복사', s: 'Claude에게 보내면 그대로 보고 고쳐 줘요', amt: '' }) + row({ act: 'backup', t: '백업·되살리기', s: '폰을 바꿀 때 쓰는 파일이에요', amt: '' }) +
      (readJSON(OLDKEY) ? row({ act: 'remigrate', t: '예전 버전 앱 데이터 다시 가져오기', s: '지금 데이터는 바뀌어요', amt: '' }) : '') +
      row({ act: 'resetAll', t: '<span class="danger">처음부터 다시 시작</span>', s: '이 기기의 데이터를 모두 지우고 처음 화면으로 가요', amt: '' }) + '</section>' +
      '<p class="hint center">홈 화면에 추가해서 쓰면 Safari가 데이터를 지우지 않아요.<br>공유 버튼 → 홈 화면에 추가<br>버전 ' + VERSION + '</p>';
  }

  // ===== 처음 시작: 급여일 → 계좌 잔액 → 카드값 순서로 한 단계씩 =====
  const onboarding = () => S.onboard != null || (!S.started && !S.accounts.length);
  const nextPayMonth = (c) => { const d = today(); let m = d.slice(0, 7); if (C.cardPayDate(c, m) < d) m = C.addMonths(m, 1); return m; };
  // 단계: 급여(날짜+금액) → 계좌 → 카드·할부 → 고정비·구독 → 대출 (뒤쪽 셋은 없으면 건너뛰기)
  // 월급은 들어오는 통장이 있어야 저장되니, 금액은 먼저 받아 두고 계좌 단계에서 통장을 고르면 수입으로 만듦
  const OB_STEPS = ['소득', '계좌', '카드', '고정비', '대출'];
  const FIXED_PRESETS = [['월세', '주거'], ['관리비', '주거'], ['통신비', '통신'], ['인터넷', '통신'], ['보험', '보험'], ['넷플릭스', '구독'], ['유튜브 프리미엄', '구독'], ['쿠팡 와우', '구독'], ['적금', '기타']];
  const salaryOf = () => S.incomes.find((x) => x.salary);
  const salAcc = () => { const s = salaryOf() || S.incomes[0]; const id = (s && s.accountId) || S.obSalAcc; return acct(id) ? id : (S.accounts.find((a) => a.type === 'bank') || S.accounts[0] || {}).id; };
  // 수입을 적을 때 고른 은행과 같은 은행 통장으로 연결 (입출금 통장 먼저)
  const accOfBank = (b) => b ? (S.accounts.find((a) => a.bank === b && a.type === 'bank') || S.accounts.find((a) => a.bank === b)) : null;
  let obRowN = 0;
  function obSalarySave() {
    if (noSal()) S.incomes = S.incomes.filter((x) => !x.salary);
    const amt = noSal() ? null : S.obSalary; const s = salaryOf();
    const to = acct(S.obSalAcc) ? S.obSalAcc : (accOfBank(S.obSalBank) || {}).id;
    // 통장을 아직 안 넣었으면 통장 없이 저장해 두고, 통장이 생기면 render()에서 같은 은행 통장으로 이어 줌
    if (amt && s) Object.assign(s, { amount: amt, day: S.settings.payDay, bank: S.obSalBank || s.bank || null });
    if (s) { if (to) s.accountId = to; }
    else if (amt) S.incomes.push({ id: uid(), name: '급여', amount: amt, day: S.settings.payDay, bank: S.obSalBank || null, accountId: to || salAcc() || null, salary: true, approx: false, active: true });
    // 급여일 화면에서 적은 다른 수입은 통장이 생기면 월급 통장으로 넣음 (나중에 고칠 수 있음)
    for (const r of S.obExtra || []) S.incomes.push({ id: uid(), name: r.name, amount: r.amount, day: r.day, bank: r.bank || (acct(r.acc) || {}).bank || null, accountId: (acct(r.acc) || accOfBank(r.bank) || {}).id || salAcc() || null, salary: false, approx: false, active: true });
    delete S.obExtra;
  }
  const extraRow = (r) => { r = r || {}; return '<div class="dyn-row" data-t="inc"><input class="input" data-k="name" value="' + esc(r.name || '') + '" placeholder="이름 (예: 부업, 용돈, 이자)">' +
    '<div class="dyn-grid"><div class="money"><input class="input" data-k="val" inputmode="numeric" pattern="[0-9]*" data-live="money" value="' + (r.amount ? won(r.amount) : '') + '" placeholder="금액"><span>원</span></div>' +
    '<select class="input" data-k="day">' + dayOpts.map(([v, l]) => '<option value="' + v + '"' + (v === (r.day || S.settings.payDay) ? ' selected' : '') + '>매월 ' + l + '</option>').join('') + '</select></div>' +
    (S.accounts.length ? '<div class="ob-bank"><span>받는 통장</span><select class="input" data-k="acc">' + S.accounts.map((a) => '<option value="' + a.id + '"' + (a.id === (r.acc || salAcc()) ? ' selected' : '') + '>' + esc(a.name) + '</option>').join('') + '</select></div>' : '') +
    '<button type="button" class="dyn-del" data-act="dynDel">지우기</button></div>'; };
  // 맨 처음 소개 화면: 앱이 뭘 해주는지 보여주고 '시작하기'로 소득 단계부터
  function intro() {
    const feat = (ic, cls, t, d) => '<div class="in-feat"><span class="m-ic ' + cls + '">' + ic + '</span><div><b>' + t + '</b><span>' + d + '</span></div></div>';
    return '<main class="screen hello"><div class="in-hero"><img src="icons/icon-180.png" alt="" class="in-logo"><h1>이번 달 월급부터<br>다음 달 월급까지</h1><p>급여주기를 확인하고 흐름을 관리해요.</p></div>' +
      '<div class="in-feats">' + feat(I.flow, 'blue', '이번 달 남는 돈 미리 보기', '월급·카드값·고정비·대출을 날짜별로 계산해요') + feat(I.scan, 'green', '캡처 한 장으로 계좌 입력', '은행앱 화면을 찍으면 잔액이 한 번에 들어가요') + feat(I.book, 'indigo', '할부·약정까지 기억', '끝나는 할인, 남은 할부를 대신 챙겨요') + '</div>' +
      '<div class="ob-foot"><button class="btn" data-act="obStart">시작하기</button><button class="btn ghost" data-act="startImport">백업 파일 가져오기</button><p class="in-note">다섯 단계면 끝나요 · 데이터는 이 아이폰에만 저장돼요</p></div></main>';
  }
  // 급여 단계는 토스처럼 질문을 하나씩: 답하면 다음 질문이 위에 나타나고, 답한 건 아래에 쌓임 (누르면 다시 고치기)
  const OB_Q = ['정기적으로 들어오는 소득이 있나요?', '급여일이 언제인가요?', '월급은 얼마인가요?', '어느 은행으로 받나요?', '다른 수입도 있나요?'];
  const obQ = () => S.obQ || 0;
  const obMax = () => S.obMaxQ != null ? S.obMaxQ : (salaryOf() || noSal() ? 4 : 0);
  function onboard() {
    if (S.onboard == null) return intro();
    const step = S.onboard || 0; const pd = S.settings.payDay; const last = step === OB_STEPS.length - 1;
    const head = (t, p) => '<div class="ob-head ob-in"><h1>' + t + '</h1>' + (p ? '<p>' + p + '</p>' : '') + '</div>';
    const list = (rows) => rows.length ? '<section class="card ob-list">' + rows.join('') + '</section>' : '';
    const item = (act, id, t, sub, amt, extra) => '<button class="row" data-act="' + act + '" data-id="' + id + '"' + (extra || '') + '><span class="grow"><span class="t">' + t + '</span>' + (sub ? '<span class="s">' + sub + '</span>' : '') + '</span>' + amt + '</button>';
    const cta = (act, label, sub) => '<div class="ob-foot">' + (sub || '') + '<button class="btn" data-act="' + act + '">' + label + '</button></div>';
    const skip = (act) => '<div class="ob-foot"><button class="ob-skip" data-act="' + act + '">나중에 입력할게요</button></div>';
    const foot = (has, opt) => last ? cta('obDone', '시작하기') : has || !opt ? cta('obNext', '다음') : skip('obNext');
    const q = obQ(); const prog = (step + (step === 0 ? Math.min(q, 4) / 5 : 0) + 0.5) / OB_STEPS.length;
    let h = '<main class="screen ob"><div class="ob-top"><button class="ob-back" data-act="obBack" aria-label="이전">' + I.left + '</button><div class="ob-bar"><s style="width:' + Math.round(prog * 100) + '%"></s></div><span class="ob-n">' + (step + 1) + '/' + OB_STEPS.length + '</span><button class="ob-reset" data-act="resetAll">처음부터</button></div>';
    if (step === 0) {
      const r = C.periodRange(S, C.periodOf(S, today())); const s = salaryOf(); const sal = S.obSalary != null ? S.obSalary : (s || {}).amount;
      const bank = S.obSalBank || ((acct((s || {}).accountId) || {}).bank) || '';
      // 통장을 먼저 넣었으면 그 통장 중에서 고르고, 건너뛰었으면 은행만 고름
      const accs = S.accounts.filter((a) => a.type !== 'local'); const sa = acct(S.obSalAcc) ? S.obSalAcc : (s && acct(s.accountId) ? s.accountId : null);
      const done = (i, label, v) => '<button class="ob-ans" data-act="obEdit" data-q="' + i + '"><span>' + label + '</span><b>' + v + '</b></button>';
      const subs = ['월급처럼 매달 정해진 날에 들어오는 돈이 있으면 그날을 기준으로 한 달을 계산해요.', '이날부터 다음 급여일 전날까지를 한 달로 계산해요.', '세후, 통장에 실제로 들어오는 금액이에요.', '같은 은행 통장을 넣으면 월급이 그 통장으로 들어가요.', '부업, 용돈, 이자처럼 매달 들어오는 돈이 있으면 더해 주세요.'];
      const titles = OB_Q.slice();
      if (noSal()) { titles[1] = '주기 시작을 며칠부터로 할까요?'; subs[1] = '이날부터 다음 달 그 전날까지를 한 달로 계산해요. 보통 매월 1일로 해요.'; titles[4] = '매달 들어오는 돈이 있나요?'; subs[4] = '용돈, 이자, 정기 수입처럼 매달 들어오는 돈이 있으면 적어 주세요. 들쭉날쭉한 수입은 들어올 때 가계부에 적으면 돼요.'; }
      if (accs.length) { titles[3] = '어느 통장으로 받나요?'; subs[3] = '앞에서 넣은 통장 중에 골라 주세요.'; }
      h += head(titles[q], subs[q]) + '<div class="ob-q ob-in">';
      if (q === 0) h += '<div class="ob-opts"><button type="button" class="ob-opt' + (obMax() > 0 && !noSal() ? ' on' : '') + '" data-act="obHasSal" data-v="1"><b>네, 있어요</b><span>월급, 연금처럼 매달 정해진 날에 들어와요</span></button><button type="button" class="ob-opt' + (obMax() > 0 && noSal() ? ' on' : '') + '" data-act="obHasSal" data-v="0"><b>아니요</b><span>프리랜서·자영업·학생처럼 들어오는 날이 정해져 있지 않아요</span></button></div>';
      else if (q === 1) h += '<div class="ob-dayin"><span>매월</span><input class="input" id="obDayIn" inputmode="numeric" pattern="[0-9]*" maxlength="2" enterkeyhint="done" value="' + (obMax() > 1 && pd !== 31 ? pd : '') + '" placeholder="' + (noSal() ? '1' : '25') + '"><span>일</span></div>' +
        (noSal() ? '<p class="ob-ex">비워 두고 확인을 누르면 매월 1일부터예요.</p>' : '<button type="button" class="ob-last' + (obMax() > 1 && pd === 31 ? ' on' : '') + '" data-act="obDay" data-d="31">매달 말일에 받아요</button><button type="button" class="ob-shift' + (S.settings.payShift !== false ? ' on' : '') + '" data-act="obShift"><span class="tick">' + I.check + '</span>급여일이 주말·공휴일이면 그 전 평일에 받아요</button>');
      else if (q === 2) h += '<div class="money huge"><input class="input" id="obSal" inputmode="numeric" pattern="[0-9]*" data-live="money" enterkeyhint="done" value="' + (sal ? won(sal) : '') + '" placeholder="0"><span>원</span></div>';
      else if (q === 3 && accs.length) h += '<div class="ob-accs">' + accs.map((a) => '<button type="button" class="ob-acc' + (a.id === sa ? ' on' : '') + '" data-act="obAcc" data-id="' + a.id + '">' + acctChip(a) + '<span class="grow"><b>' + esc(a.name) + '</b><span>' + (a.type === 'overdraft' ? '마이너스통장' : '입출금') + '</span></span><span class="chk"></span></button>').join('') + '</div>';
      else if (q === 3) h += '<div class="bp-grid ob-banks">' + POP_ORDER.map((b) => '<button type="button" class="bp-tile' + (b === bank ? ' on' : '') + '" data-act="obBank" data-b="' + b + '">' + bankIcon(b, 'xl') + '<span>' + (POP_LABEL[b] || b) + '</span></button>').join('') + '</div>';
      else h += S.incomes.filter((x) => !x.salary).map((x) => '<button class="row ob-inc" data-act="editIncome" data-id="' + x.id + '"><span class="grow"><span class="t">' + esc(x.name) + '</span><span class="s">매월 ' + x.day + '일</span></span><span class="amt in">+' + won(x.amount) + '</span></button>').join('') +
        '<div class="dyn">' + (S.obExtra || []).map(extraRow).join('') + '<button type="button" class="dyn-add" data-act="dynAdd" data-t="inc">+ ' + (noSal() ? '들어오는 돈 추가' : '다른 수입 추가') + '</button></div>';
      h += '</div>';
      // 답한 것들 (최근 답이 위로)
      const ans = [];
      if (obMax() > 0 && q !== 0) ans.push(done(0, '정기 소득', noSal() ? '없어요' : '있어요'));
      if (obMax() > 1 && q !== 1) ans.push(done(1, noSal() ? '주기 시작' : '급여일', (pd === 31 ? '매달 말일' : '매월 ' + pd + '일') + (!noSal() && S.settings.payShift ? ' · 휴일이면 앞당김' : '') + ' <em>' + md(r.start) + ' ~ ' + md(r.end) + '</em>'));
      if (!noSal() && obMax() > 2 && q !== 2) ans.push(done(2, '월급', sal ? won(sal) + '원' : '나중에 적기'));
      if (ans.length) h += '<section class="ob-done">' + ans.reverse().join('') + '</section>';
      if (q === 1) h += cta('obDayOk', '확인');
      else if (q === 2) h += cta('obSalOk', '확인', '<button class="ob-skip" data-act="obSalOk" data-skip="1">월급은 나중에 적을게요</button>');
      else if (q === 3 && !accs.length) h += '<div class="ob-foot"><button class="ob-skip" data-act="obBank" data-b="">나중에 고를게요</button></div>';
      else if (q === 4) h += cta('obNext', '다음');
    } else if (step === 1) {
      const sal = salaryOf(); const amt = sal && sal.amount;
      // 월급 통장은 항상 하나 고르게: 같은 은행 통장이 있으면 미리 골라 둠
      const sa = acct(S.obSalAcc) ? S.obSalAcc : (sal && acct(sal.accountId) ? sal.accountId : (S.accounts.length === 1 ? S.accounts[0].id : ((sal && accOfBank(S.obSalBank || sal.bank)) || {}).id));
      h += head('통장을 넣어 볼까요?', '은행앱이나 토스의 \'내 계좌\' 화면을 캡처하면 한 번에 들어가요.') +
        list(S.accounts.map((x) => { const v = C.accountBalance(S, x.id, today()); return item('editAccount', x.id, acctChip(x) + ' ' + esc(x.name), x.type === 'overdraft' ? '마이너스통장 · 한도 ' + won(x.limit || 0) + '원' : '', '<span class="amt">' + (v < 0 ? '−' : '') + won(Math.abs(v)) + '</span>'); })) +
        '<div class="ob-add"><button class="btn' + (S.accounts.length ? ' ghost' : '') + '" data-act="setup">' + I.scan + ' 캡처로 넣기</button><button class="btn ghost" data-act="editAccount">직접 적기</button></div>' +
        (S.accounts.length && amt ? '<section class="card ob-pick"><b>월급 ' + won(amt) + '원은 어느 통장으로 들어오나요?</b>' + '' + '<div class="ob-chips">' + S.accounts.map((a) => '<button class="chip' + (a.id === sa ? ' on' : '') + '" data-act="obSalAcc" data-id="' + a.id + '">' + acctChip(a) + ' ' + esc(a.name) + '</button>').join('') + '</div></section>' : '') +
        (S.accounts.length ? (amt && !sa ? '<div class="ob-foot"><button class="btn" disabled>통장을 골라 주세요</button></div>' : foot(true)) : skip('obNext'));
    } else if (step === 2) {
      h += head('카드값을 입력할까요?', '카드앱의 결제 예정 금액을 적어 주세요. 할부도 같이 넣어 두면 다음 달 카드값까지 미리 계산해요.') +
        S.cards.map((c) => { const m = nextPayMonth(c); const b = C.cardBill(S, c.id, m); const ins = S.installments.filter((i) => i.cardId === c.id);
          return '<section class="card ob-list">' + item('cardApp', c.id, bankChip(c.bank || c.name) + ' ' + esc(c.name), md(b.payDate) + ' 결제', b.app ? '<span class="amt">' + won(b.app.amount) + '</span>' : '<span class="badge warn">카드값 적기</span>', ' data-m="' + m + '"') +
            ins.map((i) => { const left = i.months - Math.max(0, C.monthDiff(i.startMonth, m)); return item('editInst', i.id, '<span class="ob-sub">할부</span> ' + esc(i.name), (left > 0 ? left + '개월 남음' : '끝남') + ' · 매달', '<span class="amt">' + won(Array.isArray(i.amounts) ? i.amounts[0] : i.amount) + '</span>'); }).join('') +
            '<button class="ob-inst" data-act="editInst" data-card="' + c.id + '">+ 할부 넣기</button></section>'; }).join('') +
        '<div class="ob-add"><button class="btn ghost" data-act="setup">' + I.scan + ' 카드앱 캡처로 넣기</button><button class="btn ghost" data-act="editCard">카드 직접 추가</button></div>' + foot(S.cards.length, true);
    } else if (step === 3) {
      const have = new Set(S.fixed.map((x) => x.name));
      h += head('고정비를 입력할까요?', '월세, 통신비, 보험, 구독처럼 매달 나가는 돈이에요. 아래에서 고르면 이름이 채워지고, 약정·결합할인 같은 특이사항도 같이 적을 수 있어요.') +
        list(S.fixed.map((x) => item('editFixed', x.id, esc(x.name), '매월 ' + x.day + '일 · ' + esc(x.cat || ''), '<span class="amt">' + won(x.amount) + '</span>'))) +
        '<div class="ob-chips">' + FIXED_PRESETS.filter(([n]) => !have.has(n)).map(([n, c]) => '<button class="chip" data-act="editFixed" data-name="' + n + '" data-cat="' + c + '">+ ' + n + '</button>').join('') + '<button class="chip" data-act="editFixed">+ 직접 적기</button></div>' + foot(S.fixed.length, true);
    } else {
      h += head('대출을 입력할까요?', '남은 원금, 금리, 매달 내는 돈을 적어 두면 이자와 다 갚는 날까지 계산해요. 마이너스통장은 앞에서 넣었으면 따로 안 넣어도 돼요.') +
        list(S.loans.map((l) => item('editLoan', l.id, bankChip(l.bank || l.name) + ' ' + esc(l.name), '매월 ' + l.payDay + '일 · ' + won(l.monthly || 0) + '원' + (l.rate ? ' · ' + l.rate + '%' : ''), '<span class="amt">' + won(C.loanBalance(S, l, today()).amount) + '</span>'))) +
        '<div class="ob-add"><button class="btn ghost" data-act="editLoan">대출 넣기</button></div>' + foot(S.loans.length, true);
    }
    return h + '</main>';
  }
  function obReadSal() {
    const el = document.getElementById('obSal'); if (el) S.obSalary = Math.abs(parseAmt(el.value)) || null;
    if (!document.querySelector('.ob .dyn')) return;
    S.obExtra = Array.from(document.querySelectorAll('.ob .dyn-row[data-t="inc"]')).map((r) => ({ name: r.querySelector('[data-k=name]').value.trim(), amount: Math.abs(parseAmt(r.querySelector('[data-k=val]').value)), day: Number(r.querySelector('[data-k=day]').value), bank: (r.querySelector('[data-k=bank]') || {}).value || null, acc: (r.querySelector('[data-k=acc]') || {}).value || null })).filter((r) => r.name && r.amount);
  }
  // 질문에 답하면 아직 안 한 다음 질문으로 (고치러 돌아온 경우엔 다시 맨 앞 질문으로)
  function obAnswer(q) { closePad(); let n = q + 1; if (noSal() && n >= 2 && n <= 3) n = 4; if (n === 3) n = 4; S.obMaxQ = Math.max(obMax(), n); S.obQ = Math.max(n, Math.min(S.obMaxQ, n)); save(); render(); focusAmt(document.getElementById('obSal') || document.getElementById('obDayIn')); }
  function obFinish() { delete S.onboard; delete S.obSalary; delete S.obSalAcc; delete S.obExtra; delete S.obSalBank; delete S.obQ; delete S.obMaxQ; S.started = true; save(); location.hash = '#/home'; render(); }

  // ===== 시트: 가계부 기록 =====
  function methodOptions(sel, withCards) {
    return S.accounts.map((a) => '<option value="account:' + a.id + '"' + (sel === 'account:' + a.id ? ' selected' : '') + '>' + esc(a.name) + ' (통장·체크)</option>').join('') +
      (withCards ? S.cards.map((c) => '<option value="card:' + c.id + '"' + (sel === 'card:' + c.id ? ' selected' : '') + '>' + esc(c.name) + ' (신용)</option>').join('') : '');
  }
  const refOf = (v) => { if (!v) return null; const [type, id] = v.split(':'); return { type, id }; };
  const refVal = (r) => (r ? r.type + ':' + r.id : '');
  let last = readJSON('money.v2.last') || {};
  // 기록에서 만든 할부: 원래 기록(rec)을 같이 갖고 있어서 같은 기록 창에서 고치고 일시불로 되돌릴 수 있음.
  // 예전에 만든 것은 메모('12/10 · 총 115,040원 · 기타')에서 다시 만듦
  function instRec(i) {
    if (!i) return null;
    if (i.rec) return Object.assign({ type: 'expense' }, i.rec);
    const m = /^(\d{1,2})\/(\d{1,2}) · 총 ([\d,]+)원 · (.+)$/.exec(i.note || '');
    if (!m) { const c = card(i.cardId); if (!c) return null; const am = instAms(i); let d = C.addMonths(i.startMonth, -(c.offset == null ? 1 : c.offset)) + '-15';
      return { type: 'expense', amount: am.reduce((a, b) => a + b, 0), date: d, memo: i.name, cat: '기타', from: { type: 'card', id: i.cardId }, guess: true }; }
    const sy = +i.startMonth.slice(0, 4), sm = +i.startMonth.slice(5, 7); const y = +m[1] > sm ? sy - 1 : sy;
    return { type: 'expense', amount: parseAmt(m[3]), date: y + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0'), memo: i.name, cat: m[4], from: { type: 'card', id: i.cardId } };
  }
  const instAms = (i) => Array.from({ length: i.months }, (_, k) => Array.isArray(i.amounts) && i.amounts[k] != null ? i.amounts[k] : i.amount);
  function recordSheet(existing, preset, inst) {
    const x = inst ? instRec(inst) : existing ? JSON.parse(JSON.stringify(existing)) : Object.assign({ type: 'expense', amount: 0, date: today(), memo: '', cat: (last.cat === '카페' ? '카페·간식' : last.cat) || '식비', from: refOf(last.method) || (S.accounts[0] ? { type: 'account', id: S.accounts[0].id } : null) }, preset || {});
    if (existing && existing.type === 'settle') return settleEdit(existing);
    const pi = preset && preset.inst; delete x.inst;
    const f = { type: x.type, cat: x.cat, inst: inst ? inst.months : pi || 1 };
    openSheet({
      title: inst ? '할부 고치기' : existing ? '기록 고치기' : pi ? '할부 넣기' : '가계부 기록', focus: existing || inst ? null : '[name=amt]',
      headRight: () => existing || inst || pi ? '' : '<button class="pill" data-act="capture">' + I.scan + '<span>캡처</span></button>',
      body() {
        // rc-c: 한 화면에 들어오게 줄인 모양(온 12/16)
        let h = '<div class="rc-c"><div class="seg">' + [['expense', '지출'], ['income', '수입'], ['transfer', '이체']].map(([k, l]) => '<button data-act="recType" data-k="' + k + '"' + (f.type === k ? ' class="on"' : '') + '>' + l + '</button>').join('') + '</div>';
        h += '<div class="money big"><input class="input" name="amt" inputmode="numeric" pattern="[0-9]*" data-live="money" value="' + (x.amount ? won(x.amount) : '') + '" placeholder="0"><span>원</span></div>';
        // 이름(메모)은 금액 바로 밑: 아래쪽에 있으면 스크롤해야 보여서 못 고친다고 느낌(온)
        h += '<label class="field rc-line"><span class="lab">이름</span><input class="input" name="memo" value="' + esc(cleanMemo(x.memo)) + '" placeholder="가게 이름 등"></label>';
        if (f.type !== 'transfer') {
          const cats = f.type === 'income' ? ['급여', '용돈', '정산', '환급', '수당', '기타'] : S.categories;
          h += '<div class="cats">' + cats.map((c) => '<button class="cat' + (f.type === 'expense' ? ' cic' : '') + (f.cat === c ? ' on' : '') + '" data-act="recCat" data-c="' + esc(c) + '"' + (f.type === 'expense' ? ' style="--c:' + catColor(c) + '">' + catSvg(c) : '>') + esc(c) + '</button>').join('') + '</div>';
        }
        if (f.type === 'expense') {
          // 결제수단: 먼저 카드 / 계좌 / 현금, 그다음 어느 것인지 (로고 버튼)
          const cur = refVal(x.from); const accs = S.accounts.filter((a) => a.type !== 'local'), locs = S.accounts.filter((a) => a.type === 'local');
          const groups = [['card', '카드', S.cards.map((c) => ['card:' + c.id, bankChip(c.bank || c.name), c.name])], ['account', '계좌', accs.map((a) => ['account:' + a.id, acctChip(a), a.name])], ['cash', '현금', locs.map((a) => ['account:' + a.id, acctChip(a), a.name]).concat([['', '', '현금']])]];
          const kind = !cur ? 'cash' : cur.startsWith('card:') ? 'card' : locs.some((a) => cur === 'account:' + a.id) ? 'cash' : 'account';
          h += '<div class="field"><div class="pk-top"><span class="lab">결제수단</span><div class="pk-seg">' + groups.map(([k, l]) => '<button data-act="payKind" data-k="' + k + '"' + (k === kind ? ' class="on"' : '') + '>' + l + '</button>').join('') + '</div></div>' +
            groups.map(([k, , items]) => '<div class="dacc pk-list" data-k="' + k + '"' + (k === kind ? '' : ' hidden') + '>' + items.map(([v, ic, nm]) => '<button class="dacc-b' + (v === cur ? ' on' : '') + (ic ? '' : ' noic') + '" data-act="payPick" data-v="' + v + '">' + ic + '<span>' + esc(nm) + '</span></button>').join('') + '</div>').join('') +
            '<input type="hidden" name="from" value="' + cur + '"></div>';
          // 카드면 할부로 넣을 수 있음 (저장하면 카드 할부 목록에 들어감, 고치기에선 그 기록을 할부로 옮김)
          h += '<div class="field rc-inst"' + (kind === 'card' ? '' : ' hidden') + '><span class="lab">할부 <em class="rc-note">안 고르면 일시불</em></span><div class="rc-im">' + [2, 3, 6, 10, 12].concat([2, 3, 6, 10, 12].includes(f.inst) || (f.inst || 1) <= 1 ? [] : [f.inst]).sort((a, b) => a - b).map((n) => '<button class="rc-i' + ((f.inst || 1) === n ? ' on' : '') + '" data-act="recInst" data-n="' + n + '">' + n + '개월</button>').join('') + '</div>' +
            // 매달 금액: 카드앱과 다르면 고침(온). 비우면 똑같이 나누고 남는 원은 첫 달
            '<label class="rc-mo"' + ((f.inst || 1) > 1 ? '' : ' hidden') + '><span class="lab">첫 달</span><span class="rc-box"><input name="instMo" inputmode="numeric" pattern="[0-9]*" data-live="money" value="' + (inst && inst.months > 1 ? won(Array.isArray(inst.amounts) ? inst.amounts[0] : inst.amount) : '') + '" placeholder="똑같이 나누기"><em>원</em></span></label>' +
            // 회차별 금액: 접어 두고 누르면 펼침(온 12/16)
            '<div class="inst-per rc-per"' + ((f.inst || 1) > 1 ? '' : ' hidden') + '><span class="lab">회차별</span><button type="button" class="inst-tog" data-act="instPer"><em>달마다 다르면 입력</em><span class="chev">' + I.right + '</span></button><div class="inst-rows" hidden></div></div></div>';
        }
        if (f.type === 'income') h += '<label class="field"><span class="lab">들어온 계좌</span><select class="input" name="to" data-live="hint">' + methodOptions(refVal(x.to), false) + '</select></label>';
        if (f.type === 'transfer') h += '<div class="grid2"><label class="field"><span class="lab">보낸 계좌</span><select class="input" name="from">' + methodOptions(refVal(x.from), false) + '</select></label><label class="field"><span class="lab">받은 계좌</span><select class="input" name="to">' + methodOptions(refVal(x.to) || (S.accounts[1] ? 'account:' + S.accounts[1].id : ''), false) + '</select></label></div>';
        h += '<label class="field rc-line"><span class="lab">날짜</span><input class="input" type="date" name="date" value="' + x.date + '" data-live="hint"></label>';
        return h + '</div>';
      },
      foot: () => '<p class="hint center" id="recHint"></p><button class="btn" data-act="saveRecord">저장</button>' + (existing ? '<button class="btn ghost danger" data-act="deleteRecord" data-id="' + existing.id + '">기록 삭제</button>' : inst ? '<button class="btn ghost danger" data-act="deleteInst" data-id="' + inst.id + '">할부 삭제</button>' : ''),
      mount: recHint,
    });
    sheet.rec = { x, f, existing, inst };
    // 달마다 금액이 다른 할부는 회차별 칸을 미리 채워 둠(접힌 채)
    if (inst && Array.isArray(inst.amounts) && instSplit(x.amount, inst.months, true).some((v, k) => v !== inst.amounts[k])) { sheet.instAm = inst.amounts.slice(); instRows(true); }
    if (x.guess) { const h = document.getElementById('recHint'); if (h) h.dataset.guess = '1'; }
    recHint();
  }
  function recHint() {
    const el = document.getElementById('recHint'); if (!el || !sheet || !sheet.rec) return;
    const f = sheet.rec.f; const d = val('date') || today(); let t = '';
    if (f.type === 'expense') {
      const r = refOf(val('from'));
      if (r && r.type === 'card') { const c = card(r.id); t = c.name + ' ' + mName(C.payMonthOf(c, d)) + ' 결제 카드값에 더해져요'; }
      else if (r) t = (acct(r.id) || {}).name + ' 잔액과 ' + mName(C.periodOf(S, d)) + ' 흐름에서 빠져요';
      else t = '현금이라 통장 잔액은 그대로예요';
    } else if (f.type === 'income') { const r = refOf(val('to')); if (r) t = (acct(r.id) || {}).name + ' 잔액과 ' + mName(C.periodOf(S, d)) + ' 수입에 더해져요' + (f.cat === '급여' ? ' · 정기 급여는 수입 탭에 이미 있어요' : ''); }
    else t = '내 계좌끼리 옮긴 거라 합계는 그대로예요';
    const f2 = sheet.rec && sheet.rec.f; const fr = refOf(val('from'));
    if (f2 && f2.type === 'expense' && (f2.inst || 1) > 1 && fr && fr.type === 'card') { const a = Math.abs(parseAmt(val('amt'))); const sp = instSplit(a, f2.inst); const pm0 = C.payMonthOf(card(fr.id), val('date') || today());
      // 달마다 얼마씩 나가는지 바로 보이게(온): 3개월 이하는 달마다, 그보다 길면 첫 달·그 뒤
      const byRow = f2.inst > 3 && [...document.querySelectorAll('.inst-rows [name=am]')].some((e) => e.value.trim());
      t = byRow ? mName(pm0) + '~' + mName(C.addMonths(pm0, f2.inst - 1)) + ' 카드값 · 회차별 금액대로' : f2.inst <= 3 ? Array.from({ length: f2.inst }, (_, k) => mName(C.addMonths(pm0, k)) + ' ' + won(sp[k]) + '원').join(' · ') + ' 카드값'
        : mName(pm0) + ' 카드값부터 ' + (sp[0] !== sp[sp.length - 1] ? '첫 달 ' + won(sp[0]) + '원, 그 뒤 매달 ' + won(sp[sp.length - 1]) + '원' : '매달 ' + won(sp[1]) + '원') + ' · ' + mName(C.addMonths(pm0, f2.inst - 1)) + '까지'; }
    el.textContent = t + (el.dataset.guess ? ' · 날짜는 어림' : '');
    if (f2 && (f2.inst || 1) > 1) { const sp0 = instSplit(Math.abs(parseAmt(val('amt'))), f2.inst); document.querySelectorAll('.inst-rows [name=am]').forEach((e, k) => { if (sp0[k] != null) e.placeholder = won(sp0[k]); }); }
  }
  // 할부 나누기: 매달 칸을 적으면 그 금액, 남는 돈은 첫 달 (첫 달이 0 이하면 전부 그 금액)
  // 할부 나누기(온: 카드 청구 방식): 첫 달 금액을 적으면 나머지를 뒤 달에 똑같이, 남는 원은 둘째 달에.
  // 비우면 똑같이 나누고 남는 원은 첫 달. 달마다 금액 목록을 돌려줌
  function instSplit(total, n, plain) {
    const sp = instSplit0(total, n);
    if (plain) return sp;
    // 회차별 칸에 적은 달은 그 금액
    const rows = [...document.querySelectorAll('.inst-rows [name=am]')];
    if (rows.length !== n) return sp;
    const got = rows.map((e) => Math.abs(parseAmt(e.value)) || 0); if (!got.some(Boolean)) return sp;
    // 적은 회차는 그 금액, 비운 회차가 총액에서 남은 돈을 똑같이 나눔(남는 원은 비운 첫 회차) — 온 12/16
    const empty = got.map((v, k) => (v ? -1 : k)).filter((k) => k >= 0); const rest = total - got.reduce((a, b) => a + b, 0);
    const b = empty.length ? Math.floor(Math.max(0, rest) / empty.length) : 0;
    return got.map((v, k) => v || (k === empty[0] ? Math.max(0, rest) - b * (empty.length - 1) : b));
  }
  function instSplit0(total, n) {
    const m = Math.abs(parseAmt(val('instMo') || ''));
    if (m && m < total) { const rest = total - m; const b = Math.floor(rest / (n - 1)); return [m].concat(Array.from({ length: n - 1 }, (_, k) => b + (k === 0 ? rest - b * (n - 1) : 0))); }
    const b = Math.floor(total / n); return [total - b * (n - 1)].concat(Array(n - 1).fill(b));
  }
  function saveRecord() {
    const { f, existing, inst } = sheet.rec;
    const amount = Math.abs(parseAmt(val('amt'))); if (!amount) return toast('금액을 적어 주세요');
    const fr = refOf(val('from'));
    if (f.type === 'expense' && (f.inst || 1) > 1 && fr && fr.type === 'card') {
      // 할부: 기록 대신 카드 할부로 넣음. 나누고 남는 원은 첫 달에 (카드사 방식)
      const n = f.inst; const sp = instSplit(amount, n); const first = sp[0]; const d = val('date') || today();
      if (instGap()) return toast('회차 합계가 총액과 달라요 · 회차별 금액을 고쳐 주세요');
      const name = (val('memo') || '').trim() || f.cat || '할부';
      const y = { id: inst ? inst.id : uid(), name, cardId: fr.id, startMonth: C.payMonthOf(card(fr.id), d), months: n, amount: first, note: md(d) + ' · 총 ' + won(amount) + '원 · ' + f.cat, rec: { amount, date: d, memo: name, cat: f.cat, from: fr } };
      // 예전에 직접 넣은 할부: 메모는 그대로, 산 날짜·분류를 안 바꿨으면 어림 표시 유지
      if (inst && !inst.rec && sheet.rec.x.guess) { y.note = inst.note || ''; if (d === sheet.rec.x.date && f.cat === sheet.rec.x.cat) y.rec.guess = true; }
      if (sp.some((v) => v !== first)) y.amounts = sp;
      const ix = inst ? S.installments.findIndex((x) => x.id === inst.id) : -1;
      if (ix >= 0) S.installments[ix] = y; else S.installments.push(y);
      if (existing) S.records = S.records.filter((x) => x.id !== existing.id);
      last = { cat: f.cat, method: refVal(fr) }; try { localStorage.setItem('money.v2.last', JSON.stringify(last)); } catch (e) { /* 편의 기능 */ }
      save(); closeSheet(); render(); return toast(inst ? '할부를 고쳤어요' : n + '개월 할부로 넣었어요 · 카드 화면 할부에서 볼 수 있어요');
    }
    const r = existing ? S.records.find((y) => y.id === existing.id) : { id: uid(), at: now() };
    // 카드앱 금액에 이미 들어간(매입) 기록을 고치면 카드앱 금액도 같이 고침(온 12/14: 매입 뒤 할인 금액으로 고쳤는데 청구가 안 바뀜)
    const was = existing && r.from && r.from.type === 'card' && r.payMonth ? (() => { const it = C.cardBill(S, r.from.id, r.payMonth).items.find((x) => x.key === 'rec:' + r.id); const ap = card(r.from.id) && card(r.from.id).app && card(r.from.id).app[r.payMonth]; return it && it.included && ap ? { id: r.from.id, m: r.payMonth, amt: r.amount, ap } : null; })() : null;
    r.type = f.type; r.amount = amount; r.date = val('date') || today(); r.memo = ((val('memo') || '').trim() + ((existing && existing.memo || '').match(/\s*\([^()]*매입\)/g) || []).join('')).trim();
    r.cat = f.type === 'transfer' ? null : f.cat;
    r.from = f.type === 'income' ? null : refOf(val('from')); r.to = f.type === 'expense' ? null : refOf(val('to'));
    if (f.type === 'transfer' && refVal(r.from) === refVal(r.to)) return toast('보낸 계좌와 받은 계좌가 같아요');
    if (r.from && r.from.type === 'card') r.payMonth = C.payMonthOf(card(r.from.id), r.date); else { delete r.payMonth; delete r.reflected; }
    if (was) { const same = r.type === 'expense' && r.from && r.from.type === 'card' && r.from.id === was.id && r.payMonth === was.m;
      was.ap.amount = Math.max(0, was.ap.amount + (same ? r.amount - was.amt : -was.amt)); if (!same) delete r.reflected; }
    if (!existing) S.records.push(r);
    if (inst) S.installments = S.installments.filter((x) => x.id !== inst.id); // 할부 → 일시불로 되돌림
    if (f.type === 'expense') { last = { cat: f.cat, method: refVal(r.from) }; try { localStorage.setItem('money.v2.last', JSON.stringify(last)); } catch (e) { /* 편의 기능 */ } }
    save(); closeSheet(); render();
    toast(existing ? '고쳤어요 · 현황과 잔액에 반영됐어요' : '기록했어요 · ' + (r.from && r.from.type === 'card' ? '카드값' : '잔액') + '에 반영됐어요');
  }
  function settleEdit(r) {
    formSheet('정산 기록 고치기', [{ name: 'amt', label: '금액', type: 'money', value: r.amount }, { name: 'date', label: '날짜', type: 'date', value: r.date }],
      () => { const a = Math.abs(parseAmt(val('amt'))); if (!a) return toast('금액을 적어 주세요'); r.amount = a; r.date = val('date') || r.date; return true; },
      () => { S.records = S.records.filter((y) => y !== r); return true; });
  }

  // ===== 시트: 이번 달 일정 하나 (이번 달만 / 건너뛰기 / 기본 정보 고치기) =====
  function schedSheet(key, P) {
    const it = C.schedule(S, P, today()).find((x) => x.key === key); if (!it) return;
    if (it.src === 'card') return cardApp(it.id, it.payMonth);
    const src = { income: ['editIncome', '정기 수입'], loan: ['editLoan', '대출'], family: ['editLoan', '대출'], fixed: ['editFixed', '고정비'] }[it.src];
    openSheet({
      title: it.name,
      body: () => '<div class="kv"><div><span>기본 금액</span><b>' + won(it.planned) + '원</b></div><div><span>기본 날짜</span><b>' + md(it.plannedDate) + '</b></div><div><span>계좌</span><b>' + esc((acct(it.acct) || {}).name || '') + '</b></div></div>' +
        field({ name: 'amt', label: mName(P) + ' 실제 금액', type: 'money', value: it.amount }) + field({ name: 'date', label: '날짜', type: 'date', value: it.date }) +
        '<p class="hint">이번 달만 바뀌어요. 매달 바뀌는 거면 아래 \'' + src[1] + ' 고치기\'로 바꿔 주세요.</p>',
      foot: () => '<button class="btn" data-act="schedSave" data-k="' + esc(key) + '" data-p="' + P + '">이번 달만 저장</button><div class="grid2"><button class="btn ghost" data-act="schedSkip" data-k="' + esc(key) + '">' + (it.skip ? '건너뛰기 취소' : '이번 달 건너뛰기') + '</button><button class="btn ghost" data-act="' + src[0] + '" data-id="' + it.id + '">' + src[1] + ' 고치기</button></div>' + (it.edited ? '<button class="btn ghost" data-act="schedReset" data-k="' + esc(key) + '">기본값으로 되돌리기</button>' : ''),
    });
    sheet.item = it;
  }

  // ===== 시트: 카드앱 금액 =====
  function cardApp(id, m) {
    const c = card(id);
    openSheet({
      pop: true, title: c.name + ' ' + mName(m) + ' 결제', focus: '[name=amt]',
      body() {
        const b = C.cardBill(S, id, m);
        return field({ name: 'amt', label: '카드앱 결제 예정 금액', type: 'money', value: b.app ? b.app.amount : '', sub: b.app ? ago(b.app.at) : '' }) +
          '<p class="hint">카드앱 숫자를 적으면 그 뒤에 쓴 것과 아직 청구 안 된 고정비만 더해요. 할부는 카드앱 금액에 들어 있다고 봐요.</p>' +
          reflList(b) +
          '<div class="kv"><div><span>예상 카드값</span><b>' + won(b.total) + '원</b></div></div>' +
          field({ name: 'paid', label: '실제 출금액 (출금 후, 선택)', type: 'money', value: b.paidAmount != null ? b.paidAmount : '' });
      },
      foot: () => '<button class="btn" data-act="cardAppSave" data-id="' + id + '" data-m="' + m + '">저장</button>',
    });
  }
  // 이번 결제에 들어갈 것: 카드앱에 보이면 켜고, 안 보이면 꺼서 예상 카드값에 더해요. 다시 누르면 되돌아가요
  const REFL_OPEN = {};
  document.addEventListener('toggle', (ev) => { const d = ev.target; if (d.dataset && d.dataset.fk) REFL_OPEN[d.dataset.fk] = d.open; }, true);
  function reflList(b) {
    if (!b.items.length) return '<p class="hint">이 결제월 고정비·할부·가계부 사용이 없어요</p>';
    const one = (it) => '<button class="row" ' + (it.src === 'record' ? 'data-act="editRecord" data-id="' + esc(it.id) + '"' : 'data-act="reflEdit" data-k="' + esc(it.key) + '" data-id="' + b.cardId + '" data-m="' + b.payMonth + '"') + '><span class="grow"><span class="t">' + esc(cleanMemo(it.name)) + '</span><span class="s">' + (it.date ? md(it.date) + ' · ' : '') + (it.src === 'record' ? '가계부' : it.inst ? '할부' : '고정비') + '</span></span><span class="amt' + (it.included ? ' muted' : '') + '">' + (it.approx && !(S.over[it.key] || {}).amount ? '약 ' : '') + won(it.amount) + '</span><span class="rtg' + (it.included ? ' on' : '') + '" data-act="toggleRefl" data-k="' + esc(it.key) + '" data-id="' + b.cardId + '" data-m="' + b.payMonth + '"><em>' + (it.src === 'record' ? (it.included ? '매입' : '미매입') : (it.included ? '청구' : '미청구')) + '</em></span></button>';
    // 순서(온): 이번 달 사용 → 할부 → 고정비·구독. 사용·할부는 접어 둠
    const fx = b.items.filter((x) => x.src === 'fixed'), ins = b.items.filter((x) => x.src === 'inst'), use = b.items.filter((x) => x.src !== 'fixed' && x.src !== 'inst').sort(newer); // 이번 달 사용은 최신순(온). 미매입은 대개 최근 것이라 자연히 위로
    // 세 묶음 모두 같은 모양: 제목 줄(건수·금액) + 펼치면 목록. 고정비·구독만 처음부터 펼쳐 둠. 청구/미청구로 나누지 않고 날짜순, 누르면 그 자리에서 바뀜(온)
    // 용어(온): 고정비·구독·할부는 미청구, 가계부에 쓴 것은 미매입. 묶음 제목엔 건수만(상태는 각 항목 표시로)
    const fold = (title, xs, inner, open) => { if (!xs.length) return ''; const fk = b.cardId + ':' + title;
      if (fk in REFL_OPEN) open = REFL_OPEN[fk];
      return '<details class="refl-more" data-fk="' + esc(fk) + '"' + (open ? ' open' : '') + '><summary>' + title + ' ' + xs.length + '건 · ' + won(sum(xs, (x) => x.amount)) + '원</summary>' + (inner || '<div class="sub-list">' + xs.map(one).join('') + '</div>') + '</details>'; };
    const grp = (title, sub, xs, empty) => '<div class="refl-head"><b>' + title + '</b><span>' + sub + '</span></div>' + (xs.length ? '<div class="sub-list">' + xs.map(one).join('') + '</div>' : (empty ? '<p class="hint">' + empty + '</p>' : ''));
    return fold('이번 달 사용', use) + fold('할부', ins) + fold('고정비·구독', fx, '', true) +
      '<p class="hint">청구·미청구는 날짜를 보고 앱이 알아서 정해요. 틀린 것만 눌러서 바꾸면 돼요.</p>';
  }
  // 도시가스·관리비처럼 매달 바뀌는 항목: 이번 달 금액을 고치면서 체크
  function reflEdit(k, id, m) {
    const it = C.cardBill(S, id, m).items.find((x) => x.key === k); if (!it) return;
    if (it.src === 'inst') { const ins = S.installments.find((y) => y.id === it.id); if (instRec(ins)) return recordSheet(null, null, ins); }
    openSheet({
      title: it.name + ' ' + mName(m) + ' 결제', focus: '[name=amt]',
      body: () => field({ name: 'amt', label: '이번 달 금액', type: 'money', value: it.amount, sub: '고지서나 카드앱에 찍힌 금액을 적어 주세요' }),
      // 할부면 이번 달 금액 말고 할부 자체(개월·금액)를 고치거나 지울 수 있게
      foot: () => '<button class="btn" data-act="reflEditSave" data-k="' + esc(k) + '" data-id="' + id + '" data-m="' + m + '">저장</button>' +
        (it.src === 'inst' ? '<button class="btn ghost" data-act="editInst" data-id="' + esc(it.id) + '">할부 고치기 · 삭제</button>' : ''),
    });
  }
  function toggleRefl(k, id, m) {
    const b = C.cardBill(S, id, m); const it = b.items.find((x) => x.key === k); if (!it) return;
    // 청구로/미청구로는 칸만 옮김: 카드앱 금액에 그만큼 더하거나 빼서 합계는 그대로
    const ap = (card(id) || {}).app && card(id).app[m]; if (!ap) return toast('카드앱 금액을 먼저 적어 주세요');
    ap.amount = Math.max(0, (ap.amount || 0) + (it.included ? -it.amount : it.amount));
    if (it.src === 'record') { const r = S.records.find((y) => y.id === it.id); r.reflected = !it.included; } else S.over[k] = Object.assign({}, S.over[k], { reflected: !it.included });
    save(); SOFT = true; render(); if (sheet) paintSheet();
  }

  // ===== 시트: 기본 정보 =====
  const acctOpts = () => S.accounts.map((a) => [a.id, a.name]);
  const monthOpts = () => { const m0 = today().slice(0, 7); return Array.from({ length: 13 }, (_, i) => { const m = C.addMonths(m0, i); return [m, ymName(m)]; }); };
  const payOpts = () => S.accounts.map((a) => ['account:' + a.id, a.name + ' (통장)']).concat(S.cards.map((c) => ['card:' + c.id, c.name + ' (카드)']));
  const num = (v) => Number(String(v || '').replace(/[^0-9.]/g, '')) || null;

  function editAccount(id, kind) {
    const a = id ? acct(id) : null;
    const f = [
      { name: 'bank', label: '은행', type: 'html', html: '<div class="field"><span class="lab">은행</span>' + bankField('bank', a ? a.bank || bankOf(a.name) || '' : '') + '</div>' },
      { name: 'name', label: '이름', value: a ? a.name : '', ph: '예: 생활비 통장' },
      { name: 'type', label: '종류', type: 'select', value: a ? (a.type === 'overdraft' ? 'bank' : a.type) : kind || 'bank', options: [['bank', '입출금'], ['local', '지역화폐']] },
      // 마이너스통장은 종류 말고 여부로(온 12/16)
      { name: 'od', label: '마이너스통장', type: 'switch', value: a ? a.type === 'overdraft' : false, dep: 'bank', hide: !!(a ? a.type === 'local' : kind === 'local') },
      { name: 'limit', label: '한도', type: 'money', value: a ? a.limit : '', dep: 'od', hide: !(a && a.type === 'overdraft') },
      { name: 'rate', label: '이율 %', type: 'number', value: a ? a.rate : '', ph: '예: 5.1', dep: 'od', hide: !(a && a.type === 'overdraft') },
      { name: 'purpose', label: '용도', value: a ? a.purpose || '' : '', ph: '선택 · 예: 급여·카드대금' },
    ];
    // 잔액 칸: 추가·고치기 둘 다(온 12/16). 마이너스통장은 사용 중인 금액
    const bal0 = a ? C.accountBalance(S, a.id, today()) : null; const balV = a ? (a.type === 'overdraft' ? Math.max(0, -bal0) : bal0) : '';
    f.splice(f.findIndex((y) => y.name === 'purpose'), 0, { name: 'bal', label: a && a.type === 'overdraft' ? '사용 중' : '잔액', type: 'money', value: balV, ph: '0' });
    formSheet(a ? '계좌 정보' : '계좌 추가', f, () => {
      const bank = val('bank'); const name = val('name').trim() || (bank ? bank + ' 통장' : ''); if (!name) return toast('은행을 고르거나 이름을 적어 주세요');
      const x = a || { id: uid() };
      x.name = name; if (bank) x.bank = bank; else delete x.bank; x.type = val('type') === 'bank' && val('od') ? 'overdraft' : val('type'); if (!a) x.include = true; x.purpose = val('purpose').trim(); x.rate = num(val('rate'));
      if (x.type === 'overdraft') x.limit = Math.abs(parseAmt(val('limit'))); else delete x.limit;
      if (a && val('bal').trim() !== '') { const v = Math.abs(parseAmt(val('bal'))); const nb = x.type === 'overdraft' ? -v : v; if (nb !== bal0) { x.balance = nb; x.balanceAt = now(); x.balanceDate = today(); } }
      if (!a) { const v = Math.abs(parseAmt(val('bal'))); x.balance = x.type === 'overdraft' ? -v : v; x.balanceAt = now(); x.balanceDate = today(); S.accounts.push(x); if (!onboarding()) S.started = true; }
      return a ? LINKED : true;
    }, a ? () => {
      const used = S.records.some((r) => (r.from && r.from.id === a.id) || (r.to && r.to.id === a.id)) || S.fixed.some((x) => x.pay && x.pay.id === a.id) || S.loans.some((l) => l.accountId === a.id) || S.cards.some((c) => c.accountId === a.id) || S.incomes.some((x) => x.accountId === a.id);
      if (used) { toast('이 계좌를 쓰는 항목이 있어서 지울 수 없어요'); return false; }
      S.accounts = S.accounts.filter((y) => y !== a); return true;
    } : null, '계좌번호·실명은 적지 않아요.', 'f-compact');
  }
  // 지역화폐는 금액만(온 12/16): 계좌가 없으면 금액 하나 적고 저장하면 '지역화폐' 계좌가 생김
  function localNew() {
    openSheet({ title: '지역화폐 잔액', focus: '[name=amt]',
      body: () => '<div class="money big"><input class="input" name="amt" inputmode="numeric" pattern="[0-9]*" data-live="money" placeholder="0"><span>원</span></div><p class="hint">지역화폐 앱에 보이는 잔액을 적어 주세요.</p>',
      foot: () => '<button class="btn" data-act="localSave">저장</button>' });
  }
  function balanceSheet(id) {
    const a = acct(id); const od = a.type === 'overdraft'; const bal = C.accountBalance(S, id, today());
    const est = od ? Math.max(0, -bal) : bal;
    openSheet({
      title: a.name + (od ? ' 사용 중인 금액' : ' 잔액'), focus: '[name=amt]',
      body: () => '<div class="money big"><input class="input" name="amt" inputmode="numeric" pattern="[0-9]*" data-live="money" data-est="' + est + '" value="' + won(est) + '"><span>원</span></div>' +
        (a.type === 'local' ? '<p class="hint">지역화폐 앱에 보이는 잔액을 적어 주세요.</p>' : '<div class="kv"><div><span>앱이 계산한 금액</span><b>' + won(est) + '</b></div><div><span>차이</span><b id="gap">0</b></div></div>' +
        '<p class="hint">은행앱 숫자를 그대로 적어 주세요. 차이는 가계부에 안 적은 입출금이에요. 저장하면 이 숫자부터 다시 계산해요.' + (od ? ' 마이너스통장은 쓴 금액(−로 보이는 숫자)을 적어요.' : '') + '</p>'),
      foot: () => '<button class="btn" data-act="saveBalance" data-id="' + id + '">저장</button>',
    });
  }
  function editCard(id) {
    const c = id ? card(id) : null;
    if (!S.accounts.length) return toast('출금 계좌를 먼저 추가해 주세요');
    const pk = (lab, name, v, kind) => ({ type: 'html', html: '<div class="field"><span class="lab">' + lab + '</span>' + bankField(name, v, '', kind) + '</div>' });
    formSheet(c ? '카드 정보' : '카드 추가', [
      pk('카드사', 'bank', c ? c.bank || cardCo(c.name) : '', 'card'),
      { name: 'name', label: '이름', value: c ? c.name : '', ph: '예: 삼성카드' },
      { name: 'payDay', label: '결제일', type: 'select', value: c ? c.payDay : 15, options: dayOpts },
      { name: 'offset', label: '사용', type: 'select', value: c ? (c.offset == null ? 1 : c.offset) : 1, options: [[1, '전월 1일~말일 사용분'], [2, '전전월 사용분'], [0, '당월 사용분']] },
      pk('출금', 'accountId', c ? c.accountId : '', 'acct'),
    ], () => {
      const name = val('name').trim(); if (!name) return toast('이름을 적어 주세요');
      if (!val('accountId')) return toast('출금 계좌를 골라 주세요');
      const x = c || { id: uid() };
      if (val('bank')) x.bank = val('bank'); else delete x.bank;
      x.name = name; x.payDay = Number(val('payDay')); x.offset = Number(val('offset')); x.accountId = val('accountId');
      if (!c) S.cards.push(x);
      // 가계부 카드 사용의 결제월도 새 사용기간으로
      S.records.forEach((r) => { if (r.from && r.from.type === 'card' && r.from.id === x.id) r.payMonth = C.payMonthOf(x, r.date); });
      return c ? LINKED : true;
    }, c ? () => {
      if (S.records.some((r) => r.from && r.from.id === c.id) || S.fixed.some((x) => x.pay && x.pay.id === c.id) || S.installments.some((i) => i.cardId === c.id)) { toast('이 카드를 쓰는 항목이 있어서 지울 수 없어요'); return false; }
      S.cards = S.cards.filter((y) => y !== c); return true;
    } : null, '', 'f-compact');
  }
  // ----- 요금 계산: 기본 요금 − 할인(기간·%) = 매달 내는 돈, 따로 받는 혜택은 비교만 -----
  const discRow = (d) => { d = d || {}; return '<div class="dyn-row" data-t="disc"><input class="input" data-k="name" value="' + esc(d.name || '') + '" placeholder="할인 이름 (예: 통신사 할인, 카드 청구할인)">' +
    '<div class="dyn-grid"><input class="input" data-k="val" inputmode="decimal" value="' + (d.pct || d.amount || '') + '" placeholder="금액">' +
    '<select class="input" data-k="unit"><option value="won"' + (d.pct ? '' : ' selected') + '>원</option><option value="pct"' + (d.pct ? ' selected' : '') + '>%</option></select></div>' +
    '<div class="dyn-grid"><label><span>언제부터 (선택)</span><input class="input" type="month" data-k="from" value="' + (d.from || '') + '"></label><label><span>언제까지 (선택)</span><input class="input" type="month" data-k="until" value="' + (d.until || '') + '"></label></div>' +
    '<button type="button" class="dyn-del" data-act="dynDel">이 할인 지우기</button></div>'; };
  const perkRow = (b) => { b = b || {}; return '<div class="dyn-row" data-t="perk"><input class="input" data-k="name" value="' + esc(b.name || '') + '" placeholder="혜택 이름 (예: 꿀머니, 쿠폰)">' +
    '<div class="money"><input class="input" data-k="val" inputmode="numeric" pattern="[0-9]*" data-live="money" value="' + (b.amount ? won(b.amount) : '') + '" placeholder="한 달에 받는 금액"><span>원</span></div>' +
    '<div class="dyn-grid"><label><span>언제부터 (선택)</span><input class="input" type="month" data-k="from" value="' + (b.from || '') + '"></label><label><span>언제까지 (선택)</span><input class="input" type="month" data-k="until" value="' + (b.until || '') + '"></label></div>' +
    '<button type="button" class="dyn-del" data-act="dynDel">이 혜택 지우기</button></div>'; };
  const readRows = (t) => Array.from(document.querySelectorAll('#sheet .dyn-row[data-t="' + t + '"]')).map((r) => {
    const g = (k) => (r.querySelector('[data-k="' + k + '"]') || {}).value || ''; const v = g('val');
    const o = { name: g('name').trim() }; if (g('from')) o.from = g('from'); if (g('until')) o.until = g('until');
    if (t === 'disc' && g('unit') === 'pct') o.pct = Number(v.replace(/[^0-9.]/g, '')) || 0; else o.amount = Math.abs(parseAmt(v));
    return o;
  }).filter((o) => o.name && (o.pct || o.amount));
  const inR = (x, P) => (!x.from || P >= x.from) && (!x.until || P <= x.until);
  const rangeText = (x) => x.from && x.until ? mName(x.from) + '~' + mName(x.until) : x.until ? mName(x.until) + '까지' : x.from ? mName(x.from) + '부터' : '';
  // 이번 달 요금 계산 + 혜택 비교 (고정비 정보 화면)
  function billHtml(x) {
    const P = curP(); let h = '';
    if (x.base) {
      let a = x.base; const rows = [['기본 요금', won(x.base) + '원', '']];
      for (const d of x.discounts || []) { const on = inR(d, P); const cut = on ? (d.pct ? Math.round(a * d.pct / 100) : d.amount) : 0; a -= cut; rows.push([esc(d.name) + (d.pct ? ' ' + d.pct + '%' : ''), on ? '−' + won(cut) + '원' : '0원', on ? rangeText(d) : (d.until && P > d.until ? '끝남' : rangeText(d))]); }
      h += '<div class="bill"><b class="bill-t">' + mName(P) + ' 요금 계산</b>' + rows.map(([t, v, n]) => '<div><span>' + t + (n ? ' <em>' + n + '</em>' : '') + '</span><b>' + v + '</b></div>').join('') + '<div class="sum"><span>실제 내는 돈</span><b>' + won(C.fixedAmount(x, P)) + '원</b></div></div>';
    }
    const perks = x.perks || [];
    if (perks.length) {
      const now = perks.filter((b) => inR(b, P)); const got = now.reduce((s2, b) => s2 + b.amount, 0); const net = got - C.fixedAmount(x, P);
      h += '<div class="bill"><b class="bill-t">따로 받는 혜택</b>' + perks.map((b) => '<div><span>' + esc(b.name) + (rangeText(b) ? ' <em>' + rangeText(b) + '</em>' : '') + '</span><b>' + won(b.amount) + '원</b></div>').join('') +
        '<div class="sum ' + (net >= 0 ? 'good' : '') + '"><span>' + mName(P) + ' 혜택 반영하면</span><b>월 ' + won(Math.abs(net)) + '원 ' + (net >= 0 ? '이득' : '부담') + '</b></div>';
      const fr = perks.map((b) => b.from).filter(Boolean).sort()[0]; const to = perks.map((b) => b.until).filter(Boolean).sort().pop();
      if (fr && to && to >= fr) {
        let pay = 0, rec = 0, n = 0; for (let m = fr; m <= to; m = C.addMonths(m, 1)) { pay += C.fixedAmount(x, m); rec += perks.filter((b) => inR(b, m)).reduce((s2, b) => s2 + b.amount, 0); n++; }
        h += '<div><span>' + mName(fr) + '~' + mName(to) + ' ' + n + '개월 동안 내는 돈</span><b>' + won(pay) + '원</b></div><div><span>그동안 받는 혜택</span><b>' + won(rec) + '원</b></div>' +
          '<div class="sum ' + (rec >= pay ? 'good' : '') + '"><span>' + n + '개월 합치면</span><b>' + won(Math.abs(rec - pay)) + '원 ' + (rec >= pay ? '이득' : '부담') + '</b></div>';
      }
      h += '<p class="hint">혜택은 카드값·흐름에서 빼지 않고 비교로만 보여줘요.</p></div>';
    }
    return h;
  }
  function editFixed(id, pre) {
    const x = id ? S.fixed.find((y) => y.id === id) : null; pre = pre || {};
    const info = (x && x.info) || {};
    if (!payOpts().length) return toast('계좌나 카드를 먼저 추가해 주세요');
    formSheet(x ? '고정비 고치기' : '고정비 추가', [
      { name: 'name', label: '이름', value: x ? x.name : pre.name || '', ph: '예: 월세, 넷플릭스' },
      { name: 'amount', label: x && x.base ? '금액 (아래 요금 계산으로 자동)' : '금액', type: 'money', value: x ? x.amount : '' },
      { name: 'day', label: '매월 날짜', type: 'select', value: x ? x.day : 25, options: dayOpts },
      { name: 'dayText', label: '날짜 표시 (선택)', value: x ? x.dayText || '' : '', ph: '예: 24일-25일, 말일' },
      { type: 'html', html: '<details class="calc"' + (x && (x.base || (x.perks || []).length) ? ' open' : '') + '><summary>요금 계산·할인·혜택 <em>통신비처럼 할인이 붙을 때</em></summary>' +
        '<p class="hint">기본 요금과 할인을 적으면 매달 내는 돈을 알아서 계산해요. 할인은 적힌 순서대로 빼요(카드 청구할인 %는 맨 아래에).</p>' +
        field({ name: 'base', label: '기본 요금', type: 'money', value: x && x.base ? x.base : '', ph: '예: 40,500' }) +
        '<div class="dyn" data-for="disc">' + ((x && x.discounts) || []).map(discRow).join('') + '<button type="button" class="dyn-add" data-act="dynAdd" data-t="disc">+ 할인 넣기</button></div>' +
        '<p class="group-lab">따로 받는 혜택 <em>포인트·쿠폰처럼 요금에서 안 빠지는 것</em></p>' +
        '<div class="dyn" data-for="perk">' + ((x && x.perks) || []).map(perkRow).join('') + '<button type="button" class="dyn-add" data-act="dynAdd" data-t="perk">+ 혜택 넣기</button></div></details>' },
      { name: 'pay', label: '내는 곳', type: 'select', value: x ? refVal(x.pay) : payOpts()[0][0], options: payOpts() },
      { name: 'cat', label: '분류', type: 'select', value: x ? x.cat || '기타' : pre.cat || '구독', options: S.categories.map((c) => [c, c]) },
      { name: 'approx', label: '금액·날짜가 조금씩 달라요', type: 'switch', value: x ? x.approx : false, hint: '"약 ○원", "○일 전후"로 보여요' },
      { name: 'from', label: '시작 급여월 (선택)', type: 'month', value: x ? x.from || '' : '' },
      { name: 'until', label: '끝나는 급여월 (선택)', type: 'month', value: x ? x.until || '' : '' },
      { name: 'note', label: '메모 (선택)', value: x ? x.note || '' : '', ph: '예: 청구할인 10% 반영' },
      { name: 'active', label: '사용 중', type: 'switch', value: x ? x.active !== false : true, hint: '끄면 해지로 보여요' },
      { type: 'html', html: '<p class="group-lab">잊기 쉬운 정보 <em>선택 · 비밀번호는 적지 마세요</em></p>' },
      { name: 'provider', label: '가입한 곳', value: info.provider || '', ph: '예: SKT, 넷플릭스, ○○보험' },
      { name: 'plan', label: '요금제·상품', value: info.plan || '', ph: '예: 5G 슬림, 프리미엄' },
      { name: 'holder', label: '명의·가입 번호', value: info.holder || '', ph: '예: 본인 010-****-1234' },
      { name: 'contractEnd', label: '약정·할인 끝나는 날', type: 'date', value: info.contractEnd || '' },
      { name: 'howTo', label: '해지·변경 방법', value: info.howTo || '', ph: '예: 앱 > 마이 > 요금제 변경' },
      { name: 'contact', label: '사이트·고객센터', value: info.contact || '', ph: '예: 114, tworld.co.kr' },
      { type: 'html', html: '<label class="field"><span class="lab">특이사항</span><textarea class="input" name="extra" rows="4" placeholder="예: 인터넷과 결합할인 중 · 해지하면 할인 끝남&#10;가족 명의로 묶여 있음, 위약금 약 5만원">' + esc(info.extra || '') + '</textarea></label>' },
    ], () => {
      const name = val('name').trim(); const base = Math.abs(parseAmt(val('base'))); const discounts = readRows('disc'); const perks = readRows('perk');
      const amount = base ? C.fixedAmount({ base, discounts }, curP()) : Math.abs(parseAmt(val('amount')));
      if (!name || !(amount || base)) return toast('이름과 금액을 적어 주세요');
      const y = x || { id: uid(), from: curP() };
      if (base) { y.base = base; y.discounts = discounts; } else { delete y.base; delete y.discounts; }
      if (perks.length) y.perks = perks; else delete y.perks;
      Object.assign(y, { name, amount, day: Number(val('day')), dayText: val('dayText').trim(), pay: refOf(val('pay')), cat: val('cat'), approx: val('approx'), from: val('from') || (x ? null : curP()), until: val('until') || null, note: val('note').trim(), active: val('active') });
      const inf = {}; for (const k of INFO_KEYS.concat('extra')) { const v = (val(k) || '').trim(); if (v) inf[k] = v; }
      if (Object.keys(inf).length) y.info = inf; else delete y.info;
      if (!x) S.fixed.push(y);
      return LINKED;
    }, x ? () => { S.fixed = S.fixed.filter((y) => y !== x); return true; } : null, '이번 달만 금액이 다르면 월간 흐름에서 그 항목을 눌러 바꿔요.');
  }
  function editIncome(id) {
    const x = id ? S.incomes.find((y) => y.id === id) : null;
    if (!S.accounts.length) return toast('계좌를 먼저 추가해 주세요');
    formSheet(x ? '정기 수입 고치기' : '정기 수입 추가', [
      { name: 'name', label: '이름', value: x ? x.name : S.incomes.length ? '' : '급여', ph: '예: 급여, 회수금' },
      { name: 'amount', label: '금액', type: 'money', value: x ? x.amount : '' },
      { name: 'day', label: '매월 날짜', type: 'select', value: x ? x.day : S.settings.payDay, options: dayOpts },
      { name: 'accountId', label: '들어오는 계좌', type: 'select', value: x ? x.accountId : S.accounts[0].id, options: acctOpts() },
      { name: 'salary', label: '급여예요', type: 'switch', value: x ? x.salary : !S.incomes.length },
      { name: 'approx', label: '금액이 조금씩 달라요', type: 'switch', value: x ? x.approx : false },
      { name: 'from', label: '시작 급여월 (선택)', type: 'month', value: x ? x.from || '' : '' },
      { name: 'until', label: '끝나는 급여월 (선택)', type: 'month', value: x ? x.until || '' : '', ph: '' },
      { name: 'note', label: '메모 (선택)', value: x ? x.note || '' : '' },
      { name: 'active', label: '받는 중', type: 'switch', value: x ? x.active !== false : true },
    ], () => {
      const name = val('name').trim(); const amount = Math.abs(parseAmt(val('amount')));
      if (!name || !amount) return toast('이름과 금액을 적어 주세요');
      const y = x || { id: uid() };
      Object.assign(y, { name, amount, day: Number(val('day')), accountId: val('accountId'), salary: val('salary'), approx: val('approx'), from: val('from') || null, until: val('until') || null, note: val('note').trim(), active: val('active') });
      if (!x) S.incomes.push(y);
      return LINKED;
    }, x ? () => { S.incomes = S.incomes.filter((y) => y !== x); return true; } : null, '끝나는 달을 적으면 그 달 흐름까지만 들어가요.');
  }
  function editLoan(id) {
    const l = id ? S.loans.find((y) => y.id === id) : null;
    if (!S.accounts.length) return toast('납입 계좌를 먼저 추가해 주세요');
    const cur = l ? C.loanBalance(S, l, today()).amount : '';
    formSheet(l ? '대출 고치기' : '대출 추가', [
      { name: 'bank', label: '은행', value: l ? l.bank || '' : '', ph: '예: 국민' },
      { name: 'name', label: '대출 이름', value: l ? l.name : '', ph: '예: 신용대출' },
      { name: 'balance', label: '남은 원금 (지금)', type: 'money', value: cur },
      { name: 'rate', label: '금리 %', type: 'number', value: l ? l.rate : '', ph: '예: 4.5' },
      { name: 'monthly', label: '월 납입액', type: 'money', value: l ? l.monthly : '' },
      { name: 'payDay', label: '납입일', type: 'select', value: l ? l.payDay : 25, options: dayOpts },
      { name: 'dayText', label: '날짜 표시 (선택)', value: l ? l.dayText || '' : '', ph: '예: 월초, 11일-15일' },
      { name: 'accountId', label: '나가는 계좌', type: 'select', value: l ? l.accountId : S.accounts[0].id, options: acctOpts() },
      { name: 'approx', label: '납입액이 조금씩 달라요', type: 'switch', value: l ? l.approx : true },
      { name: 'familyPayer', label: '납입금을 보내 주는 사람 (선택)', value: l ? l.familyPayer || '' : '', ph: '예: 엄마' },
      { name: 'familyAmount', label: '보내 주는 금액 (납입액과 다를 때만)', type: 'money', value: l ? l.familyAmount || '' : '' },
      { name: 'note', label: '메모 (선택)', value: l ? l.note || '' : '', ph: '예: 5/26부터 금리 변동' },
      { name: 'active', label: '갚는 중', type: 'switch', value: l ? l.active !== false : true },
    ], () => {
      const name = val('name').trim(); if (!name) return toast('이름을 적어 주세요');
      const x = l || { id: uid(), from: curP() };
      const bal = Math.abs(parseAmt(val('balance')));
      if (!l || bal !== cur) { x.balance = bal; x.balanceDate = today(); }
      Object.assign(x, { bank: val('bank').trim(), name, rate: num(val('rate')), monthly: Math.abs(parseAmt(val('monthly'))), payDay: Number(val('payDay')), dayText: val('dayText').trim(), accountId: val('accountId'), approx: val('approx'),
        familyPayer: val('familyPayer').trim() || null, familyAmount: Math.abs(parseAmt(val('familyAmount'))) || null, note: val('note').trim(), active: val('active') });
      if (!l) S.loans.push(x);
      return LINKED;
    }, l ? () => { S.loans = S.loans.filter((y) => y !== l); return true; } : null, '납입일마다 나가는 계좌 잔액에서 빠지고, 원금 부분만큼 남은 원금이 줄어요. 보내 주는 사람을 적으면 같은 날 대납금이 수입으로 들어와요.');
  }
  // 새 할부는 '남은 개월 수'만 받고 첫 결제월은 그 카드의 다음 결제월로 둠
  function editInst(id, cardId) {
    const x = id ? S.installments.find((y) => y.id === id) : null;
    if (x && instRec(x)) return recordSheet(null, null, x);
    if (!S.cards.length) return toast('카드를 먼저 추가해 주세요');
    // 할부 넣기도 고치기와 같은 기록 창으로(온 12/16): 카드·3개월을 골라 둔 채 열림
    if (!x) return recordSheet(null, { type: 'expense', from: { type: 'card', id: cardId || S.cards[0].id }, inst: 3 });
    formSheet(x ? '할부 고치기' : '할부 넣기', [
      { name: 'name', label: '이름', value: x ? x.name : '', ph: '산 것 · 예: 노트북' },
      { name: 'cardId', label: '카드', type: 'select', value: x ? x.cardId : cardId || S.cards[0].id, options: S.cards.map((c) => [c.id, c.name]) },
      x ? { name: 'start', label: '첫 달', type: 'select', value: x.startMonth, options: instMonths(x.startMonth) } : { type: 'html', html: '' },
      { name: 'months', label: '개월', type: 'number', value: x ? x.months : '', ph: x ? '예: 3' : '남은 개월 · 이번 결제 포함' },
      { name: 'amount', label: '한 달', type: 'money', value: x ? (Array.isArray(x.amounts) ? x.amounts[0] : x.amount) : '' },
      // 달마다 다른 금액은 쉼표 말고 회차별 칸으로(온 12/16)
      { type: 'html', html: '<div class="inst-per"><button type="button" class="inst-tog" data-act="instPer"><span>회차별 금액</span><em>' + (x && Array.isArray(x.amounts) ? '따로 입력함' : '달마다 다르면 입력') + '</em><span class="chev">' + I.right + '</span></button><div class="inst-rows" hidden></div></div>' },
      { name: 'note', label: '메모', value: x ? x.note || '' : '', ph: '선택' },
    ], () => {
      const name = val('name').trim(); const months = Number(val('months'));
      const a1 = Math.abs(parseAmt(val('amount'))); const per = [...document.querySelectorAll('.inst-rows [name=am]')].map((e) => Math.abs(parseAmt(e.value)) || a1);
      const amount = a1 || per[0]; const list = per.length && per.some((v) => v !== per[0]) ? per : [];
      const start = x ? val('start') : nextPayMonth(card(val('cardId')));
      if (!name || !months || !amount || !start) return toast('이름·개월 수·금액을 적어 주세요');
      const y = x || { id: uid() };
      Object.assign(y, { name, cardId: val('cardId'), startMonth: start, months, amount, note: val('note').trim() });
      if (list.length) y.amounts = list; else delete y.amounts;
      if (!x) S.installments.push(y);
      return LINKED;
    }, x ? () => { S.installments = S.installments.filter((y) => y !== x); return true; } : null, x ? '' : '카드앱 할부 내역에서 남은 회차를 보고 적으면 돼요.', 'f-compact');
    sheet.instAm = x && Array.isArray(x.amounts) ? x.amounts.slice() : null; if (sheet.instAm) instRows(true);
  }
  // 첫 달 고르기: 1년 전 ~ 1년 뒤 (달력 대신 목록)
  const instMonths = (cur) => { const m0 = C.addMonths(today().slice(0, 7), -12); const o = Array.from({ length: 25 }, (_, i) => { const m = C.addMonths(m0, i); return [m, ymName(m)]; }); if (cur && !o.some((v) => v[0] === cur)) o.unshift([cur, ymName(cur)]); return o; };
  // 회차별 칸 펼치기·접기 (처음 펼칠 때 칸을 만듦)
  // 회차별 금액은 따로 뜨는 창에서(온 12/16). 칸은 그 창으로 옮겼다가 닫으면 원래 자리로
  function instToggle() {
    const box = document.querySelector('#sheet .inst-rows'); if (!box) return;
    if (!box.querySelector('[name=am]')) { if (!(sheet && sheet.rec ? sheet.rec.f.inst > 1 : Number(val('months')))) return toast('개월 수를 먼저 적어 주세요'); instRows(); }
    let el = document.getElementById('instPop');
    if (!el) { el = document.createElement('div'); el.id = 'instPop'; document.body.appendChild(el); }
    el.innerHTML = '<div class="bp-scrim" data-act="instDone"></div><section class="bp" role="dialog" aria-modal="true"><i class="bp-grab"></i><h3>회차별 금액</h3><p class="ip-hint">다른 회차만 적으면 돼요. 비운 회차가 총액에서 남은 금액을 나눠 가져요. 총액은 바뀌지 않아요.</p><div class="ip-box"></div><div class="ip-foot"><p class="ip-sum"></p><button type="button" class="btn" data-act="instDone">완료</button></div></section>';
    el.querySelector('.ip-box').appendChild(box); box.hidden = false;
    el.hidden = false; requestAnimationFrame(() => el.classList.add('on')); instCheck();
  }
  // 회차 합계와 총액 맞춰 보기
  function instCheck() {
    const el = document.querySelector('#instPop .ip-sum'); if (!el || !sheet || !sheet.rec) return;
    const n = sheet.rec.f.inst; const total = Math.abs(parseAmt(val('amt'))); const sp = instSplit(total, n);
    document.querySelectorAll('.inst-rows [name=am]').forEach((e, k) => { if (sp[k] != null) e.placeholder = won(sp[k]); });
    const sum = sp.reduce((a, b) => a + b, 0); const g = sum - total;
    el.className = 'ip-sum' + (g ? ' bad' : '');
    el.textContent = !g ? '합계 ' + won(sum) + '원 · 총액과 같아요' : '합계 ' + won(sum) + '원 · 총액보다 ' + won(Math.abs(g)) + '원 ' + (g > 0 ? '많아요' : '적어요');
  }
  const instGap = () => { if (!sheet || !sheet.rec || (sheet.rec.f.inst || 1) <= 1 || !document.querySelector('.inst-rows [name=am]')) return 0; const total = Math.abs(parseAmt(val('amt'))); return instSplit(total, sheet.rec.f.inst).reduce((a, b) => a + b, 0) - total; };
  function instDone() {
    const el = document.getElementById('instPop'); const box = el && el.querySelector('.inst-rows'); const per = document.querySelector('#sheet .inst-per');
    // 총액이 기준(온 12/16): 합계가 다르면 창을 닫지 않음
    if (sheet && sheet.rec && box && instGap()) return toast('회차 합계를 총액에 맞춰 주세요');
    if (box && per) { box.hidden = true; per.appendChild(box); }
    if (el) { el.classList.remove('on'); el.hidden = true; }
    instSum(); recHint();
  }
  function instSum() {
    const em = document.querySelector('#sheet .inst-tog em'); if (!em) return;
    const v = [...document.querySelectorAll('.inst-rows [name=am]')].map((e) => e.value.trim()).filter(Boolean);
    em.textContent = v.length ? v.length + '회 입력함' : '달마다 다르면 입력'; em.classList.toggle('set', !!v.length);
  }
  // 회차별 금액 칸: 개월 수만큼(1회 = 첫 결제). 개월 수를 바꾸면 칸 수도 바뀜
  function instRows(keepHidden) {
    const box = document.querySelector('.inst-rows'); if (!box) return;
    const old = [...box.querySelectorAll('[name=am]')].map((e) => e.value); const rc = sheet && sheet.rec; const n = Math.min(36, rc ? rc.f.inst || 0 : Number(val('months')) || 0);
    const ph = rc ? instSplit(Math.abs(parseAmt(val('amt'))), n, true) : null;
    // 회차 옆에 그 회차가 나가는 카드값 달도 같이(잘 보이게, 온 12/16)
    let m0 = ''; try { const fr = rc ? refOf(val('from')) : null; m0 = rc ? (fr && fr.type === 'card' ? C.payMonthOf(card(fr.id), val('date') || today()) : '') : val('start') || nextPayMonth(card(val('cardId'))); } catch (e) { m0 = ''; }
    const base = sheet.instAm || []; sheet.instAm = null;
    box.innerHTML = Array.from({ length: n }, (_, i) => { const v = old[i] != null ? old[i] : base[i] != null ? won(base[i]) : ''; return '<label class="inst-am"><span><b>' + (i + 1) + '회</b>' + (m0 ? '<small>' + mName(C.addMonths(m0, i)) + ' 카드값</small>' : '') + '</span><input name="am" inputmode="numeric" pattern="[0-9]*" data-live="money" value="' + v + '" placeholder="' + (ph ? won(ph[i]) : val('amount') || '0') + '"><i>원</i></label>'; }).join('');
    if (keepHidden) box.hidden = true; instSum();
  }

  function editDebt(id) {
    const d = id ? S.debts.find((y) => y.id === id) : null;
    // 고치기: 자주 고치는 것만 위에, 나머지는 '더 보기' 안에 (갚을 돈 시트와 같은 순서)
    const fDir = { name: 'dir', label: '방향', type: 'select', value: d ? d.dir : 'pay', options: [['pay', '갚을 돈'], ['recv', '받을 돈']] };
    const fWho = { name: 'who', label: '누구 (또는 계좌)', value: d ? d.who : '', ph: '예: 친구, 사업계좌' };
    const fReason = { name: 'reason', label: '사유', value: d ? d.reason || '' : '', ph: '예: 임시출금' };
    const fAmt = { name: 'amount', label: d ? '처음 금액' : '금액', type: 'money', value: d ? d.amount : '' };
    const fPlan = { name: 'planMonthly', label: '매달 갚기', type: 'money', value: d && d.plan ? d.plan.monthly : '', ph: '없음' };
    const fFrom = { name: 'planFrom', label: '언제부터', type: 'select', value: d && d.plan && d.plan.from ? d.plan.from : today().slice(0, 7), options: monthOpts() };
    const fDue = { name: 'due', label: '예정일', type: 'date', value: d ? d.due || '' : '' };
    const fDueAmt = { name: 'dueAmt', label: '그날 갚을 금액', type: 'money', value: d ? d.dueAmt || '' : '', ph: '비우면 남은 돈 전부' };
    const fIn = { name: 'inForecast', label: '예정일에 흐름에 넣기', type: 'switch', value: d ? d.inForecast : false };
    const fNote = { name: 'note', label: '메모', value: d ? d.note || '' : '' };
    const H = (html) => ({ type: 'html', html });
    formSheet(d ? d.who + ' · 고치기' : '갚을·받을 돈 추가', d ? [
      H('<div class="dedit">'), fReason, fAmt, H('<div class="grid2">' + field(fPlan) + field(fFrom) + '</div>'), fDue, fDueAmt,
      H('<details class="refl-more dedit-more"><summary>더 보기</summary>'), fWho, fIn, fNote, fDir, H('</details></div>'),
    ] : [fDir, fWho, fReason, fAmt, fDue, fDueAmt, fIn, fPlan, fFrom, fNote    ], () => {
      const who = val('who').trim(); const amount = Math.abs(parseAmt(val('amount')));
      if (!who || !amount) return toast('누구와 금액을 적어 주세요');
      const y = d || { id: uid() };
      Object.assign(y, { dir: val('dir'), who, reason: val('reason').trim(), amount, due: val('due') || null, inForecast: val('inForecast'), note: val('note').trim() }); { const da = Math.abs(parseAmt(val('dueAmt'))); if (da && y.due) y.dueAmt = da; else delete y.dueAmt; }
      const pm = Math.abs(parseAmt(val('planMonthly'))); if (pm) y.plan = { monthly: pm, from: val('planFrom') }; else delete y.plan;
      if (!d) S.debts.push(y);
      return d ? LINKED : true;
    }, d ? () => { S.records = S.records.filter((r) => r.debtId !== d.id); S.debts = S.debts.filter((y) => y !== d); return true; } : null);
    if (d) sheet.after = () => debtSheet(d.id);
  }
  let debtEdit = null; let debtNew = null;
  // 새로 추가도 갚을 돈 창과 같은 모양(온 12/14): 아직 목록에 없는 초안을 수정 화면으로 염
  function debtDraftRead() { const x = debtNew; if (!x) return; x.who = val('who'); x.reason = val('reason'); x.amount = Math.abs(parseAmt(val('amount'))) || 0; x.due = val('due') || null; x.dueAmt = Math.abs(parseAmt(val('dueAmt'))) || 0; x.inForecast = !!val('inForecast'); x.note = val('note'); const pm = Math.abs(parseAmt(val('planMonthly'))); x.plan = pm ? { monthly: pm, from: val('planFrom') } : null; }
  function debtSheet(id) {
    debtEdit = null; debtNew = null;
    if (!id) { debtNew = { id: uid(), dir: 'pay', who: '', reason: '', amount: 0, due: null, inForecast: true, note: '' }; debtEdit = debtNew.id; }
    const isNew = !!debtNew; const d = debtNew || S.debts.find((y) => y.id === id); const st = isNew ? { left: 0, settled: 0 } : C.debtStatus(S, d);
    const hist = S.records.filter((r) => r.type === 'settle' && r.debtId === d.id);
    // 계좌: 머니 합계에 넣는 통장 먼저, 기본은 지난번 정산 계좌 → 카드값 통장
    const accs = S.accounts.filter((a) => a.include !== false).concat(S.accounts.filter((a) => a.include === false));
    const lastRef = hist.length ? (hist[hist.length - 1].from || hist[hist.length - 1].to) : null;
    const accDef = (lastRef && lastRef.type === 'account' && acct(lastRef.id) ? lastRef.id : null) || (acct(S.settings.cashAccountId) ? S.settings.cashAccountId : null) || (accs[0] || {}).id;
    openSheet({
      title: isNew ? '갚을·받을 돈 추가' : d.who + ' · ' + (d.dir === 'pay' ? '갚을 돈' : '받을 돈'),
      body: () => {
        // 수정: 같은 화면에서 위 상자 숫자만 입력칸으로 바뀜
        if (debtEdit === d.id) {
          // 조회 화면과 같은 자리·같은 모양, 값만 입력칸으로
          const mo = monthOpts().map(([v, l]) => '<option value="' + v + '"' + ((d.plan && d.plan.from ? d.plan.from : today().slice(0, 7)) === v ? ' selected' : '') + '>' + esc(l) + '</option>').join('');
          const ti = (name, v, ph, cls) => '<input class="einp' + (cls || '') + '" name="' + name + '" value="' + esc(v || '') + '" placeholder="' + esc(ph || '') + '">';
          const mi = (name, v, ph) => '<input class="einp" name="' + name + '" inputmode="numeric" data-live="money" value="' + (v ? won(v) : '') + '" placeholder="' + esc(ph || '0') + '">';
          // 금액 칸: '____ 원' 밑줄로 적는 곳이 보이게 (온 12/14). opt = 비우면 안내 글자만, '원' 숨김
          const wm = (name, v, ph) => '<span class="emoney' + (ph ? ' opt' : '') + '"><input class="einp" name="' + name + '" inputmode="numeric" data-live="money" value="' + (v ? won(v) : '') + '" placeholder="' + esc(ph || '0') + '"><em>원</em></span>';
          const r = (lab, ctl) => '<div><span>' + lab + '</span>' + ctl + '</div>';
          const pen = '<svg class="epen" viewBox="0 0 16 16" aria-hidden="true"><path d="M10.5 2.5l3 3L5 14H2v-3z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';
          const has = !!(d.plan && d.plan.monthly);
          const lr = (lab, ctl, cls) => '<label class="erow' + (cls || '') + '"><span>' + lab + '</span>' + ctl + '</label>';
          // 추가할 땐 파란 칸 없이 아래 줄들과 같은 모양(온 12/14)
          if (isNew) return '<div class="ddir">' + [['pay', '갚을 돈'], ['recv', '받을 돈']].map(([k, l]) => '<button data-act="debtDir" data-k="' + k + '"' + (d.dir === k ? ' class="on"' : '') + '>' + l + '</button>').join('') + '</div>' +
            '<div class="elist">' + lr('누구', ti('who', d.who, '예: 동생, 사업계좌') + '<i class="echev"></i>') + lr('사유', ti('reason', d.reason, '예: 임시출금') + '<i class="echev"></i>') + lr('금액', wm('amount', d.amount)) + '</div>' +
            '<div class="elist"><p class="dpay-h">' + (d.dir === 'pay' ? '상환 계획' : '받을 계획') + '</p>' +
            lr('매달 ' + (d.dir === 'pay' ? '갚기' : '받기'), wm('planMonthly', d.plan && d.plan.monthly)) +
            '<label class="erow efrom' + (has ? ' has' : '') + '"><span>언제부터</span><select class="einp" name="planFrom">' + mo + '</select><i class="echev"></i></label>' +
            '<label class="erow edate' + (d.due ? ' has' : '') + '"><span>한 번 ' + (d.dir === 'pay' ? '갚는' : '받는') + ' 날</span><span class="einp' + (d.due ? '' : ' empty') + '">' + (d.due ? md(d.due) : '날짜 선택') + '</span><i class="echev"></i><input type="date" name="due" value="' + (d.due || '') + '"><button type="button" class="edclr" data-act="dueClear" aria-label="한 번 갚기 지우기"><svg viewBox="0 0 16 16"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg></button></label>' +
            lr('그날 ' + (d.dir === 'pay' ? '갚을' : '받을') + ' 금액', wm('dueAmt', d.dueAmt, '남은 돈 전부')) +
            '<label class="erow"><span>월간 흐름에 반영</span><span class="switch"><input type="checkbox" name="inForecast"' + (d.inForecast ? ' checked' : '') + '><i></i></span></label>' +
            lr('메모', ti('note', d.note, '입력') + '<i class="echev"></i>') + '</div>';
          return '<div class="dsum editing"><div class="dsum-h"><span class="ehd"><em>사유</em><label class="epill">' + ti('reason', d.reason, '사유') + pen + '</label></span><button class="dsum-edit" data-act="debtEditOff">취소</button></div>' +
            '<div class="dsum-kv"><div><span>처음 금액</span><label class="epill">' + pen + mi('amount', d.amount) + '</label></div><div class="ro dleft"><span>남은 금액</span><b>' + won(st.left) + '</b></div></div>' +
            (hist.length ? '<details class="refl-more dhist"><summary><span>' + (d.dir === 'pay' ? '갚은' : '받은') + ' 금액</span><b>' + won(st.settled) + '</b></summary><div class="sub-list">' + hist.map((r) => recRow(r)).join('') + '</div></details>' : '') + '</div>' +
            '<div class="elist"><p class="dpay-h">' + (d.dir === 'pay' ? '상환 계획' : '받을 계획') + '</p>' +
            lr('매달 ' + (d.dir === 'pay' ? '갚기' : '받기'), wm('planMonthly', d.plan && d.plan.monthly)) +
            '<label class="erow efrom' + (has ? ' has' : '') + '"><span>언제부터</span><select class="einp" name="planFrom">' + mo + '</select><i class="echev"></i></label>' +
            '<label class="erow edate' + (d.due ? ' has' : '') + '"><span>한 번 ' + (d.dir === 'pay' ? '갚는' : '받는') + ' 날</span><span class="einp' + (d.due ? '' : ' empty') + '">' + (d.due ? md(d.due) : '날짜 선택') + '</span><i class="echev"></i><input type="date" name="due" value="' + (d.due || '') + '"><button type="button" class="edclr" data-act="dueClear" aria-label="한 번 갚기 지우기"><svg viewBox="0 0 16 16"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg></button></label>' +
            lr('그날 ' + (d.dir === 'pay' ? '갚을' : '받을') + ' 금액', wm('dueAmt', d.dueAmt, '남은 돈 전부')) +
            '<label class="erow"><span>월간 흐름에 반영</span><span class="switch"><input type="checkbox" name="inForecast"' + (d.inForecast ? ' checked' : '') + '><i></i></span></label>' +
            lr('이름', ti('who', d.who, '입력') + '<i class="echev"></i>') + lr('메모', ti('note', d.note, '입력') + '<i class="echev"></i>') + '</div>';
        }
        return '<div class="dsum"><div class="dsum-h"><span>' + esc([d.reason, d.note].filter(Boolean).join(' · ') || '내용') + '</span><button class="dsum-edit" data-act="debtEditOn" data-id="' + d.id + '">수정</button></div>' +
        '<div class="dsum-kv"><div><span>처음 금액</span><b>' + won(d.amount) + '</b></div><div class="dleft"><span>남은 금액</span><b>' + won(st.left) + '</b></div>' + (st.extra ? '<div><span>더 ' + (d.dir === 'pay' ? '갚은' : '받은') + ' 금액</span><b>' + won(st.extra) + '</b></div>' : '') +
        // 상환 계획은 정하지 않았어도 늘 보이게, 누르면 바로 수정(온 12/14: 이번에 갚기밖에 안 보임)
        (st.left > 0 ? '<i class="dsum-gap"></i>' +
        '<button class="dplan" data-act="debtEditOn" data-id="' + d.id + '"><span>매달 ' + (d.dir === 'pay' ? '갚기' : '받기') + '</span><b' + (d.plan && d.plan.monthly ? '>' + shortWon(d.plan.monthly) + '원 · ' + ymName(d.plan.from) + '부터' : ' class="none">정하기') + '</b></button>' +
        '<button class="dplan" data-act="debtEditOn" data-id="' + d.id + '"><span>한 번 ' + (d.dir === 'pay' ? '갚기' : '받기') + '</span><b' + (d.due ? '>' + md(d.due) + ' · ' + (d.dueAmt ? won(Math.min(d.dueAmt, st.left)) + '원' : '남은 돈 전부') + (d.inForecast ? '' : ' · 흐름 제외') : ' class="none">정하기') + '</b></button>' : '') + '</div>' +
        (hist.length ? '<details class="refl-more dhist"><summary><span>' + (d.dir === 'pay' ? '갚은' : '받은') + ' 금액</span><b>' + won(st.settled) + '</b></summary><div class="sub-list">' + hist.map((r) => recRow(r)).join('') + '</div></details>' : '') + '</div>' +
        '<div class="dpay"><p class="dpay-h">' + (d.dir === 'pay' ? '이번에 갚기' : '이번에 받기') + '</p>' +
        field({ name: 'amt', label: '', type: 'money', value: '' }) +
        '<input type="hidden" name="acc" value="account:' + accDef + '"><div class="dacc">' + accs.map((a) => '<button class="dacc-b' + (a.id === accDef ? ' on' : '') + '" data-act="pickAcc" data-v="account:' + a.id + '">' + acctChip(a) + '<span>' + esc(a.name) + '</span></button>').join('') + '</div></div>';
      },
      // 입력칸 폭 = 글자 길이 (밑줄이 글자만큼만)
      mount: (el) => { const cv = document.createElement('canvas').getContext('2d');
        // 실제 글자 폭을 재서 밑줄을 글자 길이에 딱 맞춤
        const fit = (x) => { const cs = getComputedStyle(x); cv.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily; const tx = x.tagName === 'SELECT' ? (x.options[x.selectedIndex] || {}).text || '' : x.value || x.placeholder || ''; x.style.width = Math.ceil(cv.measureText(tx).width + 2) + 'px'; };
        el.querySelectorAll('.epill input.einp').forEach(fit);
        // 매달 금액이 있을 때만 '언제부터' 보임, 예정일은 비면 '없음'
        const sync = (t) => { if (t.name === 'planMonthly') { const f = el.querySelector('.efrom'); if (f) f.classList.toggle('has', !!parseAmt(t.value)); } if (t.name === 'due') { const sp = t.parentNode.querySelector('span.einp'); sp.textContent = t.value ? md(t.value) : '날짜 선택'; sp.classList.toggle('empty', !t.value); t.parentNode.classList.toggle('has', !!t.value); } };
        el.oninput = (e) => { const t = e.target; if (!t.matches) return; if (t.matches('.epill input.einp')) fit(t); sync(t); }; el.onchange = (e) => { const t = e.target; if (!t.matches) return; sync(t); }; },
      foot: () => isNew ? '<button class="btn" data-act="debtAddSave">추가</button>' : debtEdit === d.id
        ? '<button class="btn" data-act="debtEditSave" data-id="' + d.id + '">저장</button><button class="btn ghost danger" data-act="debtDelete" data-id="' + d.id + '">삭제</button>'
        : '<button class="btn" data-act="settle" data-id="' + d.id + '">' + (d.dir === 'pay' ? '갚은 돈 기록' : '받은 돈 기록') + '</button>',
    });
  }

  // ===== 캡처로 가져오기 (iPhone 글자 인식 → 붙여넣기 → 확인 후 저장) =====
  // 캡처 이름 다듬기 (12/12 온이 보낸 삼성카드 이용내역에서 나온 글자 오류들)
  function tidyName(n) {
    let x = n.replace(/_/g, ' ').replace(/\s{2,}/g, ' ').trim();
    // 끝에 붙은 페이 뱃지·기호 조각('*ㅠ', '-ㅠ', '|', '.')과 '(806)' 같은 숫자 괄호 빼기
    for (let k = 0; k < 4; k++) x = x.replace(/\s*\(\d+\)$/, '').replace(/\s+[^\s가-힣A-Za-z0-9]*[ㄱ-ㅣ]*[^\s가-힣A-Za-z0-9]*$/, (m) => (/[가-힣A-Za-z0-9]/.test(m) ? m : '')).trim();
    // 앞에 붙은 아이콘 조각('6 <', '놀,.', '주 ')
    x = x.replace(/^(?:[^\s가-힣A-Za-z]{1,2}\s+)+/, '').replace(/^\S{1,3}[,.]+\s+/, '').replace(/^주\s+/, '').replace(/^[^가-힣A-Za-z0-9(]+/, '');
    if (/\(씨유\)/.test(x)) x = 'CU' + x.replace(/^.*?\(씨유\)/, ' ');
    x = x.replace(/^[디티]머니/, '티머니');
    // 카카오 택시는 뒤 번호·법인 표시가 제각각이라 한 이름으로
    if (/^카카오.{0,3}택시|^카카오\s*[Tㅜ]/.test(x) && /택시/.test(x)) x = '카카오 택시';
    return x.trim();
  }
  function parseCapture(text) {
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const y = today().slice(0, 4); const out = []; let lastDate = null; let after = null; let pending = null; let lastTime = '';
    // 2026.12.03 · 26.12.03 · 12.03 · 12월 3일
    const dateRe = /(?:(20\d{2}|\d{2})[.\-/년]\s*)?(\d{1,2})[.\-/월]\s*(\d{1,2})일?/;
    const amtRe = /(-?\d{1,3}(?:,\d{3})+|-?\d{3,})\s*원/;
    const skip = /합계|총|잔액|한도|결제\s*예정|청구/;
    const toDate = (dm) => { const yy = dm[1] ? (dm[1].length === 2 ? '20' + dm[1] : dm[1]) : y; const m = +dm[2]; const d = +dm[3]; return m >= 1 && m <= 12 && d >= 1 && d <= 31 ? yy + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0') : null; };
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]; const dm = l.match(dateRe); const dt = dm && !/\d{1,2}:\d{2}/.test(dm[0]) ? toDate(dm) : null;
      const am = l.match(amtRe);
      if (dt) {
        // 날짜가 금액 아래 줄에 있는 화면(삼성카드 명세서 등): 그 날짜는 바로 위 항목 것
        const tm = l.match(/(\d{1,2}):(\d{2})/); const tt = tm ? tm[1].padStart(2, '0') + ':' + tm[2] : '';
        if (after && !am) { if (pending) { pending.date = dt; pending.time = tt; pending = null; } continue; }
        lastDate = dt; lastTime = tt;
      }
      if (!am || skip.test(l)) continue;
      // '할인 -980원' 줄: 따로 항목을 만들지 않고 바로 위 항목 금액에서 뺌 (삼성카드 이용내역)
      if (/^할인/.test(l)) { const pv = out[out.length - 1]; if (pv) pv.amount = Math.max(0, pv.amount - Math.abs(parseAmt(am[1]))); continue; }
      let name = l.replace(amtRe, '').replace(dateRe, '').replace(/\d{1,2}:\d{2}/, '').replace(/[|·•]/g, ' ').trim();
      // 이름이 없으면 위 두 줄에서 찾기 (총 결제금액 같은 합계 줄이면 건너뜀)
      // '이용금액'·'결제금액' 같은 이름표 줄은 이름으로 안 씀 (삼성카드 이용내역 상세: 가맹점 → 이용금액 → 금액)
      const label = /^(이용|결제|승인|거래)?\s*금액$|^이용내역|상세$|매출전표/;
      if (label.test(name)) name = '';
      if (!/[가-힣A-Za-z]{2}/.test(name)) { const up = lines.slice(Math.max(0, i - 3), i).reverse(); if (up.some((u) => skip.test(u))) continue; name = (up.find((u) => /[가-힣A-Za-z]{2}/.test(u) && !label.test(u.trim())) || '').replace(dateRe, '').replace(/\d{1,2}:\d{2}/, '').trim(); }
      // 아이콘이 글자로 읽힌 앞부분(".내   ", "에   ", ">. ")과 금액 앞 '_' 빼기
      name = name.replace(/^\S{1,2}\s{2,}/, '').replace(/^[^가-힣A-Za-z0-9(]+/, '').replace(/[\s_\-=]+$/, '').replace(/\s{2,}/g, ' ').replace(/카카오[7ㅣ1lI|]/g, '카카오T')
        .replace(/^\(\s*주?\s*\)\s*|^주식회사\s*|\s*\(주\)$/g, '').replace(/^우아한형제들$/, '배달의민족').replace(/^(땡|때|맹|댕)[큐규]?케터링/, '땡큐케터링');
      const raw = name.replace(/[\s_]/g, ''); const pre = /[가선]\s*승인/.test(name); name = tidyName(name);
      const r = { date: lastDate || today(), amount: Math.abs(parseAmt(am[1])), memo: name.slice(0, 30), time: after === false ? lastTime : '', cancel: /취소|환불/.test(l), neg: /^-/.test(am[1]), raw, pre };
      // 첫 항목 전에 날짜가 없었으면 '날짜가 아래 줄' 화면으로 봄
      if (after === null) after = !lastDate;
      out.push(r); pending = after && !dt ? r : null;
    }
    // 승인 뒤 바로 취소된 것(가승인 9,800 / -9,800)은 둘 다 뺌. 짝이 없는 마이너스는 취소로 표시
    const key = (x) => x.raw;
    for (const n of out.filter((x) => x.neg && !x.pre)) {
      const k = out.findIndex((x) => !x.neg && !x.gone && x.amount === n.amount && key(x) === key(n));
      if (k >= 0) { out[k].gone = true; n.gone = true; } else n.cancel = true;
    }
    // 가승인·선승인은 곧 취소되고 실제 금액이 따로 찍힘 → 짝(마이너스)을 못 읽어도 뺌
    // 여러 장을 고른 순서와 상관없이 카드앱처럼 최신 것부터 (같은 시각이면 읽은 순서대로)
    const res = out.filter((x) => !x.gone && !x.pre).map((x, i) => Object.assign(x, { i }));
    res.sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.time !== b.time ? (a.time < b.time ? 1 : -1) : a.i - b.i));
    return res.map(({ neg, gone, raw, pre, i, ...x }) => (x.time ? x : (delete x.time, x)));
  }
  // 캡처로 가져온 항목 분류: 같은 이름으로 전에 적은 분류 → 이름 속 낱말 → 기타
  const CAT_WORDS = [
    ['카페·간식', /커피|카페|스타벅스|투썸|이디야|메가|컴포즈|빽다방|폴바셋|베이커리|파리바게|뚜레쥬르|붕어빵|디저트|아이스크림|배스킨/],
    ['식비', /치킨|케터링|배달의민족|배민|요기요|쿠팡이츠|식당|김밥|분식|버거|맥도날드|롯데리아|피자|국밥|편의점|GS25|CU|세븐일레븐|이마트24|마트|반찬|도시락/],
    // 여행(온 12/13): 숙소·먼 거리 차표(시외/고속버스·기차·비행기)만. 택시·시내버스는 여행 가서 타도 교통
    ['여행', /호텔|모텔|펜션|리조트|게스트하우스|숙소|스테이|야놀자|여기어때|에어비앤비|아고다|시외버스|고속버스|버스타고|코레일|KTX|SRT|항공/],
    ['교통', /택시|카카오T|버스|지하철|티머니|주유|주차|고속도로/],
    ['생활', /다이소|생활|세탁|철물|이케아/],
    ['의료', /약국|병원|의원|치과|한의원/],
    // 취미·뷰티(12/18 온): 게임·스팀은 취미, 화장품·미용실은 뷰티
    ['취미', /스팀|steam|Steam|STEAM|게임|닌텐도|플레이스테이션|PlayStation|에픽게임즈|화방|문구/],
    ['뷰티', /올리브영|화장품|미용실|헤어|네일|아리따움|시코르|클렌저/],
    ['쇼핑', /쿠팡|무신사|지마켓|11번가|옥션|네이버페이|에이블리|지그재그/],
    ['통신', /SKT|KT|LG ?U|통신/],
    ['구독', /넷플릭스|유튜브|스포티파이|애플|Apple|Claude|디즈니|티빙|웨이브/],
  ];
  function guessCat(memo) {
    const k = cleanMemo(memo).replace(/\s/g, '');
    const prev = k && S.records.filter((x) => x.type === 'expense' && x.cat && x.cat !== '기타' && cleanMemo(x.memo).replace(/\s/g, '') === k).sort((a, b) => (b.at || 0) - (a.at || 0))[0];
    if (prev && S.categories.includes(prev.cat)) return prev.cat;
    const w = CAT_WORDS.find(([c, re]) => S.categories.includes(c) && re.test(memo || ''));
    return w ? w[0] : '기타';
  }
  function captureSheet(text) {
    let rows = null; let busy = ''; let method = last.method || (S.cards[0] ? 'card:' + S.cards[0].id : 'account:' + S.accounts[0].id);
    openSheet({
      title: '캡처로 가져오기',
      body() {
        if (!rows) return '<p class="hint">카드·은행앱 <b>사용내역</b> 화면을 캡처해서 골라 주세요. 여러 장도 한 번에 고를 수 있어요.</p>' + photoBtn(busy) +
          '<p class="hint">사진은 이 아이폰 안에서만 읽고 어디에도 보내지 않아요.</p>' +
          '<details class="paste"' + (text ? ' open' : '') + '><summary>글자를 직접 붙여넣기</summary><textarea class="input" name="raw" placeholder="여기에 붙여넣기">' + esc(text || '') + '</textarea><button class="btn ghost" data-act="capRead">붙여넣은 글자 읽기</button></details>';
        if (!rows.length) return '<p class="hint center">읽을 수 있는 금액을 못 찾았어요.</p>';
        return '<label class="field"><span class="lab">결제수단 (모두 같게)</span><select class="input" name="imethod">' + methodOptions(method, true) + '</select></label><p class="hint">중복 의심은 빼 두었어요.</p><div class="sub-list">' +
          rows.map((r, i) => '<label class="row check"><input type="checkbox" data-live="pick" data-i="' + i + '"' + (r.pick ? ' checked' : '') + '><span class="grow"><span class="t">' + esc(r.memo || '이름 없음') + '</span><span class="s">' + md(r.date) + ' · ' + esc(r.cat) + (r.dup ? ' · 중복 의심' : '') + (r.cancel ? ' · 취소' : '') + '</span></span><span class="amt">' + won(r.amount) + '</span></label>').join('') + '</div>';
      },
      foot: () => !rows ? '' : '<button class="btn" data-act="capSave">선택한 것 저장</button><button class="btn ghost" data-act="capBack">다시 고르기</button>',
    });
    sheet.ocr = async (files) => {
      try { const r = await readPhotos(files, (m) => { busy = m; paintSheet(); }); busy = ''; sheet.cap.read(r.text); }
      catch (e) { busy = ''; paintSheet(); toast('사진을 못 읽었어요. 글자 붙여넣기로 해 주세요'); }
    };
    sheet.cap = {
      read(t) { rows = parseCapture(typeof t === 'string' ? t : val('raw') || '').map((r) => { r.dup = !!C.findDuplicate(S, r); r.pick = !r.dup && !r.cancel; r.cat = guessCat(r.memo); return r; });
        paintSheet(); },
      back() { rows = null; paintSheet(); },
      pick(i, on) { rows[i].pick = on; },
      save() {
        method = val('imethod'); const from = refOf(method); let n = 0;
        for (const r of rows.filter((x) => x.pick)) {
          const rec = { id: uid(), type: 'expense', amount: r.amount, date: r.date, memo: r.memo, cat: r.cat, from, at: now() - n };
          if (r.time) rec.time = r.time;
          if (from.type === 'card') rec.payMonth = C.payMonthOf(card(from.id), r.date);
          S.records.push(rec); n++;
        }
        save(); closeSheet(); render(); toast(n + '건 가져왔어요');
      },
    };
  }

  // ===== 캡처 사진에서 글자 읽기 (이 기기 안에서 처리, 사진은 어디에도 안 보냄) =====
  let ocrWorker = null;
  const loadScript = (src) => new Promise((ok, no) => { const el = document.createElement('script'); el.src = src; el.onload = ok; el.onerror = no; document.head.appendChild(el); });
  async function readPhotos(files, onStep) {
    const base = new URL('vendor/ocr/', location.href).href;
    if (!window.Tesseract) { onStep('글자 읽기 준비 중 · 처음 한 번만 받아요'); await loadScript(base + 'tesseract.min.js'); }
    // 한국어 데이터: Claude 아티팩트는 .gz 파일을 못 올려서 js 파일에 담아 두고,
    // 글자 읽기 도구가 먼저 찾아보는 기기 안 저장소(keyval-store)에 넣어 둠. 다음부터는 거기서 바로 읽음
    if (!ocrWorker) {
      onStep('글자 읽기 준비 중 · 처음 한 번만 받아요');
      const db = await new Promise((ok, no) => { const q = indexedDB.open('keyval-store'); q.onupgradeneeded = () => q.result.createObjectStore('keyval'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
      const tx = (mode, fn) => new Promise((ok, no) => { const t = db.transaction('keyval', mode); const r = fn(t.objectStore('keyval')); t.oncomplete = () => ok(r && r.result); t.onerror = () => no(t.error); });
      if (!(await tx('readonly', (st) => st.get('./kor.traineddata')))) {
        if (!self.KOR_TRAINEDDATA_B64) await loadScript(base + 'kor-data.js');
        const bin = atob(self.KOR_TRAINEDDATA_B64); const data = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
        await tx('readwrite', (st) => st.put(data, './kor.traineddata'));
      }
      db.close();
      ocrWorker = await Tesseract.createWorker('kor', 1, { workerPath: base + 'worker.min.js', corePath: base, langPath: base.replace(/\/$/, ''), gzip: true });
    }
    const lines = []; const meta = []; const pics = [];
    // 한 글자씩 떨어진 한글("국 민")만 붙이고, 숫자 뒤 '월'로 잘못 읽힌 '원'을 고침
    const fix = (t) => t.replace(/(^|\s)([가-힣]) (?=[가-힣](\s|$))/g, '$1$2').replace(/[—–]/g, '-').replace(/ㆍ/g, '·').replace(/(\d)\s*월\s*$/, '$1원').trim();
    for (let i = 0; i < files.length; i++) {
      onStep('사진 ' + (i + 1) + '/' + files.length + ' 읽는 중');
      const { data } = await ocrWorker.recognize(files[i]);
      try { pics[i] = await createImageBitmap(files[i]); } catch (e) { pics[i] = null; }
      for (const l of data.lines || []) {
        let t = fix(l.text); if (!t) continue;
        // 큰 굵은 글씨 금액의 첫 숫자 8이 글자로 읽힘(12/19 '8,280원' → '유,280원', 숫자만 다시 읽어도 안 나옴)
        t = t.replace(/(^|\s)[유용뮤B&ㅂ]((?:,\d{3})+\s*원)/, '$18$2');
        lines.push(t); meta.push({ pic: i, box: l.bbox, words: (l.words || []).map((w) => ({ t: w.text, box: w.bbox })) });
      }
    }
    return { text: lines.join('\n'), meta, pics };
  }

  // ----- 은행 로고 알아보기: 금액 왼쪽 로고를 잘라 작은 색 지도로 만들고, 아는 로고와 비교 -----
  // 처음 보는 로고는 고른 은행을 기억해 두고 다음부터 알아서 고름 (이 기기에만 저장)
  const LOGO_KEY = 'money.v2.logos';
  // 토스 '내 계좌' 화면의 은행 로고 (8×8 색 지도)
  const LOGO_PRIORS = { '국민': [[255,241,208,254,242,208,254,242,209,252,244,203,255,241,206,252,243,206,251,243,205,255,241,208,255,242,208,255,242,208,255,242,206,254,241,210,252,243,209,254,241,210,255,239,211,255,242,208,254,242,208,254,242,205,254,240,202,247,182,100,255,213,140,241,156,51,252,242,205,255,242,208,252,243,211,248,183,92,247,150,14,250,148,3,255,239,205,243,152,18,254,240,207,255,242,208,254,243,207,249,186,97,252,207,123,250,157,21,255,224,165,254,152,5,255,230,166,255,240,203,254,242,211,254,241,205,255,240,196,255,235,183,254,239,191,250,160,19,248,210,136,254,241,212,255,242,208,255,242,208,254,243,205,255,240,197,255,242,208,255,242,208,255,242,208,255,242,210,255,242,208,255,242,208,255,241,206,255,241,207,255,242,208,255,242,208,255,242,208,254,242,206]], '토스뱅크': [[225,234,253,223,235,252,220,237,254,220,237,254,220,238,251,220,237,254,220,237,254,216,237,253,218,237,254,220,237,254,218,237,249,75,158,241,93,165,241,220,235,254,224,235,249,220,237,254,218,238,248,217,237,251,1,131,252,26,152,253,0,128,248,19,126,254,205,238,255,220,237,254,220,237,254,84,147,231,22,127,253,29,144,255,10,109,252,17,115,254,39,116,233,220,237,254,224,235,252,224,234,254,205,239,255,174,222,253,0,95,253,18,101,245,221,233,254,220,237,254,216,238,254,218,238,249,220,237,254,217,237,254,221,236,251,220,237,254,220,237,254,216,238,253,94,141,222,216,238,250,220,237,254,220,237,254,220,236,251,220,237,254,220,237,254,152,195,246,253,254,255,254,254,254,141,181,238,72,129,210,74,129,211,130,172,232,250,255,255,255,254,254]], '신한': [[234,238,254,234,239,252,234,238,254,234,238,254,234,238,254,234,238,254,234,238,254,234,239,252,234,238,251,234,238,255,178,200,249,40,88,217,38,89,213,121,149,218,237,237,254,234,238,254,236,237,254,179,203,247,240,246,255,40,94,216,249,254,253,125,148,213,86,124,205,234,238,254,232,238,254,37,100,216,189,216,245,179,206,241,97,138,212,45,98,210,40,98,219,234,238,254,235,237,254,42,105,214,36,105,216,92,136,213,245,248,253,47,106,206,35,106,217,234,238,254,234,238,254,128,166,224,238,247,255,138,170,227,35,111,215,241,246,254,61,119,206,234,238,254,234,238,254,234,238,253,100,143,210,78,131,200,33,118,219,58,126,201,233,238,252,234,238,254,234,238,254,234,238,254,233,238,253,234,237,254,232,238,254,232,238,253,236,238,252,234,238,253]], '하나': [[228,243,241,228,242,241,228,243,241,221,242,237,225,243,238,228,242,241,228,242,241,228,243,241,228,243,241,228,243,241,227,242,240,220,150,144,205,75,70,228,243,241,227,242,240,228,242,241,227,243,241,5,144,120,48,143,124,113,187,171,123,191,177,85,166,150,13,142,119,228,243,241,228,242,241,231,242,243,222,246,241,214,248,243,202,242,235,225,244,241,224,245,241,228,243,241,228,243,241,228,243,241,228,242,241,19,141,119,39,146,125,226,244,241,228,243,241,228,243,241,228,243,241,228,243,241,228,243,241,26,142,120,117,193,176,225,244,240,228,243,241,228,243,241,228,243,241,228,243,241,228,243,241,228,242,239,25,141,119,228,243,241,228,243,241,228,242,241,228,243,241,228,243,241,228,243,241,229,242,240,228,241,240,228,243,241,228,243,241,228,243,241]], '우리': [[227,245,254,227,245,254,224,246,253,225,245,254,226,246,253,227,245,254,227,245,254,226,245,254,227,244,254,226,245,253,195,237,251,9,129,201,3,129,201,162,214,241,225,245,252,227,245,254,226,245,254,197,237,255,3,131,201,8,144,207,19,144,209,0,131,201,104,173,214,227,245,254,226,245,254,21,152,210,82,194,229,154,223,243,159,222,241,89,204,230,27,156,213,227,245,254,227,245,254,111,208,234,250,254,254,254,254,254,255,254,255,253,254,251,131,211,238,227,245,254,226,245,253,77,148,186,8,129,203,0,131,202,9,130,202,11,129,204,36,129,190,227,245,254,224,246,253,228,244,253,25,128,197,1,130,203,0,130,203,8,130,197,228,244,255,227,245,254,227,245,254,227,245,254,227,245,254,225,245,254,223,245,254,225,245,254,227,245,254,228,243,254]], '농협': [[229,241,252,229,241,251,229,241,252,229,241,252,229,241,252,229,241,252,229,241,252,229,241,252,230,239,251,228,241,252,228,241,249,229,240,251,228,241,251,229,240,252,229,241,249,229,240,253,229,240,252,221,242,254,228,240,252,216,243,255,217,242,255,228,241,252,224,244,254,226,242,254,227,243,251,17,108,177,198,233,249,2,107,182,7,106,178,224,242,253,160,211,237,225,242,255,224,244,254,67,134,177,15,116,173,2,116,178,25,114,176,217,244,254,159,212,239,225,242,254,224,243,249,139,182,202,223,244,249,115,171,201,123,174,200,228,241,251,190,224,240,228,240,251,229,241,251,229,241,251,225,243,252,226,242,251,226,241,252,228,241,253,229,241,252,229,240,253,229,241,252,229,241,252,229,241,252,229,241,252,229,241,252,229,241,252,229,241,252,229,241,252]] };
  // 글자가 시작하는 x (로고 바로 오른쪽). 로고가 글자로 잘못 읽혀 붙는 줄이 있어서 사진마다 가운데 값을 씀
  function textLeft(ocr, at, nameAt) {
    const m = ocr.meta[at]; if (!m) return null;
    const w = m.words.find((x) => /\d{2}/.test(x.t)); const n = nameAt != null ? ocr.meta[nameAt] : null;
    return Math.max(w ? w.box.x0 : m.box.x0, n && n.words[0] ? n.words[0].box.x0 : 0);
  }
  function cropLogo(ocr, at, nameAt, left) {
    const m = ocr.meta[at]; const pic = m && ocr.pics[m.pic]; if (!pic) return null;
    const x1 = (left || textLeft(ocr, at, nameAt)) - 6;
    const n = nameAt != null ? ocr.meta[nameAt] : null;
    const y0 = Math.max(0, m.box.y0 - 20); const y1 = Math.min(pic.height, (n ? n.box.y1 : m.box.y1) + 20);
    if (x1 < 24 || y1 - y0 < 24) return null;
    return logoIn(pic, 0, y0, x1, y1 - y0);
  }
  // 사진의 한 영역에서 배경과 다른 네모난 덩어리(로고)를 찾아 색 지도로 만듦
  function logoIn(pic, rx, ry, rw, rh) {
    rx = Math.max(0, Math.round(rx)); ry = Math.max(0, Math.round(ry)); rw = Math.min(pic.width - rx, Math.round(rw)); rh = Math.min(pic.height - ry, Math.round(rh));
    if (rw < 24 || rh < 24) return null;
    const cv = document.createElement('canvas'); cv.width = rw; cv.height = rh;
    const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(pic, rx, ry, rw, rh, 0, 0, rw, rh);
    const px = g.getImageData(0, 0, cv.width, cv.height).data; const bg = [px[0], px[1], px[2]];
    let a = cv.width, b = cv.height, c = -1, d = -1;
    for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) { const k = (y * cv.width + x) * 4; if (Math.abs(px[k] - bg[0]) + Math.abs(px[k + 1] - bg[1]) + Math.abs(px[k + 2] - bg[2]) > 30) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } }
    const bw = c - a, bh = d - b; if (bw < 16 || bh < 16 || bw > bh * 1.6 || bh > bw * 1.6) return null;
    // 테두리(선택 표시 등)를 피하려고 가운데 80%만 씀
    const ix = a + bw * 0.1, iy = b + bh * 0.1, iw = bw * 0.8, ih = bh * 0.8;
    const sm = document.createElement('canvas'); sm.width = sm.height = 8; const sg = sm.getContext('2d', { willReadFrequently: true });
    sg.drawImage(cv, ix, iy, iw, ih, 0, 0, 8, 8); const sp = sg.getImageData(0, 0, 8, 8).data; const sig = [];
    for (let k = 0; k < sp.length; k += 4) sig.push(sp[k], sp[k + 1], sp[k + 2]);
    return { sig };
  }
  const logoDist = (p, q) => { let s = 0; for (let k = 0; k < p.length; k++) s += Math.abs(p[k] - q[k]); return s / p.length; };
  function matchLogo(sig) {
    const known = Object.assign({}, LOGO_PRIORS); const mine = readJSON(LOGO_KEY) || {};
    for (const b of Object.keys(mine)) known[b] = (known[b] || []).concat(mine[b]);
    // 가장 가까운 은행이 충분히 가깝고, 두 번째 은행과도 확실히 차이 날 때만 고름
    const by = {};
    for (const b of Object.keys(known)) for (const q of known[b]) { const dd = logoDist(sig, q); if (by[b] == null || dd < by[b]) by[b] = dd; }
    const r = Object.entries(by).sort((x, y) => x[1] - y[1]);
    return r[0] && r[0][1] < 24 && (!r[1] || r[1][1] - r[0][1] > 6) ? r[0][0] : null;
  }
  function learnLogo(bank, sig) {
    const mine = readJSON(LOGO_KEY) || {}; const list = mine[bank] || [];
    if (list.some((q) => logoDist(q, sig) < 8)) return;
    list.unshift(sig); mine[bank] = list.slice(0, 4);
    try { localStorage.setItem(LOGO_KEY, JSON.stringify(mine)); } catch (e) { /* 편의 기능 */ }
  }
  const photoBtn = (busy) => busy ? '<div class="ocr-busy"><span class="spin"></span>' + esc(busy) + '</div>'
    : '<label class="btn photo-btn">' + I.scan + ' 캡처 사진 고르기<input type="file" accept="image/*" multiple data-live="ocr" hidden></label>';

  // ===== 캡처로 계좌·카드 한 번에 (처음 시작) =====
  // 두 모양을 다 읽음: ① 이름 줄 다음 금액 줄 (은행앱) ② 금액 줄 다음 계좌 이름 줄 (토스 내 계좌, 왼쪽에 은행 로고)
  // 이름 없는 금액은 묶음 합계로 보고 버림. "합계에 포함되지 않아요" 아래는 기본으로 빼기.
  function parseSetup(text) {
    const lines = text.split(/\r?\n/).map((l) => l.trim());
    // 쉼표를 하나 놓친 숫자(-3989,877원)도 읽음
    const amtRe = /([-−]?\s?\d[\d,]*)\s*원|([-−]?\d{1,3}(?:,\d{3})+)/;
    const acctNoRe = /\d{2,6}-\d{2,6}(-\d{1,8})*/g;
    const noise = /송금|보내기|가져오기|불러오기|더보기|이체|개설|편집|둘러보기|찾는다면|혜택|추천|이벤트|광고|^내 계좌$|^입출금$|^저축$|^투자$|^대출$|^기타/;
    // 버튼 글자(송금 등)와 로고를 잘못 읽은 한 글자 조각은 버림
    const clean = (l) => l.replace(/송금|보내기|채우기|꺼내기/g, ' ').replace(acctNoRe, '').replace(/\*+/g, '').replace(/[·•|]\s*주계좌|주계좌/g, '').replace(/잔액|출금가능\s*(금액)?|결제\s*예정\s*(금액)?|이번\s*달|청구\s*(금액)?|이용\s*(금액)?|^금액$/g, '').replace(/[|·•:<>』「」*]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter((w) => w.length > 1).join(' ').replace(/^[^가-힣A-Za-z]+/, '');
    const isName = (l) => { const b = clean(l || ''); return !!b && /[가-힣A-Za-z]{2}/.test(b) && !amtRe.test(l) && !/^[\d\s.:\-]+$/.test(b) && !noise.test(b); };
    const out = []; let pend = null; let excl = false;
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]; if (!l) continue; const am = l.match(amtRe);
      if (!am) { if (/합계에\s*포함되지|합산\s*제외|숨긴/.test(l)) excl = true; pend = isName(l) ? { name: clean(l), at: i } : (noise.test(clean(l)) ? null : pend); continue; }
      if (/총|합계|자산|순자산|전체/.test(l)) { pend = null; continue; }
      if (/^\d{2,6}-\d{2,6}/.test(l) && !/원/.test(l)) continue; // 계좌번호 줄
      const amount = parseAmt((am[1] || am[2]).replace('−', '-').replace(/\s/g, ''));
      if (/한도/.test(l)) { const prev = out[out.length - 1]; if (prev) { prev.limit = Math.abs(amount); if (prev.kind !== 'card') prev.kind = 'overdraft'; } continue; }
      let name = clean(l.replace(amtRe, '')); if (!/[가-힣A-Za-z]{2}/.test(name)) name = '';
      let nameAt = null; const at = i;
      // 금액 줄에 붙은 짧은 글자는 버튼일 때가 많아서, 다음 줄이 이름이면 그걸 씀 (토스 내 계좌)
      if (name && name.replace(/\s/g, '').length <= 3 && !bankOf(name) && isName(lines[i + 1])) name = '';
      if (!name && pend) { name = pend.name; nameAt = pend.at; } else if (!name && isName(lines[i + 1])) { name = clean(lines[i + 1]); nameAt = i + 1; i++; }
      pend = null;
      if (!name) continue;
      if (/카드/.test(name)) excl = false; // 카드앱 캡처가 이어 붙은 것
      const kind = excl ? 'skip' : /카드/.test(name) ? 'card' : /마이너스|마통|한도대출/.test(name) || amount < 0 ? 'overdraft' : /지역화폐|지역사랑|상품권|동백|온누리|페이머니/.test(name) ? 'local' : 'bank';
      out.push({ name: name.slice(0, 24), amount, kind, limit: null, payDay: 15, bank: bankOf(name) || '', at, nameAt });
    }
    // 바로 뒤 몇 줄을 더한 값과 같은 금액은 묶음 합계로 보고 버림 (글자를 잘못 읽어 '총 자산'을 놓쳤을 때)
    for (let i = out.length - 2; i >= 0; i--) { let sum = 0; for (let j = i + 1; j < out.length; j++) { sum += out[j].amount; if (j > i + 1 && sum === out[i].amount) { out.splice(i, 1); break; } } }
    // 여러 장 캡처가 겹치면 같은 이름·금액은 한 번만 (같은 금액인데 한쪽 이름이 깨졌으면 깨진 쪽을 버림)
    const ok = (r) => /^[가-힣A-Za-z0-9 ()\-]+$/.test(r.name);
    for (let i = out.length - 1; i > 0; i--) if (out.slice(0, i).some((r) => r.amount === out[i].amount && (r.name === out[i].name || !ok(out[i])))) out.splice(i, 1);
    for (let i = out.length - 2; i >= 0; i--) if (!ok(out[i]) && out.slice(i + 1).some((r) => r.amount === out[i].amount && ok(r))) out.splice(i, 1);
    return out;
  }
  function setupSheet() {
    let rows = null; let busy = '';
    const kinds = [['bank', '입출금'], ['overdraft', '마이너스통장'], ['local', '지역화폐'], ['card', '신용카드'], ['skip', '빼기']];
    const g = (n) => document.querySelector('#sheet [name="' + n + '"]');
    const sync = () => { if (!rows) return; rows.forEach((r, i) => { if (g('n' + i)) r.name = g('n' + i).value.trim(); if (g('b' + i)) r.bank = g('b' + i).value; if (g('a' + i)) r.amount = parseAmt(g('a' + i).value); if (g('l' + i)) r.limit = parseAmt(g('l' + i).value); if (g('d' + i)) r.payDay = Number(g('d' + i).value); }); };
    const isAcct = (r) => r.kind !== 'skip' && r.kind !== 'card';
    openSheet({
      title: '캡처로 계좌·카드 추가',
      body() {
        if (!rows) return '<p class="hint">은행앱이나 토스의 <b>전체 계좌</b> 화면(카드앱은 <b>결제 예정 금액</b> 화면)을 캡처해서 골라 주세요. 여러 장도 한 번에 고를 수 있어요.</p>' + photoBtn(busy) +
          '<p class="hint">사진은 이 아이폰 안에서만 읽고 어디에도 보내지 않아요. 계좌번호는 저장하지 않아요.</p>' +
          '<details class="paste"><summary>글자를 직접 붙여넣기</summary><textarea class="input" name="raw" placeholder="사진에서 글자를 길게 눌러 모두 선택 → 복사한 뒤 붙여넣기"></textarea><button class="btn ghost" data-act="setupRead">붙여넣은 글자 읽기</button></details>';
        if (!rows.length) return '<p class="hint center">계좌와 금액을 못 찾았어요.<br>다른 캡처로 다시 골라 주세요.</p>';
        const needL = rows.filter((r) => r.kind === 'overdraft' && !r.limit).length;
        const needB = rows.filter((r) => isAcct(r) && !r.bank).length;
        const byLogo = rows.filter((r) => isAcct(r) && r.byLogo).length;
        return (needL || needB ? '<div class="ask">' + (needL ? '<b>마이너스통장 ' + needL + '개의 한도를 적어 주세요.</b><span>캡처에는 한도가 안 나와서 물어봐요. 은행앱에서 그 통장을 누르면 보여요. 한도를 알아야 쓸 수 있는 돈(남은 한도)을 계산해요.</span>' : '') +
          (needB ? '<b>' + needB + '개는 은행을 골라 주세요.</b><span>로고 옆 목록에서 고르면 그 로고를 기억해서 다음부터는 알아서 골라요.</span>' : '') + '</div>' : '<p class="hint">은행·계좌 이름·금액을 확인해 주세요.</p>') +
          (byLogo ? '<p class="hint">로고를 보고 은행 ' + byLogo + '개를 골라 뒀어요. 틀리면 바꿔 주세요.</p>' : '') + rows.map((r, i) =>
          '<div class="setup-row' + (r.kind === 'skip' ? ' off' : '') + (r.kind === 'overdraft' && !r.limit && r.need ? ' need' : '') + '">' +
          (r.kind === 'card' ? '' : '<div class="sr-bank">' + bankField('b' + i, r.bank) + '</div>') +
          '<label class="field"><span class="lab">' + (r.kind === 'card' ? '카드 이름' : '계좌 이름') + '</span><input class="input" name="n' + i + '" value="' + esc(r.name) + '" placeholder="예: 종합통장"></label>' +
          '<div class="grid2"><select class="input" data-live="setupKind" data-i="' + i + '">' + kinds.map(([v, l]) => '<option value="' + v + '"' + (r.kind === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>' +
          (r.kind === 'skip' ? '<span></span>' : '<div class="money"><input class="input" name="a' + i + '" inputmode="numeric" pattern="[0-9]*" data-live="money" value="' + won(r.amount) + '"><span>원</span></div>') + '</div>' +
          (r.kind === 'overdraft' ? '<p class="od-note">마이너스 ' + won(r.amount) + '원 사용 중</p><label class="field"><span class="lab">마이너스통장 한도' + (r.limit ? '' : ' <em class="req">필수</em>') + '</span><div class="money"><input class="input" name="l' + i + '" inputmode="numeric" pattern="[0-9]*" data-live="money" value="' + (r.limit ? won(r.limit) : '') + '" placeholder="예: 10,000,000"><span>원</span></div></label>' : '') +
          (r.kind === 'card' ? '<select class="input" name="d' + i + '">' + dayOpts.map(([v, l]) => '<option value="' + v + '"' + (v === r.payDay ? ' selected' : '') + '>결제일 ' + l + '</option>').join('') + '</select>' : '') + '</div>').join('');
      },
      foot: () => !rows ? '' : (rows.length ? '<button class="btn" data-act="setupSave">' + rows.filter((r) => r.kind !== 'skip').length + '개 추가</button>' : '') + '<button class="btn ghost" data-act="setupBack">다시 고르기</button>',
    });
    sheet.ocr = async (files) => {
      try { const r = await readPhotos(files, (m) => { busy = m; paintSheet(); }); busy = ''; sheet.setup.read(r); }
      catch (e) { busy = ''; paintSheet(); toast('사진을 못 읽었어요. 글자 붙여넣기로 해 주세요'); }
    };
    sheet.setup = {
      read(ocr) {
        const fromPhoto = ocr && typeof ocr === 'object';
        rows = parseSetup(fromPhoto ? ocr.text : val('raw') || '');
        const left = {};
        if (fromPhoto) { const xs = {}; rows.forEach((r) => { const m = ocr.meta[r.at]; const x = textLeft(ocr, r.at, r.nameAt); if (m && x) (xs[m.pic] = xs[m.pic] || []).push(x); }); for (const k of Object.keys(xs)) { const v = xs[k].sort((a, b) => a - b); left[k] = v[Math.floor(v.length / 2)]; } }
        rows.forEach((r) => {
          if (fromPhoto && r.kind !== 'card') { try { r.logo = cropLogo(ocr, r.at, r.nameAt, ocr.meta[r.at] && left[ocr.meta[r.at].pic]); } catch (e) { r.logo = null; } }
          if (!r.bank && r.logo) { r.bank = matchLogo(r.logo.sig) || ''; r.byLogo = !!r.bank; }
          if (S.accounts.some((a) => a.name === r.name && (a.bank || '') === r.bank) || S.cards.some((c) => c.name === r.name)) r.kind = 'skip';
        });
        paintSheet();
      },
      back() { rows = null; paintSheet(); },
      kind(i, k) { sync(); rows[i].kind = k; paintSheet(); },
      bankSel() { sync(); paintSheet(); },
      save() {
        sync();
        const noLimit = rows.filter((r) => r.kind === 'overdraft' && !r.limit);
        if (noLimit.length) { noLimit.forEach((r) => { r.need = true; }); paintSheet(); const el = document.querySelector('#sheet .setup-row.need'); if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); return toast('마이너스통장 한도를 적어 주세요'); }
        const use = rows.filter((r) => r.kind !== 'skip' && (r.name || r.bank));
        const accs = use.filter((r) => r.kind !== 'card'); const cards = use.filter((r) => r.kind === 'card');
        if (!accs.length && !S.accounts.length) return toast('카드값이 나갈 계좌도 하나 넣어 주세요');
        const t = now(); const d = today();
        for (const r of accs) {
          const a = { id: uid(), name: r.name || r.bank + ' 통장', type: r.kind, include: r.kind !== 'local', balanceAt: t, balanceDate: d };
          if (r.bank) a.bank = r.bank;
          if (r.kind === 'overdraft') { a.limit = r.limit || 0; a.balance = -Math.abs(r.amount); } else a.balance = Math.abs(r.amount);
          S.accounts.push(a);
          if (r.bank && r.logo) learnLogo(r.bank, r.logo.sig);
        }
        const payAcc = (S.accounts.find((a) => a.type === 'bank') || S.accounts[0]).id;
        for (const r of cards) {
          const c = { id: uid(), name: r.name, payDay: r.payDay, accountId: payAcc, app: {} };
          let m = d.slice(0, 7); if (C.cardPayDate(c, m) < d) m = C.addMonths(m, 1);
          if (r.amount) c.app[m] = { amount: Math.abs(r.amount), at: t, date: d };
          S.cards.push(c);
        }
        const ob = onboarding(); if (!ob) S.started = true; else if (S.onboard == null) S.onboard = 1;
        save(); closeSheet(); if (!ob) location.hash = '#/home'; render(); toast('계좌 ' + accs.length + '개 · 카드 ' + cards.length + '개 추가했어요');
      },
    };
  }

  // ===== 백업·이전 정보 묶음 =====
  // start: 처음 화면에서 열 때는 저장할 데이터가 없으니 가져오기만 보여요
  let navDepth = 0, cameFrom = '';
  // 컴퓨터(마우스)에서는 브라우저 기본 달력 대신 앱 모양 달력을 누른 곳 바로 밑에(온 12/15). 폰은 기본 달력 그대로
  const fine = () => { try { return matchMedia('(pointer: fine)').matches; } catch (e) { return false; } };
  let calEl = null, calInp = null, calM = '';
  function calClose() { if (calEl) calEl.remove(); calEl = null; calInp = null; }
  function calPaint() {
    const t = today(), v = calInp.value; const first = calM + '-01'; const dow = new Date(first + 'T00:00:00').getDay(); const n = C.daysBetween(first, C.addMonths(calM, 1) + '-01');
    let g = ''; for (let i = 0; i < dow; i++) g += '<span></span>';
    for (let d = 1; d <= n; d++) { const ds = calM + '-' + String(d).padStart(2, '0'); const w = (dow + d - 1) % 7;
      g += '<button type="button" data-cal="' + ds + '" class="' + (ds === v ? 'sel' : '') + (ds === t ? ' tdy' : '') + (w === 0 ? ' sun' : '') + '">' + d + '</button>'; }
    calEl.innerHTML = '<div class="cal-h"><button type="button" data-calm="-1" aria-label="이전 달">' + I.left + '</button><b>' + calM.slice(0, 4) + '년 ' + Number(calM.slice(5)) + '월</b><button type="button" data-calm="1" aria-label="다음 달">' + I.rightL + '</button></div>' +
      '<div class="cal-w">' + '일월화수목금토'.split('').map((x) => '<span>' + x + '</span>').join('') + '</div><div class="cal-g">' + g + '</div>' +
      '<div class="cal-f">' + (calInp.required ? '' : '<button type="button" data-cal="">지우기</button>') + '<button type="button" data-cal="' + t + '">오늘</button></div>';
  }
  function calOpen(inp, x) {
    calClose(); calInp = inp; calM = (inp.value || today()).slice(0, 7);
    calEl = document.createElement('div'); calEl.className = 'calpop'; document.body.appendChild(calEl); calPaint();
    const r = inp.getBoundingClientRect(), W = 288, H = calEl.offsetHeight, vw = innerWidth, vh = innerHeight;
    calEl.style.left = Math.max(8, Math.min((x == null ? r.left : x - W / 2), vw - W - 8)) + 'px';
    calEl.style.top = (r.bottom + 6 + H > vh && r.top - 6 - H > 0 ? r.top - 6 - H : Math.min(r.bottom + 6, vh - H - 8)) + 'px';
  }
  document.addEventListener('click', (e) => {
    const inp = e.target.closest && e.target.closest('input[type=date]');
    if (inp && fine()) { e.preventDefault(); calOpen(inp, e.clientX); return; }
    if (!calEl) return;
    const m = e.target.closest('[data-calm]'), c = e.target.closest('[data-cal]');
    if (m && calEl.contains(m)) { calM = C.addMonths(calM, Number(m.dataset.calm)); calPaint(); return; }
    if (c && calEl.contains(c)) { const i = calInp; i.value = c.dataset.cal; calClose(); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); return; }
    if (!calEl.contains(e.target)) calClose();
  }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && calEl) { e.stopPropagation(); calClose(); } }, true);
  document.addEventListener('mousedown', (e) => { const inp = e.target.closest && e.target.closest('input[type=date]'); if (inp && fine()) e.preventDefault(); }, true);
  // 통장 순서 바꾸기(온 12/15): 화살표로 한 칸씩, 바로 저장
  // 통장 화면: 카드의 ≡ 를 잡고 위아래로 끌면 그 자리에서 순서가 바뀜, 놓으면 저장
  { let drag = null;
    document.addEventListener('pointerdown', (e) => { const h = e.target.closest && e.target.closest('.acct-drag'); if (!h) return; e.preventDefault(); const card = h.closest('.acct-card'); drag = { card, list: card.parentNode }; card.classList.add('dragging'); try { h.setPointerCapture(e.pointerId); } catch (x) {} });
    document.addEventListener('pointermove', (e) => { if (!drag) return; const cards = [...drag.list.querySelectorAll(':scope > .acct-card')];
      for (const c of cards) { if (c === drag.card) continue; const b = c.getBoundingClientRect(); if (e.clientY > b.top && e.clientY < b.bottom) { const before = e.clientY < b.top + b.height / 2; if (before && c.previousElementSibling !== drag.card) drag.list.insertBefore(drag.card, c); else if (!before && c.nextElementSibling !== drag.card) drag.list.insertBefore(drag.card, c.nextSibling); break; } }
      if (e.clientY < 60) window.scrollBy(0, -12); else if (e.clientY > innerHeight - 90) window.scrollBy(0, 12); });
    const end = () => { if (!drag) return; const { card, list } = drag; drag = null; card.classList.remove('dragging');
      const ids = [...list.querySelectorAll(':scope > .acct-card')].map((c) => c.dataset.id); const moved = ids.map((id) => S.accounts.find((a) => a.id === id)).filter(Boolean);
      const rest = S.accounts.filter((a) => !ids.includes(a.id)); const nw = moved.concat(rest);
      if (nw.some((a, i) => a !== S.accounts[i])) { S.accounts = nw; save(); render(); } };
    document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end); }
  function acctOrderSheet() {
    // 오른쪽 손잡이(≡)를 잡고 끌어서 옮김(온 12/15). 놓으면 바로 저장
    // 합산 스위치도 여기서(온 12/16: 총 사용 가능 금액에서 설정)
    openSheet({ pop: true, title: '통장 수정', body: () => '<p class="hint">이름을 누르면 계좌 정보를 고쳐요. 스위치를 켠 통장만 쓸 수 있는 돈에 더하고, ≡ 를 끌면 순서가 바뀌어요.</p><div class="ord-list">' + S.accounts.map((a) => '<div class="ord-row" data-id="' + a.id + '"><span class="grow ord-name" data-act="editAccount" data-id="' + a.id + '">' + acctChip(a) + ' ' + esc(a.name) + '</span><span class="ord-inc" data-act="acctInclude" data-id="' + a.id + '" role="switch" aria-label="쓸 수 있는 돈에 합산" aria-checked="' + (a.include !== false) + '"><i class="tg' + (a.include !== false ? ' on' : '') + '"></i></span><span class="ord-h" aria-label="끌어서 옮기기">' + I.grip + '</span></div>').join('') + '</div>',
      foot: () => '<button class="btn" data-act="closeSheet">다 했어요</button>',
      mount(el) {
        const list = el.querySelector('.ord-list'); let drag = null;
        // 잡은 줄이 손가락·마우스를 따라 움직이고(온 12/16), 다른 줄은 그 자리를 비켜 줌
        const nat = (r) => { const t = r.style.transform; r.style.transform = ''; const y = r.getBoundingClientRect().top; r.style.transform = t; return y; };
        list.addEventListener('pointerdown', (e) => { const h = e.target.closest('.ord-h'); if (!h) return; e.preventDefault(); const row = h.closest('.ord-row'); drag = { row, id: e.pointerId, off: e.clientY - row.getBoundingClientRect().top }; row.classList.add('drag'); h.setPointerCapture(e.pointerId); });
        list.addEventListener('pointermove', (e) => { if (!drag) return; const rows = [...list.querySelectorAll('.ord-row')];
          for (const r of rows) { if (r === drag.row) continue; const b = r.getBoundingClientRect(); if (e.clientY > b.top && e.clientY < b.bottom) { const before = e.clientY < b.top + b.height / 2; if (before && r.previousElementSibling !== drag.row) list.insertBefore(drag.row, r); else if (!before && r.nextElementSibling !== drag.row) list.insertBefore(drag.row, r.nextSibling); break; } }
          const lb = list.getBoundingClientRect(); const rh = drag.row.offsetHeight; const want = Math.min(lb.bottom - rh, Math.max(lb.top, e.clientY - drag.off));
          drag.row.style.transform = 'translateY(' + (want - nat(drag.row)) + 'px)'; });
        const end = () => { if (!drag) return; drag.row.style.transform = ''; drag.row.classList.remove('drag'); drag = null; const ids = [...list.querySelectorAll('.ord-row')].map((r) => r.dataset.id); const nw = ids.map((id) => S.accounts.find((a) => a.id === id)).filter(Boolean); if (nw.length === S.accounts.length && nw.some((a, i) => a !== S.accounts[i])) { S.accounts = nw; save(); render(); } };
        list.addEventListener('pointerup', end); list.addEventListener('pointercancel', end);
      } });
  }
  // 아티팩트 안에서는 history.back()이 바로 안 먹을 때가 있어(온 12/16) 늘 정해 둔 화면으로 바로 감
  function goBack(to) { location.hash = to || '#/home'; }
  function backupSheet(start) {
    openSheet({
      title: start ? '백업 파일 가져오기' : '백업·되살리기',
      body: () => (start ? '<div class="bk"><p class="hint">저장해 둔 백업 파일이나 예전 대시보드 정보 파일을 골라 주세요. 고른 파일 내용으로 바로 시작해요.</p><button class="btn" data-act="importFile">파일 고르기</button>'
        : '<div class="bk"><b>백업하기</b><p class="hint">지금 데이터를 파일 하나로 저장해요. 폰을 바꿔도 이 파일만 있으면 그대로 되살려요.</p><button class="btn" data-act="exportJSON">파일로 저장</button></div>' +
        '<div class="bk"><b>되살리기</b><p class="hint">저장해 둔 백업 파일을 고르면 <b>지금 데이터가 그 파일 내용으로 바뀌어요.</b> 예전 대시보드 정보 파일은 바꾸지 않고 지금 데이터에 더해요.</p><button class="btn ghost" data-act="importFile">파일 고르기</button>') +
        '<details class="bk-paste"><summary>파일 대신 내용 붙여넣기</summary><textarea class="input" name="seed" placeholder="파일 내용을 붙여넣어 주세요"></textarea><button class="btn ghost" data-act="importPaste">붙여넣은 내용 가져오기</button></details></div>' +
        '<input type="file" id="importFile" accept=".json,application/json,text/plain" hidden>',
      mount(el) { el.querySelector('#importFile').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) f.text().then(takeImport).catch(() => toast('이 파일은 읽을 수 없어요')); }); },
    });
  }
  async function takeImport(txt) {
    let d; try { d = JSON.parse(txt); } catch (e) { return toast('이 내용은 읽을 수 없어요'); }
    if (d && d.kind === 'money-seed') return mergeSeed(d);
    const fresh = !S.started && !S.accounts.length;
    if (d && d.v === 2) { if (!fresh && !(await ask('지금 데이터를 이 백업으로 바꿀까요?', '지금 앱에 있는 내용은 지워지고 백업 파일 내용으로 바뀌어요.', '바꾸기'))) return; S = d; }
    else if (d && d.version && Array.isArray(d.txns)) { if (!fresh && !(await ask('예전 버전 백업이에요', '지금 앱에 있는 내용이 이 백업 내용으로 바뀌어요.', '바꾸기'))) return; S = fromV1(d); }
    else return toast('이 내용은 읽을 수 없어요');
    delete S.onboard; S.started = true; save(); closeSheet(); location.hash = '#/home'; render(); toast('가져왔어요');
  }
  function mergeSeed(d) {
    const findAcc = (n) => S.accounts.find((a) => a.name === n);
    const findCard = (n) => S.cards.find((c) => c.name === n);
    const add = { 계좌: 0, 카드: 0, 고정비: 0, 수입: 0, 대출: 0, '갚을·받을 돈': 0, 할부: 0 };
    const t = today(); const P = curP();
    for (const a of d.accounts || []) {
      let x = findAcc(a.name);
      if (!x) { x = { id: uid(), name: a.name, bank: a.bank || bankOf(a.name) || (a.name === '토스' ? '토스뱅크' : null), type: a.kind === 'overdraft' ? 'overdraft' : a.kind === 'local' ? 'local' : 'bank', include: a.kind !== 'local', balance: 0, balanceAt: 0, balanceDate: null }; S.accounts.push(x); add.계좌++; }
      if (!x.bank) x.bank = bankOf(x.name) || (x.name === '토스' ? '토스뱅크' : null);
      if (a.kind === 'overdraft') { x.type = 'overdraft'; if (a.limit) x.limit = a.limit; }
      if (a.rate) x.rate = a.rate; if (a.note && !x.purpose) x.purpose = a.note;
    }
    const ref = (m) => { if (!m) return null; if (m.type === 'card') { const c = findCard(m.name); return c && { type: 'card', id: c.id }; } const a = findAcc(m.name); return a && { type: 'account', id: a.id }; };
    for (const c of d.cards || []) { if (findCard(c.name)) continue; const a = findAcc(c.account) || S.accounts[0]; if (!a) continue; S.cards.push({ id: uid(), name: c.name, payDay: c.payDay || 15, offset: c.payOffset == null ? 1 : c.payOffset, accountId: a.id }); add.카드++; }
    for (const r of d.recurring || []) {
      const m = ref(r.method); if (!m) continue;
      if (r.kind === 'income') { if (S.incomes.some((y) => y.name === r.name)) continue; S.incomes.push({ id: uid(), name: r.name, amount: r.amount, day: r.day, accountId: m.id, salary: !!r.salary, approx: !!r.approx, note: r.note || '', until: r.end || null, active: r.active !== false }); add.수입++; }
      else { if (S.fixed.some((y) => y.name === r.name)) continue; S.fixed.push({ id: uid(), name: r.name, amount: r.amount, day: r.day, dayText: r.dayText || '', pay: m, cat: r.category || '기타', approx: !!r.approx, note: r.note || '', until: r.end || null, active: r.active !== false }); add.고정비++; }
    }
    for (const l of d.loans || []) { if (S.loans.some((y) => y.name === l.name)) continue; const a = findAcc(l.payFrom); if (!a) continue; S.loans.push({ id: uid(), bank: l.bank || '', name: l.name, balance: l.balance || 0, balanceDate: t, rate: l.rate || null, monthly: l.monthly || 0, approx: !!l.approx, payDay: l.payDay, accountId: a.id, familyPayer: l.familyPayer || null, note: l.note || '', active: true }); add.대출++; }
    for (const b of d.debts || []) { if (S.debts.some((y) => y.who === b.person && y.reason === b.reason)) continue; S.debts.push({ id: uid(), dir: b.dir, who: b.person, reason: b.reason || '', amount: b.principal, due: b.dueDate || null, inForecast: false }); add['갚을·받을 돈']++; }
    for (const i of d.installments || []) { if (S.installments.some((y) => y.name === i.name)) continue; const c = findCard(i.card); if (!c) continue; S.installments.push({ id: uid(), name: i.name, cardId: c.id, startMonth: i.startPayMonth, months: i.months, amount: i.amount, amounts: i.amounts, note: i.note || '' }); add.할부++; }
    delete S.onboard; S.started = true; save(); closeSheet(); render();
    openSheet({ title: '이전 정보를 더했어요', body: () => '<div class="kv">' + Object.entries(add).map(([k, n]) => '<div><span>' + k + '</span><b>' + n + '개</b></div>').join('') + '</div><p class="hint">' + mName(P) + ' 급여주기부터 흐름에 들어가요. 계좌 잔액은 입력 탭에서 은행앱 숫자를 적어 주세요.</p>', foot: () => '<a class="btn" href="#/input">입력 탭으로</a>' });
  }
  // 아티팩트 안에서는 공유창·다운로드가 막혀 있어 'downloads' 권한으로 저장(온 12/14). 백업 날짜는 저장이 된 뒤에만 적음
  let dlNs = null; try { if (window.claude && window.claude.use) window.claude.use('downloads').then((d) => { dlNs = d; }, () => {}); } catch (e) { /* 앱(웹)에서는 없음 */ }
  function exportJSON() {
    const name = 'money-backup-' + today() + '.json';
    if (dlNs || (window.claude && window.claude.use)) {
      const go = (d) => { if (!d) return toast('여기서는 파일로 저장할 수 없어요. Claude에게 백업해 달라고 해 주세요');
        S.lastBackup = today(); const txt = JSON.stringify(S, null, 1);
        d.save({ filename: name, data: txt }).then(() => { save(); render(); toast('백업 파일을 저장했어요'); }, (e) => { S.lastBackup = prevBk; render();
          const c = e && e.code; if (c === 'declined') return; toast(c === 'rate_limited' ? '잠시 뒤에 다시 눌러 주세요' : c === 'host_unavailable' ? '이 앱에서는 저장이 안 돼요. 컴퓨터나 브라우저에서 열어 주세요' : '파일로 저장하지 못했어요'); }); };
      const prevBk = S.lastBackup;
      if (dlNs) go(dlNs); else window.claude.use('downloads').then(go, () => go(null));
      return;
    }
    S.lastBackup = today(); save();
    const txt = JSON.stringify(S, null, 1);
    try {
      const file = new File([txt], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: name }).then(() => { render(); toast('백업했어요'); }, () => render()); return; }
    } catch (e) { /* 공유 못 하면 내려받기로 */ }
    render();
    const blob = new Blob([txt], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'money-backup-' + today() + '.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ===== 예전 버전(v1) 데이터 옮기기 =====
  function fromV1(o) {
    const s = C.emptyState(); const t = today();
    s.settings.payDay = (o.settings && o.settings.cycleStartDay) || 25;
    const latest = (xs, f) => xs.filter(f).sort((a, b) => b.at - a.at)[0];
    const dstr = (ms) => new Date(ms).toISOString().slice(0, 10);
    for (const a of o.accounts || []) {
      const chk = latest(o.balanceChecks || [], (c) => c.accountId === a.id);
      s.accounts.push({ id: a.id, name: a.name, type: a.kind === 'overdraft' ? 'overdraft' : a.kind === 'local' ? 'local' : 'bank', include: a.include !== false, limit: a.limit, rate: a.rate || null, purpose: a.note || '', balance: chk ? chk.amount : 0, balanceAt: chk ? chk.at : 0, balanceDate: chk ? dstr(chk.at) : null });
    }
    for (const c of o.cards || []) {
      const app = {};
      for (const k of o.cardChecks || []) if (k.cardId === c.id && (!app[k.payMonth] || app[k.payMonth].at < k.at)) app[k.payMonth] = { amount: k.amount, at: k.at, date: dstr(k.at) };
      s.cards.push({ id: c.id, name: c.name, payDay: c.payDay, offset: c.payOffset == null ? 1 : c.payOffset, accountId: c.accountId, app });
    }
    for (const r of o.recurring || []) {
      const amt = (r.history || []).reduce((a, h) => h.amount, r.amount);
      if (r.kind === 'income') s.incomes.push({ id: r.id, name: r.name, amount: amt, day: r.day, accountId: r.to && r.to.id, salary: !!r.salary, approx: !!r.approx, note: r.note || '', from: r.start || null, until: r.end || null, active: r.active !== false });
      else s.fixed.push({ id: r.id, name: r.name, amount: amt, day: r.day, pay: r.method, cat: r.categoryId || '기타', approx: !!r.approx, note: r.note || '', from: r.start || null, until: r.end || null, active: r.active !== false });
    }
    for (const l of o.loans || []) s.loans.push({ id: l.id, bank: l.bank || '', name: l.name, balance: l.balance || 0, balanceDate: t, rate: l.rate || null, monthly: l.monthly || 0, approx: !!l.approx, payDay: l.payDay, accountId: l.payFrom, familyPayer: l.familyPayer || null, note: l.note || '', from: l.start || null, active: l.active !== false });
    for (const i of o.installments || []) s.installments.push({ id: i.id, name: i.name, cardId: i.cardId, startMonth: i.startPayMonth, months: i.months, amount: i.amount, amounts: i.amounts, note: i.note || '' });
    const ppl = {}; (o.people || []).forEach((p) => { ppl[p.id] = p.name; });
    for (const d of o.debts || []) s.debts.push({ id: d.id, dir: d.dir, who: ppl[d.personId] || '', reason: d.reason || '', amount: d.principal, due: d.dueDate || null, inForecast: !!d.includeInForecast });
    for (const x of o.txns || []) {
      const manual = x.source && x.source.manual;
      if (!(manual || x.kind === 'settle') || x.status !== 'done') continue;
      const r = { id: x.id, type: x.kind, amount: x.amount, date: x.date, memo: x.memo || '', cat: x.categoryId || null, from: x.from || null, to: x.to || null, at: x.recordedAt || now() };
      if (x.kind === 'settle') r.debtId = x.debtId;
      if (x.from && x.from.type === 'card') { r.payMonth = x.cardPayMonth; if (x.reflect === 'reflected') r.reflected = true; }
      s.records.push(r);
    }
    for (const c of o.categories || []) if (s.categories.indexOf(c) < 0 && c !== '급여' && c !== '대출') s.categories.push(c);
    s.started = true;
    return s;
  }

  // ---------- 동작 ----------
  const A = {
    closeSheet,
    period(d) { view.P = C.addMonths(view.P, Number(d.d)); view.bookDay = ''; render(); },
    cardMonthPick() { if (!cardBase) return; const cur = C.addMonths(cardBase, cardShift); pickYear = Number(cur.slice(0, 4));
      // 위에서 연도 고르고 아래 1~12월
      openSheet({ title: '몇 월 카드값을 볼까요?', body: () => '<div class="ypick"><button class="icon-btn" data-act="cardYear" data-d="-1" aria-label="이전 해">' + I.left + '</button><b>' + pickYear + '년</b><button class="icon-btn" data-act="cardYear" data-d="1" aria-label="다음 해">' + I.rightL + '</button></div>' +
        '<div class="mgrid">' + Array.from({ length: 12 }, (_, n) => { const m = pickYear + '-' + String(n + 1).padStart(2, '0'); return '<button class="' + (m === cur ? 'on' : '') + (m === cardBase ? ' next' : '') + '" data-act="cardMonthSet" data-m="' + m + '">' + (n + 1) + '월</button>'; }).join('') + '</div>' +
        '<p class="hint mgrid-hint"><i></i>다음 결제 달</p>' }); },
    cardMonth(d) { cardShift += Number(d.d); render(); },
    cardYear(d) { pickYear += Number(d.d); paintSheet(); },
    cardMonthSet(d) { cardShift = (Number(d.m.slice(0, 4)) - Number(cardBase.slice(0, 4))) * 12 + Number(d.m.slice(5, 7)) - Number(cardBase.slice(5, 7)); closeSheet(); render(); },
    addRecord(d) { if (!S.accounts.length) return toast('계좌를 먼저 추가해 주세요'); recordSheet(null, d.card && S.cards[0] ? { from: { type: 'card', id: S.cards[0].id } } : null); },
    editRecord(d) { const r = S.records.find((x) => x.id === d.id); if (r) recordSheet(r); },
    payKind(d, el) { const w = el.closest('.field'); w.querySelectorAll('.pk-seg button').forEach((b) => b.classList.toggle('on', b === el)); w.querySelectorAll('.pk-list').forEach((l) => { l.hidden = l.dataset.k !== d.k; }); const ri = document.querySelector('#sheet .rc-inst'); if (ri) ri.hidden = d.k !== 'card';
      const list = w.querySelector('.pk-list[data-k="' + d.k + '"]'); const on = list.querySelector('.dacc-b.on') || list.querySelector('.dacc-b'); if (on) A.payPick(on.dataset, on); },
    recInst(d, el) { const n = Number(d.n); sheet.rec.f.inst = sheet.rec.f.inst === n ? 1 : n; el.parentNode.querySelectorAll('.rc-i').forEach((b) => b.classList.toggle('on', Number(b.dataset.n) === sheet.rec.f.inst)); const mo = document.querySelector('.rc-mo'); if (mo) mo.hidden = sheet.rec.f.inst <= 1; const pr = document.querySelector('#sheet .rc-per'); if (pr) pr.hidden = sheet.rec.f.inst <= 1;
      if (document.querySelector('.inst-rows [name=am]')) instRows(); recHint(); },
    payPick(d, el) { const w = el.closest('.field'); w.querySelector('[name=from]').value = d.v; w.querySelectorAll('.dacc-b').forEach((b) => b.classList.toggle('on', b === el)); recHint(); },
    recType(d) { const rec = sheet.rec; rec.x.amount = Math.abs(parseAmt(val('amt'))); rec.x.memo = val('memo'); rec.x.date = val('date'); rec.f.type = d.k; rec.f.cat = d.k === 'income' ? '급여' : rec.f.cat === '급여' ? last.cat || '식비' : rec.f.cat; paintSheet(); },
    recCat(d) { sheet.rec.f.cat = d.c; document.querySelectorAll('#sheet .cat').forEach((b) => b.classList.toggle('on', b.dataset.c === d.c)); recHint(); },
    padKey(d) {
      const el = padEl && padEl.to; if (!el) return;
      if (d.k === 'clr') el.value = '';
      else if (d.k === 'del') { const dg = el.value.replace(/[^0-9]/g, ''); el.value = dg.slice(0, -1); } else el.value = el.value + d.k;
      el.dispatchEvent(new Event('input', { bubbles: true })); padKo();
    },
    padClose: () => closePad(),

    saveRecord,
    async deleteInst(d) { if (!(await ask('이 할부를 지울까요?', '카드값 예상에서도 같이 빠져요.', '지우기', true))) return; S.installments = S.installments.filter((x) => x.id !== d.id); save(); closeSheet(); render(); toast('할부를 지웠어요'); },
    async deleteRecord(d) { if (!(await ask('이 기록을 지울까요?', '잔액과 흐름에서도 같이 빠져요.', '지우기', true))) return; S.records = S.records.filter((x) => x.id !== d.id); save(); closeSheet(); render(); toast('지웠어요 · 잔액과 흐름에서도 빠졌어요'); },
    bookCat(d) { view.cat = view.cat === d.k ? 'all' : d.k; render(); },
    bookDay(d) { view.bookDay = view.bookDay === d.k ? '' : d.k; render(); },
    bookAll() { view.cat = 'all'; view.bookDay = ''; render(); },
    goBook() { location.hash = '#/book'; },
    bankOpen(d) { bankPop(d.f, d.k); },
    bankClose() { bankClose(); },
    bankPick(d) {
      bankClose();
      const sc = bankScope(); const inp = sc.querySelector('[name="' + d.f + '"]'); if (!inp) return; inp.value = d.b;
      const btn = sc.querySelector('.bank-btn[data-f="' + d.f + '"]'); btn.classList.remove('empty'); btn.innerHTML = pickInner(d.k || 'bank', d.b);
      // 카드사를 고르면 이름이 비었을 때 'OO카드'로 채움
      if (d.k === 'card') { const nm = sc.querySelector('[name=name]'); if (nm && !nm.value.trim()) nm.value = (CARD_LABEL[d.b] || d.b) + '카드'; }
      if (sheet && sheet.setup) sheet.setup.bankSel();
    },
    resetAll() {
      const n = S.accounts.length + S.cards.length + S.fixed.length + S.loans.length + S.records.length;
      openSheet({ title: '처음부터 다시 시작', body: () => '<p class="hint">이 아이폰에 저장된 계좌·카드·고정비·대출·가계부 ' + n + '개를 모두 지워요. 되돌릴 수 없어요.<br>남겨 두고 싶으면 먼저 백업을 내보내 주세요.</p>',
        foot: () => '<button class="btn ghost" data-act="exportJSON">먼저 백업 내보내기</button><button class="btn danger" data-act="resetGo">모두 지우고 처음부터</button>' });
    },
    resetGo() { try { [KEY, OLDKEY, 'money.v2.last'].forEach((k) => localStorage.removeItem(k)); } catch (e) { /* 지울 게 없음 */ } S = C.emptyState(); last = {}; closeSheet(); location.hash = '#/home'; render(); toast('모두 지웠어요'); },
    setup: () => setupSheet(), setupRead: () => sheet.setup.read(), setupBack: () => sheet.setup.back(), setupSave: () => sheet.setup.save(), 
    capture: () => captureSheet(), capRead: () => sheet.cap.read(), capBack: () => sheet.cap.back(), capSave: () => sheet.cap.save(),
    sched: (d) => schedSheet(d.k, d.p),
    acctOrder: () => acctOrderSheet(),
    acctMove: (d) => { const i = S.accounts.findIndex((a) => a.id === d.id), j = i + Number(d.d); if (i < 0 || j < 0 || j >= S.accounts.length) return; const a = S.accounts.splice(i, 1)[0]; S.accounts.splice(j, 0, a); save(); paintSheet(); render(); },
    goBack: (d) => goBack(d.to),
    schedSave(d) {
      const it = sheet.item; const amt = Math.abs(parseAmt(val('amt'))); const date = val('date');
      const o = Object.assign({}, S.over[d.k]);
      if (amt === it.planned) delete o.amount; else o.amount = amt;
      if (!date || date === it.plannedDate) delete o.date; else o.date = date;
      if (it.done) o.checked = true; // 지난 항목은 저장하면 실제 금액 확인한 걸로
      S.over[d.k] = o; save(); closeSheet(); render(); toast(mName(d.p) + '만 바꿨어요 · 흐름과 잔액에 반영됐어요');
    },
    schedSkip(d) { const o = Object.assign({}, S.over[d.k]); o.skip = !o.skip; S.over[d.k] = o; save(); closeSheet(); render(); toast(o.skip ? '이번 달은 건너뛰어요' : '다시 넣었어요'); },
    schedReset(d) { delete S.over[d.k]; save(); closeSheet(); render(); toast('기본값으로 되돌렸어요'); },
    cardApp: (d) => cardApp(d.id, d.m),
    outlookDetail: () => { const el = document.getElementById('olflow'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    olPick: (d) => { olSel = d.m; render(); },
    mfOpen: () => { olSel = null; location.hash = '#/outlook'; },
    editExtra: (d) => editExtra(d.id),
    editReserve: (d) => editReserve(d.id),
    todoDone: (d) => { S.todoDone = S.todoDone || {}; S.todoDone[d.key] = today(); save(); render(); toast('했어요로 표시했어요'); },
    planAcct: (d) => planAcct(d.id),
    todoMove(d) {
      const x = C.cashPlan(S, today()).moves.find((y) => y.key === d.key); if (!x || !x.from) return;
      openSheet({ pop: true, title: '돈 옮기기', body: () => '<div class="kv"><div><span>어디서</span><b>' + esc(x.from.name) + '</b></div><div><span>어디로</span><b>' + esc(x.to.name) + '</b></div><div><span>얼마</span><b>' + won(x.amount) + '원</b></div><div><span>언제까지</span><b>' + md(x.due) + '</b></div></div>' +
        '<p class="hint">' + moveWhy(x) + '에 맞췄어요. 모자라는 돈은 ' + won(x.need) + '원이고, 만 원 단위로 올렸어요.' + (x.enough ? '' : ' ' + esc(x.from.name) + '에도 다 옮길 만큼은 없어요.') + ' 은행앱에서 옮긴 뒤 아래를 누르면 두 통장 잔액이 같이 바뀌어요.</p>',
        foot: () => '<button class="btn" data-act="todoMoveDone" data-key="' + esc(x.key) + '">옮겼어요</button>' });
    },
    todoMoveDone(d) {
      const x = C.cashPlan(S, today()).moves.find((y) => y.key === d.key); if (!x || !x.from) return;
      S.records.push({ id: uid(), type: 'transfer', amount: x.amount, date: today(), memo: (x.why[0] ? x.why[0].name : x.to.name) + ' 낼 돈', from: { type: 'account', id: x.from.id }, to: { type: 'account', id: x.to.id }, at: now() });
      S.todoDone = S.todoDone || {}; S.todoDone[x.key] = today(); save(); closeSheet(); render(); toast('이체로 기록했어요');
    },
    setBufMonth(d) { const by = S.settings.bufferBy || {}; formSheet(mName(d.m) + ' 비상금', [{ name: 'amount', label: mName(d.m) + '에 남겨 둘 금액', type: 'money', value: C.bufOf(S, d.m) }], () => { const v = Math.abs(parseAmt(val('amount'))); const def = S.settings.buffer == null ? 80000 : S.settings.buffer; if (v === def) delete by[d.m]; else by[d.m] = v; S.settings.bufferBy = by; return true; }, null, '기본 비상금은 ' + won(S.settings.buffer == null ? 80000 : S.settings.buffer) + '원이에요. 이 달만 바뀌어요.'); },
    flowStartEdit(el) { const P = el.dataset.p; const f = C.flow(S, P, today()); const cur = (S.flowStarts || {})[P] || {};
      formSheet('시작 통장', [{ name: 'amount', label: md(C.addDays(f.start, -1)) + ' 월급 전 잔액', type: 'money', value: cur.amount || 0 }], () => { S.flowStarts = S.flowStarts || {}; S.flowStarts[P] = { amount: parseAmt(val('amount')) }; return true; }, null,
        '월급 들어오기 전날 밤 은행앱 잔액 합계예요. 마이너스 통장은 한도를 더한 금액이에요. 비워 두면 앱이 지금 잔액에서 거꾸로 계산해 둔 값이에요.'); },
    setBuffer() { formSheet('비상금', [{ name: 'amount', label: '남겨 둘 금액', type: 'money', value: S.settings.buffer == null ? 80000 : S.settings.buffer }], () => { S.settings.buffer = Math.abs(parseAmt(val('amount'))); return true; }); },
    setCash() { formSheet('먼저 꺼내 쓸 통장', [{ name: 'acc', label: '통장', type: 'select', value: S.settings.cashAccountId || '', options: [['', '자동 (남는 돈이 가장 많은 통장)']].concat(acctOpts()) }], () => { S.settings.cashAccountId = val('acc') || null; return true; }); },
    dynAdd(d, el) { el.insertAdjacentHTML('beforebegin', d.t === 'disc' ? discRow() : d.t === 'inc' ? extraRow() : perkRow()); const r = el.previousElementSibling; r.querySelector('input').focus(); },
    dynDel(d, el) { el.closest('.dyn-row').remove(); },
    obDay(d) { if (sheet) closeSheet(); if (S.settings.payShift === undefined && !noSal()) S.settings.payShift = true; S.settings.payDay = Number(d.d); obAnswer(1); },
    obHasSal(d) { const no = d.v === '0'; S.settings.noSalary = no; if (no) { delete S.obSalary; delete S.obSalBank; delete S.obSalAcc; if (S.obMaxQ == null) S.settings.payDay = 1; } else if (S.obMaxQ == null) S.settings.payDay = 25; obAnswer(0); },
    obDayOk() { if (S.settings.payShift === undefined && !noSal()) S.settings.payShift = true; const el = document.getElementById('obDayIn') || {}; const v = noSal() && !String(el.value || '').trim() ? 1 : Number(el.value); if (!(v >= 1 && v <= 31)) return toast('1일부터 31일 중에 적어 주세요');
      // 29·30일은 '말일'인지 한 번 물어봄 (31일은 말일과 같게 계산)
      if (v === 29 || v === 30) return openSheet({ title: '매달 말일에 받나요?', body: () => '<p class="hint">' + v + '일이 없는 달(2월 등)은 그달 마지막 날로 계산해요. 31일까지 있는 달에도 말일에 받는다면 \'말일\'을 골라 주세요.</p>',
        foot: () => '<button class="btn" data-act="obDay" data-d="31">네, 매달 말일이에요</button><button class="btn ghost" data-act="obDay" data-d="' + v + '">아니요, 매월 ' + v + '일이에요</button>' });
      S.settings.payDay = v; obAnswer(1); },
    obSalOk(d) { if (d.skip) S.obSalary = null; else { obReadSal(); if (!S.obSalary) return toast('월급을 적어 주세요'); } obAnswer(2); },
    obSalAcc(d) { S.obSalAcc = d.id; const sal = salaryOf(); if (sal) sal.accountId = d.id; save(); render(); },
    obBank(d) { S.obSalBank = d.b || null; delete S.obSalAcc; obAnswer(3); },
    obAcc(d) { S.obSalAcc = d.id; S.obSalBank = (acct(d.id) || {}).bank || null; obAnswer(3); },
    obShift(d, el) { S.settings.payShift = S.settings.payShift === false; el.classList.toggle('on', S.settings.payShift); save(); },
    obEdit(d) { obReadSal(); S.obQ = Number(d.q); save(); render(); window.scrollTo(0, 0); focusAmt(document.getElementById('obSal') || document.getElementById('obDayIn')); },
    obNext() { obReadSal(); if ((S.onboard || 0) <= 1) obSalarySave(); S.onboard = (S.onboard || 0) + 1; save(); render(); window.scrollTo(0, 0); },

    obBack() { obReadSal(); if (!S.onboard) { if (obQ() > 0) S.obQ = obQ() === 4 ? (noSal() ? 1 : 2) : obQ() - 1; else delete S.onboard; } else S.onboard -= 1; save(); render(); window.scrollTo(0, 0); },
    obStart() { S.onboard = 0; save(); render(); window.scrollTo(0, 0); },
    obDone: () => obFinish(),
    cardAppSave(d) {
      const c = card(d.id); const v = val('amt'); const p = val('paid');
      if (String(v).trim() !== '') { const amt = Math.abs(parseAmt(v)); /* 같은 금액으로 다시 저장해도 '지금 확인함'으로 시간 갱신 → 그 전 미청구가 청구로 */ c.app = Object.assign({}, c.app, { [d.m]: { amount: amt, at: now(), date: today() } }); }
      const k = 'card:' + d.id + ':' + d.m;
      if (String(p).trim() !== '') S.over[k] = { amount: Math.abs(parseAmt(p)) }; else delete S.over[k];
      save(); closeSheet(); render(); toast('카드값을 맞췄어요 · 현황과 흐름에 반영됐어요');
    },
    toggleRefl: (d) => toggleRefl(d.k, d.id, d.m),
    reflEdit: (d) => reflEdit(d.k, d.id, d.m),
    reflEditSave: (d) => {
      const el = document.getElementById('sheet'); const v = Math.abs(parseAmt(el.querySelector('[name=amt]').value));
      S.over[d.k] = Object.assign({}, S.over[d.k], { amount: v });
      save(); closeSheet(); render(); toast('이번 달 금액을 ' + won(v) + '원으로 바꿨어요');
    },
    balance: (d) => balanceSheet(d.id),
    saveBalance(d) {
      const a = acct(d.id); const v = Math.abs(parseAmt(val('amt'))); const nb = a.type === 'overdraft' ? -v : v;
      const gap = nb - C.accountBalance(S, d.id, today());
      a.balance = nb; a.balanceAt = now(); a.balanceDate = today(); save(); closeSheet(); render();
      toast(gap === 0 ? '기록과 잔액이 딱 맞아요' : '잔액을 맞췄어요 · 기록 안 된 금액 ' + (gap > 0 ? '+' : '−') + won(gap) + '원');
    },
    inputSave() { const n = applyInputs(S, document.querySelector('.screen')); if (!n) return toast('고친 칸이 없어요'); save(); render(); toast(n + '칸 저장했어요 · 모든 탭에 반영됐어요'); },
    inputReset() { render(); toast('되돌렸어요'); },
    // 지역화폐 칸: 지역화폐 계좌가 있으면 잔액 고치기, 없으면 지역화폐로 계좌 추가(온 12/16)
    localSave: () => { const v = Math.abs(parseAmt(val('amt'))); S.accounts.push({ id: uid(), name: '지역화폐', bank: null, type: 'local', include: false, balance: v, balanceAt: now(), balanceDate: today() }); save(); closeSheet(); render(); toast('지역화폐 잔액을 적었어요'); },
    localBal: () => { const l = S.accounts.filter((a) => a.type === 'local'); if (l.length === 1) balanceSheet(l[0].id); else if (l.length) location.hash = '#/accounts'; else localNew(); },
    instPer: () => instToggle(), instDone: () => instDone(),
    // 추가: 흰 창 없이 네모 두 개만 따로 뜸(온 12/16). 어디를 눌러도 닫힘
    addMenu: () => { const c = view.tab === 'cards'; const b = (act, ic, t) => '<button class="add-tile" data-act="' + act + '">' + ic + '<span>' + t + '</span></button>';
      const w = document.createElement('div'); w.className = 'add-pop'; w.innerHTML = '<div class="add-pop-in">' + (c ? b('editCard', I.plus, '카드 추가') + b('editInst', I.plus, '할부 추가') : b('editAccount', I.plus, '계좌 추가') + b('setup', I.scan, '캡처로 추가')) + '</div>';
      w.addEventListener('click', () => w.remove()); document.body.appendChild(w); requestAnimationFrame(() => w.classList.add('on')); },
    acctInclude: (d) => { const a = acct(d.id); a.include = a.include === false; save(); SOFT = true; render();
      document.querySelectorAll('.ord-inc[data-id="' + a.id + '"]').forEach((x) => { x.setAttribute('aria-checked', a.include !== false); x.firstChild.classList.toggle('on', a.include !== false); }); },
    editAccount: (d) => editAccount(d.id), editCard: (d) => editCard(d.id), editFixed: (d) => editFixed(d.id, { name: d.name, cat: d.cat }), fixedInfo: (d) => fixedInfo(d.id), editIncome: (d) => editIncome(d.id),
    editLoan: (d) => editLoan(d.id), editInst: (d) => editInst(d.id, d.card), editDebt: (d) => editDebt(d.id), debt: (d) => debtSheet(d.id),
    formSave() { const after = sheet.after; const r = sheet.onSave(); if (r === true || typeof r === 'string') { save(); closeSheet(); render(); toast(r === true ? '저장했어요' : r); if (after) after(); } },
    async formDelete() { if (!(await ask('삭제할까요?', '모든 탭에서 같이 빠져요.', '삭제', true))) return; if (sheet.onDelete() !== false) { save(); closeSheet(); render(); toast('삭제했어요 · 모든 탭에서 빠졌어요'); } },
    debtEditOn(d) { debtEdit = d.id; paintSheet(); },
    debtEditOff() { debtEdit = null; paintSheet(); },
    // 한 번 갚기 지우기(온 12/19: 지울 방법이 없었음) — 날짜·그날 금액 비움, 저장 눌러야 반영
    dueClear(d, el) { const row = el.closest('.edate'); const inp = row.querySelector('input[name=due]'); inp.value = ''; inp.dispatchEvent(new Event('change', { bubbles: true })); const am = document.querySelector('#sheet [name=dueAmt]'); if (am) { am.value = ''; am.dispatchEvent(new Event('input', { bubbles: true })); } },
    debtDir(d) { debtDraftRead(); debtNew.dir = d.k; paintSheet(); },
    debtAddSave() { debtDraftRead(); const x = debtNew; x.who = x.who.trim(); x.reason = x.reason.trim(); x.note = x.note.trim();
      if (!x.who || !x.amount) return toast('누구와 금액을 적어 주세요');
      if (!x.due) { delete x.dueAmt; } else if (!x.dueAmt) delete x.dueAmt; if (!x.plan) delete x.plan;
      S.debts.push(x); save(); render(); debtSheet(x.id); toast('추가했어요'); },
    debtEditSave(d) { const x = S.debts.find((y) => y.id === d.id); const amount = Math.abs(parseAmt(val('amount'))); if (!amount) return toast('처음 금액을 적어 주세요');
      x.who = val('who').trim() || x.who; x.note = val('note').trim(); x.inForecast = !!val('inForecast'); x.reason = val('reason').trim(); x.amount = amount; x.due = val('due') || null; const da = Math.abs(parseAmt(val('dueAmt'))); if (da && x.due) x.dueAmt = da; else delete x.dueAmt; const pm = Math.abs(parseAmt(val('planMonthly'))); if (pm) x.plan = { monthly: pm, from: val('planFrom') }; else delete x.plan;
      save(); render(); debtEdit = null; paintSheet(); toast(LINKED); },
    async debtDelete(d) { if (!(await ask('삭제할까요?', '정산 기록도 같이 빠져요.', '삭제', true))) return; S.records = S.records.filter((r) => r.debtId !== d.id); S.debts = S.debts.filter((y) => y.id !== d.id); save(); closeSheet(); render(); toast('삭제했어요 · 모든 탭에서 빠졌어요'); },
    pickAcc(d, el) { const w = el.closest('.dpay'); w.querySelector('[name=acc]').value = d.v; w.querySelectorAll('.dacc-b').forEach((b) => b.classList.toggle('on', b === el)); },
    settle(d) {
      const debt = S.debts.find((x) => x.id === d.id); const amt = Math.abs(parseAmt(val('amt'))); const acc = refOf(val('acc'));
      if (!amt) return toast('금액을 적어 주세요');
      const r = { id: uid(), type: 'settle', debtId: debt.id, amount: amt, date: today(), memo: debt.who + ' 정산', at: now() };
      if (debt.dir === 'recv') r.to = acc; else r.from = acc;
      S.records.push(r); save(); closeSheet(); render(); toast('정산했어요 · 남은 금액과 잔액이 바뀌었어요');
    },
    setPayDay() { formSheet('급여일', [{ name: 'd', label: '매월', type: 'select', value: S.settings.payDay, options: dayOpts.slice(0, 28) }, { name: 'shift', label: '급여일이 주말·공휴일이면 그 전 평일에 받아요', type: 'switch', value: !!S.settings.payShift }], () => { S.settings.payDay = Number(val('d')); S.settings.payShift = !!val('shift'); view.P = null; return LINKED; }, null, '켜면 급여 들어오는 날만 앞당겨요. 급여주기 날짜는 그대로예요.'); },
    backup: () => backupSheet(),
    startImport: () => backupSheet(true),
    patchGo, copyState, copyLink() { const t = sheet && sheet.link; if (t && navigator.clipboard) navigator.clipboard.writeText(t).then(() => toast('복사했어요'), () => toast('길게 눌러 복사해 주세요')); }, patchPasteOpen: () => patchPasteSheet(),
    patchClip() { if (!navigator.clipboard || !navigator.clipboard.readText) return toast('칸에 길게 눌러 붙여넣어 주세요'); navigator.clipboard.readText().then((t) => { const p = readPatch(t); if (!p) return toast('복사한 내용이 변경 링크가 아니에요'); patchSheet(p); }, () => toast('칸에 길게 눌러 붙여넣어 주세요')); },
    patchPaste() { const p = readPatch(val('patch')); if (!p) return toast('이 내용은 읽을 수 없어요'); patchSheet(p); },
    importPaste() { const t = (val('seed') || '').trim(); if (!t) return toast('내용을 붙여넣어 주세요'); takeImport(t); },
    importFile: () => document.getElementById('importFile').click(),
    exportJSON,
    async remigrate() { if (!(await ask('예전 버전 데이터로 바꿀까요?', '지금 앱에 있는 내용이 예전 버전 데이터로 바뀌어요.', '바꾸기'))) return; S = fromV1(readJSON(OLDKEY)); save(); location.hash = '#/home'; render(); toast('예전 데이터를 가져왔어요'); },
  };
  // 가계부 도넛·범례: 마우스를 올리면 같은 분류 조각·줄을 같이 강조하고 가운데에 금액
  document.addEventListener('mouseover', (ev) => {
    const box = ev.target.closest && ev.target.closest('.bk-cat'); if (!box) return;
    const k = (ev.target.closest('[data-k]') || {}).dataset; const ctr = box.querySelector('.bk-ctr');
    box.querySelectorAll('[data-k]').forEach((x) => x.classList.toggle('hov', !!(k && x.dataset.k === k.k)));
    box.classList.toggle('hovering', !!k);
    ctr.innerHTML = k ? '<span>' + esc(k.k) + '</span><b>' + k.v + '원</b>' : ctr.dataset.def;
  });
  document.addEventListener('mouseout', (ev) => {
    const box = ev.target.closest && ev.target.closest('.bk-cat'); if (!box || (ev.relatedTarget && box.contains(ev.relatedTarget))) return;
    box.querySelectorAll('.hov').forEach((x) => x.classList.remove('hov')); box.classList.remove('hovering');
    const ctr = box.querySelector('.bk-ctr'); ctr.innerHTML = ctr.dataset.def;
  });
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-act]');
    if (!el) { if (ev.target.id === 'scrim') closeSheet(); return; }
    const fn = A[el.dataset.act]; if (!fn || el.dataset.act === 'padKey') return;
    if (el.tagName === 'BUTTON' || el.tagName === 'A') ev.preventDefault();
    fn(el.dataset, el, ev);
  });
  document.addEventListener('click', (ev) => { if (!PAD_ON) return; const el = ev.target.closest && ev.target.closest(PAD_SEL); if (el) openPad(el); }, true);
  // [만]·[천]을 눌러도 자판이 내려가지 않게
  // 키패드는 손가락이 닿는 순간 바로 반응 (사파리가 빠른 연타를 두 번 누르기로 보고 click을 버리는 일 방지)
  document.addEventListener('pointerdown', (ev) => {
    if (!ev.target.closest || !ev.target.closest('#pad')) return;
    ev.preventDefault();
    const k = ev.target.closest('[data-act=padKey]'); if (k) { k.classList.add('hit'); setTimeout(() => k.classList.remove('hit'), 120); A.padKey(k.dataset); }
    // 지우기를 꾹 누르면: 0.4초 뒤부터 계속 지우고, 1.5초 넘게 누르면 전부 지워요
    if (k && k.dataset.k === 'del') {
      clearTimeout(delT); clearInterval(delI); const t0 = Date.now();
      delT = setTimeout(() => { delI = setInterval(() => { if (!padEl) return stopDel(); A.padKey({ k: Date.now() - t0 > 1500 ? 'clr' : 'del' }); }, 110); }, 400);
    }
  });
  let delT = 0, delI = 0;
  const stopDel = () => { clearTimeout(delT); clearInterval(delI); };
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((n) => document.addEventListener(n, stopDel));
  document.addEventListener('input', (ev) => {
    const el = ev.target; const live = el.dataset && el.dataset.live;
    if (el.name === 'months' && document.querySelector('#sheet .inst-rows label')) instRows();
    if (el.name === 'am') { instSum(); instCheck(); }
    // 숫자 칸(날짜·금액)은 숫자 말고는 안 들어가게
    if (el.getAttribute && el.getAttribute('inputmode') === 'numeric' && live !== 'money') { const d = el.value.replace(/[^0-9]/g, ''); if (d !== el.value) el.value = d; }
    if (live === 'money') {
      const n = Math.abs(parseAmt(el.value)); el.value = el.value.trim() === '' ? '' : won(n); koFill(el);
      if (el.dataset.est != null) { const g = n - Number(el.dataset.est); const gap = document.getElementById('gap'); if (gap) gap.textContent = (g > 0 ? '+' : g < 0 ? '−' : '') + won(g); }
      recHint();
    } else if (live === 'hint') recHint();
    else if (live === 'pick') sheet.cap.pick(Number(el.dataset.i), el.checked);
    if (view.tab === 'input' && !sheet) inputPreview();
  });
  document.addEventListener('change', (ev) => { const dl = ev.target.dataset && ev.target.dataset.live;
    // 계좌 정보: 종류·마이너스통장에 따라 칸 보이기
    if (ev.target.closest && ev.target.closest('.f-compact') && (ev.target.name === 'type' || ev.target.name === 'od')) { const fc = ev.target.closest('.f-compact'); const bank = fc.querySelector('[name=type]').value === 'bank'; const od = bank && fc.querySelector('[name=od]').checked;
      fc.querySelectorAll('[data-dep=bank]').forEach((x) => { x.hidden = !bank; }); fc.querySelectorAll('[data-dep=od]').forEach((x) => { x.hidden = !od; });
      const bl = fc.querySelector('[name=bal]'); if (bl) bl.closest('.field').querySelector('.lab').textContent = od ? '사용 중' : '잔액'; }
    if (dl === 'ocr' && sheet && sheet.ocr && ev.target.files.length) { sheet.ocr(Array.from(ev.target.files)); return; } if (dl === 'setupKind') sheet.setup.kind(Number(ev.target.dataset.i), ev.target.value); if (dl === 'setupB') sheet.setup.bankSel(); if (dl === 'hint') recHint(); if (view.tab === 'input' && !sheet) inputPreview(); });

  function route() {
    const h = location.hash || '#/home';
    if (h.indexOf('#/apply') === 0) { const p = readPatch(h); history.replaceState(null, '', '#/home'); view.tab = 'home'; view.P = curP(); render(); if (!p) toast('이 링크는 읽을 수 없어요'); else if (!S.started && !S.accounts.length) patchNoData(h); else patchSheet(p); return; }
    if (h.indexOf('#/import') === 0) { const q = h.split('?t=')[1]; history.replaceState(null, '', '#/book'); view.tab = 'book'; render(); if (S.accounts.length) captureSheet(q ? decodeURIComponent(q) : ''); return; }
    const tab = h.replace('#/', '');
    view.tab = TABS.some((x) => x[0] === tab) || tab === 'settings' ? tab : 'home';
    if (view.tab === 'home') view.P = curP();
    closeSheet(); render(); window.scrollTo(0, 0);
  }
  S = load();
  window.addEventListener('hashchange', (e) => { navDepth++; cameFrom = ((e.oldURL || '').split('#/')[1] || '').split(/[/?]/)[0]; route(); });
  // 폰: 화면 왼쪽 끝에서 오른쪽으로 밀면 뒤로(제목 앞 < 가 있는 화면만)
  let sw = null;
  document.addEventListener('touchstart', (e) => { const t = e.touches[0]; sw = e.touches.length === 1 && t.clientX < 36 && document.querySelector('.ph-bk') && document.getElementById('sheet').hidden ? { x: t.clientX, y: t.clientY } : null; }, { passive: true });
  document.addEventListener('touchend', (e) => { if (!sw) return; const t = e.changedTouches[0]; const dx = t.clientX - sw.x, dy = Math.abs(t.clientY - sw.y); sw = null;
    if (dx > 70 && dy < 50) { const b = document.querySelector('.ph-bk'); if (b) goBack(b.dataset.to); } }, { passive: true });
  window.App = { get state() { return S; }, render };
  if (migrated) { save(); setTimeout(() => toast('예전 버전 데이터를 옮겨 왔어요'), 400); }
  route();
  // 저장소에서 새 데이터가 오면(처음 열 때, Claude가 고쳤을 때) 화면을 바꿈
  // 다른 기기에서 바뀐 걸 덮어쓰려 할 때: 새 내용을 받고 알려 줌 (12/14 옛 기기 덮어쓰기 사고)
  window.addEventListener('money-conflict', () => toast('다른 기기에서 바뀐 내용을 불러왔어요. 방금 고친 건 다시 해 주세요'));
  if (window.MoneyStore) window.MoneyStore.init((d) => {
    if (!d || d.v !== 2) return;
    const base = C.emptyState(); for (const k of Object.keys(base)) if (d[k] == null) d[k] = base[k];
    S = d; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 보조 저장 */ }
    if (!sheet) render();
  });
})();
