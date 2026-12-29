// Order rules shared by the server and the in-browser trial. No I/O here.
(function (root) {
'use strict';
const HOWS = ['in', 'car', 'go'], WHEN = [0, 15, 30, 45, 60];
const TOPS = [25, 50, 100, 200], MAXBAL = 500;          // what a customer may add to the wallet, and the most it may hold
const FLOW = { top: ['done'], in: ['new', 'make', 'ready', 'done'], car: ['new', 'make', 'ready', 'done'], go: ['new', 'make', 'road', 'done'] };
const UNDO = 12e4;
const live = o => !['done', 'no'].includes(o.st);
const bad = m => { const e = new Error(m); e.user = true; throw e; };
const str = (v, n) => String(typeof v === 'object' ? '' : v ?? '').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\u0000-\u0008]/g, '').trim().slice(0, n);
const lat = s => String(typeof s === 'object' ? '' : s ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/٫/g, '.');
const digits = v => lat(v).replace(/\D/g, '');
const money = n => Math.round(n * 100) / 100;
const num = (v, lo, hi, m) => { const s = lat(v).trim().replace(/^(\d+)[,،](\d{1,2})$/, '$1.$2'), n = Number(s); if (s === '' || !Number.isFinite(n) || n < lo || n > hi) bad(m); return money(n); };
const int = (v, lo, hi, m) => { const n = num(v, lo, hi, m); if (!Number.isInteger(n)) bad(m); return n; };

function phone(v) {
  let s = lat(v).replace(/\D/g, '').replace(/^00/, '');
  if (s.startsWith('966')) s = s.slice(3).replace(/^0/, '');
  else s = s.replace(/^0/, '');
  if (!/^5\d{8}$/.test(s)) bad('اكتب رقم جوال صحيح يبدأ بـ 05');
  return '0' + s;
}
// Saudi plates use 17 letters, each with a fixed Latin twin.
const AR = 'ابحدرسصطعقكلمنهوى', LA = 'ABJDRSXTEGKLZNHUV';
function plate(n, l) {
  n = lat(n).replace(/\s/g, '');
  if (!/^\d{1,4}$/.test(n)) bad('اكتب أرقام اللوحة، من رقم إلى 4 أرقام');
  l = String(l ?? '').replace(/[\s\u0640]/g, '').toUpperCase().replace(/[أإآ]/g, 'ا').replace(/ي/g, 'ى').replace(/ة/g, 'ه');
  if (/^[A-Z]+$/.test(l)) l = [...l].reverse().map(c => AR[LA.indexOf(c)] || '?').join('');
  if (l.length !== 3 || [...l].some(c => !AR.includes(c))) bad('اكتب حروف اللوحة الثلاثة مثل: ا ب د');
  return n + ' ' + [...l].join(' ');
}
// The same letters as they are printed in Latin on the plate, read left to right.
const platin = p => { const [n, ...l] = String(p).split(' '); return [n, ...l.reverse().map(c => LA[AR.indexOf(c)] || c)].join(' '); };
// "الحرارة: حار، بارد +2" -> one group per line, first choice is the default.
function options(t) {
  return String(t || '').split('\n').map(x => x.trim()).filter(Boolean).map(x => {
    const i = x.indexOf(':');
    if (i < 1) bad('اكتب الخيارات كذا: الحرارة: حار، بارد');
    const c = lat(x.slice(i + 1)).replace(/(\+\s*\d+)[,،](\d{1,2})(?!\d)/g, '$1.$2').split(/[،,]/).map(y => y.trim()).filter(Boolean).map(y => {
      const m = lat(y).match(/^(.*?)\s*\+\s*(\d+(?:\.\d+)?)\s*(?:ريال|ر\.?\s?س\.?)?$/);
      if (!m && y.includes('+')) bad('اكتب الزيادة كذا: شوفان +3');
      return m ? { n: m[1].trim(), p: Number(m[2]) } : { n: y, p: 0 };
    });
    if (c.length < 2) bad('كل خيار يحتاج اختيارين على الأقل بينهم فاصلة');
    return { n: x.slice(0, i).trim(), c };
  });
}
// The shop itself may have a landline or a 9200 number.
function shopPhone(v) { const s = lat(v).replace(/\D/g, '').replace(/^(00)?966(?=[15])/, '0'); if (/^(920\d{6}|800\d{7}|01\d{8})$/.test(s)) return s; try { return phone(v); } catch { bad('اكتب رقم المحل كذا: 05xxxxxxxx أو 9200xxxxx أو 014xxxxxxx'); } }
// Choices travel by name, so editing an item's options never turns one choice into another. null = a name is gone.
function choose(i, names) {
  const gs = options(i.o); if (names === undefined) return gs.map(g => g.c[0]);
  if (!Array.isArray(names) || names.length !== gs.length) return null;
  const c = gs.map((g, k) => g.c.find(x => x.n === names[k])); return c.every(Boolean) ? c : null;
}
const sells = i => !!i && i.on && i.p > 0;

