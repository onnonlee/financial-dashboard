// 계산 엔진 v2. 저장하는 건 기본 정보(계좌·카드·고정비·대출·할부·수입·갚을 돈)와 가계부 기록뿐.
// 매달 나가고 들어오는 돈은 저장하지 않고 기본 정보에서 그때그때 계산 → 한 곳을 고치면 모든 화면이 같이 바뀜.
// 날짜 'YYYY-MM-DD', 달 'YYYY-MM'. 급여주기 P = (P-1월 급여일) ~ (P월 급여일 전날). 예: 11월 = 10/25 ~ 11/24.
(function (root) {
  'use strict';

  // ---------- 날짜 ----------
  const pad = (n) => String(n).padStart(2, '0');
  const ym = (y, m) => { const t = y * 12 + (m - 1); return Math.floor(t / 12) + '-' + pad(((t % 12) + 12) % 12 + 1); };
  const addMonths = (s, k) => ym(Number(s.slice(0, 4)), Number(s.slice(5, 7)) + k);
  const daysIn = (s) => new Date(Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)), 0)).getUTCDate();
  const dateIn = (m, d) => m + '-' + pad(Math.min(d, daysIn(m)));
  const monthOf = (d) => d.slice(0, 7);
  const dayOf = (d) => Number(d.slice(8, 10));
  const toUTC = (d) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, dayOf(d));
  const addDays = (d, k) => { const t = new Date(toUTC(d) + k * 86400000); return t.getUTCFullYear() + '-' + pad(t.getUTCMonth() + 1) + '-' + pad(t.getUTCDate()); };
  const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 86400000);
  const monthDiff = (a, b) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));
  const sum = (xs, f) => xs.reduce((a, x) => a + (f ? f(x) : x), 0);

  const payDay = (st) => st.settings.payDay || 25;
  // 공휴일(대체공휴일 포함). 임시공휴일은 생기면 추가
  const HOLI = new Set(('2026-01-01 2026-02-16 2026-02-17 2026-02-18 2026-03-02 2026-05-05 2026-05-25 2026-06-03 2026-08-17 2026-09-24 2026-09-25 2026-10-05 2026-10-09 2026-12-25 ' +
    '2027-01-01 2027-02-08 2027-02-09 2027-03-01 2027-05-05 2027-05-13 2027-08-16 2027-09-14 2027-09-15 2027-09-16 2027-10-04 2027-10-11 2027-12-27').split(' '));
  const isOff = (d) => { const w = new Date(toUTC(d)).getUTCDay(); return w === 0 || w === 6 || HOLI.has(d); };
  // 주말·공휴일이면 앞 평일로
  function bizBefore(d) { let x = d; for (let i = 0; i < 10 && isOff(x); i++) x = addDays(x, -1); return x; }
  // 주말·공휴일이면 다음 평일로 (카드값 출금)
  // 일정(대출·이자·자동이체·카드값) 날짜는 주말·공휴일이면 다음 영업일로(온 12/15). 지난 날짜는 이미 적은 잔액과 어긋나지 않게 그대로
  const BIZ_FROM = '2026-12-15'; const payDayOf = (d) => (d >= BIZ_FROM ? bizAfter(d) : d);
  function bizAfter(d) { let x = d; for (let i = 0; i < 10 && isOff(x); i++) x = addDays(x, 1); return x; }
  // 급여일이 31일(말일)이면 30일까지인 달은 30일이 급여일
  function periodOf(st, d) { return d >= dateIn(monthOf(d), payDay(st)) ? addMonths(monthOf(d), 1) : monthOf(d); }
  function periodRange(st, P) { return { start: dateIn(addMonths(P, -1), payDay(st)), end: addDays(dateIn(P, payDay(st)), -1) }; }
  // 매달 d일 항목이 주기 P 안에서 오는 날짜
  const dayInPeriod = (st, P, d) => (d >= payDay(st) ? dateIn(addMonths(P, -1), d) : dateIn(P, d));
  const activeIn = (x, P) => x.active !== false && (!x.from || P >= x.from) && (!x.until || P <= x.until);
  // 비상금: 달마다 따로 정할 수 있음 (settings.bufferBy[YYYY-MM]), 없으면 기본(settings.buffer)
  const bufOf = (st, M) => { const by = st.settings.bufferBy || {}; const b = by[M] != null ? by[M] : st.settings.buffer == null ? 80000 : st.settings.buffer; return Math.max(0, b); };
  const findBy = (xs, id) => xs.find((x) => x.id === id);
  // 고정비 금액: 기본 요금(base)이 있으면 그 달에 적용되는 할인을 차례로 빼서 계산 (통신사 할인 → 카드 청구할인 % 순서)
  const inRange = (x, P) => (!x.from || P >= x.from) && (!x.until || P <= x.until);
  function fixedAmount(f, P) {
    if (!f.base) return f.amount;
    let a = f.base;
    for (const d of f.discounts || []) if (inRange(d, P)) a -= d.pct ? Math.round(a * d.pct / 100) : d.amount || 0;
    return Math.max(0, a);
  }

  // ---------- 카드 ----------
  // 사용한 달 + offset(기본 1) = 결제월
  const payMonthOf = (card, usageDate) => addMonths(monthOf(usageDate), card.offset == null ? 1 : card.offset);
  const cardPayDate = (card, m) => dateIn(m, card.payDay || 15);

  // ---------- 이번 달만 바꾸기 (over) ----------
  // st.over[key] = { amount, date, skip, reflected }. key: 'fixed:id:P', 'loan:id:P', 'family:id:P', 'income:id:P', 'card:id:결제월', 'inst:id:결제월'
  const ov = (st, key) => (st.over && st.over[key]) || {};

  // ---------- 매달 일정: 기본 정보에서 계산 ----------
  // 계좌로 오가는 것만 (카드로 내는 고정비·할부는 카드값 안에 들어감)
  function schedule(st, P, today) {
    const out = [];
    const push = (it) => {
      const o = ov(st, it.key);
      it.planned = it.amount; it.plannedDate = it.date;
      if (o.amount != null) { it.amount = o.amount; it.edited = true; }
      if (o.date) { it.date = o.date; it.edited = true; }
      it.skip = !!o.skip;
      it.done = !it.skip && today != null && it.date <= today;
      out.push(it);
    };
    for (const x of st.incomes) {
      if (!activeIn(x, P)) continue;
      push({ key: 'income:' + x.id + ':' + P, src: 'income', id: x.id, name: x.name, dir: 'in', amount: x.amount, approx: !!x.approx, date: x.salary && st.settings.payShift ? bizBefore(dayInPeriod(st, P, x.day)) : dayInPeriod(st, P, x.day), acct: x.accountId, cat: x.salary ? '급여' : '수입' });
    }
    for (const l of st.loans) {
      if (!activeIn(l, P) || !l.monthly || !l.accountId) continue;
      const date = payDayOf(dayInPeriod(st, P, l.payDay || payDay(st))); // 주말·공휴일이면 다음 영업일 출금(온 12/15)
      push({ key: 'loan:' + l.id + ':' + P, src: 'loan', id: l.id, name: (l.bank ? l.bank + ' ' : '') + l.name, dir: 'out', amount: l.monthly, approx: !!l.approx, date, acct: l.accountId, cat: '대출', family: l.familyPayer || null });
      if (l.familyPayer) push({ key: 'family:' + l.id + ':' + P, src: 'family', id: l.id, name: l.familyPayer + ' 대납금', dir: 'in', amount: l.familyAmount || l.monthly, approx: !!l.approx, date, acct: l.accountId, cat: '대납금' });
    }
    for (const f of st.fixed) {
      if (!activeIn(f, P) || !f.pay || f.pay.type !== 'account') continue;
      push({ key: 'fixed:' + f.id + ':' + P, src: 'fixed', id: f.id, name: f.name, dir: 'out', amount: fixedAmount(f, P), approx: !!f.approx, date: payDayOf(dayInPeriod(st, P, f.day)), acct: f.pay.id, cat: f.cat || '고정비' });
    }
    const { start, end } = periodRange(st, P);
    // 한 번씩 받는 돈 (정근수당·명절휴가비·환급 등)
    for (const x of st.extras || []) {
      if (x.off || !x.date || x.date < start || x.date > end) continue;
      push({ key: 'extra:' + x.id, src: 'extra', id: x.id, name: x.name, dir: 'in', amount: x.amount, approx: !!x.approx, date: x.date, acct: x.accountId, cat: '수입' });
    }
    for (const c of st.cards) {
      for (const m of [addMonths(P, -1), P, addMonths(P, 1)]) {
        const d = cardPayDate(c, m);
        if (d < start || d > end) continue;
        const b = cardBill(st, c.id, m);
        push({ key: 'card:' + c.id + ':' + m, src: 'card', id: c.id, payMonth: m, name: c.name + ' ' + Number(m.slice(5)) + '월 결제', dir: 'out', amount: b.total, date: payDayOf(d), acct: c.accountId, cat: '카드값' });
      }
    }
    return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }

  // ---------- 카드값 = 카드앱 확인액 + 아직 카드앱에 안 보이는 것 ----------
  // 카드앱 확인액을 적은 뒤에 쓴 것(가계부), 확인한 날 이후 청구될 고정비만 더함. 할부는 확인액에 들어 있다고 봄.
  // 확인액이 없으면 아는 것(가계부 카드 사용 + 고정비 + 할부)을 모두 더함.
  function cardCharges(st, cardId, m) {
    const c = findBy(st.cards, cardId); const items = [];
    const U = addMonths(m, -(c.offset == null ? 1 : c.offset)); // 사용한 달
    for (const f of st.fixed) {
      if (!f.pay || f.pay.type !== 'card' || f.pay.id !== cardId) continue;
      const date = dateIn(U, f.day); const P = periodOf(st, date);
      if (!activeIn(f, P)) continue;
      const key = 'fixed:' + f.id + ':' + P; const o = ov(st, key);
      if (o.skip) continue;
      items.push({ key, src: 'fixed', id: f.id, name: f.name, date: o.date || date, amount: o.amount != null ? o.amount : fixedAmount(f, P), approx: !!f.approx, reflected: o.reflected });
    }
    items.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)); // 고정비는 나가는 날짜 순서(온)
    for (const i of st.installments) {
      if (i.cardId !== cardId) continue;
      const k = monthDiff(i.startMonth, m);
      if (k < 0 || k >= i.months) continue;
      const key = 'inst:' + i.id + ':' + m; const o = ov(st, key);
      const amt = o.amount != null ? o.amount : Array.isArray(i.amounts) && i.amounts[k] != null ? i.amounts[k] : i.amount;
      items.push({ key, src: 'inst', id: i.id, name: i.name + ' ' + (k + 1) + '/' + i.months, date: null, amount: amt, inst: true, reflected: o.reflected });
    }
    for (const r of st.records) {
      if (r.type !== 'expense' || !r.from || r.from.type !== 'card' || r.from.id !== cardId || r.payMonth !== m) continue;
      items.push({ key: 'rec:' + r.id, src: 'record', id: r.id, name: r.memo || r.cat || '카드 사용', date: r.date, time: r.time, amount: r.amount, at: r.at, reflected: r.reflected });
    }
    return items;
  }
  function cardBill(st, cardId, m) {
    const c = findBy(st.cards, cardId);
    const app = c.app && c.app[m];
    const items = cardCharges(st, cardId, m);
    for (const it of items) {
      if (it.reflected === true || it.reflected === false) { it.included = it.reflected; continue; }
      if (!app) { it.included = false; continue; }
      if (it.inst) it.included = true;
      else if (it.src === 'record') it.included = it.at <= app.at;
      else it.included = it.date <= app.date;
    }
    const pending = items.filter((x) => !x.included);
    const o = ov(st, 'card:' + cardId + ':' + m);
    const total = o.amount != null ? o.amount : (app ? app.amount : 0) + sum(pending, (x) => x.amount);
    return { cardId, payMonth: m, payDate: cardPayDate(c, m), app: app || null, items, pending, pendingTotal: sum(pending, (x) => x.amount), total, paidAmount: o.amount != null ? o.amount : null,
      instTotal: sum(items.filter((x) => x.inst), (x) => x.amount) };
  }

  // ---------- 가계부 기록이 계좌에 주는 영향 ----------
  function recEffect(r, acctId) {
    let e = 0;
    if (r.from && r.from.type === 'account' && r.from.id === acctId) e -= r.amount;
    if (r.to && r.to.type === 'account' && r.to.id === acctId) e += r.amount;
    return e;
  }

  // ---------- 계좌 잔액 = 은행앱 숫자(기준) + 그 뒤 기록 + 그 뒤 지난 일정 ----------
  function accountBalance(st, acctId, today) {
    const a = findBy(st.accounts, acctId);
    let bal = a.balance || 0;
    const baseAt = a.balanceAt || 0, baseDate = a.balanceDate;
    for (const r of st.records) if (r.at > baseAt) bal += recEffect(r, acctId);
    // 은행앱 숫자를 아직 안 적었으면 일정은 더하지 않음
    if (today && a.balanceDate) {
      for (const P of periodsBetween(st, baseDate, today)) {
        for (const it of schedule(st, P, today)) {
          if (it.acct !== acctId || !it.done || it.date <= baseDate) continue;
          bal += it.dir === 'in' ? it.amount : -it.amount;
        }
      }
    }
    return bal;
  }
  function periodsBetween(st, fromDate, toDate) {
    const out = []; let P = periodOf(st, fromDate); const last = periodOf(st, toDate);
    while (P <= last && out.length < 60) { out.push(P); P = addMonths(P, 1); }
    return out;
  }
  const isOD = (a) => a.type === 'overdraft';
  const available = (a, bal) => (isOD(a) ? (a.limit || 0) + bal : bal);

  // ---------- 대출 잔액 = 적어 둔 잔액 − 그 뒤 납입의 원금 부분 (납입액 − 잔액×금리÷12) ----------
  function loanBalance(st, loan, today) {
    let bal = loan.balance || 0; let paid = 0;
    const base = loan.balanceDate || today;
    if (!today) return { amount: bal, paid };
    for (const P of periodsBetween(st, base, today)) {
      const it = schedule(st, P, today).find((x) => x.src === 'loan' && x.id === loan.id);
      if (!it || !it.done || it.date <= base) continue;
      const interest = Math.round((bal * (loan.rate || 0)) / 1200);
      const part = Math.min(bal, Math.max(0, it.amount - interest));
      bal -= part; paid++;
    }
    return { amount: bal, paid };
  }
  function loanSummary(st, today) {
    const od = st.accounts.filter(isOD).map((a) => { const bal = accountBalance(st, a.id, today); return { account: a, used: Math.max(0, -bal), left: (a.limit || 0) + bal }; });
    const loans = st.loans.map((l) => { const b = loanBalance(st, l, today); return { loan: l, ...b, interest: Math.round((b.amount * (l.rate || 0)) / 1200) }; });
    const live = loans.filter((x) => x.loan.active !== false);
    // 내 부담 = 내가 내는 대출 납입 + 이자로 적어 둔 고정비(분류 '대출')
    // 이번 기간 금액은 흐름과 같은 곳(over)에서 읽음: 실제 금액을 적으면 흐름·대출이 같이 바뀜(온)
    const P0 = periodOf(st, today);
    const cur = (key, base) => { const o = ov(st, key); return o.amount != null ? { amount: o.amount, edited: true } : { amount: base, edited: false }; };
    for (const x of loans) { const c = cur('loan:' + x.loan.id + ':' + P0, x.loan.monthly || 0); x.monthly = c.amount; x.edited = c.edited; }
    const interestFixed = st.fixed.filter((f) => f.cat === '대출' && f.active !== false).map((f) => { const c = cur('fixed:' + f.id + ':' + P0, fixedAmount(f, P0)); return Object.assign({}, f, { base: f.amount, amount: c.amount, edited: c.edited, approx: f.approx && !c.edited }); });
    const self = sum(live.filter((x) => !x.loan.familyPayer), (x) => x.monthly || 0) + sum(interestFixed, (f) => f.amount);
    const family = sum(live.filter((x) => x.loan.familyPayer), (x) => x.monthly || 0);
    const odTotal = sum(od, (o) => o.used), loanTotal = sum(live, (x) => x.amount);
    const order = live.filter((x) => x.loan.rate && x.amount > 0).map((x) => ({ name: (x.loan.bank ? x.loan.bank + ' ' : '') + x.loan.name, rate: x.loan.rate, amount: x.amount }))
      .concat(od.filter((o) => o.used > 0 && o.account.rate).map((o) => ({ name: o.account.name + ' 마이너스통장', rate: o.account.rate, amount: o.used })))
      .sort((a, b) => b.rate - a.rate);
    return { overdrafts: od, loans, interestFixed, odTotal, loanTotal, total: odTotal + loanTotal, monthlySelf: self, monthlyFamily: family, order };
  }

  // ---------- 받을 돈·갚을 돈 ----------
  function debtStatus(st, d) {
    const settled = sum(st.records.filter((r) => r.type === 'settle' && r.debtId === d.id), (r) => r.amount);
    return { settled, left: Math.max(0, d.amount - settled), extra: Math.max(0, settled - d.amount), done: settled >= d.amount };
  }

  // ---------- 급여주기 흐름: 이번 급여로 버틸 수 있나 ----------
  const recPeriod = (st, r) => (r.period ? r.period : periodOf(st, r.date));
  function flow(st, P, today) {
    const sch = schedule(st, P, today).filter((x) => !x.skip);
    const recs = st.records.filter((r) => recPeriod(st, r) === P);
    const inc = (a) => { const x = findBy(st.accounts, a); return !x || x.include !== false; };
    const L = {
      income: sum(sch.filter((x) => x.dir === 'in' && inc(x.acct)), (x) => x.amount) + sum(recs.filter((r) => r.type === 'income' && r.to && inc(r.to.id)), (r) => r.amount) + sum(recs.filter((r) => r.type === 'settle' && r.to), (r) => r.amount),
      card: sum(sch.filter((x) => x.src === 'card'), (x) => x.amount),
      // 분류가 '대출'인 고정비(마이너스통장 이자 등)는 대출·이자로
      fixed: sum(sch.filter((x) => x.src === 'fixed' && x.cat !== '대출'), (x) => x.amount),
      loan: sum(sch.filter((x) => x.src === 'loan' || (x.src === 'fixed' && x.cat === '대출')), (x) => x.amount),
      living: sum(recs.filter((r) => r.type === 'expense' && r.from && r.from.type === 'account'), (r) => r.amount),
      other: sum(recs.filter((r) => r.type === 'settle' && r.from), (r) => r.amount),
    };
    for (const d of st.debts) {
      if (!d.inForecast || !d.due || periodOf(st, d.due) !== P) continue;
      const left = dueAmtOf(st, d);
      if (d.dir === 'pay') L.other += left; else L.income += left;
    }
    const out = L.card + L.fixed + L.loan + L.living + L.other;
    // 가계부 지출 (카드 포함) 분류별
    const spend = recs.filter((r) => r.type === 'expense');
    const byCat = {};
    for (const r of spend) byCat[r.cat || '기타'] = (byCat[r.cat || '기타'] || 0) + r.amount;
    return { P, ...periodRange(st, P), lines: L, out, left: L.income - out, schedule: sch, records: recs,
      spent: sum(spend, (r) => r.amount), spentCard: sum(spend.filter((r) => r.from && r.from.type === 'card'), (r) => r.amount), byCat };
  }

  // ---------- 지금 현황 ----------
  function status(st, today) {
    const P = periodOf(st, today); const { start, end } = periodRange(st, P);
    const accts = st.accounts.map((a) => { const bal = accountBalance(st, a.id, today); return { account: a, balance: bal, available: available(a, bal) }; });
    const spendable = sum(accts.filter((x) => x.account.include !== false && x.account.type !== 'local'), (x) => x.available);
    const local = sum(accts.filter((x) => x.account.type === 'local'), (x) => x.balance);
    const inc = new Set(st.accounts.filter((a) => a.include !== false && a.type !== 'local').map((a) => a.id));
    const upcoming = schedule(st, P, today).filter((x) => !x.skip && !x.done && inc.has(x.acct));
    for (const d of st.debts) {
      const left = debtStatus(st, d).left;
      if (d.inForecast && d.due && d.due > today && d.due <= end && left > 0) upcoming.push({ key: 'debt:' + d.id, src: 'debt', id: d.id, name: (d.dir === 'pay' ? '갚을 돈 · ' : '받을 돈 · ') + d.who, dir: d.dir === 'pay' ? 'out' : 'in', amount: d.dueAmt ? Math.min(d.dueAmt, left) : left, date: d.due });
    }
    upcoming.sort((a, b) => (a.date < b.date ? -1 : 1));
    const inflow = sum(upcoming.filter((x) => x.dir === 'in'), (x) => x.amount);
    const outflow = sum(upcoming.filter((x) => x.dir === 'out'), (x) => x.amount);
    const nextCards = st.cards.map((c) => {
      let m = monthOf(today); if (cardPayDate(c, m) <= today) m = addMonths(m, 1);
      return { card: c, ...cardBill(st, c.id, m) };
    });
    const debts = st.debts.map((d) => ({ debt: d, ...debtStatus(st, d) }));
    return { P, start, end, daysLeft: daysBetween(today, end), accts, spendable, local, upcoming, inflow, outflow, forecast: spendable + inflow - outflow,
      nextCards, nextCardTotal: sum(nextCards, (b) => b.total), debts,
      payable: sum(debts.filter((x) => x.debt.dir === 'pay'), (x) => x.left), receivable: sum(debts.filter((x) => x.debt.dir === 'recv'), (x) => x.left) };
  }

  // ---------- 할부 월별 추이 ----------
  function installmentTrend(st, fromMonth, n) {
    const rows = [];
    for (let k = 0; k < n; k++) {
      const m = addMonths(fromMonth, k); const byCard = {};
      for (const c of st.cards) { const a = sum(cardCharges(st, c.id, m).filter((x) => x.inst), (x) => x.amount); if (a) byCard[c.id] = a; }
      const total = sum(Object.values(byCard));
      if (total) rows.push({ month: m, byCard, total });
    }
    return rows;
  }

  // ---------- v3: 쓰는 달 기준 전망 ----------
  // 생각의 틀: M월에 카드로 쓴 돈은 M+1월 카드 날에 나간다.
  // M월에 써도 되는 돈 = (M월 카드 날 다음 날 ~ M+1월 카드 날 사이에 들어오는 돈 − 같은 기간 통장 고정비·대출)
  //                    − 이미 정해진 카드값(할부·분할·카드 고정비) − 그달 갚기로 한 돈 (+ 이번 달은 지금 통장에 남는 여유)
  // st.extras: 한 번씩 받는 돈 [{ id, name, amount, date, accountId }]
  // debt.plan: { monthly, from: 'YYYY-MM' } 매달 갚기 계획.  settings.buffer: 비상금(기본 8만), settings.cashAccountId: 카드값 낼 돈을 모아 두는 통장
  const cardDateReal = (c, m) => bizAfter(cardPayDate(c, m));
  const lastCardDate = (st, m) => st.cards.length ? st.cards.map((c) => cardDateReal(c, m)).sort().pop() : dateIn(m, payDay(st));
  // (from, to] 사이 일정 (카드값 포함, 건너뛰기 제외)
  function itemsBetween(st, from, to, today) {
    if (to <= from) return [];
    const out = [];
    for (const P of periodsBetween(st, addDays(from, 1), to)) for (const it of schedule(st, P, today)) if (!it.skip && it.date > from && it.date <= to) out.push(it);
    return out;
  }
  const incAcct = (st) => new Set(st.accounts.filter((a) => a.include !== false && a.type !== 'local').map((a) => a.id));
  // 합계 제외 통장(지역화폐 말고)에서 나가는 돈도 결국 합계 통장에서 채워야 하니 계산에 넣음
  const extAcct = (st) => new Set(st.accounts.filter((a) => a.include === false && a.type !== 'local').map((a) => a.id));
  const countsIn = (st) => { const inc = incAcct(st), ext = extAcct(st); return (x) => inc.has(x.acct) || (x.dir === 'out' && ext.has(x.acct)); };
  // 지금 기간 것만: 이미 넣어 둔 돈(그 통장 잔액, 마통은 남은 한도)으로 낼 수 있는 만큼은 빼 줌. 다음 기간부터는 매달 국민에서 넣어 주니 전부 계산
  let extMemo = null;
  function extCoverMap(st, today) {
    const sig = today + '|' + (st.updatedAt || '') + '|' + st.records.length + '|' + st.accounts.map((a) => a.balanceAt).join(',');
    if (extMemo && extMemo.st === st && extMemo.sig === sig) return extMemo.map;
    const ext = extAcct(st); const own = {}; const map = new Map();
    for (const a of st.accounts) if (ext.has(a.id)) own[a.id] = Math.max(0, available(a, accountBalance(st, a.id, today)));
    const cp = cashPlan(st, today); const pe = periodRange(st, periodOf(st, today)).end; // 통장 계획과 같은 기간까지(다음 카드값 날)
    const xs = itemsBetween(st, addDays(today, -1), cp.end > pe ? cp.end : pe, today).filter((x) => x.dir === 'out' && x.src !== 'card' && !x.done && ext.has(x.acct)).sort((a, b) => (a.date < b.date ? -1 : 1));
    for (const x of xs) { const u = Math.min(own[x.acct] || 0, x.amount); if (u) { own[x.acct] -= u; map.set(x.key, u); } }
    // 통장 옮기기가 있으면 흐름도 옮기는 금액만큼 나가는 것으로(온 12/14): 그 통장 출금 중 옮기는 돈이 아닌 몫만 '그 통장에서 출금'
    const inc = incAcct(st); const keys = new Set(xs.map((x) => x.key));
    for (const m of cp.moves) {
      if (!m.from || !inc.has(m.from.id) || inc.has(m.to.id)) continue;
      const ws = (m.why || []).filter((w) => w.key && keys.has(w.key)); if (!ws.length) continue;
      for (const w of ws) map.set(w.key, w.amount);
      map.set(ws[0].key, ws[0].amount - m.amount);
    }
    extMemo = { st, sig, map }; return map;
  }
  // 예정일에 갚을(받을) 금액: dueAmt가 있으면 그만큼만, 없으면 남은 돈 전부 (온 12/14)
  const dueAmtOf = (st, d) => { const left = debtStatus(st, d).left; return d.dueAmt ? Math.min(d.dueAmt, left) : left; };
  function extCovered(st, items, today) { const m = extCoverMap(st, today); return sum(items.filter((x) => x.dir === 'out'), (x) => m.get(x.key) || 0); }
  function monthOutlook(st, today, n) {
    n = n || 7;
    const M0 = monthOf(today); const inc = incAcct(st); const cnt = countsIn(st); const buffer = bufOf(st, M0);
    const planLeft = {}; // 갚을 돈 계획: 달이 지나며 줄어드는 남은 금액
    for (const d of st.debts) planLeft[d.id] = debtStatus(st, d).left;
    const rows = [];
    for (let k = 0; k < n; k++) {
      const M = addMonths(M0, k);
      const winStart = lastCardDate(st, M), winEnd = lastCardDate(st, addMonths(M, 1));
      // 카드별 정해진 것 + 이미 쓴 것
      const byCard = st.cards.map((c) => {
        const pm = addMonths(M, c.offset == null ? 1 : c.offset);
        const b = cardBill(st, c.id, pm);
        const set = b.items.filter((x) => x.src !== 'record');
        const fixed = sum(set.filter((x) => !x.inst), (x) => x.amount), inst = sum(set.filter((x) => x.inst), (x) => x.amount);
        const spent = Math.max(0, b.total - fixed - inst);
        const ends = st.installments.filter((i) => i.cardId === c.id && addMonths(i.startMonth, i.months - 1) === pm).map((i) => i.name);
        return { card: c, payMonth: pm, payDate: cardDateReal(c, pm), fixed, inst, set: fixed + inst, spent, total: b.total, app: b.app, items: set, ends };
      });
      const fixedCard = sum(byCard, (x) => x.set), spent = sum(byCard, (x) => x.spent);
      // 들어오는 돈·통장에서 나가는 돈 (이번 달은 오늘 이후 것만)
      const from = k === 0 ? (winStart > today ? winStart : today) : winStart;
      const items = itemsBetween(st, from, winEnd, today).filter((x) => x.src !== 'card' && cnt(x));
      const ins = items.filter((x) => x.dir === 'in'), outs = items.filter((x) => x.dir === 'out');
      const inflow = sum(ins, (x) => x.amount), outflow = sum(outs, (x) => x.amount) - extCovered(st, outs, today);
      // 갚을 돈 계획 (받을 돈 계획은 들어오는 돈으로)
      let debtPay = 0, debtIn = 0; const debtLines = [];
      // 날짜를 정한 갚을·받을 돈(전망에 넣기)은 그 날짜가 든 달에 (온: 동생 5만 원이 흐름에 없었음)
      for (const d of st.debts) {
        if (!d.inForecast || !d.due || d.due <= from || d.due > winEnd || planLeft[d.id] <= 0) continue;
        const a = d.dueAmt ? Math.min(d.dueAmt, planLeft[d.id]) : planLeft[d.id]; planLeft[d.id] -= a;
        if (d.dir === 'pay') debtPay += a; else debtIn += a;
        debtLines.push({ debt: d, amount: a, left: planLeft[d.id], done: planLeft[d.id] <= 0, date: d.due });
      }
      for (const d of st.debts) {
        const p = d.plan; if (!p || !p.monthly || (p.from && M < p.from) || planLeft[d.id] <= 0) continue;
        const a = Math.min(planLeft[d.id], p.monthly); planLeft[d.id] -= a;
        if (d.dir === 'pay') debtPay += a; else debtIn += a;
        debtLines.push({ debt: d, amount: a, left: planLeft[d.id], done: planLeft[d.id] <= 0 });
      }
      // 이번 달: 지금 통장 여유 = 지금 쓸 수 있는 돈 ± 오늘~이번 달 카드 날까지 일정 − 비상금
      let carry = 0, carryItems = [];
      if (k === 0) {
        const spendable = sum(st.accounts.filter((a) => inc.has(a.id)), (a) => available(a, accountBalance(st, a.id, today)));
        carryItems = winStart > today ? itemsBetween(st, today, winStart, today).filter((x) => cnt(x)) : [];
        carry = spendable + sum(carryItems.filter((x) => x.dir === 'in'), (x) => x.amount) - sum(carryItems.filter((x) => x.dir === 'out'), (x) => x.amount) + extCovered(st, carryItems, today) - buffer;
      }
      const payable = inflow + debtIn - outflow;
      const room = payable - fixedCard - debtPay + carry;
      const daysLeft = k === 0 ? daysIn(M) - dayOf(today) + 1 : daysIn(M);
      const remaining = room - spent;
      rows.push({ month: M, winStart, winEnd, byCard, fixedCard, spent, inflow, outflow, ins, outs, payable, debtPay, debtIn, debtLines, carry, carryItems, buffer: k === 0 ? buffer : 0,
        room, remaining, daysLeft, daily: Math.round(remaining / Math.max(1, daysLeft)),
        ends: [].concat(...byCard.map((x) => x.ends)).concat(debtLines.filter((x) => x.done).map((x) => x.debt.who + ' 다 갚음')), extras: ins.filter((x) => x.src === 'extra') });
    }
    return rows;
  }

  // ---------- v3: 이번 달 할 일 (날짜 보고 자동으로) ----------
  // 카드값 낼 돈 옮기기: 카드 출금 통장에 모자라면, 모아 두는 통장(cashAccountId, 없으면 쓸 수 있는 돈이 가장 많은 다른 통장)에서 전날까지
  // ---------- 돈 옮기기 계획: 통장마다 앞으로 들어오고 나갈 돈을 날짜순으로 따라가며 모자라는 날을 찾음 ----------
  // 합계에서 뺀 통장(이자만 나가는 마통 등)도 잔액을 적었으면 같이 봄. 옮길 돈은 그 뒤로도 모자라지 않는 통장에서.
  function cashPlan(st, today, days) {
    // 기본: 다음 카드값 날까지 (그 사이 월급·대출·이자가 다 들어감)
    let end;
    if (days) end = addDays(today, days);
    else { let M = monthOf(today); end = lastCardDate(st, M); for (let i = 0; i < 3 && end <= addDays(today, 3); i++) { M = addMonths(M, 1); end = lastCardDate(st, M); } }
    const inc = incAcct(st);
    const accts = st.accounts.filter((a) => a.type !== 'local' && a.balanceDate);
    const ids = new Set(accts.map((a) => a.id));
    const start = {}; for (const a of accts) start[a.id] = available(a, accountBalance(st, a.id, today));
    // 갚을·받을 돈도 통장 계획에 넣음(온): 날짜 정한 것은 그날, 매달 계획은 그 달 흐름 기간의 월급날(월급 통장, 없으면 모아 두는 통장)
    const sal = st.incomes.find((x) => x.salary && x.active !== false) || st.incomes[0];
    const debtAcct = (sal && sal.accountId) || st.settings.cashAccountId;
    const debtIts = [];
    for (const d of st.debts) {
      const left = debtStatus(st, d).left;
      if (d.inForecast && d.due && d.due > today && d.due <= end && left > 0) debtIts.push({ key: 'debt:' + d.id, src: 'debt', id: d.id, name: (d.dir === 'pay' ? '갚을 돈 · ' : '받을 돈 · ') + d.who, dir: d.dir === 'pay' ? 'out' : 'in', amount: d.dueAmt ? Math.min(d.dueAmt, left) : left, date: d.due, acct: debtAcct });
      const p = d.plan; if (!p || !p.monthly || !debtAcct) continue;
      let pl = left;
      for (let M = monthOf(today); pl > 0; M = addMonths(M, 1)) {
        const ws = lastCardDate(st, M), we = lastCardDate(st, addMonths(M, 1));
        if (ws > end) break;
        if (p.from && M < p.from) continue;
        const a = Math.min(pl, p.monthly); pl -= a;
        const pay = itemsBetween(st, ws, we, today).find((x) => x.src === 'income' && sal && x.id === sal.id);
        const date = pay ? pay.date : addDays(ws, 1);
        if (date > today && date <= end) debtIts.push({ key: 'debtplan:' + d.id + ':' + M, src: 'debt', id: d.id, name: (d.dir === 'pay' ? '갚을 돈 · ' : '받을 돈 · ') + d.who, dir: d.dir === 'pay' ? 'out' : 'in', amount: a, date, acct: debtAcct });
      }
    }
    const items = itemsBetween(st, today, end, today).concat(debtIts).filter((it) => ids.has(it.acct) && it.amount)
      .map((it) => (it.src === 'card' ? Object.assign({}, it, { date: bizAfter(it.date) }) : it))
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.dir === 'in' ? 0 : 1) - (b.dir === 'in' ? 0 : 1)));
    const moves = []; const shorts = []; const stuck = new Set(); // stuck: 옮겨도 다 못 채우는 통장 (다시 채우려다 서로 주고받는 것 막기)
    // 통장 하나의 흐름: [{date, delta}] (들어올 돈 먼저)
    const evs = (id) => {
      const e = items.filter((it) => it.acct === id).map((it) => ({ date: it.date, d: it.dir === 'in' ? it.amount : -it.amount, it }));
      for (const m of moves) { if (m.to.id === id) e.push({ date: m.due, d: m.amount, mv: true }); if (m.from.id === id) e.push({ date: m.due, d: -m.amount, mv: true }); }
      return e.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : b.d - a.d));
    };
    // from 날짜부터 끝까지 가장 낮을 때의 여유
    // 그날 들어오는 돈(월급 등)은 그날 옮기기 전에 들어온 것으로 봄 (온: 24일 월급날 옮기면 되는데 월급 전 잔액으로 계산했음)
    const minFrom = (id, from) => { let cur = start[id], mn = Infinity; for (const e of evs(id)) { if (e.date >= from && cur < mn && !(e.d > 0 && e.date === from)) mn = cur; cur += e.d; if (e.date >= from && cur < mn) mn = cur; } return Math.min(mn, cur); };
    // 급할 때(비상): 다음 월급 전까지 그 통장에서 안 나갈 돈은 빌려 와도 됨 (나중 이자 등은 월급 뒤 옮기기로 다시 채움)
    const nextPay = (items.find((it) => it.dir === 'in' && it.src === 'income') || {}).date || end;
    const sosCands = (skip) => accts.filter((a) => a.id !== skip).map((a) => { let cur = start[a.id], mn = cur; for (const e of evs(a.id)) { if (e.date >= nextPay) break; cur += e.d; if (cur < mn) mn = cur; } return { account: a, cap: Math.floor(mn), included: inc.has(a.id) }; })
      .filter((c) => c.cap > 0).sort((x, y) => y.cap - x.cap);
    // 5천 원 단위로 올림(온 12/14: 만 원 단위는 흐름보다 너무 많이 옮김, 남는 돈은 다음 달 이자에 씀)
    const round = (n, cap) => { const r = Math.ceil(n / 5000) * 5000; if (r <= cap) return r; const r2 = Math.ceil(n / 1000) * 1000; return r2 <= cap ? r2 : n; };
    for (let guard = 0; guard < 30; guard++) {
      // 처음 모자라는 곳 찾기
      let hit = null;
      for (const a of accts) {
        if (stuck.has(a.id)) continue;
        let cur = start[a.id];
        const es = evs(a.id);
        // 오늘 이미 나간 것으로 계산돼 지금부터 모자라면(예: 카드값 날 자정 지나서) 오늘 채워야 함
        if (cur < 0) {
          let c2 = cur, low = cur; for (let j = 0; j < es.length && es[j].d <= 0; j++) { c2 += es[j].d; if (c2 < low) low = c2; }
          const todayOut = itemsBetween(st, addDays(today, -1), today, today).filter((it) => it.acct === a.id && it.dir === 'out');
          if (!hit || today < hit.date) hit = { acct: a, date: today, need: -low, it: null, todayOut };
          continue;
        }
        for (let i = 0; i < es.length; i++) {
          const e = es[i]; cur += e.d;
          if (cur < 0 && e.d < 0) {
            // 한 번에 옮기도록: 다음에 돈이 들어오기 전까지 가장 모자랄 때만큼 (같은 날 여러 건, 그 뒤 작은 출금까지)
            let c2 = cur, low = cur; for (let j = i + 1; j < es.length && es[j].d <= 0; j++) { c2 += es[j].d; if (c2 < low) low = c2; }
            if (!hit || e.date < hit.date) hit = { acct: a, date: e.date, need: -low, it: e.it }; break;
          }
        }
      }
      if (!hit) break;
      const due = (() => { const d = bizBefore(addDays(hit.date, -1)); return d < today ? today : d; })();
      const pref = st.settings.cashAccountId;
      const cands = accts.filter((a) => a.id !== hit.acct.id).map((a) => ({ a, cap: minFrom(a.id, due) }))
        .sort((x, y) => (x.a.id === pref && x.cap >= hit.need ? -1 : 0) - (y.a.id === pref && y.cap >= hit.need ? -1 : 0) || (inc.has(y.a.id) - inc.has(x.a.id)) || y.cap - x.cap);
      const ok = cands.find((c) => c.cap >= hit.need);
      const src = ok || cands[0];
      const enough = !!ok;
      // 다 못 채우면 보낼 통장이 비지 않는 만큼만 옮기고, 이 통장은 더 채우지 않음
      // 다 못 채우는데 옮길 돈이 만 원도 안 되면 옮기라고 하지 않음 (모자란 것만 할 일에 보임)
      const part = Math.max(0, src ? src.cap : 0); const amount = enough ? round(hit.need, src.cap) : part >= 10000 ? part : 0;
      const why = hit.todayOut || items.filter((it) => it.acct === hit.acct.id && it.dir === 'out' && it.date >= due && it.date <= hit.date);
      if (!enough) { stuck.add(hit.acct.id); shorts.push({ acct: hit.acct, date: hit.date, need: hit.need, why, cands: sosCands(hit.acct.id) }); }
      if (!amount) continue;
      // 보낼 통장이 그날 들어오는 돈(월급 등)을 받아야 옮길 수 있으면 표시
      let after = null;
      if (src && amount) { let pre = start[src.a.id]; for (const e of evs(src.a.id)) if (e.date < due) pre += e.d; else if (e.date > due) break; else if (pre < amount && e.d > 0 && e.it) { after = e.it.name; break; } else pre += e.d; }
      moves.push({ key: 'move:' + hit.acct.id + ':' + hit.date, kind: 'move', due, amount, after, need: hit.need, from: src ? src.a : null, to: hit.acct, payDate: hit.date, why, enough, excluded: !inc.has(hit.acct.id) });
      if (!src) break;
    }
    // 통장별 요약 (지금 여유 → 들어올 돈 · 나갈 돈 · 옮길 돈 → 가장 낮을 때)
    const rows = accts.map((a) => {
      const its = items.filter((it) => it.acct === a.id);
      const inSum = its.filter((x) => x.dir === 'in').reduce((s, x) => s + x.amount, 0);
      const outSum = its.filter((x) => x.dir === 'out').reduce((s, x) => s + x.amount, 0);
      const mvIn = moves.filter((m) => m.to.id === a.id).reduce((s, m) => s + m.amount, 0);
      const mvOut = moves.filter((m) => m.from && m.from.id === a.id).reduce((s, m) => s + m.amount, 0);
      return { account: a, now: start[a.id], inSum, outSum, mvIn, mvOut, low: minFrom(a.id, today), items: its, included: inc.has(a.id) };
    }).filter((r) => r.items.length || r.mvIn || r.mvOut);
    return { end, moves, rows, shorts };
  }

  function todos(st, today) {
    const out = [];
    for (const m of cashPlan(st, today).moves) if (m.from && daysBetween(today, m.payDate) <= 14) out.push(m);
    const bills = st.cards.map((c) => { let m = monthOf(today); if (cardDateReal(c, m) < today) m = addMonths(m, 1); const b = cardBill(st, c.id, m); return { card: c, m, date: cardDateReal(c, m), total: b.total, app: b.app }; })
      .filter((b) => daysBetween(today, b.date) <= 12);
    for (const b of bills) if (!b.app) out.push({ key: 'app:' + b.card.id + ':' + b.m, kind: 'app', due: bizBefore(addDays(b.date, -2)), card: b.card, m: b.m, payDate: b.date });
    // 예상 금액(약)으로만 들어간 통장 출금·입금: 날짜가 지났는데 실제 금액도, 그 뒤 잔액도 안 적었으면 대조하기(온)
    const P0 = periodOf(st, today);
    for (const P of [addMonths(P0, -1), P0]) for (const it of schedule(st, P, today)) {
      if (!it.approx || it.src === 'card' || it.skip || it.edited || !it.done || daysBetween(it.date, today) > 14) continue;
      if (ov(st, it.key).checked) continue;
      const a = findBy(st.accounts, it.acct); if (a && a.balanceDate && a.balanceDate >= it.date) continue; // 그 뒤에 잔액을 다시 적었으면 이미 맞춰진 것
      out.push({ key: 'chk:' + it.key, kind: 'check', due: today, item: it, P });
    }
    const done = st.todoDone || {};
    return out.filter((x) => !done[x.key]).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
  }

  // ---------- 캡처 중복 의심 ----------
  const norm = (s) => (s || '').replace(/\s+/g, '').toLowerCase();
  const findDuplicate = (st, c) => st.records.find((r) => r.date === c.date && r.amount === c.amount && norm(r.memo) === norm(c.memo)) || null;

  function emptyState() {
    return {
      v: 2, settings: { payDay: 25 },
      accounts: [], cards: [], fixed: [], loans: [], installments: [], incomes: [], extras: [], debts: [], records: [], over: {},
      categories: ['식비', '카페·간식', '교통', '쇼핑', '취미', '뷰티', '생활', '의료', '경조사', '주거', '통신', '구독', '보험', '여행', '기타'],
    };
  }

  const api = { addMonths, addDays, dateIn, daysBetween, monthDiff, periodOf, periodRange, dayInPeriod, payMonthOf, cardPayDate,
    schedule, cardCharges, cardBill, accountBalance, available, loanBalance, loanSummary, debtStatus, flow, status, installmentTrend, findDuplicate, emptyState, fixedAmount, bizBefore, bizAfter, isOff,
    monthOutlook, todos, cashPlan, bufOf, lastCardDate, itemsBetween, countsIn, extCovered };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Core = api;
})(this);