function price(st, lines) {
  if (!Array.isArray(lines) || !lines.length) bad('السلة فاضية');
  if (lines.length > 30) bad('الطلب كبير، قسمه على طلبين');
  let sum = 0, earn = 0, cost = 0;
  const out = lines.map(l => {
    if (!l || typeof l !== 'object') bad('السلة فيها خطأ، حدّث الصفحة');
    const i = st.items.find(x => x.id === l.id);
    if (!sells(i)) bad((i ? i.n : 'صنف في سلتك') + ' غير متوفر الحين');
    const q = int(l.q, 1, 20, 'الكمية من 1 إلى 20'), g = !!l.g, ch = choose(i, l.o) || bad(`خيارات ${i.n} تغيرت، اختره من جديد`);
    const extra = ch.reduce((a, c) => a + c.p, 0);
    if (g && !(i.r > 0)) bad(i.n + ' ما هو ضمن المكافآت');
    const each = money((g ? 0 : i.p) + extra);
    sum += each * q; earn += g ? 0 : i.x * q; cost += g ? i.r * q : 0;
    return { id: i.id, n: i.n, q, g, each, o: ch.map(c => c.n) };
  });
  return { lines: out, sum: money(sum), earn, cost };
}

function place(st, uid, a, now) {
  const u = user(st, uid), s = st.shop;
  const dup = st.orders.find(o => o.uid === uid && a.key && o.key === a.key);
  if (dup) return dup;
  if (!s.open) bad('المحل مقفل الحين، جرب وقت ثاني');
  if (st.orders.filter(o => o.uid === uid && o.how !== 'top' && live(o)).length >= 3) bad('عندك 3 طلبات شغالة، استلم واحد قبل تطلب غيره');
  if (!HOWS.includes(a.how)) bad('اختر طريقة الاستلام');
  const name = str(a.name, 40) || bad('اكتب اسمك'), ph = phone(a.phone), c = price(st, a.lines);
  if (c.cost && a.cost !== c.cost) bad('نقاط المكافأة تحدثت، راجعها وأكد مرة ثانية');
  if (c.cost > u.pts) bad('نقاطك ما تكفي للمكافأة');
  const o = { how: a.how, name, phone: ph, note: str(a.note, 200) };
  let fee = 0;
  if (a.how === 'car') { o.plate = plate(a.pn, a.pl); o.car = str(a.car, 40) || bad('اكتب نوع السيارة ولونها'); }
  if (a.how === 'go') {
    if (!s.delivery) bad('التوصيل متوقف الحين');
    if (c.sum < s.min) bad(`أقل طلب للتوصيل ${s.min} ريال`);
    fee = s.fee; o.addr = str(a.addr, 200);
    if (o.addr.length < 8) bad('اكتب العنوان: الحي والشارع ووصف البيت');
    if (a.lat != null && a.lng != null && Math.abs(a.lat) <= 90 && Math.abs(a.lng) <= 180) { o.lat = Number(a.lat); o.lng = Number(a.lng); }
  }
  const total = money(c.sum + fee);
  if (a.total !== total) bad('الأسعار تحدثت، راجع المجموع وأكد مرة ثانية');
  o.wait = WHEN.includes(a.wait) ? a.wait : 0; if (a.lang === 'en') o.lang = 'en';
  const online = a.pay === 'online' && total > 0, purse = a.pay === 'wallet' && total > 0;
  if (purse && !((u.bal || 0) >= total)) bad('رصيد محفظتك ما يكفي، اشحنها أو اختر طريقة ثانية');
  if (a.pay === 'online' && !s.online) bad('الدفع بالبطاقة متوقف الحين');
  Object.assign(o, { id: ++st.seq, uid, key: str(a.key, 60), at: now, st: online ? 'wait' : 'new', pay: online ? 'online' : purse ? 'wallet' : 'later', paid: purse, lines: c.lines, sum: c.sum, fee, total, earn: c.earn, cost: c.cost });
  u.pts -= c.cost; if (purse) u.bal = money(u.bal - total);
  Object.assign(u, { name, phone: ph }, o.plate && { pn: str(a.pn, 8), pl: str(a.pl, 8), car: o.car }, o.addr && { addr: o.addr });
  st.orders.push(o);
  return o;
}
// Adding money to the wallet is an order without goods, so it is paid, expires and refunds exactly like one.
function topup(st, uid, a, now) {
  const u = user(st, uid), dup = a.key && st.orders.find(o => o.uid === uid && o.key === a.key);
  if (dup) return dup;
  if (!st.shop.wallet || !st.shop.online) bad('شحن المحفظة متوقف الحين');
  if (!u.tel) bad('سجل دخولك برقم جوالك قبل تشحن، عشان ما يضيع رصيدك');
  if (!TOPS.includes(a.amt)) bad('اختر مبلغ الشحن');
  const mineLive = f => st.orders.filter(o => o.uid === uid && live(o) && f(o)), add = l => l.reduce((n, o) => n + o.total, 0);
  const wait = mineLive(o => o.how === 'top'), held = add(mineLive(o => o.pay === 'wallet'));       // a cancelled order puts its money back, so it counts
  if (wait.length >= 3) bad('عندك شحن ما اكتمل، كمّله أو ألغه');
  if ((u.bal || 0) + held + a.amt > MAXBAL) bad(`أكثر رصيد تحمله المحفظة ${MAXBAL} ريال${held ? '، ونحسب معه طلباتك الشغالة' : ''}`);
  if ((u.bal || 0) + held + add(wait) + a.amt > MAXBAL) bad('عندك شحن ما اكتمل، كمّله أو ألغه');
  const o = { id: ++st.seq, uid, key: str(a.key, 60), at: now, st: 'wait', how: 'top', pay: 'online', paid: false, wait: 0, lines: [], sum: a.amt, fee: 0, total: a.amt, earn: 0, cost: 0, ...(a.lang === 'en' && { lang: 'en' }) };
  st.orders.push(o); return o;
}
// A device orders as a guest under its own id. Signing in with a phone number points it at that number's account.
const who = (st, dev) => st.logins?.[dev] || dev;
function signin(st, dev, tel, id) {
  const from = who(st, dev), to = Object.keys(st.users).find(k => st.users[k].tel === tel) || id;
  if (from === to) return;
  const g = st.users[from], u = user(st, to); u.tel = u.phone = tel;
  if (!g?.tel) {                                         // a guest's orders, points and money come along; another number's account stays its own
    if (g) { u.pts += g.pts; u.bal = money((u.bal || 0) + (g.bal || 0)); for (const k of ['name', 'pn', 'pl', 'car', 'addr']) if (!u[k] && g[k]) u[k] = g[k]; delete st.users[from]; }
    for (const o of st.orders) if (o.uid === from) o.uid = to;
  }
  (st.logins ||= {})[dev] = to;
}
const signout = (st, dev) => { if (st.logins) delete st.logins[dev]; };
function user(st, uid) { return st.users[uid] ||= { name: '', phone: '', pts: 0, bal: 0 }; }
function paid(st, o, now) {
  if (o.st !== 'wait') return false;
  o.paid = true; o.st = 'new';
  if (o.how === 'top') { const u = user(st, o.uid); o.st = 'done'; o.done = now; u.bal = money((u.bal || 0) + o.total); }
  return true;
}
function cancel(st, o, by) {
  if (!live(o)) return;
  o.st = 'no'; o.by = by;
  if (st.users[o.uid]) st.users[o.uid].pts += o.cost;
  if (o.pay === 'wallet') { const u = st.users[o.uid]; if (u) u.bal = money(u.bal + o.total); o.refund = 'done'; }
  else if (o.paid) o.refund = 'due';
}
const mine = (st, uid, id) => st.orders.find(o => o.uid === uid && o.id === id) || bad('الطلب غير موجود');

// Everything a customer may do.
function customer(st, uid, a, now) {
  if (a.do === 'order') return place(st, uid, a, now);
  if (a.do === 'topup') return topup(st, uid, a, now);
  if (a.do === 'arrive') { const o = mine(st, uid, a.id); if (o.how !== 'car' || !live(o) || o.st === 'wait') bad('الطلب ما يحتاج تبليغ وصول'); o.here ||= now; return o; }
  if (a.do === 'cancel') { const o = mine(st, uid, a.id); if (o.st === 'no') return o; if (!['wait', 'new'].includes(o.st)) bad('بدأنا نجهز طلبك، كلم المحل للإلغاء'); cancel(st, o, 'me'); return o; }
  if (a.do === 'profile') { const u = user(st, uid); u.name = str(a.name, 40) || bad('اكتب اسمك'); u.phone = u.tel || phone(a.phone); return u; }
  if (a.do === 'forget') {
    if (st.orders.some(o => o.uid === uid && live(o) && o.how === 'top')) bad('عندك شحن محفظة ما اكتمل، كمّله أو ألغه قبل حذف الحساب');
    if (st.orders.some(o => o.uid === uid && live(o))) bad('عندك طلب شغال، استلمه أو ألغه قبل حذف الحساب');
    if (st.users[uid]?.bal > 0 && a.lose !== st.users[uid].bal) bad('باقي في محفظتك رصيد، أكد إنك تتنازل عنه');
    const wipe = (x, more) => { for (const k of ['name', 'phone', 'plate', 'pn', 'pl', 'car', 'addr', 'lat', 'lng', 'note', ...more]) delete x[k]; }, tel = st.users[uid]?.tel;
    if (tel) {                                           // a proven number also clears what guests typed with it; their points and money stay
      const typed = x => !x.tel && x.phone === tel, guest = st.orders.filter(o => o.uid && o.uid !== uid && o.phone === tel && !st.users[o.uid]?.tel);
      if (guest.some(live)) bad('فيه طلب شغال على رقمك، انتظره يخلص أو كلم المحل، وبعدها احذف الحساب');
      for (const o of guest) { wipe(o, []); if (st.users[o.uid]) for (const k of ['pn', 'pl', 'car', 'addr']) delete st.users[o.uid][k]; }
      for (const k in st.users) if (typed(st.users[k])) { wipe(st.users[k], []); st.users[k].name = st.users[k].phone = ''; }
    }
    delete st.users[uid]; for (const k in st.logins) if (st.logins[k] === uid) delete st.logins[k];
    for (const o of st.orders) if (o.uid === uid) { wipe(o, ['key']); o.uid = ''; }
    return;
  }
  bad('طلب غير معروف');
}
// The cashier runs the orders, marks items sold out and pauses the shop. Prices, settings and sales are the owner's.
const only = (v, ks) => !!v && typeof v === 'object' && Object.keys(v).every(k => ks.includes(k));
const may = (role, a) => role === 'owner' || ['look', 'next', 'back', 'no'].includes(a.do) || a.do === 'item' && !!a.item?.id && only(a.item, ['id', 'on']) || a.do === 'shop' && only(a.shop, ['open']);
// Everything the shop may do.
function owner(st, a, now) {
  if (a.do === 'next') {
    const o = st.orders.find(x => x.id === a.id) || bad('الطلب غير موجود');
    if (o.st !== a.from) return o;                       // stale or double tap
    const f = FLOW[o.how], n = f[f.indexOf(o.st) + 1]; if (!n || !f.includes(o.st)) return o; // 'wait' and 'no' never move on
    o.st = n; o[n] = now;
    if (n === 'done' && st.users[o.uid]) st.users[o.uid].pts += o.earn;
    return o;
  }
  if (a.do === 'back') {                                 // undo a wrong tap, for two minutes
    const o = st.orders.find(x => x.id === a.id) || bad('الطلب غير موجود'), f = FLOW[o.how], k = f.indexOf(o.st), u = st.users[o.uid];
    if (o.st !== a.from) return o;
    if (!o.uid || !o.phone) bad('الزبون حذف حسابه، ما ينفع التراجع');
    if (k < 1 || !(now - o[o.st] < UNDO)) bad('فات وقت التراجع');
    if (o.st === 'done' && u) { if (u.pts < o.earn) bad('الزبون استخدم نقاط الطلب، ما ينفع التراجع'); u.pts -= o.earn; }
    delete o[o.st]; o.st = f[k - 1]; return o;
  }
  if (a.do === 'no') { const o = st.orders.find(x => x.id === a.id) || bad('الطلب غير موجود'); cancel(st, o, 'shop'); return o; }
  if (a.do === 'refunded') { const o = st.orders.find(x => x.id === a.id) || bad('الطلب غير موجود'); if (Array.isArray(a.ids)) { o.twice = (o.twice || []).filter(x => !a.ids.includes(x)); if (!o.twice.length) delete o.twice; } else if (o.refund) o.refund = 'done'; return o; }        // only the payments he was shown
  if (a.do === 'item') {
    let i = a.item?.id && st.items.find(y => y.id === a.item.id);
    if (a.item?.id && !i) bad('الصنف انحذف');
    const v = { ...i, ...a.item }, x = {                                  // an edit may send only what it changes
      n: str(v.n, 40) || bad('اكتب اسم الصنف'), d: str(v.d, 120), en: str(v.en, 60), den: str(v.den, 160), c: str(v.c, 24) || bad('اكتب القسم'),
      p: str(v.p, 9) === '' ? 0 : num(v.p, 0, 9999, 'اكتب السعر رقم من 0 إلى 9999'),
      x: int(v.x || 0, 0, 9999, 'اكتب النقاط رقم صحيح من 0 إلى 9999'), r: int(v.r || 0, 0, 99999, 'اكتب نقاط الاستبدال رقم صحيح من 0 إلى 99999'),
      o: str(v.o, 400), on: !!v.on };
    options(x.o);
    if (a.item?.img !== undefined) x.img = image(a.item.img);
    if (!i && v.key) i = st.items.find(y => y.key === v.key);         // same new item sent twice
    if (!i) { i = { id: 'i' + (++st.iseq), img: '', key: str(v.key, 60) }; st.items.push(i); }
    return Object.assign(i, x);
  }
  if (a.do === 'del') { st.items = st.items.filter(i => i.id !== a.id); return; }
  if (a.do === 'shop') {
    const s = st.shop, v = a.shop || {}, n = { ...s };
    if ('open' in v) n.open = !!v.open;
    if ('delivery' in v) n.delivery = !!v.delivery;
    if ('fee' in v) n.fee = num(v.fee, 0, 999, 'اكتب رسوم التوصيل رقم من 0 إلى 999');
    if ('min' in v) n.min = num(v.min, 0, 9999, 'اكتب أقل طلب رقم من 0 إلى 9999');
    if ('phone' in v) n.phone = str(v.phone, 20) ? shopPhone(v.phone) : '';
    if ('addr' in v) n.addr = str(v.addr, 120) || bad('اكتب عنوان المحل');
    if ('map' in v) { n.map = str(v.map, 500); if (n.map && !/^https:\/\/[^\s"'<>]+$/.test(n.map)) bad('رابط الخريطة لازم يبدأ بـ https://'); }
    if ('title' in v) n.title = str(v.title, 40) || bad('اكتب عنوان الواجهة');
    if ('sub' in v) n.sub = str(v.sub, 80);
    if (v.hero) n.hero = image(v.hero);
    if (v.photo) n.photo = image(v.photo);
    if ('hours' in v) n.hours = str(v.hours, 80);
    return Object.assign(s, n);
  }
  bad('طلب غير معروف');
}
function image(v) { v = String(v || ''); if (v.length > 400000) bad('الصورة كبيرة'); if (v && !/^(img\/[\w.-]+|\/photo\/[\w.-]+|data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+)$/.test(v)) bad('الصورة ما تنفع'); return v; }
const strip = ({ uid, key, inv, payid, ...o }) => o;
function seen(st, uid) {
  const u = st.users[uid] || { name: '', phone: '', pts: 0, bal: 0 };
  return { shop: st.shop, items: st.items.filter(i => i.on), me: u, orders: st.orders.filter(o => uid && o.uid === uid).slice(-30).reverse().map(o => ({ ...strip(o), key: o.key })) };      // the key lets a client find an order whose answer got lost
}
const back = o => ['due', 'sent'].includes(o.refund);        // money that has not reached the customer yet
function board(st, now, role = 'owner') {
  const day = t => new Date(t + 108e5).toISOString().slice(0, 10);      // Riyadh day
  const all = st.orders.filter(o => o.st === 'done' && day(o.done) === day(now)), today = all.filter(o => o.how !== 'top'), add = (l, k = 'total') => money(l.reduce((a, o) => a + o[k], 0));
  const t0 = Date.parse(day(now)) - 108e5, sales = st.orders.filter(o => o.st === 'done' && o.how !== 'top' && o.done > t0 - 29 * 864e5), best = {};
  for (const o of sales) for (const l of o.lines) best[l.n] = (best[l.n] || 0) + l.q;
  const stats = role !== 'owner' ? undefined : {
    week: [0, 1, 2, 3, 4, 5, 6].map(k => { const l = sales.filter(o => day(o.done) === day(now - k * 864e5)); return { t: now - k * 864e5, n: l.length, sum: add(l) }; }),
    month: { n: sales.length, sum: add(sales) }, best: Object.entries(best).sort((a, b) => b[1] - a[1]).slice(0, 5),
    pay: ['later', 'online', 'wallet'].map(k => [k, add(today.filter(o => o.pay === k))]), people: Object.keys(st.users).length };
  return { role, stats, cashier: !!st.cashier, shop: st.shop, items: st.items, orders: st.orders.filter(o => o.st !== 'wait' && !(o.st === 'no' && o.pay === 'online' && !o.paid) && (o.how !== 'top' || back(o) || o.twice) && (live(o) || back(o) || o.twice || now - o.at < 1728e5)).map(strip), today: { n: today.length, ...(stats && { sum: add(today), top: add(all.filter(o => o.how === 'top')) }) } };
}
function seed() {
  const I = (id, c, n, d, p, x, r, o = '', img = id) => ({ id, c, n, d, p, x, r, o, img: `img/${img}.jpg`, on: true });
  const HOT = 'القهوة', CO = 'مشروبات باردة', WA = 'مشروبات دافئة', SW = 'الحلويات', T = 'الحرارة: بارد، حار';
  // Prices come from the wall menu inside the shop. 0 = the owner has not set one yet, so nobody can order it.
  return { seq: 0, iseq: 100, users: {}, orders: [],
    shop: { open: true, delivery: true, fee: 10, min: 20, phone: '', hours: '', online: false, wallet: false, login: false, apay: false, gpay: false,
      addr: 'طريف، شارع مكة، مقابل أرامكس', map: '', title: 'كوب الشتاء وصل', sub: 'قهوة مختصة، تستلمها أو توصلك.', hero: 'img/hero.jpg', photo: 'img/shop.jpg' },
    items: [
      I('v60', HOT, 'V60', 'قهوة مقطرة مختصة بقوام متوازن', 10, 10, 120, 'المحصول: شيلشلي، قوجي، شارع الشميسي', 'ice'),
      I('day', HOT, 'قهوة اليوم ساخنة', 'قهوة اليوم المختصة، بطعم غني ومتوازن', 6, 6, 80),
      I('dayc', HOT, 'قهوة اليوم باردة', 'قهوة اليوم المختصة باردة ومنعشة', 6, 6, 80, '', 'ice'),
      I('span', HOT, 'سبانيش لاتيه', 'إسبريسو وحليب وحليب مكثف محلى', 0, 10, 0, T),
      I('amer', HOT, 'أمريكانو', 'إسبريسو مع الماء', 0, 10, 0, T),
      I('cap', HOT, 'كابتشينو', 'إسبريسو مع حليب مبخر وطبقة رغوة', 0, 10, 0),
      I('flat', HOT, 'فلات وايت', 'إسبريسو مع حليب مبخر ورغوة خفيفة', 0, 10, 0),
      I('mac', HOT, 'ميكاتو', 'حليب وإسبريسو مع الكراميل', 0, 10, 0),
      I('dirt', HOT, 'ديرتي إسبريسو', 'حليب بارد وإسبريسو مع الكراميل', 0, 10, 0),
      I('alf', HOT, 'الفريدو', 'إسبريسو بارد بنكهة مركزة', 0, 10, 0),
      I('turk', HOT, 'قهوة تركية', 'بمذاق غني وأصيل', 6, 6, 80, 'السكر: سكر وسط، سادة، سكر زيادة'),
      I('mat', CO, 'ماتشا فانيلا', 'ماتشا مع الحليب ولمسة فانيلا', 12, 12, 150),
      I('str', CO, 'ماتشا فراولة', 'ماتشا مع الحليب ونكهة الفراولة', 12, 12, 150),
      I('mang', CO, 'ماتشا مانجو', 'ماتشا مع الحليب ونكهة المانجو', 12, 12, 150),
      I('tea', CO, 'آيس تي', 'شاي مثلج بارد', 0, 10, 0),
      I('kar', CO, 'كركديه', 'مشروب كركديه منعش', 8, 8, 100),
      I('moj', CO, 'موهيتو', 'مشروب غازي منعش مع النعناع والليمون', 8, 8, 100),
      I('choc', WA, 'هوت تشوكليت', 'شوكولاتة ساخنة بقوام كريمي', 0, 10, 0),
      I('sah', WA, 'سحلب', 'حليب ساخن بنكهة السحلب', 0, 10, 0),
      I('pec', SW, 'كيك بيكان', 'مع صوص الكراميل وقطع البيكان', 13, 13, 160),
      I('mad', SW, 'تشيز مدريد', 'تشيز كيك كريمي بقوام ناعم', 13, 13, 160),
      I('cook', SW, 'كوكيز', 'طري من الداخل ومقرمش من الأطراف', 7, 7, 90),
      I('pud', SW, 'بودينق', 'حلى كريمي ناعم', 0, 10, 0),
      I('box', 'بوكس القهوة', 'بوكس قهوة', 'قهوة مختصة للاجتماعات والضيافة', 39, 39, 0),
    ] };
}
root.Core = { platin, may, customer, owner, seen, board, seed, price, options, sells, live, paid, cancel, FLOW, WHEN, money, phone, plate, user, choose, UNDO, TOPS, who, signin, signout, digits };
if (typeof module === 'object') module.exports = root.Core;
})(typeof window === 'object' ? window : globalThis);
